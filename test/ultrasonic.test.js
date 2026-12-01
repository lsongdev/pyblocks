import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import * as Blockly from 'blockly/core';
import { pythonGenerator } from 'blockly/python';
import { applyLanguage } from '../src/i18n/index.js';
import { parseProject } from '../src/project/storage.js';
import { createToolbox } from '../src/editor/toolbox.js';
import '../src/blocks/index.js';

function generate(state) {
  const workspace = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(state, workspace);
    const code = pythonGenerator.workspaceToCode(workspace);
    assert.equal(pythonGenerator.workspaceToCode(workspace), code);
    return code;
  } finally { workspace.dispose(); }
}
function python(code) {
  const result = spawnSync('python3', ['-c', code], { encoding: 'utf8', timeout: 5000 });
  assert.equal(result.status, 0, result.stderr || result.error?.message);
}
const number = NUM => ({ block: { type: 'math_number', fields: { NUM } } });
const fake = `import sys, types, time
trace=[]
pulses=iter([5800,-2,-1,1160])
class Pin:
    IN, OUT = 0, 1
    def __init__(self, number, mode, value=None):
        self.number, self.mode = number, mode
        trace.append(('init',number,mode,value))
    def value(self, value):
        assert self.mode==self.OUT
        trace.append(('value',self.number,value))
def pulse(pin, level, timeout):
    assert pin.mode==Pin.IN
    trace.append(('pulse',pin.number,level,timeout))
    return next(pulses)
def sleep_us(us): trace.append(('us',us))
sys.modules['machine']=types.SimpleNamespace(Pin=Pin,time_pulse_us=pulse)
time.sleep_us=sleep_us
`;
test('native pulse and microsecond sleep emit direct MicroPython APIs', () => {
  for (const language of ['en','zh-CN']) {
    applyLanguage(language);
    const code=generate({blocks:{languageVersion:0,blocks:[
      {type:'timing_wait_us',inputs:{US:number(10)},next:{block:{type:'text_print',inputs:{TEXT:{block:{type:'gpio_time_pulse_us',fields:{LEVEL:'0'},inputs:{PIN:number(26),TIMEOUT:number(2000)}}}}}}},
    ]}});
    assert.match(code,/_timing_time\.sleep_us\(int\(10\)\)/);
    assert.match(code,/_gpio_time_pulse_us\(_gpio_pin\(26, _gpio_pin.IN\), 0, int\(2000\)\)/);
    python(fake+`pulses=iter([-2])
out=[]
print=out.append
`+code+`assert out==[-2]
assert trace==[('us',10),('init',26,0,None),('pulse',26,0,2000)],trace
`);
  }
});
test('importable ultrasonic example initializes once, triggers and preserves timeout values', () => {
  const project=parseProject(readFileSync(new URL('../examples/ultrasonic-distance.pyblocks.json',import.meta.url),'utf8'));
  for (const language of ['en','zh-CN']) {
    applyLanguage(language);
    const toolbox=JSON.stringify(createToolbox());
    for(const type of ['ultrasonic_init','ultrasonic_distance','gpio_time_pulse_us','timing_wait_us']) assert.ok(toolbox.includes(type));
    const code=generate(project.workspace);
    assert.match(code,/sensor = _Ultrasonic\(25, 26\)/);
    assert.match(code,/print\(sensor.distance_cm\(\)\)/);
    assert.doesNotMatch(code,/\b(?:numbers|asyncio)\b/);
    python(fake+`out=[]
print=out.append
class Done(Exception): pass
def sleep_ms(ms):
    trace.append(('ms',ms))
    assert ms==100
    if len(out)==4: raise Done()
time.sleep_ms=sleep_ms
try:
`+code.split('\n').map(line=>'    '+line).join('\n')+`
except Done:
    pass
assert out==[100.0,None,None,20.0],out
assert trace[:2]==[('init',25,1,0),('init',26,0,None)],trace
cycle=[('value',25,0),('us',2),('value',25,1),('us',10),('value',25,0),('pulse',26,1,30000),('ms',100)]
assert trace[2:]==cycle*4,trace
try:
    _Ultrasonic(1,1)
except ValueError:
    pass
else:
    raise AssertionError('duplicate pins accepted')
`);
  }
  applyLanguage('en');
});
