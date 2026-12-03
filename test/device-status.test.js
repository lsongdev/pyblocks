import test from 'node:test';
import assert from 'node:assert/strict';
import { createToast } from '../src/editor/toast.js';

test('toast replaces progress, expires success, and preserves errors until dismissed', () => {
  const element = { hidden: true, classList: { toggle(name, value) { if (name === 'toast-danger') element.error = value; } } };
  const message = { textContent: '' };
  const dismiss = new EventTarget();
  const timers = new Map();
  let id = 0;
  let language = 'en';
  const toast = createToast({
    element, message, dismiss,
    errors: new Set(['serialOpenFailed']),
    progress: new Set(['spikeWriting', 'selectPort']),
    translate: (key, detail) => [language,key,detail].filter(x => x !== undefined).join(':'),
    schedule(fn, ms) { assert.equal(ms, 3000); timers.set(++id, fn); return id; },
    cancel(id) { timers.delete(id); },
  });
  toast.show('spikeWriting', '50%');
  assert.equal(message.textContent, 'en:spikeWriting:50%');
  assert.equal(timers.size, 0);
  toast.show('spikeRunning','0');
  assert.equal(timers.size, 1);
  language = 'zh';
  toast.render();
  assert.equal(message.textContent, 'zh:spikeRunning:0');
  assert.equal(timers.size, 1);
  [...timers.values()][0]();
  assert.equal(element.hidden, true);
  assert.equal(toast.key, undefined);
  toast.show('flashComplete');
  toast.show('serialOpenFailed','busy');
  assert.equal(timers.size, 0);
  assert.equal(element.error, true);
  assert.equal(message.textContent, 'zh:serialOpenFailed:busy');
  dismiss.dispatchEvent(new Event('click'));
  assert.equal(element.hidden, true);
  assert.equal(message.textContent, '');
  toast.show('selectPort');
  assert.equal(element.error, false);
  toast.show();
  assert.equal(element.hidden, true);
  toast.show('flashComplete');
  toast.dispose();
  assert.equal(element.hidden, true);
  assert.equal(timers.size, 0);
});

test('independent project notifications expire without clearing device progress', () => {
  const make = () => {
    const element = { hidden: true, classList: { toggle(name, value) { if (name === 'toast-danger') element.error = value; } } };
    const timers = new Map();
    let next = 0;
    const toast = createToast({
      element, message: { textContent: '' }, dismiss: new EventTarget(), translate: key => key,
      errors: new Set(['projectConflict']), progress: new Set(['spikeWriting']),
      schedule(fn) { timers.set(++next, fn); return next; }, cancel(id) { timers.delete(id); },
    });
    return { element, timers, toast };
  };
  const device = make(), project = make();
  device.toast.show('spikeWriting');
  project.toast.show('projectSavedLocally');
  assert.equal(project.toast.key, 'projectSavedLocally');
  [...project.timers.values()][0]();
  assert.equal(project.element.hidden, true);
  assert.equal(device.element.hidden, false);
  project.toast.show('projectConflict');
  assert.equal(project.element.error, true);
  assert.equal(project.timers.size, 0);
});
