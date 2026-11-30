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
}
export function registerCondition(g, block, name, asynchronous) {
  const s = state(g, block);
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
