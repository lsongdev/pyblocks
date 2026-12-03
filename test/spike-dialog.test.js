import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { createSpikeDialog } from '../src/editor/spike-dialog.js';
const { JSDOM } = createRequire(import.meta.url)('jsdom');
const html = readFileSync(new URL('../src/editor/spike-dialog-view.js', import.meta.url), 'utf8');

test('shared SPIKE modal focuses the selected slot, restores focus, and cancels on disconnect', async t => {
  const dom = new JSDOM('<button id="open-firmware">Firmware</button>' + html);
  t.after(() => dom.window.close());
  const document = dom.window.document;
  const dialog = document.getElementById('spike-device-dialog');
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => {
    dialog.open = false;
    dialog.dispatchEvent(new dom.window.Event('close'));
  };
  const trigger = document.getElementById('open-firmware');
  trigger.focus();
  let onClose;
  const hub = {
    closed: false, info: { firmware: '1.0', rpcMajor: 1, rpcMinor: 0, rpcBuild: 0 },
    onClose(listener) { onClose = listener; return () => { onClose = undefined; }; },
  };
  const choose = createSpikeDialog(document);
  const selection = choose(hub, { initial: 3 });
  assert.equal(document.activeElement.value, '3');
  document.getElementById('spike-device-confirm').click();
  assert.equal(await selection, 3);
  assert.equal(document.activeElement, trigger);
  const canceled = choose(hub, { initial: 2 });
  document.getElementById('spike-device-cancel').click();
  assert.equal(await canceled, null);
  const disconnected = choose(hub);
  hub.closed = true;
  onClose();
  assert.equal(await disconnected, null);
  assert.equal(dialog.open, false);
  assert.equal(onClose, undefined);
});
