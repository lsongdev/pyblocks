import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  LibraryError, decodeLibrarySource, dependenciesAfterImport, isLibraryPath,
  libraryPathError, planLibraryImport, removeLibraryDependency, ungroupedLibraryPaths, validateLibraries,
} from '../src/project/libraries.js';
import { createProject, parseProject } from '../src/project/storage.js';
import { crc32, listZip } from '../src/libraries/zip.js';
import { archiveRoots, defaultArchiveRoot, pythonEntries, relativeToRoot, selectedByDefault } from '../src/libraries/archive.js';
import { curatedPackages, loadCuratedPackageFiles, loadPackageFiles, loadPackageIndex, micropythonIndex } from '../src/libraries/micropython-index.js';
import { deployProgram } from '../src/device/micropython.js';

const code = error => error instanceof LibraryError && error.code;

test('library paths are canonical module paths relative to the library root', () => {
  for (const path of ['ssd1306.py', 'umqtt/simple.py', 'aioble/__init__.py', '_x/y_2/z.py', 'lib/main.py']) {
    assert.ok(isLibraryPath(path), path);
  }
  for (const path of ['', 'a.txt', '/abs.py', 'a//b.py', './a.py', '../a.py', 'a/../b.py', 'a\\b.py', 'C:/a.py',
    'my-lib.py', '1st.py', 'pkg-name/a.py', 'a/.py', 'ünï.py', 'a.py/', 'a\u0000.py']) {
    assert.equal(libraryPathError(path), 'libraryPathInvalid', JSON.stringify(path));
  }
  assert.equal(libraryPathError('main.py'), 'libraryPathReserved');
  assert.equal(libraryPathError('BOOT.py'), 'libraryPathReserved');
});

test('two packages may each contain utils.py while aliases and module/package ambiguity are rejected', () => {
  const files = [
    { name: 'sensor_a/__init__.py', source: 'from .utils import a' },
    { name: 'sensor_a/utils.py', source: 'a = 1' },
    { name: 'sensor_b/utils.py', source: 'b = 2' },
    { name: 'utils.py', source: 'c = 3' },
  ];
  assert.equal(validateLibraries(files), files);
  assert.throws(() => validateLibraries([{ name: 'Utils.py', source: '' }, { name: 'utils.py', source: '' }]),
    error => code(error) === 'libraryPathConflict');
  assert.throws(() => validateLibraries([{ name: 'Pkg/a.py', source: '' }, { name: 'pkg/b.py', source: '' }]),
    error => code(error) === 'libraryPathConflict');
  assert.throws(() => validateLibraries([{ name: 'foo.py', source: '' }, { name: 'foo/__init__.py', source: '' }]),
    error => code(error) === 'libraryPathConflict' && error.paths[0] === 'foo.py');
});

test('import plans deduplicate identical files, list differing replacements and reject invalid batches atomically', () => {
  const existing = [{ name: 'ssl.py', source: 'old' }, { name: 'umqtt/simple.py', source: 'mqtt' }];
  const plan = planLibraryImport(existing, [
    { name: 'umqtt/simple.py', source: 'mqtt' },
    { name: 'umqtt/robust.py', source: 'robust' },
    { name: 'ssl.py', source: 'new' },
    { name: 'ssl.py', source: 'new' },
  ]);
  assert.deepEqual(plan.added, ['umqtt/robust.py']);
  assert.deepEqual(plan.replaced, ['ssl.py']);
  assert.deepEqual(plan.unchanged, ['umqtt/simple.py']);
  assert.deepEqual(plan.files.map(file => [file.name, file.source]),
    [['ssl.py', 'new'], ['umqtt/simple.py', 'mqtt'], ['umqtt/robust.py', 'robust']]);
  assert.deepEqual(existing[0].source, 'old');
  assert.throws(() => planLibraryImport(existing, [{ name: 'a.py', source: '1' }, { name: 'a.py', source: '2' }]),
    error => code(error) === 'libraryBatchConflict');
  assert.throws(() => planLibraryImport(existing, [{ name: 'SSL.py', source: 'x' }]),
    error => code(error) === 'libraryPathConflict');
  assert.throws(() => planLibraryImport(existing, [{ name: 'umqtt.py', source: 'x' }]),
    error => code(error) === 'libraryPathConflict');
  assert.throws(() => planLibraryImport(existing, [{ name: 'main.py', source: 'x' }]),
    error => code(error) === 'libraryPathReserved');
  assert.throws(() => planLibraryImport(existing, []), error => code(error) === 'libraryNothingSelected');
  assert.throws(() => planLibraryImport([], [{ name: 'big.py', source: 'x'.repeat(1024 * 1024 + 1) }]),
    error => code(error) === 'libraryTooLarge');
});

