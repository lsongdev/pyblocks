import { openDatabase } from '../storage/indexeddb.js';
import { createProject, parseProject, ProjectError } from './storage.js';

const storeName = 'projects';
function connect() {
  return openDatabase('pyblocks', 1, db => {
    db.createObjectStore(storeName, { keyPath: 'id' });
  });
}
function title(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.length > 120) throw new ProjectError('projectNameInvalid');
  return name;
}
const validate = project => parseProject(JSON.stringify(project));
function required(record) {
  if (!record) throw new ProjectError('projectNotFound');
  return record;
}

export function createProjectRepository({ open = connect, now = Date.now, uuid = () => crypto.randomUUID() } = {}) {
  async function transaction(mode, work) {
    const db = await open();
    try { return await db.transaction(storeName, mode, work); }
    finally { db.close(); }
  }
  function newRecord(name, project) {
    const time = now();
    return { id: uuid(), name: title(name), createdAt: time, updatedAt: time, revision: 0, project: validate(project) };
  }
  return {
    async list() {
      const records = await transaction('readonly', store => store.getAll());
      return records.map(({ project, ...metadata }) => metadata)
        .sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));
    },
    get: id => transaction('readonly', store => store.get(id)),
    async create(name, project = createProject({})) {
      const record = newRecord(name, project);
      await transaction('readwrite', store => store.add(record));
      return record;
    },
    async save(id, project, revision) {
      const content = validate(project);
      return transaction('readwrite', async store => {
        const record = required(await store.get(id));
        if (record.revision !== revision) throw new ProjectError('projectConflict');
        const updated = { ...record, project: content, updatedAt: now(), revision: revision + 1 };
        await store.put(updated);
        return updated;
      });
    },
    rename(id, name) {
      const nextName = title(name);
      return transaction('readwrite', async store => {
        const record = required(await store.get(id));
        const updated = { ...record, name: nextName, updatedAt: now() };
        await store.put(updated);
        return updated;
      });
    },
    duplicate(id, name) {
      return transaction('readwrite', async store => {
        const record = required(await store.get(id));
        const copy = newRecord(name, record.project);
        await store.add(copy);
        return copy;
      });
    },
    remove(id) {
      return transaction('readwrite', async store => {
        required(await store.get(id));
        await store.delete(id);
      });
    },
  };
}

export const projects = createProjectRepository();
