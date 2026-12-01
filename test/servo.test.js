import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import * as Blockly from 'blockly/core';
import { pythonGenerator } from 'blockly/python';
import { applyLanguage } from '../src/i18n/index.js';
import { createToolbox } from '../src/editor/toolbox.js';
import { parseProject } from '../src/project/storage.js';
import '../src/blocks/index.js';

const number = NUM => ({block:{type:'math_number',fields:{NUM}}});
const servo = (type, name, inputs={}) => ({type,fields:{VAR:{name,id:name}},inputs});
function generate(state) {
  const workspace = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(state,workspace);
    const code = pythonGenerator.workspaceToCode(workspace);
    assert.equal(pythonGenerator.workspaceToCode(workspace),code);
    return code;
  } finally { workspace.dispose(); }
}
const fake = `import sys, types, time
trace=[]
class PWM:
    def __init__(self,pin,freq,duty_u16):
        self.pin=pin
        trace.append(('init',pin,freq,duty_u16))
    def duty_ns(self,value): trace.append((self.pin,value))
    def duty_u16(self,value): trace.append(('duty',self.pin,value))
    def deinit(self): trace.append(('release',self.pin))
def sleep_ms(ms): trace.append(('wait',ms))
sys.modules['machine']=types.SimpleNamespace(Pin=lambda pin:pin,PWM=PWM)
time.sleep_ms=sleep_ms
`;
function python(code) {
  const result=spawnSync('python3',['-c',fake+code],{encoding:'utf8',timeout:5000});
  assert.equal(result.status,0,result.stderr || result.error?.message);
}
test('servo objects preserve configuration and independent instances and release',()=>{
  applyLanguage('en');
  const blocks=[
    servo('servo_create','arm',{PIN:number(18),MIN:number(500),MAX:number(2500),MAX_ANGLE:number(180)}),
    servo('servo_create','wrist',{PIN:number(19),MIN:number(1000),MAX:number(2000),MAX_ANGLE:number(270)}),
    servo('servo_angle','arm',{ANGLE:number(0)}),
    servo('servo_angle','wrist',{ANGLE:number(135)}),
    servo('servo_angle','arm',{ANGLE:number(180)}),
    servo('servo_pulse','arm',{PULSE:number(1500)}),
    {type:'servo_target',fields:{VAR:{name:'arm',id:'arm'},RESULT:{name:'target',id:'target'}}},
    servo('servo_release','arm'),
    servo('servo_release','arm'),
  ];
  const code=generate({blocks:{languageVersion:0,blocks}});
  assert.match(code,/arm = _Servo\(18, 500, 2500, 180, None\)/);
  assert.match(code,/arm\.angle\(180\)/);
  assert.doesNotMatch(code,/_servo_channels|move_to|sleep_ms|_ContinuousServo|_ServoPWM/);
  python(code+`
assert trace[:4]==[('init',18,50,0),('init',19,50,0),(18,500000),(19,1500000)],trace
assert not any(x[0]=='wait' for x in trace),trace
assert trace[-4:]==[(18,2500000),(18,1500000),('duty',18,0),('release',18)],trace
assert target==arm.target_angle()==90 and wrist.target_angle()==135
try: arm.angle(0)
except RuntimeError: pass
else: raise AssertionError('released servo reused')
other=_Servo(20)
assert other.target_angle() is None
other.speed(0)
assert trace[-1]==(20,1500000) and other.target_angle()==90
try: _Servo(21,1000,2000,180,2000)
except ValueError: pass
else: raise AssertionError('invalid neutral accepted')
try: other.pulse(3000)
except ValueError: pass
else: raise AssertionError('unsafe pulse accepted')
`);
});
test('continuous servo uses independent asymmetric endpoints and neutral stop',()=>{
  const blocks=[
    servo('servo_create','wheel',{PIN:number(18),MIN:number(1000),NEUTRAL:number(1450),MAX:number(2000)}),
    servo('servo_speed','wheel',{SPEED:number(-50)}),
    servo('servo_speed','wheel',{SPEED:number(50)}),
    servo('servo_stop','wheel'),
    servo('servo_release','wheel'),
  ];
  const code=generate({blocks:{languageVersion:0,blocks}});
  assert.match(code,/wheel = _Servo\(18, 1000, 2000, 180, 1450\)/);
  python(code+`
assert trace==[('init',18,50,0),(18,1225000),(18,1725000),(18,1450000),('duty',18,0),('release',18)],trace
`);
});
test('servo examples generate in both languages and initialize outside loops',()=>{
  for(const language of ['en','zh-CN']) {
    applyLanguage(language);
    const pwm=createToolbox().contents.find(category=>category.name==='PWM');
    for(const type of ['servo_create','servo_angle','servo_target','servo_pulse','servo_release','servo_speed','servo_stop']) {
      assert.ok(pwm.contents.some(block=>block.type===type),type);
      const workspace=new Blockly.Workspace();
      try { assert.ok(workspace.newBlock(type)); } finally { workspace.dispose(); }
    }
    for(const [file,expected] of [['servo-sweep',/servo\.angle\(180\)/],['servo-slow-sweep',/servo\.angle\(angle\)/],['continuous-servo',/motor\.stop\(\)/]]) {
      const project=parseProject(readFileSync(new URL('../examples/'+file+'.pyblocks.json',import.meta.url),'utf8'));
      const code=generate(project.workspace);
      assert.match(code,expected);
      const result=spawnSync('python3',['-c','compile('+JSON.stringify(code)+', "<servo>", "exec")'],{encoding:'utf8'});
      assert.equal(result.status,0,result.stderr);
      if(file!=='continuous-servo') assert.match(code,/^servo = _Servo\(18, 500, 2500, 180, None\)[\s\S]*^while True:/m);
      else python(code);
      if(file==='servo-slow-sweep') {
        assert.match(code,/for angle in range/);
        assert.match(code,/_timing_time\.sleep_ms\(int\(20\)\)/);
        assert.doesNotMatch(code,/move_to|_servo_sleep/);
        python(`
class Done(Exception): pass
def finish(ms):
    trace.append(('wait',ms))
    if trace.count(('wait',20))==360: raise Done()
time.sleep_ms=finish
try:
`+code.split('\n').map(line=>'    '+line).join('\n')+`
except Done: pass
assert trace[0]==('init',18,50,0),trace
pulses=[x[1] for x in trace if x[0]==18]
assert len(pulses)==360 and pulses[0]==500000 and pulses[180]==2500000 and pulses[-1]==511111,pulses
assert trace.count(('wait',20))==360
`);
      }
    }
  }
  applyLanguage('en');
});
