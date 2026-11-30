import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackpackStore } from '../src/storage/backpack.js';

test('backpack snapshots are global, preserve native strings, and can be emptied', async () => {
  const records = new Map();
  let closes = 0;
  const open = async () => ({
    close() { closes++; },
    transaction(name, mode, work) {
      assert.equal(name, 'backpack');
      return work({
        get: async key => records.get(key),
        put: async record => { assert.equal(mode, 'readwrite'); records.set(record.id, structuredClone(record)); },
      });
    },
  });
  const a = createBackpackStore({ open }), b = createBackpackStore({ open });
  assert.deepEqual(await a.load(), []);
  const items = [JSON.stringify({kind:'BLOCK',type:'display_clear',fields:{DISPLAY:{name:'display'}}})];
  await a.save(items);
  items.push('another');
  assert.equal((await b.load()).length, 1);
  await b.save([]);
  assert.deepEqual(await a.load(), []);
  assert.equal(closes, 5);
});

test('invalid stored contents fail instead of silently returning empty', async () => {
  const store = createBackpackStore({open: async () => ({
    close() {},
    transaction: async (_name, _mode, work) => work({get: async () => ({contents: {bad:true}})}),
  })});
  await assert.rejects(store.load(), /Invalid backpack/);
  await assert.rejects(store.save([{}]), /Invalid backpack/);
});
