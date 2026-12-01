// Browser client for the official MicroPython package index (mip v2), source (.py) variant only.
// https://docs.micropython.org/en/latest/reference/packages.html
import { LibraryError, decodeLibrarySource, isLibraryPath, maxLibraryFileBytes } from '../project/libraries.js';

export const micropythonIndex = 'https://micropython.org/pi/v2';
const homepageBase = 'https://github.com/micropython/micropython-lib/tree/master/';
const maxIndexBytes = 2 * 1024 * 1024;
const request = { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' };

export { default as curatedPackages } from './curated-packages.json' with { type: 'json' };

async function readLimited(response, limit) {
  const declared = Number(response.headers.get('content-length'));
  if (declared > limit) throw new LibraryError('libraryTooLarge');
  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > limit) throw new LibraryError('libraryTooLarge');
    return bytes;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > limit) {
      reader.cancel().catch(() => {});
      throw new LibraryError('libraryTooLarge');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

async function download(fetchImpl, url, limit, signal) {
  let response;
  try {
    response = await fetchImpl(url, { ...request, signal });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    // Browsers report CORS rejections and offline errors identically.
    throw new LibraryError('libraryNetworkFailed');
  }
  if (!response.ok) throw new LibraryError('libraryHttpFailed', [], String(response.status));
  return readLimited(response, limit);
}

async function downloadJSON(fetchImpl, url, limit, signal) {
  const bytes = await download(fetchImpl, url, limit, signal);
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new LibraryError('libraryIndexInvalid');
  }
}

const text = value => typeof value === 'string' ? value : '';

export async function loadPackageIndex({ fetch: fetchImpl = fetch, signal } = {}) {
  const index = await downloadJSON(fetchImpl, `${micropythonIndex}/index.json`, maxIndexBytes, signal);
  if (!Array.isArray(index?.packages)) throw new LibraryError('libraryIndexInvalid');
  return index.packages
    .filter(item => typeof item?.name === 'string' && item.name && typeof item.version === 'string' &&
      Array.isArray(item.versions?.py) && item.versions.py.includes(item.version))
    .map(item => ({
      name: item.name,
      version: item.version,
      description: text(item.description),
      license: text(item.license),
      author: text(item.author),
      homepage: typeof item.path === 'string' && /^[\w./-]+$/.test(item.path) && !item.path.split('/').includes('..')
        ? homepageBase + item.path : undefined,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function sha256Hex(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function loadCuratedPackageFiles(entry, { fetch: fetchImpl = fetch, signal } = {}) {
  const files = [];
  for (const { path, url, sha256 } of entry.files) {
    const bytes = await download(fetchImpl, url, maxLibraryFileBytes, signal);
    if (await sha256Hex(bytes) !== sha256) throw new LibraryError('libraryIntegrityFailed', [path]);
    files.push({ name: path, source: decodeLibrarySource(bytes, path) });
  }
  return files;
}

// Downloads every source file of one package version and verifies each content-addressed hash.
export async function loadPackageFiles(name, version, { fetch: fetchImpl = fetch, signal } = {}) {
  const url = `${micropythonIndex}/package/py/${encodeURIComponent(name)}/${encodeURIComponent(version)}.json`;
  const manifest = await downloadJSON(fetchImpl, url, maxIndexBytes, signal);
  const hashes = manifest?.hashes;
  if (manifest?.v !== 1 || !Array.isArray(hashes) || !hashes.length ||
      hashes.some(entry => !Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== 'string' ||
        !/^[0-9a-f]{8,64}$/.test(entry[1]))) {
    throw new LibraryError('libraryIndexInvalid');
  }
  // The index resolves requirements into hashes. Remote package dependencies would need mip itself.
  if (Array.isArray(manifest.deps) && manifest.deps.length) throw new LibraryError('libraryDependenciesUnsupported', [name]);
  const invalid = hashes.map(([path]) => path).filter(path => !isLibraryPath(path));
  if (invalid.length) throw new LibraryError('libraryPathInvalid', invalid);
  const files = [];
  for (const [path, hash] of hashes) {
    const bytes = await download(fetchImpl, `${micropythonIndex}/file/${hash.slice(0, 2)}/${hash}`, maxLibraryFileBytes, signal);
    if (!(await sha256Hex(bytes)).startsWith(hash)) throw new LibraryError('libraryIntegrityFailed', [path]);
    files.push({ name: path, source: decodeLibrarySource(bytes, path) });
  }
  return files;
}
