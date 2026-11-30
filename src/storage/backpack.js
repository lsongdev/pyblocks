import { openDatabase } from './indexeddb.js';

// Separate from the project database: no project migration, export or deletion
// can change the shared backpack. One native plugin snapshot per browser origin.
const storeName = 'backpack';
const key = 'global';
const connect = () => openDatabase('pyblocks-backpack', 1, db => {
  db.createObjectStore(storeName, { keyPath: 'id' });
});

function validate(contents) {
  if (!Array.isArray(contents) || contents.some(item => typeof item !== 'string')) {
    throw new TypeError('Invalid backpack contents');
  }
  return [...contents];
}

export function createBackpackStore({ open = connect } = {}) {
  async function transaction(mode, work) {
    const db = await open();
    try { return await db.transaction(storeName, mode, work); }
    finally { db.close(); }
  }
  return {
    async load() {
      const record = await transaction('readonly', store => store.get(key));
      return record ? validate(record.contents) : [];
    },
    async save(contents) {
      const snapshot = validate(contents);
      await transaction('readwrite', store => store.put({ id: key, contents: snapshot }));
    },
  };
}

export const backpackStore = createBackpackStore();
