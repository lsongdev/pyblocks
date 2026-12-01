export { MicroPythonError } from './micropython/errors.js';
export { monitorPort } from './transport/serial.js';
import { BoardCommandError } from './micropython/errors.js';
import { runOnBoard } from './micropython/repl.js';
import { validateLibraries } from '../project/libraries.js';
import { boardFilesystem, writeBoardFile, boardPath, decodeHex } from './micropython/filesystem.js';

const encoder = new TextEncoder();

// Execute setup code without replacing user files, then restart and return a monitor session.
export async function executeProgram(port, source, onOutput = () => {}) {
  const { session } = await runOnBoard(port, onOutput, execute => execute(source));
  return session;
}

// Writes project libraries below the board library directory, then main.py.
export async function deployProgram(execute, source, libraries = [], uploadedLibraries = new Map()) {
  const filesystem = await boardFilesystem(execute);
  try {
    validateLibraries(libraries);
  } catch (error) {
    throw new BoardCommandError(`Invalid project library path: ${error.paths?.join(', ') || error.message}`);
  }
  const nested = libraries.filter(({ name }) => name.includes('/')).map(({ name }) => name);
  // Never flatten packages: check before writing any library or main.py.
  if (nested.length && !filesystem.directories) {
    throw new BoardCommandError(`This filesystem has no directories for package files: ${nested.join(', ')}`);
  }
  const currentNames = new Set(libraries.map(({ name }) => name));
  for (const [path, { name }] of uploadedLibraries) {
    if (currentNames.has(name)) continue;
    await execute(`try:
    os.remove(${boardPath(filesystem.path(path))})
except OSError as error:
    if not error.args or error.args[0] != 2:
        raise`);
    uploadedLibraries.delete(path);
  }
  if (libraries.length) {
    let directory = '';
    if (filesystem.directories) {
      const output = await execute(`paths = [p for p in sys.path if p.endswith('/lib') and not p.startswith('/rom')]
assert paths, 'No writable library directory in sys.path'
library_dir = paths[0]
try:
    os.stat(library_dir)
except OSError:
    os.mkdir(library_dir)
print(''.join('%02x' % b for b in library_dir.encode()))`);
      directory = decodeHex(output.trim()) + '/';
    }
    const created = new Set();
    for (const { name, source } of libraries) {
      const path = directory + name;
      if (uploadedLibraries.get(path)?.source === source) continue;
      const segments = name.split('/').slice(0, -1);
      for (let index = 1; index <= segments.length; index++) {
        const path = directory + segments.slice(0, index).join('/');
        if (created.has(path)) continue;
        await execute(`try:
    mode = os.stat(${boardPath(path)})[0]
except OSError:
    os.mkdir(${boardPath(path)})
else:
    assert mode & 0x4000, 'Not a directory: ' + ${boardPath(path)}`);
        created.add(path);
      }
      // A failed write can leave a partially replaced file on some boards.
      uploadedLibraries.delete(path);
      await writeBoardFile(execute, filesystem, path, encoder.encode(source), { replace: true });
      uploadedLibraries.set(path, { name, source });
    }
  }
  await writeBoardFile(execute, filesystem, 'main.py', encoder.encode(source), { replace: true });
}

export async function downloadProgram(port, source, onOutput, libraries = [], uploadedLibraries) {
  const { session } = await runOnBoard(port, onOutput, execute => deployProgram(execute, source, libraries, uploadedLibraries));
  return session;
}

export function manageDeviceFiles(port, directory, action, onOutput) {
  return runOnBoard(port, onOutput, async execute => {
    try {
      const filesystem = await boardFilesystem(execute);
      if (!filesystem.directories && directory !== '/') {
        throw new BoardCommandError('This filesystem has no directories');
      }
      if (action?.type === 'upload') {
        if (!action.name || /[/\\\x00-\x1f]/.test(action.name) || ['.', '..'].includes(action.name)) {
          throw new BoardCommandError('Invalid file name');
        }
        const path = `${directory.replace(/\/$/, '')}/${action.name}`;
        await writeBoardFile(execute, filesystem, path, action.bytes);
      } else if (action?.type === 'delete') {
        await execute(`os.remove(${boardPath(filesystem.path(action.path))})`);
      }
      const entries = filesystem.directories ? `os.ilistdir(${boardPath(directory)})` : 'os.ilistdir()';
      const output = await execute(`for entry in ${entries}:
    print('%x' % entry[1] + ':' + ''.join('%02x' % b for b in entry[0].encode()))`);
      return { entries: output.trim().split(/\r?\n/).filter(Boolean).map(line => {
        const [mode, name] = line.split(':');
        return { name: decodeHex(name), directory: (parseInt(mode, 16) & 0xf000) === 0x4000 };
      }) };
    } catch (error) {
      if (!(error instanceof BoardCommandError)) throw error;
      return { error };
    }
  });
}
