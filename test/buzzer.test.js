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

const buzzer = (type, name, inputs={}) => ({type,fields:{VAR:{name,id:name}},inputs});
const ref = name => ({block:{type:'variables_get',fields:{VAR:{name,id:name}}}});
const assign = (name, block) => ({type:'variables_set',fields:{VAR:{name,id:name}},inputs:{VALUE:{block}}});
const codeFor = (...blocks) => generate({blocks:{languageVersion:0,blocks}});
const fake = `import sys, types, time
trace=[]
class PWM:
    def __init__(self,pin,**kw):
        self.pin=pin
        self.settings={}
        trace.append(('create',pin,kw))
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
sys.modules['machine']=types.SimpleNamespace(Pin=lambda pin:pin,PWM=PWM)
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
      try {assert.ok(w.newBlock(type));} finally {w.dispose();}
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
    assign('signal',{type:'pwm_create',fields:{DUTY_MODE:'duty_ns',INVERT:'TRUE'},inputs:{PIN:number(18),FREQ:number(50),DUTY:number(1500000)}}),
    {type:'pwm_init',fields:{DUTY_MODE:'duty_u16'},inputs:{PWM:ref('signal'),DUTY:number(1000)}},
    {type:'pwm_frequency',inputs:{PWM:ref('signal'),FREQ:number(100)}},
    {type:'pwm_duty',inputs:{PWM:ref('signal'),DUTY:number(32768)}},
    assign('frequency',{type:'pwm_get_frequency',inputs:{PWM:ref('signal')}}),
    assign('ratio',{type:'pwm_get_duty',inputs:{PWM:ref('signal')}}),
    {type:'pwm_duty_ns',inputs:{PWM:ref('signal'),DUTY:number(1234567)}},
    assign('width',{type:'pwm_get_duty_ns',inputs:{PWM:ref('signal')}}),
    {type:'pwm_stop',inputs:{PWM:ref('signal')}},
  );
  assert.match(code,/signal = _output_pwm\(_output_pin\(18\), freq=50, duty_ns=1500000, invert=True\)/);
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
  assert.match(codeFor(assign('signal',{type:'pwm_create',inputs:{PIN:number(5)}})),/_output_pwm\(_output_pin\(5\)\)/);
  assert.match(codeFor(assign('signal',{type:'pwm_create',inputs:{PIN:number(5),FREQ:number(440),DUTY:number(0)}})),/_output_pwm\(_output_pin\(5\), freq=440, duty_u16=0\)/);
  assert.match(codeFor({type:'pwm_init',fields:{DUTY_MODE:'duty_ns'},inputs:{PWM:ref('signal'),FREQ:number(50),DUTY:number(1500000)}}),/signal\.init\(freq=50, duty_ns=1500000\)/);
});

test('buzzer reuses a silent PWM instance, supports named pins and explicit release',()=>{
  const code=codeFor(
    buzzer('buzzer_create','speaker',{PIN:number(16)}),
    buzzer('buzzer_create','other',{PIN:{block:{type:'text',fields:{TEXT:'GP18'}}}}),
    buzzer('buzzer_play','speaker',{FREQ:number(440)}),
    buzzer('buzzer_play','speaker',{FREQ:number(880)}),
    buzzer('buzzer_stop','speaker'),
    buzzer('buzzer_play','speaker',{FREQ:number(660)}),
    buzzer('buzzer_play','other',{FREQ:number(330)}),
    buzzer('buzzer_release','speaker'),
    buzzer('buzzer_release','speaker'),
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
