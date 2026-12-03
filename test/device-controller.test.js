import test from 'node:test';
import assert from 'node:assert/strict';
import { DeviceController } from '../src/editor/device-controller.js';

function session() {
  let finish;
  const done = new Promise(resolve => { finish = resolve; });
  return { done, finish, async close() { finish(); } };
}

test('device operations are mutually exclusive and release after completion', () => {
  const device = new DeviceController();
  assert.equal(device.begin('files'), true);
  assert.equal(device.begin('firmware'), false);
  assert.equal(device.operation, 'files');
  device.end();
  assert.equal(device.busy, false);
  assert.equal(device.begin('firmware'), true);
});

test('leaving the editor waits for the active transfer before detaching the device', async () => {
  const device = new DeviceController();
  const serial = session();
  device.attachSerial(serial);
  assert.equal(device.begin('upload'), true);
  const closing = device.dispose();
  await Promise.resolve();
  assert.equal(device.serial, serial);
  device.end();
  assert.equal(device.begin('connection'), false);
  await closing;
  assert.equal(device.serial, undefined);
  assert.equal(device.dispose(), closing);
});

test('late disconnect from detached serial session does not clear replacement', async () => {
  const events = [];
  const device = new DeviceController({ onDisconnect: (...args) => events.push(args) });
  let finish;
  const first = { done: new Promise(resolve => { finish = resolve; }), async close() {} };
  device.attachSerial(first);
  await device.detach();
  const second = session();
  device.attachSerial(second);
  finish();
  await first.done;
  assert.equal(device.serial, second);
  assert.deepEqual(events, []);
  second.finish();
  await second.done;
  assert.equal(device.serial, undefined);
  assert.deepEqual(events, [['serial', undefined]]);
});

test('serial and SPIKE cannot be attached simultaneously; SPIKE closure releases transport', async () => {
  const events = [];
  const device = new DeviceController({ onDisconnect: (...args) => events.push(args) });
  let callback;
  let closed = false;
  const hub = { onClose(fn) { callback = fn; }, async close() { closed = true; } };
  device.attachSpike(hub);
  assert.throws(() => device.attachSerial(session()), /Detach/);
  const error = new Error('disconnected');
  callback(error);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(closed, true);
  assert.equal(device.spike, undefined);
  assert.deepEqual(events, [['spike', error]]);
});

test('SPIKE stop refers to the last started slot, not a new deployment choice', async () => {
  const device = new DeviceController();
  const hub = { onClose() {}, async close() {} };
  device.attachSpike(hub, {}, 3);
  assert.equal(device.runningSlot, undefined);
  device.markStarted(3);
  device.setSlot(7);
  assert.equal(device.slot, 7);
  assert.equal(device.runningSlot, 3);
  device.markStopped();
  assert.equal(device.runningSlot, undefined);
  device.markStarted(7);
  await device.detach();
  assert.equal(device.runningSlot, undefined);
});

test('detach retains ownership on failure, then allows a safe retry', async () => {
  const device=new DeviceController();
  let closes=0;
  const first={...session(),async close(){if(++closes===1)throw new Error('busy');}};
  device.attachSerial(first);
  await assert.rejects(device.detach(),/busy/);
  assert.equal(device.serial,first);
  assert.throws(()=>device.attachSerial(session()),/Detach/);
  await device.detach();
  assert.equal(device.serial,undefined);
  assert.equal(closes,2);
});
