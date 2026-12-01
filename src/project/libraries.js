// Project library files: canonical paths relative to the device library root.
export const maxLibraryFileBytes = 256 * 1024;
export const maxLibraryImportBytes = 1024 * 1024;

const identifier = /^[A-Za-z_][A-Za-z0-9_]*$/;
const reservedRootFiles = new Set(['main.py', 'boot.py']);

export class LibraryError extends Error {
  constructor(code, paths = [], detail) {
    super(detail ? `${code}: ${detail}` : code);
    this.code = code;
    this.paths = paths;
    this.detail = detail;
  }
}

// Returns an error code, or undefined for a valid slash-separated module path.
export function libraryPathError(path) {
  if (typeof path !== 'string' || !path) return 'libraryPathInvalid';
  const segments = path.split('/');
  const file = segments.at(-1);
  if (!file.endsWith('.py')) return 'libraryPathInvalid';
  if (!segments.slice(0, -1).every(segment => identifier.test(segment)) || !identifier.test(file.slice(0, -3))) {
    return 'libraryPathInvalid';
  }
  if (segments.length === 1 && reservedRootFiles.has(file.toLowerCase())) return 'libraryPathReserved';
  return undefined;
}

export function isLibraryPath(path) {
  return libraryPathError(path) === undefined;
}

const key = path => path.toLowerCase();
const parents = path => path.split('/').slice(0, -1).map((_, index, segments) => segments.slice(0, index + 1).join('/'));

// Rejects case aliases, inconsistent directory spelling and module/package ambiguity (foo.py with foo/).
function checkLayout(files) {
  const paths = new Map();
  const directories = new Map();
  for (const { name } of files) {
    const error = libraryPathError(name);
    if (error) throw new LibraryError(error, [name]);
    const existing = paths.get(key(name));
    if (existing !== undefined) throw new LibraryError('libraryPathConflict', [existing, name]);
    paths.set(key(name), name);
    for (const directory of parents(name)) {
      const spelling = directories.get(key(directory));
      if (spelling !== undefined && spelling !== directory) throw new LibraryError('libraryPathConflict', [spelling, directory]);
      directories.set(key(directory), directory);
    }
  }
  for (const name of paths.values()) {
    const module = name.slice(0, -3);
    if (directories.has(key(module))) throw new LibraryError('libraryPathConflict', [name, `${directories.get(key(module))}/`]);
  }
}

export function validateLibraries(files) {
  if (!Array.isArray(files) || files.some(file => typeof file?.name !== 'string' || typeof file.source !== 'string')) {
    throw new LibraryError('libraryPathInvalid');
  }
  checkLayout(files);
  return files;
}

// Older snapshots carry source files without dependency metadata.
export function ungroupedLibraryPaths(libraries, dependencies) {
  const referenced = new Set(dependencies.flatMap(dependency => dependency.files));
  return libraries.filter(file => !referenced.has(file.name)).map(file => file.name);
}

export function validateDependencies(dependencies, libraries) {
  const paths = new Set(libraries.map(file => file.name));
  const packages = new Set();
  if (!Array.isArray(dependencies)) throw new LibraryError('libraryPathInvalid');
  for (const dependency of dependencies) {
    if (!dependency || typeof dependency.name !== 'string' || !dependency.name.trim() ||
        !Array.isArray(dependency.files) || !dependency.files.length ||
        new Set(dependency.files).size !== dependency.files.length ||
        dependency.files.some(path => !paths.has(path))) {
      throw new LibraryError('libraryPathInvalid');
    }
    if (dependency.source === 'local' && dependency.version === undefined) continue;
    const packageKey = JSON.stringify([dependency.source, dependency.name]);
    if (!['micropython', 'curated'].includes(dependency.source) || typeof dependency.version !== 'string' ||
        !dependency.version.trim() || packages.has(packageKey)) {
      throw new LibraryError('libraryPathInvalid');
    }
    packages.add(packageKey);
  }
}

export function dependenciesAfterImport(dependencies, dependency, replacedPaths) {
  const replaced = new Set(replacedPaths);
  const exactMatch = dependencies.some(previous =>
    previous.source === dependency.source && previous.name === dependency.name &&
    previous.version === dependency.version && previous.files.length === dependency.files.length &&
    previous.files.every(path => dependency.files.includes(path)));
  if (exactMatch && !replaced.size) return dependencies;

  const remaining = dependencies.flatMap(previous => {
    const files = previous.files.filter(path => !replaced.has(path));
    if (files.length === previous.files.length) return [previous];
    // A package with any overwritten file no longer matches its downloaded version.
    return previous.source === 'local' && files.length ? [{ ...previous, files }] : [];
  });
  return [...remaining, dependency];
}

export function removeLibraryDependency(libraries, dependencies, dependency) {
  const remaining = dependencies.filter(item => item !== dependency);
  const referenced = new Set(remaining.flatMap(item => item.files));
  const removed = new Set(dependency.files);
  return {
    libraries: libraries.filter(file => !removed.has(file.name) || referenced.has(file.name)),
    dependencies: remaining,
  };
}

// Plans adding a batch: identical files are deduplicated; differing existing files are listed for confirmation.
export function planLibraryImport(existing, incoming) {
  if (!incoming.length) throw new LibraryError('libraryNothingSelected');
  const batch = new Map();
  for (const file of incoming) {
    const error = libraryPathError(file.name);
    if (error) throw new LibraryError(error, [file.name]);
    const previous = batch.get(key(file.name));
    if (previous && (previous.name !== file.name || previous.source !== file.source)) {
      throw new LibraryError('libraryBatchConflict', [file.name]);
    }
    batch.set(key(file.name), file);
  }
  const size = [...batch.values()].reduce((total, file) => total + new TextEncoder().encode(file.source).length, 0);
  if (size > maxLibraryImportBytes) throw new LibraryError('libraryTooLarge');
  const added = [], replaced = [], unchanged = [];
  const files = existing.map(file => {
    const next = batch.get(key(file.name));
    if (!next) return file;
    if (next.name !== file.name) throw new LibraryError('libraryPathConflict', [file.name, next.name]);
    if (next.source === file.source) {
      unchanged.push(file.name);
      return file;
    }
    replaced.push(file.name);
    return { ...file, source: next.source };
  });
  const present = new Set(existing.map(file => key(file.name)));
  for (const file of batch.values()) {
    if (!present.has(key(file.name))) {
      added.push(file.name);
      files.push({ name: file.name, source: file.source });
    }
  }
  checkLayout(files);
  return { files, added, replaced, unchanged };
}

// Decodes downloaded or uploaded bytes as Python source text; binary or non-UTF-8 data is rejected.
export function decodeLibrarySource(bytes, path) {
  if (bytes.length > maxLibraryFileBytes) throw new LibraryError('libraryTooLarge', [path]);
  let source;
  try {
    source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes);
  } catch {
    throw new LibraryError('librarySourceInvalid', [path]);
  }
  if (source.includes('\0') || /^\s*<(!doctype|html)/i.test(source)) throw new LibraryError('librarySourceInvalid', [path]);
  return source;
}
