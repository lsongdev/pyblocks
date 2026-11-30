import { ProjectError } from './storage.js';

// Readable, URL-safe verb + noun identities. Display names may change, IDs never do.
const verbs = ['build','blink','explore','create','draw','move','light','play','read','sense','spark','connect','discover','grow','launch','make','measure','paint','send','spin','wave','drive','learn','trace'];
const nouns = ['robot','star','pixel','garden','rocket','beacon','cloud','planet','motor','sensor','signal','comet','flower','moon','river','forest','ocean','bridge','lantern','puzzle','button','wave','bird','trail'];

export function projectIdentity(random = Math.random, suffix = '') {
  const pick = words => words[Math.floor(random() * words.length)];
  const id = [pick(verbs), pick(nouns), suffix].filter(Boolean).join('-');
  return { id, name: id };
}

// A collision must never overwrite an existing project. Retry with a readable prefix.
export async function newProject(repository, { name, project, identity = projectIdentity() } = {}) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const candidate = attempt === 0 ? identity : projectIdentity(Math.random, crypto.randomUUID().slice(0, 8));
    try {
      return await repository.save({ id: candidate.id, name: name ?? candidate.name, project, revision: null });
    } catch (error) {
      if (!(error instanceof ProjectError) || error.code !== 'projectIdExists') throw error;
    }
  }
  throw new ProjectError('projectIdExists');
}

export function projectURL(id, base = globalThis.location.href) {
  const url = new URL('./editor.html', base);
  url.searchParams.set('id', id);
  return url;
}