test('portable projects round-trip nested library paths and reject invalid ones', () => {
  const libraries = [{ name: 'aioble/__init__.py', source: '' }, { name: 'aioble/core.py', source: 'x = 1\n' }];
  const project = createProject({}, null, libraries);
  assert.deepEqual(parseProject(JSON.stringify(project)).libraries, libraries);
  assert.deepEqual(parseProject(JSON.stringify(createProject({}, null, [{ name: 'sensor.py', source: '' }]))).libraries,
    [{ name: 'sensor.py', source: '' }]);
  for (const bad of [[{ name: '../x.py', source: '' }], [{ name: 'main.py', source: '' }],
    [{ name: 'a.py', source: '' }, { name: 'A.py', source: '' }], [{ name: 'a.py' }]]) {
    assert.throws(() => parseProject(JSON.stringify(createProject({}, null, bad))), { code: 'projectInvalid' });
  }
});

test('dependency metadata round-trips and only references files in the snapshot', () => {
  const libraries = [{ name: 'sensor/__init__.py', source: '' }, { name: 'sensor/utils.py', source: '' }];
  const dependency = { source: 'local', name: 'sensor.zip', files: libraries.map(file => file.name) };
  const project = createProject({}, null, libraries, [dependency]);
  assert.deepEqual(parseProject(JSON.stringify(project)), project);
  assert.throws(() => parseProject(JSON.stringify({ ...project, dependencies: [
    { ...dependency, files: ['missing.py'] },
  ] })), { code: 'projectInvalid' });
  const { dependencies, ...olderProject } = project;
  const parsed = parseProject(JSON.stringify(olderProject));
  assert.deepEqual(ungroupedLibraryPaths(parsed.libraries, parsed.dependencies), libraries.map(file => file.name));
  const plan = planLibraryImport(parsed.libraries, libraries);
  const assigned = dependenciesAfterImport(parsed.dependencies, dependency, plan.replaced);
  assert.deepEqual(assigned, [dependency]);
  assert.deepEqual(ungroupedLibraryPaths(plan.files, assigned), []);
});

test('dependencies share identical files and overwriting a package file clears its installed version', () => {
  const libraries = [{ name: 'shared.py', source: '' }, { name: 'driver.py', source: '' }];
  const pkg = { source: 'micropython', name: 'driver', version: '1.0', files: ['shared.py', 'driver.py'] };
  const local = { source: 'local', name: 'bundle.zip', files: ['shared.py', 'utils.py'] };
  const plan = planLibraryImport(libraries, [libraries[0], { name: 'utils.py', source: '' }]);
  const dependencies = dependenciesAfterImport([pkg], local, plan.replaced);
  assert.deepEqual(dependencies, [pkg, local]);
  assert.deepEqual(removeLibraryDependency(plan.files, dependencies, pkg), {
    libraries: [libraries[0], { name: 'utils.py', source: '' }], dependencies: [local],
  });

  const replacement = { source: 'local', name: 'driver.py', files: ['driver.py'] };
  const next = planLibraryImport(plan.files, [{ name: 'driver.py', source: 'x = 1' }]);
  assert.deepEqual(dependenciesAfterImport(dependencies, replacement, next.replaced), [local, replacement]);
});

