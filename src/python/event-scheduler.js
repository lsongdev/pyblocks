import { Names } from 'blockly/core';
import { PythonBlockError } from './errors.js';
import { t } from '../i18n/index.js';

// Generation-time collection only. The generated dispatcher owns no scheduler.
const states = new WeakMap();
const allocate = (g, name, type = Names.NameType.PROCEDURE) => g.nameDB_.getDistinctName(name, type);
function state(g, block) {
  if (!states.has(g.definitions_)) states.set(g.definitions_, {
    name: allocate(g, 'update_events'),
    busy: allocate(g, '_events_checking', Names.NameType.VARIABLE),
    asynchronous: block.workspace.getTopBlocks(false).some(b =>
      b.type === 'events_when' && b.isEnabled() && b.getFieldValue('ASYNC') === 'TRUE'),
    entries: [],
  });
  return states.get(g.definitions_);
}
function emit(g, s) {
  const indent = g.INDENT;
  g.definitions_['event_update_' + s.name] =
    s.busy + ' = False\n\n' +
    (s.asynchronous ? 'async ' : '') + 'def ' + s.name + '():\n' +
    indent + 'global ' + s.busy + '\n' +
    indent + 'if ' + s.busy + ':\n' +
    indent.repeat(2) + 'return\n' +
    indent + s.busy + ' = True\n' +
    indent + 'try:\n' +
    (s.entries.length ? s.entries.map(entry =>
      indent.repeat(2) + (entry.asynchronous ? 'await ' : '') + entry.name + '()\n').join('') :
      indent.repeat(2) + 'pass\n') +
    indent + 'finally:\n' +
    indent.repeat(2) + s.busy + ' = False\n';
  if (s.spike) emitSpikeTasks(g, s);
}
export function registerCondition(g, block, name, asynchronous) {
  const s = state(g, block);
  if (asynchronous) {
    // A scheduled worker and an explicit async check share the same guard.
    const handler = name;
    name = allocate(g, '_guarded_event');
    const busy = allocate(g, '_event_running', Names.NameType.VARIABLE);
    const i = g.INDENT;
    g.definitions_[name] = busy + ' = False\n\n' +
      'async def ' + name + '():\n' +
      i + 'global ' + busy + '\n' +
      i + 'if ' + busy + ':\n' +
      i.repeat(2) + 'return\n' +
      i + busy + ' = True\n' +
      i + 'try:\n' +
      i.repeat(2) + 'await ' + handler + '()\n' +
      i + 'finally:\n' +
      i.repeat(2) + busy + ' = False\n';
  }
  s.entries.push({ name, asynchronous });
  emit(g, s);
}
export function updateEventsName(g, block) {
  const s = state(g, block);
  if (s.asynchronous) throw new PythonBlockError(t('eventsRequireAsync'));
  emit(g, s);
  return s.name;
}
export function updateEvents(g, block) {
  return updateEventsName(g, block) + '()\n';
}
// A coroutine expression for an explicit Python await block; sync-only programs
// get a thin async wrapper around the same guarded dispatcher.
export function asyncUpdateEventsName(g, block) {
  const s = state(g, block);
  emit(g, s);
  if (s.asynchronous) return s.name;
  s.asyncName ??= allocate(g, 'update_events_async');
  g.definitions_['event_async_update_' + s.asyncName] =
    'async def ' + s.asyncName + '():\n' + g.INDENT + s.name + '()\n';
  return s.asyncName;
}
// Explicit async scheduling shortcuts own the wait, not the individual events.
export function scheduledUpdate(g, block) {
  const s = state(g, block);
  emit(g, s);
  return (s.asynchronous ? 'await ' : '') + s.name + '()';
}
// Reject multiple dedicated start blocks during generation, including different
// runtimes. A single block may also be reached twice through a loop/procedure;
// the lifetime claim catches that at runtime before another checker is started.
export function claimEventSchedule(g, block) {
  const s = state(g, block);
  if (s.start && s.start !== block.id) throw new PythonBlockError(t('eventsDuplicateSchedule'));
  s.start = block.id;
  s.started ??= allocate(g, '_events_started', Names.NameType.VARIABLE);
  s.claim ??= allocate(g, '_claim_event_schedule');
  const indent = g.INDENT;
  g.definitions_['event_schedule_' + s.claim] =
    s.started + ' = False\n\n' +
    'def ' + s.claim + '():\n' +
    indent + 'global ' + s.started + '\n' +
    indent + 'if ' + s.started + ':\n' +
    indent.repeat(2) + 'raise RuntimeError("Event checks already started")\n' +
    indent + s.started + ' = True\n';
  return s.claim + '()';
}

// SPIKE has runloop.run(*awaitables), not asyncio.create_task. For mixed
// events, build one cooperative periodic task per handler in the same runloop.
// Each awaits its own completion before checking again; no queue or reentry.
function emitSpikeTasks(g, s) {
  const { factory, worker, runloop, claim } = s.spike;
  const i = g.INDENT;
  g.definitions_[worker] =
    'async def ' + worker + '(handler, interval, asynchronous):\n' +
    i + 'while True:\n' +
    i.repeat(2) + 'if not ' + s.busy + ':\n' +
    i.repeat(3) + 'if asynchronous:\n' +
    i.repeat(4) + 'await handler()\n' +
    i.repeat(3) + 'else:\n' +
    i.repeat(4) + 'handler()\n' +
    i.repeat(2) + 'await ' + runloop + '.sleep_ms(interval)\n';
  const tasks = s.entries.map(entry =>
    worker + '(' + entry.name + ', interval, ' + (entry.asynchronous ? 'True' : 'False') + ')');
  g.definitions_[factory] =
    'def ' + factory + '(ms):\n' +
    i + claim + '\n' +
    i + 'interval = max(1, int(ms))\n' +
    i + 'return [' + tasks.join(', ') + ']\n';
}

export function spikeEventTasks(g, block, runloop, ms) {
  const s = state(g, block);
  if (!s.asynchronous) return null;
  const claim = claimEventSchedule(g, block);
  s.spike ??= { factory: allocate(g, '_spike_event_tasks'),
    worker: allocate(g, '_spike_event_worker'), runloop, claim };
  emit(g, s);
  return '*' + s.spike.factory + '(' + ms + ')';
}
