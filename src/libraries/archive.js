// Chooses Python source candidates from a local archive. The user confirms the root and each file.
import { isLibraryPath } from '../project/libraries.js';

const excludedDirectories = /^(tests?|examples?|docs?|benchmarks?)$/i;
const excludedRootFiles = /^(setup|conftest|test_.*|.*_test)\.py$/i;

export function pythonEntries(entries) {
  return entries.filter(({ path }) => path.endsWith('.py') && !path.startsWith('/') &&
    !path.split('/').some(segment => segment === '' || segment.startsWith('.') || segment === '..' || segment === '__MACOSX'));
}

// Every directory that contains Python files (directly or below), including the archive root ''.
export function archiveRoots(paths) {
  const roots = new Set(['']);
  for (const path of paths) {
    const segments = path.split('/').slice(0, -1);
    for (let index = 1; index <= segments.length; index++) roots.add(segments.slice(0, index).join('/'));
  }
  return [...roots].sort();
}

// Strip a single wrapper directory that cannot be a Python package, such as GitHub's repo-main/.
export function defaultArchiveRoot(paths) {
  const first = paths.map(path => path.split('/'));
  if (!first.length || first.some(segments => segments.length < 2)) return '';
  const wrapper = first[0][0];
  if (first.some(segments => segments[0] !== wrapper)) return '';
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(wrapper) ? '' : wrapper;
}

export function relativeToRoot(path, root) {
  if (!root) return path;
  return path.startsWith(`${root}/`) ? path.slice(root.length + 1) : undefined;
}

export function selectedByDefault(path) {
  if (!isLibraryPath(path)) return false;
  const segments = path.split('/');
  if (segments.slice(0, -1).some(segment => excludedDirectories.test(segment))) return false;
  return !(segments.length === 1 && excludedRootFiles.test(segments[0]));
}