test('library source must be UTF-8 Python text', () => {
  const encoder = new TextEncoder();
  assert.equal(decodeLibrarySource(encoder.encode('# 中文\nx = 1\n'), 'a.py'), '# 中文\nx = 1\n');
  for (const bytes of [Uint8Array.of(0xff, 0xfe), encoder.encode('a\0b'), encoder.encode('<!DOCTYPE html><p>404')]) {
    assert.throws(() => decodeLibrarySource(bytes, 'a.py'), error => code(error) === 'librarySourceInvalid');
  }
  assert.throws(() => decodeLibrarySource(new Uint8Array(256 * 1024 + 1), 'a.py'), error => code(error) === 'libraryTooLarge');
});

// Builds a ZIP like common archivers, with optional per-entry overrides for corruption tests.
async function zip(entries) {
  const encoder = new TextEncoder();
  const locals = [], centrals = [];
  let offset = 0;
  for (const { path, content = '', deflate = true, flags = 0, crc: crcOverride, size: sizeOverride } of entries) {
    const name = encoder.encode(path);
    const data = typeof content === 'string' ? encoder.encode(content) : content;
    const stored = deflate && !path.endsWith('/')
      ? new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())
      : data;
    const method = deflate && !path.endsWith('/') ? 8 : 0;
    const crc = crcOverride ?? crc32(data);
    const size = sizeOverride ?? data.length;
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(6, flags | 0x800, true);
    local.setUint16(8, method, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, stored.length, true);
    local.setUint32(22, size, true);
    local.setUint16(26, name.length, true);
    locals.push(new Uint8Array(local.buffer), name, stored);
    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(8, flags | 0x800, true);
    central.setUint16(10, method, true);
    central.setUint32(16, crc, true);
    central.setUint32(20, stored.length, true);
    central.setUint32(24, size, true);
    central.setUint16(28, name.length, true);
    central.setUint32(42, offset, true);
    centrals.push(new Uint8Array(central.buffer), name);
    offset += 30 + name.length + stored.length;
  }
  const directorySize = centrals.reduce((total, part) => total + part.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Uint8Array(await new Blob([...locals, ...centrals, new Uint8Array(end.buffer)]).arrayBuffer());
}

test('ZIP reader returns stored and deflated files with verified size and CRC', async () => {
  const bytes = await zip([
    { path: 'repo-main/', deflate: false },
    { path: 'repo-main/driver/__init__.py', content: '' },
    { path: 'repo-main/driver/core.py', content: 'VALUE = "中"\n'.repeat(50) },
    { path: 'repo-main/README.md', content: '# readme', deflate: false },
  ]);
  const entries = listZip(bytes);
  assert.deepEqual(entries.map(entry => entry.path), ['repo-main/driver/__init__.py', 'repo-main/driver/core.py', 'repo-main/README.md']);
  assert.equal(new TextDecoder().decode(await entries[1].read()), 'VALUE = "中"\n'.repeat(50));
  assert.equal(new TextDecoder().decode(await entries[2].read()), '# readme');
  assert.equal((await entries[0].read()).length, 0);
});

test('ZIP reader rejects corrupt, truncated, oversized and encrypted entries', async () => {
  const crc = listZip(await zip([{ path: 'a.py', content: 'x = 1' , crc: 1 }]));
  await assert.rejects(crc[0].read(), error => code(error) === 'libraryArchiveInvalid');
  // A declared size smaller than the inflated data must stop decompression (zip bomb guard).
  const bomb = listZip(await zip([{ path: 'a.py', content: new Uint8Array(100000), size: 10 }]));
  await assert.rejects(bomb[0].read(), error => code(error) === 'libraryArchiveInvalid');
  const encrypted = listZip(await zip([{ path: 'a.py', content: 'x', flags: 1 }]));
  assert.equal(encrypted[0].supported, false);
  await assert.rejects(encrypted[0].read(), error => code(error) === 'libraryArchiveUnsupported');
  assert.throws(() => listZip(new TextEncoder().encode('not a zip file at all, definitely')), error => code(error) === 'libraryArchiveInvalid');
  const valid = await zip([{ path: 'a.py', content: 'x' }]);
  assert.throws(() => listZip(valid.subarray(0, valid.length - 4)), error => code(error) === 'libraryArchiveInvalid');
});

