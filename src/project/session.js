import { readAutosave, writeAutosave, ProjectError } from './storage.js';
import { projects } from './repository.js';

// A draft never opens IndexedDB. Named projects use the same portable content.
export async function openProjectSession(id, { repository = projects, readDraft = readAutosave, writeDraft = writeAutosave } = {}) {
  if (id === null) return { id: null, name: '', load: readDraft, save: writeDraft };
  const record = await repository.get(id);
  if (!record) throw new ProjectError('projectNotFound');
  let revision = record.revision;
  let tail = Promise.resolve();
  return {
    id, name: record.name, load: () => record.project,
    save(project) {
      const task = tail.then(async () => {
        const updated = await repository.save(id, project, revision);
        revision = updated.revision;
      });
      tail = task.catch(() => {});
      return task;
    },
  };
}
