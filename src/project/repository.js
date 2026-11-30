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

export function createProjectRepository({ open = connect, now = Date.now } = {}) {
  async function transaction(mode, work) {
    const db = await open();
    try { return await db.transaction(storeName, mode, work); }
    finally { db.close(); }
  }
  return {
    async list() {
      const records = await transaction('readonly', store => store.getAll());
      return records.map(({ project, ...metadata }) => metadata)
        .sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));
    },
    load: id => transaction('readonly', store => store.get(id)),
    // revision:null creates a record; a numeric revision updates exactly that version.
    // Omitted fields are preserved on update. Metadata-only creation starts empty.
    async save({ id, name, project, revision }) {
      if (typeof id !== 'string' || !id || id.length > 160) throw new ProjectError('projectInvalid');
      const nextName = name === undefined ? undefined : title(name);
      const content = project === undefined ? undefined : validate(project);
      return transaction('readwrite', async store => {
        const current = await store.get(id);
        if (revision === null) {
          if (current) throw new ProjectError('projectIdExists');
          const time = now();
          const record = { id, name: title(nextName ?? id), createdAt: time, updatedAt: time, revision: 0, project: content ?? createProject({}) };
          await store.add(record);
          return record;
        }
        if (!current) throw new ProjectError('projectNotFound');
        if (current.revision !== revision) throw new ProjectError('projectConflict');
        const record = { ...current, name: nextName ?? current.name, project: content ?? current.project, updatedAt: now(), revision: current.revision + 1 };
        await store.put(record);
        return record;
      });
    },
    remove(id) {
      return transaction('readwrite', async store => {
        if (!await store.get(id)) throw new ProjectError('projectNotFound');
        await store.delete(id);
      });
    },
  };
}

export const projects = createProjectRepository();