test('archive candidates strip a repository wrapper but keep package folders', () => {
  const candidates = pythonEntries([
    'micropython-sensor-main/sensor/__init__.py', 'micropython-sensor-main/sensor/utils.py',
    'micropython-sensor-main/examples/demo.py', 'micropython-sensor-main/setup.py',
    'micropython-sensor-main/README.md', '__MACOSX/micropython-sensor-main/._x.py',
    'micropython-sensor-main/.github/x.py',
  ].map(path => ({ path })));
  const paths = candidates.map(entry => entry.path);
  assert.deepEqual(paths, ['micropython-sensor-main/sensor/__init__.py', 'micropython-sensor-main/sensor/utils.py',
    'micropython-sensor-main/examples/demo.py', 'micropython-sensor-main/setup.py']);
  const root = defaultArchiveRoot(paths);
  assert.equal(root, 'micropython-sensor-main');
  assert.deepEqual(archiveRoots(paths), ['', 'micropython-sensor-main', 'micropython-sensor-main/examples', 'micropython-sensor-main/sensor']);
  const relative = paths.map(path => relativeToRoot(path, root));
  assert.deepEqual(relative, ['sensor/__init__.py', 'sensor/utils.py', 'examples/demo.py', 'setup.py']);
  assert.deepEqual(relative.map(selectedByDefault), [true, true, false, false]);
  // A zipped package or namespace package keeps its own directory.
  assert.equal(defaultArchiveRoot(['aioble/__init__.py', 'aioble/core.py']), '');
  assert.equal(defaultArchiveRoot(['umqtt/simple.py']), '');
  assert.equal(defaultArchiveRoot(['a.py', 'x-y/b.py']), '');
  assert.equal(relativeToRoot('other/a.py', 'pkg'), undefined);
});

const short = text => createHash('sha256').update(text).digest('hex').slice(0, 8);

function mockFetch(routes) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    const route = routes[url];
    if (route instanceof Error) throw route;
    if (route === undefined) return new Response('missing', { status: 404 });
    return new Response(typeof route === 'string' ? route : JSON.stringify(route), { status: 200 });
  };
  return { fetchImpl, calls };
}

test('curated TM1637 installs verified source and persists as a package', async () => {
  const entry = curatedPackages.find(item => item.name === 'tm1637');
  assert.equal(entry.files[0].path, 'tm1637.py');
  assert.match(entry.files[0].url, /\/[0-9a-f]{40}\/tm1637\.py$/);
  const source = 'class TM1637: pass\n';
  const sha256 = createHash('sha256').update(source).digest('hex');
  const fakeFetch = async (url, options) => {
    assert.equal(url, entry.files[0].url);
    assert.equal(options.credentials, 'omit');
    return new Response(source);
  };
  await assert.rejects(loadCuratedPackageFiles(entry, { fetch: fakeFetch }),
    error => code(error) === 'libraryIntegrityFailed');
  const libraries = await loadCuratedPackageFiles({
    ...entry, files: [{ ...entry.files[0], sha256 }],
  }, { fetch: fakeFetch });
  assert.deepEqual(libraries, [{ name: 'tm1637.py', source }]);
  const dependencies = [{ source: entry.source, name: entry.name, version: entry.version, files: ['tm1637.py'] }];
  assert.deepEqual(parseProject(JSON.stringify(createProject({}, null, libraries, dependencies))).dependencies, dependencies);
});

