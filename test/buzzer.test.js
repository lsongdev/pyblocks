import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseProject } from '../src/project/storage.js';
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { pythonGenerator } from 'blockly/python';
import { applyLanguage } from '../src/i18n/index.js';
import { createToolbox } from '../src/editor/toolbox.js';
import '../src/blocks/hardware/pwm.js';
import '../src/blocks/hardware/gpio.js';
import '../src/blocks/hardware/timing.js';

applyLanguage('en');
const number = NUM => ({block:{type:'math_number',fields:{NUM}}});
function generate(workspaceState) {
  const workspace = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(workspaceState, workspace);
    return pythonGenerator.workspaceToCode(workspace);
  } finally { workspace.dispose(); }
}

const objectStatement = (type, name, inputs={}) => ({type,fields:{VAR:{name,id:name}},inputs});
const field = name => ({name,id:name});
const ref = name => ({block:{type:'variables_get',fields:{VAR:{name,id:name}}}});
const codeFor = (...blocks) => generate({blocks:{languageVersion:0,blocks}});
const fake = `import sys, types, time
trace=[]
class Pin:
    OUT = 1
    def __init__(self, number, mode=None):
        assert not isinstance(number, Pin), 'existing Pin was wrapped again'
        self.number = number
        self.mode = mode
class PWM:
    def __init__(self,pin,**kw):
        self.pin_object=pin
        self.pin=pin.number
        self.settings={}
        trace.append(('create',self.pin,kw))
        self.settings.update(kw)
    def init(self,**kw):
        self.settings.update(kw)
        trace.append(('init',self.pin,kw))
    def freq(self,value=None):
        if value is None: return self.settings.get('freq')
        self.settings['freq']=value
        trace.append(('freq',self.pin,value))
    def duty_u16(self,value=None):
        if value is None: return self.settings.get('duty_u16')
        self.settings['duty_u16']=value
        trace.append(('duty',self.pin,value))
    def duty_ns(self,value=None):
        if value is None: return self.settings.get('duty_ns')
        self.settings['duty_ns']=value
        trace.append(('ns',self.pin,value))
    def deinit(self): trace.append(('release',self.pin))
sys.modules['machine']=types.SimpleNamespace(Pin=Pin,PWM=PWM)
time.sleep_ms=lambda ms: trace.append(('wait',ms))
`;
function python(code) {
  const result=spawnSync('python3',['-c',fake+code],{encoding:'utf8',timeout:5000});
  assert.equal(result.status,0,result.stderr || result.error?.message);
}

test('PWM and passive buzzer blocks remain in PWM in both languages', () => {
  for (const language of ['en','zh-CN']) {
    applyLanguage(language);
    const {contents}=createToolbox();
    const pwm=contents.find(category=>category.name==='PWM');
    for(const type of ['pwm_create','pwm_init','pwm_frequency','pwm_get_frequency','pwm_duty','pwm_get_duty','pwm_duty_ns','pwm_get_duty_ns','pwm_stop','buzzer_create','buzzer_play','buzzer_stop','buzzer_release','servo_create','servo_angle','servo_target','servo_pulse','servo_release','servo_speed','servo_stop']) {
      assert.ok(pwm.contents.some(block=>block.type===type),type);
      const w=new Blockly.Workspace();
      try {
        const block = w.newBlock(type);
        assert.ok(block.previousConnection && block.nextConnection, type);
        assert.equal(block.outputConnection, null, type);
        assert.ok(block.getField('VAR') instanceof Blockly.FieldVariable, type);
      } finally {w.dispose();}
    }
    assert.ok(!contents.find(c=>c.name==='Matrix:bit').contents.some(c=>c.contents));
    assert.ok(!pwm.contents.some(b=>['buzzer_tone','buzzer_start'].includes(b.type)));
    assert.equal(Blockly.Blocks.buzzer_tone,undefined);
    assert.equal(Blockly.Blocks.buzzer_start,undefined);
  }
  applyLanguage('en');
  const {contents}=createToolbox();
  assert.ok(!contents.some(c=>c.name==='Buzzer'));
  assert.ok(contents.find(c=>c.name==='Micro:bit').contents.some(c=>c.name==='Buzzer'));
});

