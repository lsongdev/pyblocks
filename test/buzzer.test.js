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

test('generic buzzer and servo live in PWM while Microbit music stays board-specific', () => {
  const {contents} = createToolbox();
  assert.ok(!contents.some(category => category.name === 'Buzzer'));
  const pwm = contents.find(category => category.name === 'PWM');
  for (const type of ['buzzer_tone','buzzer_start','buzzer_stop','servo_angle','servo_pulse','servo_stop']) {
    assert.ok(pwm.contents.some(block => block.type === type), type);
  }
  assert.ok(!contents.find(category=>category.name==='Matrix:bit').contents.some(category=>category.name==='Buzzer'));
  assert.ok(contents.find(category=>category.name==='Micro:bit').contents.some(category=>category.name==='Buzzer'));
});

test('buzzer calls retain independent pins and support named board pins', () => {
  const code = generate({blocks:{languageVersion:0,blocks:[{
    type:'buzzer_start', inputs:{PIN:number(16), FREQ:number(440)}, next:{block:{
      type:'buzzer_start', inputs:{PIN:{block:{type:'text',fields:{TEXT:'GP18'}}}, FREQ:number(660)}, next:{block:{
        type:'buzzer_stop', inputs:{PIN:number(16)},
      }},
    }},
  }]}});
  assert.match(code, /_buzzer_start\(16, 440\)\n_buzzer_start\('GP18', 660\)\n_buzzer_stop\(16\)/);
  assert.match(code, /_buzzer_channels\.pop\(pin, None\)/);
  assert.ok(!code.includes('_matrixbit'));
});

test('generic buzzer toolbox blocks generate in both languages', () => {
  for (const language of ['en','zh-CN']) {
    applyLanguage(language);
    const buzzer = createToolbox().contents.find(category=>category.contents?.some(block=>block.type==='buzzer_tone'));
    for (const {kind,...block} of buzzer.contents.filter(block => block.type?.startsWith('buzzer_') || block.type?.startsWith('servo_'))) {
      assert.doesNotThrow(()=>generate({blocks:{languageVersion:0,blocks:[block]}}));
    }
  }
  applyLanguage('en');
});

test('servo defaults to configurable 500–2500 us endpoints and maps angles at 50 Hz', () => {
  const pwm = createToolbox().contents.find(category => category.name === 'PWM');
  const angle = pwm.contents.find(block => block.type === 'servo_angle');
  assert.equal(angle.inputs.MIN.shadow.fields.NUM, 500);
  assert.equal(angle.inputs.MAX.shadow.fields.NUM, 2500);
  const blocks = [0,90,180].map(a => ({type:'servo_angle',inputs:{PIN:number(18),ANGLE:number(a)}}));
  blocks.push({type:'servo_angle',inputs:{PIN:number(18),ANGLE:number(180),MIN:number(1000),MAX:number(2000)}});
  blocks.push({type:'servo_pulse',inputs:{PIN:number(18),PULSE:number(1500)}});
  blocks.push({type:'servo_stop',inputs:{PIN:number(18)}});
  const code = generate({blocks:{languageVersion:0,blocks}});
  assert.match(code, /_servo_angle\(18, 90, 500, 2500\)/);
  const result = spawnSync('python3', ['-c', `import sys, types
trace=[]
class PWM:
    def __init__(self, pin, freq, duty_u16):
        trace.append(('init',pin,freq,duty_u16))
    def duty_ns(self,value): trace.append(value)
    def duty_u16(self,value): trace.append(('duty',value))
    def deinit(self): trace.append('stop')
sys.modules['machine']=types.SimpleNamespace(Pin=lambda pin:pin, PWM=PWM)
`+code+`
assert trace==[('init',18,50,0),500000,1500000,2500000,2000000,1500000,('duty',0),'stop'],trace
`], {encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
});

test('servo sweep example alternates 0 and 180 degrees with a delay at each endpoint', () => {
  const project = parseProject(readFileSync(new URL('../examples/servo-sweep.blockly.json', import.meta.url), 'utf8'));
  for (const language of ['en','zh-CN']) {
    applyLanguage(language);
    const code = generate(project.workspace);
    assert.match(code, /_servo_angle\(18, 0, 500, 2500\)/);
    assert.match(code, /_servo_angle\(18, 180, 500, 2500\)/);
    const result = spawnSync('python3', ['-c', `import sys, types, time
trace=[]
class Done(Exception): pass
class PWM:
    def __init__(self,pin,freq,duty_u16):
        trace.append(('init',pin,freq,duty_u16))
    def duty_ns(self,value): trace.append(value)
def sleep_ms(ms):
    trace.append(('wait',ms))
    if trace.count(('wait',1000)) == 4: raise Done()
sys.modules['machine']=types.SimpleNamespace(Pin=lambda pin:pin,PWM=PWM)
time.sleep_ms=sleep_ms
try:
`+code.split('\n').map(line=>'    '+line).join('\n')+`
except Done:
    pass
assert trace==[('init',18,50,0),500000,('wait',1000),2500000,('wait',1000),500000,('wait',1000),2500000,('wait',1000)],trace
`], {encoding:'utf8',timeout:5000});
    assert.equal(result.status,0,result.stderr);
  }
  applyLanguage('en');
});