test('official index lists source packages with upstream homepages', async () => {
  const { fetchImpl, calls } = mockFetch({
    [`${micropythonIndex}/index.json`]: { v: 2, packages: [
      { name: 'ssd1306', version: '0.1.0', description: '', license: 'MIT', path: 'micropython/drivers/display/ssd1306', versions: { 6: ['0.1.0'], py: ['0.1.0'] } },
      { name: 'aioble', version: '0.6.2', description: 'BLE', license: 'MIT', path: 'micropython/bluetooth/aioble', versions: { py: ['0.6.2'] } },
      { name: 'mpy-only', version: '1.0', versions: { 6: ['1.0'] } },
      { name: 'odd', version: '1.0', path: '../x', versions: { py: ['1.0'] } },
    ] },
  });
  const packages = await loadPackageIndex({ fetch: fetchImpl });
  assert.deepEqual(packages.map(item => item.name), ['aioble', 'odd', 'ssd1306']);
  assert.equal(packages[2].homepage, 'https://github.com/micropython/micropython-lib/tree/master/micropython/drivers/display/ssd1306');
  assert.equal(packages[1].homepage, undefined);
  assert.equal(calls[0].options.credentials, 'omit');
  await assert.rejects(loadPackageIndex({ fetch: mockFetch({ [`${micropythonIndex}/index.json`]: { v: 2 } }).fetchImpl }),
    error => code(error) === 'libraryIndexInvalid');
});

test('package download keeps index paths and verifies content-addressed hashes', async () => {
  const init = '# aioble\n', core = 'import bluetooth\n';
  const routes = {
    [`${micropythonIndex}/package/py/aioble/0.6.2.json`]: { v: 1, version: '0.6.2', hashes: [['aioble/__init__.py', short(init)], ['aioble/core.py', short(core)]] },
    [`${micropythonIndex}/file/${short(init).slice(0, 2)}/${short(init)}`]: init,
    [`${micropythonIndex}/file/${short(core).slice(0, 2)}/${short(core)}`]: core,
  };
  assert.deepEqual(await loadPackageFiles('aioble', '0.6.2', { fetch: mockFetch(routes).fetchImpl }),
    [{ name: 'aioble/__init__.py', source: init }, { name: 'aioble/core.py', source: core }]);

  const tampered = { ...routes, [`${micropythonIndex}/file/${short(core).slice(0, 2)}/${short(core)}`]: 'import os\n' };
  await assert.rejects(loadPackageFiles('aioble', '0.6.2', { fetch: mockFetch(tampered).fetchImpl }),
    error => code(error) === 'libraryIntegrityFailed' && error.paths[0] === 'aioble/core.py');
  await assert.rejects(loadPackageFiles('missing', '1', { fetch: mockFetch(routes).fetchImpl }),
    error => code(error) === 'libraryHttpFailed' && error.detail === '404');
  const offline = mockFetch({ [`${micropythonIndex}/package/py/aioble/0.6.2.json`]: new TypeError('Failed to fetch') });
  await assert.rejects(loadPackageFiles('aioble', '0.6.2', { fetch: offline.fetchImpl }), error => code(error) === 'libraryNetworkFailed');
  const deps = { [`${micropythonIndex}/package/py/x/1.json`]: { v: 1, hashes: [['x.py', '12345678']], deps: [['y', 'latest']] } };
  await assert.rejects(loadPackageFiles('x', '1', { fetch: mockFetch(deps).fetchImpl }), error => code(error) === 'libraryDependenciesUnsupported');
  const unsafe = { [`${micropythonIndex}/package/py/x/1.json`]: { v: 1, hashes: [['../boot.py', '12345678']] } };
  await assert.rejects(loadPackageFiles('x', '1', { fetch: mockFetch(unsafe).fetchImpl }), error => code(error) === 'libraryPathInvalid');
  const encoded = mockFetch({});
  await assert.rejects(loadPackageFiles('a/b', '1?x', { fetch: encoded.fetchImpl }));
  assert.equal(encoded.calls[0].url, `${micropythonIndex}/package/py/a%2Fb/1%3Fx.json`);
});

// Records raw-REPL commands with decoded board paths, answering the probes deployProgram issues.
function board({ directories = true } = {}) {
  const log = [];
  const decode = command => command.replace(/b'((?:\\x[0-9a-f]{2})*)'\.decode\(\)/g, (_, hex) =>
    JSON.stringify(Buffer.from(hex.replaceAll('\\x', ''), 'hex').toString()));
  const execute = async command => {
    const text = decode(command);
    log.push(text);
    if (text.startsWith('import os, sys')) return directories ? '1 1\r\n' : '0 0\r\n';
    if (text.startsWith('paths = [p for p in sys.path')) return `${Buffer.from('/lib').toString('hex')}\r\n`;
    return '';
  };
  return { execute, log };
}

