// Download the pinned upstream image directly. A local copy of the exact
// same image is an alternative when an upstream server does not allow CORS.
export async function fetchImage({ url, sha256 }, file, request = globalThis.fetch) {
  let bytes;
  if (file) {
    bytes = await file.arrayBuffer();
  } else {
    let response;
    try {
      response = await request(url, { mode: 'cors', credentials: 'omit' });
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
