import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fetchImage, FirmwareDownloadError } from '../src/firmware/image.js';
const bytes=new Uint8Array([1,2,3]);
const image={url:'https://micropython.org/resources/firmware/test.bin',file:'test.bin',sha256:createHash('sha256').update(bytes).digest('hex')};
const baseURL='https://example.org/pyblocks/';
test('firmware is fetched from the deployment subpath, never upstream',async()=>{
  let calls=0;
  const actual=await fetchImage(image,undefined,async(url,options)=>{
    calls++;
    assert.equal(url,baseURL+'firmware/'+image.file);
    assert.deepEqual(options,{mode:'same-origin',credentials:'omit'});
    return new Response(bytes);
  },baseURL);
  assert.equal(calls,1);
  assert.deepEqual(new Uint8Array(actual),bytes);
});
test('local firmware uses the identical checksum and does not make a network request',async()=>{
  const noFetch=()=>assert.fail('must not fetch');
  assert.deepEqual(new Uint8Array(await fetchImage(image,new Blob([bytes]),noFetch)),bytes);
  await assert.rejects(fetchImage(image,new Blob(['wrong']),noFetch),/checksum mismatch/);
  await assert.rejects(fetchImage(image,undefined,async()=>new Response('wrong'),baseURL),/checksum mismatch/);
});
test('HTTP and browser network failures are actionable download errors',async()=>{
  await assert.rejects(fetchImage(image,undefined,async()=>new Response('',{status:404}),baseURL),e=>e instanceof FirmwareDownloadError && /404/.test(e.message));
  await assert.rejects(fetchImage(image,undefined,async()=>{throw new TypeError('Failed to fetch');},baseURL),FirmwareDownloadError);
});
test('all catalog images use original HTTPS sources and pinned SHA-256 hashes',()=>{
  const manifest=JSON.parse(readFileSync(new URL('../src/firmware/images.json',import.meta.url)));
  for(const image of Object.values(manifest)){
    const url=new URL(image.url);
    assert.equal(url.protocol,'https:');
    assert.ok(['micropython.org','raw.githubusercontent.com','github.com'].includes(url.hostname));
    assert.match(image.sha256,/^[0-9a-f]{64}$/);
  }
});

test('npm build and development prepare firmware and build checks deployed files',()=>{
  const scripts=JSON.parse(readFileSync(new URL('../package.json',import.meta.url))).scripts;
  assert.equal(scripts['prepare:firmware'],'node tools/prepare-firmware.js');
  assert.equal(scripts.prebuild,'npm run prepare:firmware');
  assert.equal(scripts.predev,'npm run prepare:firmware');
  assert.equal(scripts.postbuild,'node tools/prepare-firmware.js --check-dist');
});