test('deployment creates package directories before files and writes main.py last', async () => {
  const { execute, log } = board();
  await deployProgram(execute, 'import aioble\n', [
    { name: 'aioble/__init__.py', source: '' },
    { name: 'aioble/core.py', source: 'x = 1' },
    { name: 'umqtt/simple.py', source: 'y = 2' },
  ]);
  const events = log.flatMap(text => {
    const mkdir = text.match(/os\.mkdir\("([^"]+)"\)\nelse/);
    if (mkdir) return [`mkdir ${mkdir[1]}`];
    const rename = text.match(/^os\.rename\("[^"]+", "([^"]+)"\)$/);
    return rename ? [`write ${rename[1]}`] : [];
  });
  assert.deepEqual(events, [
    'mkdir /lib/aioble', 'write /lib/aioble/__init__.py', 'write /lib/aioble/core.py',
    'mkdir /lib/umqtt', 'write /lib/umqtt/simple.py', 'write main.py',
  ]);
  assert.ok(log.some(text => text.includes(`assert mode & 0x4000, 'Not a directory: ' + "/lib/umqtt"`)));
});

test('deployment only reuses unchanged libraries from the current upload session', async () => {
  const { execute, log } = board();
  const uploadedLibraries = new Map();
  const libraries = [
    { name: 'pkg/same.py', source: '# 温度\n' },
    { name: 'pkg/changed.py', source: 'x = 0' },
    { name: 'pkg/removed.py', source: '' },
  ];
  const writes = () => log.flatMap(text => {
    const rename = text.match(/^os\.rename\("[^"]+", "([^"]+)"\)$/);
    return rename ? [rename[1]] : [];
  });
  await deployProgram(execute, 'import pkg\n', libraries, uploadedLibraries);
  assert.deepEqual(writes(), ['/lib/pkg/same.py', '/lib/pkg/changed.py', '/lib/pkg/removed.py', 'main.py']);

  log.length = 0;
  const modified = [libraries[0], { ...libraries[1], source: 'x = 1' }];
  await deployProgram(execute, 'import pkg\n', modified, uploadedLibraries);
  assert.deepEqual(writes(), ['/lib/pkg/changed.py', 'main.py']);
  const removals = () => log.flatMap(text => {
    const remove = text.match(/os\.remove\("(\/lib\/[^"]+\.py)"\)/);
    return remove ? [remove[1]] : [];
  });
  assert.deepEqual(removals(), ['/lib/pkg/removed.py']);
  assert.equal(uploadedLibraries.has('/lib/pkg/removed.py'), false);

  log.length = 0;
  await deployProgram(execute, 'pass', [], uploadedLibraries);
  assert.deepEqual(removals(), ['/lib/pkg/same.py', '/lib/pkg/changed.py']);
  assert.deepEqual(writes(), ['main.py']);

  log.length = 0;
  await deployProgram(execute, 'import pkg\n', modified, new Map());
  assert.deepEqual(removals(), []);
  assert.deepEqual(writes(), ['/lib/pkg/same.py', '/lib/pkg/changed.py', 'main.py']);
});

test('flat filesystems reject package paths before writing any file', async () => {
  const { execute, log } = board({ directories: false });
  await assert.rejects(deployProgram(execute, 'print(1)', [{ name: 'a.py', source: '' }, { name: 'pkg/b.py', source: '' }]),
    /no directories for package files: pkg\/b\.py/);
  assert.equal(log.length, 1);
  const flat = board({ directories: false });
  await deployProgram(flat.execute, 'print(1)', [{ name: 'a.py', source: '' }]);
  assert.ok(flat.log.some(text => text.includes('with open("a.py", \'wb\') as dst')));
  assert.ok(flat.log.some(text => text.includes('with open("main.py", \'wb\') as dst')));
  const invalid = board();
  await assert.rejects(deployProgram(invalid.execute, 'print(1)', [{ name: 'main.py', source: '' }]), /Invalid project library path/);
  assert.equal(invalid.log.length, 1);
});
