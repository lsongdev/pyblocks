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


// Exercise actual Blockly-generated encoder creation, consuming conditions and
// public event dispatch together, not only the standalone Python driver.
function encoderEvents(async = false) {
  const b = (type, fields = {}, inputs = {}) => ({
    type, fields, inputs: Object.fromEntries(Object.entries(inputs).map(([k, block]) => [k, {block}])),
  });
  const num = NUM => b('math_number', {NUM});
  const read = direction => b('encoder_'+direction, {}, {
    ENCODER:b('variables_get',{VAR:{id:'enc'}}),
  });
  const event = direction => b('events_when', {}, {
    CONDITION:read(direction),
    DO:b('text_print',{}, {TEXT:b('text',{TEXT:direction})}),
  });
  const create = b('variables_set',{VAR:{id:'enc'}},{
    VALUE:b('encoder_create',{}, {CLK:num(32),DT:num(33)}),
  });
  create.next = {block:async ? b('asyncio_start_events',{}, {MS:num(20)}) : b('events_update')};
  const workspace = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load({
      variables:[{id:'enc',name:'encoder'}],
      blocks:{languageVersion:0,blocks:[create,event('left'),event('right')]},
    },workspace);
    const code = pythonGenerator.workspaceToCode(workspace);
    assert.equal(pythonGenerator.workspaceToCode(workspace),code);
    assert.match(code,/if encoder\.left\(\):/);
    assert.match(code,/if encoder\.right\(\):/);
    assert.doesNotMatch(code,/_event_change|_condition_sample/);
    return code;
  } finally { workspace.dispose(); }
}

test('generated encoder events preserve bursts and consecutive true reads in explicit checks', () => {
  const code = encoderEvents();
  const update = code.match(/def (update_events\w*)\(\):/)[1];
  python(fake + '\nevents = []\nprint = events.append\n' + code + '\n' + 
    'check = ' + update + '\n' + 
    'assert events == []\n' +
    'for _ in range(100): step(32,33)\n' +
    'for _ in range(60): step(32,33,False)\n' +
    'for _ in range(60): check()\n' +
    'assert events.count("left") == 60 and events.count("right") == 60, events\n' +
    'for _ in range(40): check()\n' +
    'assert events.count("right") == 100 and events.count("left") == 60\n' +
    'for _ in range(5): check()\n' +
    'assert len(events) == 160\n' +
    // Simulate another IRQ occurring during execution of a handler.
    'def capture(direction):\n' +
    '    events.append(direction)\n' +
    '    if len(events) == 161: step(32,33)\n' +
    'print = capture\n' +
    'step(32,33)\ncheck()\ncheck()\ncheck()\n' +
    'assert events[-2:] == ["right","right"] and len(events) == 162\n' +
    // Multiple batches force cursor wrap without exceeding capacity.
    'for _ in range(12):\n' +
    '    for i in range(100): step(32,33)\n' +
    '    for i in range(100): check()\n' +
    'assert events.count("right") == 1302 and events.count("left") == 60\n' +
    'check()\nassert len(events) == 1362\n');
});

test('asyncio event checker drains generated encoder events after IRQ bursts between checks', () => {
  const code = encoderEvents(true);
  assert.match(code,/_asyncio\.run\(/);
  python(fake + '\n' + 
    'import asyncio\n' +
    'events = []\nprint = events.append\n' +
    'class Done(Exception): pass\n' +
    'ticks = 0\n' +
    'async def sleep_ms(ms):\n' +
    '    global ticks\n' +
    '    assert ms == 20\n' +
    '    ticks += 1\n' +
    '    if ticks == 1:\n' +
    '        assert events == []\n' +
    '        for _ in range(100): step(32,33)\n' +
    '        for _ in range(60): step(32,33,False)\n' +
    '    if ticks == 21:\n' +
    '        assert events.count("left") == 20 and events.count("right") == 20\n' +
    '        for _ in range(40): step(32,33)\n' +
    '        for _ in range(25): step(32,33,False)\n' +
    '    if ticks == 145: raise Done()\n' +
    '    await asyncio.sleep(0)\n' +
    'original_run = asyncio.run\n' +
    'def run(task):\n' +
    '    try: original_run(task)\n' +
    '    except Done: pass\n' +
    'asyncio.run = run\nasyncio.sleep_ms = sleep_ms\n' +
    code + '\nassert events.count("right") == 140 and events.count("left") == 85, events\n' +
    'assert len(events) == 225\nassert not encoder.left() and not encoder.right()\n');
});
