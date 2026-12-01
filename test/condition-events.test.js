import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import * as Blockly from 'blockly/core';
import { pythonGenerator } from 'blockly/python';
import { conditionEventRuntime } from '../src/python/condition-events.js';
import { applyLanguage } from '../src/i18n/index.js';
import { createToolbox } from '../src/editor/toolbox.js';
import '../src/blocks/index.js';
const b = (type, fields = {}, inputs = {}) => ({ type, fields, inputs: Object.fromEntries(Object.entries(inputs).map(([key, block]) => [key, { block }])) });
const num = NUM => b('math_number', { NUM });
const text = TEXT => b('text', { TEXT });
const print = TEXT => b('text_print', {}, { TEXT });
const when = (CONDITION, DO) => b('events_when', {}, { CONDITION, DO });
function chain(...blocks) { blocks.slice(0, -1).forEach((block, i) => { block.next = { block: blocks[i + 1] }; }); return blocks[0]; }
function generate(blocks, variables = []) {
  const workspace = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load({variables,blocks:{languageVersion:0,blocks}},workspace);
    const code = pythonGenerator.workspaceToCode(workspace);
    assert.equal(pythonGenerator.workspaceToCode(workspace),code);
    return code;
  } finally { workspace.dispose(); }
}
function python(code) {
  const result = spawnSync('python3', ['-c', code], {encoding:'utf8',timeout:5000});
  assert.equal(result.status,0,result.stderr || result.error?.message);
  return result.stdout;
}
applyLanguage('en');

test('condition edges debounce both transitions, suppress startup hold and handle tick wrap', () => {
  python(`import types
now = 0
state = False
_condition_time = types.SimpleNamespace(ticks_ms=lambda: now % 256, ticks_diff=lambda a,b: (a-b+128)%256-128)
${conditionEventRuntime}
def make_poll(read, delay):
    memory = []
    _condition_sample(memory, read(), delay)
    return lambda: _condition_sample(memory, read(), delay)
read = lambda: state
poll = make_poll(read, 25)
def sample(t, value, expected):
    global now, state
    now, state = t, value
    assert poll() == expected, (t, value, expected)
sample(1, True, False)
sample(5, False, False)
sample(8, True, False)
sample(32, True, False)
sample(33, True, True)
sample(80, True, False)
sample(81, False, False)
sample(85, True, False)
sample(90, False, False)
sample(115, False, False)
sample(120, True, False)
sample(145, True, True)
# Initial true is ignored until stable release and a new press.
held = make_poll(read, 0)
assert held() is False
state = False
assert held() is False
state = True
assert held() is True
assert held() is False
# Timers use ticks_diff across counter wrap.
state, now = False, 240
wrapped = make_poll(read, 25)
sample = None
state, now = True, 250
assert wrapped() is False
now = 276
assert wrapped() is True
# Same predicate, independent stability intervals.
state, now = False, 300
fast, slow = make_poll(read, 0), make_poll(read, 25)
state, now = True, 301
assert fast() is True and slow() is False
now = 326
assert fast() is False and slow() is True
`);
});


test('event definitions and explicit updates use plain if checks, including consecutive true readings', () => {
  const left = when(b('microbit_button_was_pressed',{BUTTON:'a'}),print(text('A')));
  const right = when(b('microbit_button_was_pressed',{BUTTON:'b'}),print(text('B')));
  const code = generate([b('events_update'),left,right,b('events_update')]);
  assert.doesNotMatch(code,/asyncio|utime|while True|run_every|_condition_sample/);
  const output = python([
    'import sys, types',
    'class Button:',
    '    def was_pressed(self): return True',
    "sys.modules['microbit'] = types.SimpleNamespace(button_a=Button(),button_b=Button())",
    code,
  ].join('\n'));
  assert.equal(output.trim(),['A','B','A','B'].join('\n'));
});

test('event definition does not run until explicitly checked', () => {
  const code = generate([when(b('logic_boolean',{BOOL:'TRUE'}),print(text('event')))]);
  assert.equal(python(code),'');
  assert.equal(python(generate([b('events_update')])),'');
  assert.throws(()=>generate([b('events_when')]),/condition/);
  assert.throws(()=>generate([when(b('logic_boolean'),b('python_await',{}, {VALUE:b('asyncio_sleep')}))]),/async/);
});