test('native PWM constructor, init, setters, getters and deinit use original units',()=>{
  const code=codeFor(
    {type:'pwm_create',fields:{VAR:field('signal'),DUTY_MODE:'duty_ns',INVERT:'TRUE'},inputs:{PIN:number(18),FREQ:number(50),DUTY:number(1500000)}},
    {type:'pwm_init',fields:{VAR:field('signal'),DUTY_MODE:'duty_u16'},inputs:{DUTY:number(1000)}},
    {type:'pwm_frequency',fields:{VAR:field('signal')},inputs:{FREQ:number(100)}},
    {type:'pwm_duty',fields:{VAR:field('signal')},inputs:{DUTY:number(32768)}},
    {type:'pwm_get_frequency',fields:{VAR:field('signal'),RESULT:field('frequency')}},
    {type:'pwm_get_duty',fields:{VAR:field('signal'),RESULT:field('ratio')}},
    {type:'pwm_duty_ns',fields:{VAR:field('signal')},inputs:{DUTY:number(1234567)}},
    {type:'pwm_get_duty_ns',fields:{VAR:field('signal'),RESULT:field('width')}},
    {type:'pwm_stop',fields:{VAR:field('signal')}},
  );
  assert.match(code,/signal = _output_pwm\(_pwm_pin\(18\), freq=50, duty_ns=1500000, invert=True\)/);
  assert.match(code,/signal\.init\(duty_u16=1000\)/);
  assert.match(code,/signal\.freq\(100\)/);
  assert.match(code,/frequency = signal\.freq\(\)/);
  assert.match(code,/ratio = signal\.duty_u16\(\)/);
  assert.match(code,/width = signal\.duty_ns\(\)/);
  assert.doesNotMatch(code,/class |_Buzzer|_Servo/);
  python(code+`
assert (frequency,ratio,width)==(100,32768,1234567)
assert trace[-1]==('release',18),trace
`);
  assert.match(codeFor(objectStatement('pwm_create','signal',{PIN:number(5)})),/_output_pwm\(_pwm_pin\(5\)\)/);
  assert.match(codeFor(objectStatement('pwm_create','signal',{PIN:number(5),FREQ:number(440),DUTY:number(0)})),/_output_pwm\(_pwm_pin\(5\), freq=440, duty_u16=0\)/);
  assert.match(codeFor({type:'pwm_init',fields:{VAR:field('signal'),DUTY_MODE:'duty_ns'},inputs:{FREQ:number(50),DUTY:number(1500000)}}),/signal\.init\(freq=50, duty_ns=1500000\)/);
});

test('PWM uses the original Pin object and accepts pin identifiers', () => {
  const outputPin = {type:'gpio_pin_create',fields:{VAR:field('pin5'),MODE:'OUT',PULL:'KEEP'},inputs:{PIN:number(5)}};
  const code = codeFor(
    outputPin,
    objectStatement('pwm_create', 'signal', {PIN:ref('pin5')}),
    objectStatement('pwm_create', 'named', {PIN:{block:{type:'text',fields:{TEXT:'GP18'}}}}),
  );
  assert.match(code, /signal = _output_pwm\(_pwm_pin\(pin5\)\)/);
  python(code+`
assert signal.pin_object is pin5
assert signal.pin_object.mode == Pin.OUT
assert named.pin_object.number == 'GP18'
`);
});

