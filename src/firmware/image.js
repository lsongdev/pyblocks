// Read the same-origin, build-time downloaded image, or a local copy.
// Verify the pinned SHA-256 in either case before any flash operation.
export async function fetchImage({ file: name, sha256 }, file, request = globalThis.fetch, baseURL = globalThis.document?.baseURI) {
  let bytes;
  if (file) {
    bytes = await file.arrayBuffer();
  } else {
    let response;
    try {
      response = await request(new URL(`firmware/${name}`, baseURL).href, { mode: 'same-origin', credentials: 'omit' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      bytes = await response.arrayBuffer();
    } catch (cause) {
      throw new FirmwareDownloadError(cause);
    }
  }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const actual = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
  if (actual !== sha256) throw new Error('Firmware checksum mismatch.');
  return bytes;
}

export class FirmwareDownloadError extends Error {
  constructor(cause) {
    super(cause.message, { cause });
    this.name = 'FirmwareDownloadError';
  }
}