test('event handlers mutate globals and later checks see changes', () => {
  const variables = [{id:'count',name:'count'}];
  const set = b('variables_set',{VAR:{id:'count'}},{VALUE:num(7)});
  const get = b('variables_get',{VAR:{id:'count'}});
  const code = generate([when(b('logic_boolean',{BOOL:'TRUE'}),set),
    when(b('logic_compare',{OP:'EQ'},{A:get,B:num(7)}),print(text('seen'))), b('events_update')],variables);
  assert.match(code,/global count/);
  assert.equal(python(code).trim(),'seen');
});

test('explicit change readers are independent and do not require a clock', () => {
  const v = [{id:'flag',name:'flag'}];
  const change = mode => b('events_change',{MODE:mode},{VALUE:b('variables_get',{VAR:{id:'flag'}})});
  const code = generate([when(change('rise'),print(text('rise'))),
    when(change('fall'),print(text('fall'))),when(change('change'),print(text('change')))],v);
  assert.doesNotMatch(code,/utime/);
  const name = code.match(/def (update_events\w*)\(\):/)[1];
  assert.equal(python(code + '\nfor flag in [False, True, True, False, False, True]:\n    '+name+'()\n').trim(),
    ['rise','change','fall','change','rise','change'].join('\n'));
});

test('microbit native run_every registers explicitly and consumes consecutive button events', () => {
  const code = generate([b('microbit_run_every',{}, {MS:num(20),DO:b('events_update')}),
    when(b('microbit_button_was_pressed',{BUTTON:'a'}),print(text('A')))]);
  assert.match(code,/_microbit.run_every\(_microbit_periodic, ms=int\(20\)\)/);
  assert.doesNotMatch(code,/asyncio|utime|while True/);
  const output = python([
    'import sys, types',
    'callbacks=[]',
    'class Button:',
    '    def was_pressed(self): return True',
    'def run_every(callback, ms):',
    '    assert ms == 20',
    '    callbacks.append(callback)',
    "sys.modules['microbit'] = types.SimpleNamespace(button_a=Button(),run_every=run_every)",
    code,
    'assert len(callbacks) == 1',
    'callbacks[0]()',
    'callbacks[0]()',
  ].join('\n'));
  assert.equal(output.trim(),'A\nA');
});

test('toolbox and current examples generate in both languages', () => {
  for (const language of ['en','zh-CN']) {
    applyLanguage(language);
    const toolbox = JSON.stringify(createToolbox());
    for (const type of ['events_when','events_update','events_change','microbit_run_every','spike_until','asyncio_run_every','asyncio_start_events','microbit_start_events','spike_start_events']) assert.ok(toolbox.includes(type));
    assert.ok(!toolbox.includes('events_when_async'));
    assert.ok(!toolbox.includes('spike_on_condition'));
    assert.ok(!Blockly.Blocks.spike_on_condition);
    for (const file of ['microbit-condition-events','matrixbit-condition-events','m5-condition-events','m5-sync-sensors','spike-buttons','spike-force-event']) {
      const project = JSON.parse(readFileSync(new URL('../examples/'+file+'.pyblocks.json', import.meta.url)));
      const code = generate(project.workspace.blocks.blocks, project.workspace.variables);
      python('compile('+JSON.stringify(code)+', "<example>", "exec")');
    }
  }
  applyLanguage('en');
});

