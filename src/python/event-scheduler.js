import { Names } from 'blockly/core';

// Generation-time collection only, no runtime registration or scheduling.
const states = new WeakMap();
function state(g) {
  if (!states.has(g.definitions_)) states.set(g.definitions_, {
    name: g.nameDB_.getDistinctName('update_events', Names.NameType.PROCEDURE),
    entries: [],
  });
  return states.get(g.definitions_);
}
function emit(g, s) {
  g.definitions_['event_update_' + s.name] = 'def ' + s.name + '():\n' +
    (s.entries.length ? s.entries.map(name => g.INDENT + name + '()\n').join('') : g.INDENT + 'pass\n');
}
export function registerCondition(g, name) {
  const s = state(g);
  s.entries.push(name);
  emit(g, s);
}
export function updateEventsName(g) {
  const s = state(g);
  emit(g, s);
  return s.name;
}
export function updateEvents(g) {
  return updateEventsName(g) + '()\n';
}
