import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as Blockly from 'blockly/core';
import { pythonGenerator } from 'blockly/python';
import { applyLanguage } from '../src/i18n/index.js';
import { createToolbox } from '../src/editor/toolbox.js';
import { rotaryEncoderRuntime } from '../src/python/rotary-encoder.js';
import '../src/blocks/index.js';

const fake = `import sys, types
class Pin:
    IN, PULL_UP, IRQ_RISING, IRQ_FALLING = 0, 1, 1, 2
    pins = {}
    def __init__(self, number, mode, pull):
        self.number, self.level, self.handler = number, 1, None
        Pin.pins[number] = self
        assert mode == self.IN and pull == self.PULL_UP
    def value(self):
        return self.level
    def irq(self, handler, trigger=None):
        assert handler is None or trigger == 3
        self.handler = handler
    def set(self, level):
        if self.level != level:
            self.level = level
            if self.handler:
                self.handler(self)
sys.modules['machine'] = types.SimpleNamespace(Pin=Pin)
_encoder_pin = Pin
def step(clk, dt, right=True):
    a, b = Pin.pins[clk], Pin.pins[dt]
    for pin, level in ([(a,0),(b,0),(a,1),(b,1)] if right else [(b,0),(a,0),(b,1),(a,1)]):
        pin.set(level)
`;
function python(code) {
  const result=spawnSync('python3',['-c',code],{encoding:'utf8',timeout:5000});
  assert.equal(result.status,0,result.stderr || result.error?.message);
}
test('full-cycle decoder consumes repeated steps without edge suppression',()=>{
  python(fake+rotaryEncoderRuntime+`
a = _RotaryEncoder(32,33)
b = _RotaryEncoder(25,26)
assert not a.left() and not a.right()
# Bounce does not produce a cycle.
for _ in range(10):
    Pin.pins[32].set(0)
    Pin.pins[32].set(1)
assert not a.right() and not a.left()
step(32,33)
step(32,33)
step(32,33,False)
assert a.right() and a.right() and not a.right()
assert a.left() and not a.left()
assert not b.left() and not b.right()
# A skipped two-bit transition resets partial progress.
Pin.pins[32].level = 0
Pin.pins[33].level = 0
a._edge(None)
Pin.pins[32].level = 1
Pin.pins[33].level = 1
a._edge(None)
assert not a.left() and not a.right()
step(32,33,False)
assert a.left() and not a.left()
step(25,26)
assert b.right() and not a.right()
# Bounded queue and wraparound; no false full/empty state.
for _ in range(1025):
    step(32,33)
assert sum(a.right() for _ in range(1025)) == 1023
step(32,33)
assert a.right() and not a.right()
try:
    _RotaryEncoder(1,1)
except ValueError:
    pass
else:
    raise AssertionError('duplicate pins accepted')
`);
});

test('three encoder blocks generate standalone GPIO code, without a scheduler',()=>{
  for(const language of ['en','zh-CN']){
    applyLanguage(language);
    const toolbox=JSON.stringify(createToolbox());
    for(const type of ['encoder_create','encoder_left','encoder_right']) assert.ok(toolbox.includes(type));
    const workspace=new Blockly.Workspace();
    try{
      const variable=workspace.getVariableMap().createVariable('encoder','','enc');
      const create=workspace.newBlock('encoder_create');
      for(const [name,value] of [['CLK',32],['DT',33]]){
        const pin=workspace.newBlock('math_number');
        pin.setFieldValue(value,'NUM');
        create.getInput(name).connection.connect(pin.outputConnection);
      }
      const assign=workspace.newBlock('variables_set');
      assign.setFieldValue(variable.getId(),'VAR');
      assign.getInput('VALUE').connection.connect(create.outputConnection);
      let last=assign;
      for(const type of ['encoder_left','encoder_right']){
        const read=workspace.newBlock(type);
        const get=workspace.newBlock('variables_get');
        get.setFieldValue(variable.getId(),'VAR');
        read.getInput('ENCODER').connection.connect(get.outputConnection);
        const condition=workspace.newBlock('controls_if');
        condition.getInput('IF0').connection.connect(read.outputConnection);
        last.nextConnection.connect(condition.previousConnection);
        last=condition;
      }
      const code=pythonGenerator.workspaceToCode(workspace);
      assert.match(code,/encoder = _RotaryEncoder\(32, 33\)/);
      assert.match(code,/if encoder\.left\(\):/);
      assert.match(code,/if encoder\.right\(\):/);
      assert.equal(code.match(/class _RotaryEncoder:/g).length,1);
      assert.doesNotMatch(code,/asyncio|_condition_sample|runloop/);
      python(fake+code);
    } finally {workspace.dispose();}
  }
  applyLanguage('en');
});
