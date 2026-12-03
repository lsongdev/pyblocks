import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { JSDOM } = createRequire(import.meta.url)('jsdom');
import { portProtocol, requireReplCandidate } from '../src/device/detect.js';
import { isSpikeSlot, requireSpikeSlot } from '../src/device/spike/slots.js';
import { readPreferredSlot, rememberSlot, createSpikeDialog } from '../src/editor/spike-dialog.js';

const port = (usbVendorId, usbProductId) => ({ getInfo: () => ({ usbVendorId, usbProductId }) });
test('physical USB identity selects SPIKE candidate, not Python source', () => {
  assert.equal(portProtocol(port(0x0694, 0x0009)), 'spike');
  assert.equal(portProtocol(port(0x0694, 0x000a)), 'unsupported-lego');
  assert.equal(portProtocol(port(0x10c4, 0xea60)), 'repl-candidate');
  assert.equal(portProtocol({}), 'repl-candidate');
  assert.throws(() => requireReplCandidate(port(0x0694, 0x0009)), { code: 'legoNotRepl' });
  assert.throws(() => requireReplCandidate(port(0x0694, 0x000a)), { code: 'legoNotRepl' });
});
test('SPIKE slots are bounded and preference is only a hint', () => {
  const map = new Map();
  const storage = { getItem: k => map.get(k) ?? null, setItem: (k,v) => map.set(k,v) };
  assert.equal(readPreferredSlot(storage), 0);
  rememberSlot(19, storage);
  assert.equal(readPreferredSlot(storage), 19);
  for (const value of [-1,20,1.5,'3',NaN]) {
    assert.equal(isSpikeSlot(value), false);
    assert.throws(() => requireSpikeSlot(value), RangeError);
    rememberSlot(value, storage);
  }
  assert.equal(readPreferredSlot(storage), 19);
});

test('SPIKE dialog confirms a selected slot, cancels without a selection and handles disconnect', async t => {
  const dom = new JSDOM(readFileSync(new URL('../src/editor/spike-dialog-view.js', import.meta.url), 'utf8'));
  t.after(() => dom.window.close());
  const { document } = dom.window;
  const dialog = document.querySelector('#spike-device-dialog');
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new dom.window.Event('close')); };
  const listeners = new Set();
  const hub = {
    info: { firmware: '1.8.149', rpcMajor: 1, rpcMinor: 0, rpcBuild: 47 },
    closed: false,
    onClose(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
  const choose = createSpikeDialog(document);
  const slot = document.querySelector('#spike-device-slot');
  assert.equal(slot.children.length, 20);
  const radios = Array.from(slot.querySelectorAll('input'));
  assert.deepEqual(radios.map(radio => radio.value), Array.from({length: 20}, (_, i) => String(i)));
  assert.ok(radios.every(radio => radio.type === 'radio' && radio.name === 'spike-program-slot'));
  let result = choose(hub, { initial: 3, uploading: true });
  assert.deepEqual(radios.filter(radio => radio.checked).map(radio => radio.value), ['3']);
  assert.equal(document.querySelector('#spike-device-version').textContent, 'HubOS 1.8.149');
  assert.equal(document.querySelector('#spike-device-protocol').textContent, 'USB Serial · RPC 1.0.47');
  radios[7].checked = true;
  radios[7].dispatchEvent(new dom.window.Event('change'));
  assert.deepEqual(radios.filter(radio => radio.checked).map(radio => radio.value), ['7']);
  assert.match(document.querySelector('#spike-device-warning').textContent, /7/);
  document.querySelector('#spike-device-confirm').click();
  assert.equal(await result, 7);
  assert.equal(listeners.size, 0);
  result = choose(hub, { initial: 19 });
  assert.deepEqual(radios.filter(radio => radio.checked).map(radio => radio.value), ['19']);
  document.querySelector('#spike-device-cancel').click();
  assert.equal(await result, null);
  result = choose(hub, { initial: 7 });
  hub.closed = true;
  for (const fn of listeners) fn();
  assert.equal(await result, null);
  assert.equal(listeners.size, 0);
});