test('microbit start-events registers the common update function', () => {
  const code = generate([b('microbit_start_events', {}, {MS:num(20)}),
    when(b('logic_boolean',{BOOL:'TRUE'}),print(text('event')))]);
  assert.match(code, /_microbit\.run_every\(update_events\w*, ms=int\(20\)\)/);
  assert.equal(python([
    'import sys, types',
    "sys.modules['microbit'] = types.SimpleNamespace(run_every=lambda callback, ms: (callback(), callback()))",
    code,
  ].join('\n')).trim(), 'event\nevent');
});
test('asyncio and SPIKE shortcuts use a single explicit scheduler and common event checks', () => {
  for (const [start, run, module] of [['asyncio_start_events','asyncio_run','_asyncio'],['spike_start_events','spike_run','_spike_runloop']]) {
    const block = () => b(start, {}, {MS:num(20)});
    const event = () => when(b('logic_boolean',{BOOL:'TRUE'}),print(text('event')));
    const standalone = generate([block(),event()]);
    const nested = generate([b(run,{}, {DO:block()}),event()]);
    for (const code of [standalone,nested]) {
      assert.equal(code.match(new RegExp(module+'\\.run\\(', 'g'))?.length,1);
      assert.match(code,/update_events\w*\(\)\n\s+await /);
      python('compile('+JSON.stringify(code)+', "<events>", "exec")');
    }
    const output = python([
      'import sys, types, asyncio',
      'class Done(Exception): pass',
      'calls=0',
      'async def sleep_ms(ms):',
      '    global calls',
      '    assert ms == 20',
      '    calls += 1',
      '    if calls == 2: raise Done()',
      '    await asyncio.sleep(0)',
      'original_run = asyncio.run',
      'def run(*tasks):',
      '    async def main(): await asyncio.gather(*tasks)',
      '    try: original_run(main())',
      '    except Done: pass',
      'asyncio.sleep_ms = sleep_ms',
      'asyncio.run = run',
      "sys.modules['runloop'] = types.SimpleNamespace(run=run, sleep_ms=sleep_ms)",
      standalone,
    ].join('\n'));
    assert.equal(output.trim(),'event\nevent');
  }
});
test('generic asyncio periodic action is independent of events', () => {
  const action = () => b('asyncio_run_every', {}, {MS:num(25),DO:print(text('tick'))});
  const top = generate([action()]);
  const nested = generate([b('asyncio_run',{}, {DO:action()})]);
  assert.match(top,/_asyncio\.run\(_async_periodic\w*\(max\(1, int\(25\)\)\)\)/);
  assert.match(nested,/_asyncio\.create_task\(/);
  assert.match(top,/await _async_periodic_body\w*\(\)\n\s+await _asyncio\.sleep_ms\(interval\)/);
  assert.doesNotMatch(top,/update_events/);
  for (const code of [top,nested]) python('compile('+JSON.stringify(code)+', "<periodic>", "exec")');
});

const yes = () => b('logic_boolean',{BOOL:'TRUE'});
const wait = VALUE => b('python_await',{}, {VALUE});
const asyncWhen = (CONDITION,DO) => b('events_when',{ASYNC:true},{CONDITION,DO});
const dispatcher = code => code.match(/def (update_events\w*)\(\):/)[1];

test('recursive event checks skip the whole nested pass and recover after handler errors',()=>{
  const code=generate([when(yes(),chain(print(text('first')),b('events_update'))),when(yes(),print(text('second')))]);
  const name=dispatcher(code);
  assert.equal(python(code+'\n'+name+'()\n'+name+'()\n').trim(),'first\nsecond\nfirst\nsecond');
  python(code+`
events = []
def print(value):
    events.append(value)
    if len(events) == 1: raise ValueError('handler failure')
try:
    ${name}()
except ValueError:
    pass
else:
    raise AssertionError('error swallowed')
${name}()
assert events == ['first','first','second'], events
`);
});

test('dedicated event scheduling shortcuts reject duplicates across runtimes and at runtime',()=>{
  const types=['asyncio_start_events','microbit_start_events','spike_start_events'];
  for(const a of types) for(const c of types)
    assert.throws(()=>generate([b(a,{}, {MS:num(20)}),b(c,{}, {MS:num(20)})]),/only one start-event-checks/);
  const start=b('microbit_start_events',{}, {MS:num(20)});
  const code=generate([b('controls_repeat_ext',{}, {TIMES:num(2),DO:start}),when(yes(),print(text('event')))]);
  python(`import sys, types
registrations=[]
sys.modules['microbit']=types.SimpleNamespace(run_every=lambda callback, ms: registrations.append(callback))
`+'\ntry:\n'+code.split('\n').map(line=>'    '+line).join('\n')+`
except RuntimeError as error:
    assert 'already started' in str(error)
else:
    raise AssertionError('duplicate start accepted')
assert len(registrations)==1
`);
  // A disabled start block must not consume the single schedule slot.
  assert.doesNotThrow(()=>generate([{...b('microbit_start_events'),enabled:false},b('asyncio_start_events')]));
});

test('async event selection is explicit, synchronous checkers reject async handlers',()=>{
  const event=()=>asyncWhen(yes(),wait(b('spike_sleep',{}, {DURATION:num(10)})));
  assert.throws(()=>generate([b('events_update'),event()]),/Asynchronous events require/);
  assert.throws(()=>generate([b('microbit_start_events'),event()]),/Asynchronous events require/);
  assert.throws(()=>generate([when(yes(),wait(b('spike_sleep')))]),/asynchronous/);
  const sync=generate([b('asyncio_run',{}, {DO:wait(b('events_update_async'))}),when(yes(),print(text('sync')))]);
  assert.match(sync,/async def update_events_async\w*\(\):/);
  assert.equal(python(sync).trim(),'sync');
  const disabled={...event(),enabled:false};
  assert.doesNotThrow(()=>generate([disabled,b('events_update')]));
});

test('SPIKE event shortcuts run handlers independently without overlapping a motor action',()=>{
  const event=()=>asyncWhen(yes(),chain(wait(b('spike_motor_degrees',{PORT:'A',STOP:'BRAKE'},{DEGREES:num(90),SPEED:num(200)})),print(text('finished'))));
  const start=()=>b('spike_start_events',{}, {MS:num(20)});
  const later=()=>when(yes(),print(text('later')));
  for(const nested of [false,true]){
    const code=generate([nested?b('spike_run',{}, {DO:start()}):start(),event(),later()]);
    assert.equal(code.match(/_spike_runloop\.run\(/g).length,1);
    assert.match(code,/async def update_events\w*\(\):/);
    assert.match(code,/await _spike_motor\.run_for_degrees\(/);
    assert.match(code,/_spike_event_tasks\w*\(20\)/);
    python(`import sys, types, asyncio
events=[]
print=events.append
class Done(Exception): pass
release = None
async def motor(*args, **kwargs):
    events.append('motor started')
    await release.wait()
    events.append('motor completed')
async def sleep_ms(ms):
    assert ms == 20
    await asyncio.sleep(0)
    if 'motor completed' in events: raise Done()
def run(*tasks):
    async def driver():
        for _ in range(5): await asyncio.sleep(0)
        assert events.count('motor started') == 1, events
        assert 'later' in events and 'finished' not in events, events
        release.set()
    async def main():
        global release
        release = asyncio.Event()
        await asyncio.gather(*tasks, driver())
    try: asyncio.run(main())
    except Done: pass
sys.modules['motor']=types.SimpleNamespace(BRAKE=1,run_for_degrees=motor)
sys.modules['hub']=types.SimpleNamespace(port=types.SimpleNamespace(A=0))
sys.modules['runloop']=types.SimpleNamespace(run=run,sleep_ms=sleep_ms)
`+code+`
assert events.count('motor started') == 1 and events.count('finished') == 1, events
assert events.index('later') < events.index('motor completed') < events.index('finished'), events
`);
  }
});

test('async checks ignore overlapping or recursive calls and release guard after cancellation',()=>{
  const event=asyncWhen(yes(),chain(wait(b('events_update_async')),wait(b('asyncio_sleep',{UNIT:'MS'},{DURATION:num(10)})),print(text('first'))));
  const code=generate([event,when(yes(),print(text('later')))]);
  const name=dispatcher(code);
  python(`import asyncio
events=[]
print=events.append
entered=None
release=None
async def sleep_ms(ms):
    entered.set()
    await release.wait()
asyncio.sleep_ms=sleep_ms
`+code+`
async def main():
    global entered, release
    entered,release=asyncio.Event(),asyncio.Event()
    task=asyncio.create_task(${name}())
    await entered.wait()
    await ${name}()
    assert events == [], events
    task.cancel()
    try: await task
    except asyncio.CancelledError: pass
    release.set()
    await ${name}()
    assert events == ['first','later'], events
asyncio.run(main())
`);
});