test('buzzer reuses a silent PWM instance, supports named pins and explicit release',()=>{
  const code=codeFor(
    objectStatement('buzzer_create','speaker',{PIN:number(16)}),
    objectStatement('buzzer_create','other',{PIN:{block:{type:'text',fields:{TEXT:'GP18'}}}}),
    objectStatement('buzzer_play','speaker',{FREQ:number(440)}),
    objectStatement('buzzer_play','speaker',{FREQ:number(880)}),
    objectStatement('buzzer_stop','speaker'),
    objectStatement('buzzer_play','speaker',{FREQ:number(660)}),
    objectStatement('buzzer_play','other',{FREQ:number(330)}),
    objectStatement('buzzer_release','speaker'),
    objectStatement('buzzer_release','speaker'),
  );
  assert.match(code,/speaker = _Buzzer\(16\)/);
  assert.match(code,/other = _Buzzer\('GP18'\)/);
  assert.doesNotMatch(code,/_buzzer_channels|sleep_ms|_Servo/);
  python(code+`
assert trace==[('create',16,{'freq':440,'duty_u16':0}),('create','GP18',{'freq':440,'duty_u16':0}),('freq',16,440),('duty',16,32768),('freq',16,880),('duty',16,32768),('duty',16,0),('freq',16,660),('duty',16,32768),('freq','GP18',330),('duty','GP18',32768),('duty',16,0),('release',16)],trace
try: speaker.play(440)
except RuntimeError: pass
else: raise AssertionError('released buzzer reused')
try: other.play(0)
except ValueError: pass
else: raise AssertionError('invalid frequency accepted')
`);
});

test('buzzer example composes timing and stop with standard blocks',()=>{
  const project=parseProject(readFileSync(new URL('../examples/buzzer-tone.pyblocks.json',import.meta.url),'utf8'));
  for (const language of ['en','zh-CN']) {
    applyLanguage(language);
    const code=generate(project.workspace);
    assert.match(code,/buzzer = _Buzzer\(16\)/);
    assert.match(code,/buzzer\.play\(440\)/);
    assert.match(code,/_timing_time\.sleep_ms\(int\(200\)\)/);
    assert.match(code,/buzzer\.stop\(\)/);
    python(code+`
assert trace==[('create',16,{'freq':440,'duty_u16':0}),('freq',16,440),('duty',16,32768),('wait',200),('duty',16,0),('freq',16,880),('duty',16,32768),('wait',200),('duty',16,0),('duty',16,0),('release',16)],trace
`);
  }
  applyLanguage('en');
});

test('Pin and PWM suggest GPIO-based names and retain variable references during pin edits', async () => {
  const workspace = new Blockly.Workspace();
  const flushEvents = () => new Promise(resolve => setTimeout(resolve, 0));
  try {
    const pin = workspace.newBlock('gpio_pin_create');
    const pwm = workspace.newBlock('pwm_create');
    assert.ok(pin.previousConnection && pin.nextConnection);
    assert.equal(pin.getField('VAR').getText(), 'pin0');
    assert.equal(pwm.getField('VAR').getText(), 'pwm0');

    const number = workspace.newBlock('math_number');
    number.setFieldValue(5, 'NUM');
    pin.getInput('PIN').connection.connect(number.outputConnection);
    const pinRef = workspace.newBlock('variables_get');
    pinRef.setFieldValue(pin.getFieldValue('VAR'), 'VAR');
    pwm.getInput('PIN').connection.connect(pinRef.outputConnection);
    await flushEvents();

    assert.equal(pin.getField('VAR').getText(), 'pin5');
    assert.equal(pwm.getField('VAR').getText(), 'pwm5');
    assert.equal(pinRef.getFieldValue('VAR'), pin.getFieldValue('VAR'));
    number.setFieldValue(18, 'NUM');
    await flushEvents();
    await flushEvents();
    const code = pythonGenerator.workspaceToCode(workspace);
    assert.match(code, /^pin18 = _gpio_pin\(18, _gpio_pin\.IN\)$/m);
    assert.match(code, /^pwm18 = _output_pwm\(_pwm_pin\(pin18\)\)$/m);

    pwm.setFieldValue(workspace.getVariableMap().createVariable('motor').getId(), 'VAR');
    number.setFieldValue(19, 'NUM');
    await flushEvents();
    await flushEvents();
    assert.equal(pwm.getField('VAR').getText(), 'motor');
    assert.equal(pinRef.getField('VAR').getText(), 'pin19');
  } finally {
    workspace.dispose();
  }
});
