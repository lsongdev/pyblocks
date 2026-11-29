import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fetchImage, FirmwareDownloadError } from '../src/firmware/image.js';
const bytes=new Uint8Array([1,2,3]);
const image={url:'https://micropython.org/resources/firmware/test.bin',file:'test.bin',sha256:createHash('sha256').update(bytes).digest('hex')};
test('firmware is fetched from the upstream URL, never relative to the app',async()=>{
  let calls=0;
  const actual=await fetchImage(image,undefined,async(url,options)=>{
    calls++;
    assert.equal(url,image.url);
    assert.deepEqual(options,{mode:'cors',credentials:'omit'});
    return new Response(bytes);
  });
  assert.equal(calls,1);
  assert.deepEqual(new Uint8Array(actual),bytes);
});
test('local firmware uses the identical checksum and does not make a network request',async()=>{
  const noFetch=()=>assert.fail('must not fetch');
  assert.deepEqual(new Uint8Array(await fetchImage(image,new Blob([bytes]),noFetch)),bytes);
  await assert.rejects(fetchImage(image,new Blob(['wrong']),noFetch),/checksum mismatch/);
  await assert.rejects(fetchImage(image,undefined,async()=>new Response('wrong')),/checksum mismatch/);
});
test('HTTP and browser network failures are actionable download errors',async()=>{
  await assert.rejects(fetchImage(image,undefined,async()=>new Response('',{status:404})),e=>e instanceof FirmwareDownloadError && /404/.test(e.message));
  await assert.rejects(fetchImage(image,undefined,async()=>{throw new TypeError('Failed to fetch');}),FirmwareDownloadError);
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
