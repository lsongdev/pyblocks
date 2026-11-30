import test from 'node:test';
import assert from 'node:assert/strict';
import { createProjectRepository } from '../src/project/repository.js';
import { openProjectSession } from '../src/project/session.js';
import { createProject } from '../src/project/storage.js';
import { openDatabase } from '../src/storage/indexeddb.js';

// Serialized, atomic in-memory store for testing domain logic independently of the browser.
function memory() {
  let records = new Map(), tail = Promise.resolve(), id=0, time=0;
  const open = async () => ({
    close() {},
    transaction(name, mode, work) {
      assert.equal(name,'projects');
      const task = tail.then(async () => {
        const next = structuredClone(records);
        const store = {
          get: async key => structuredClone(next.get(key)),
          getAll: async () => [...next.values()].map(x=>structuredClone(x)),
          add: async record => { assert.ok(!next.has(record.id)); next.set(record.id,structuredClone(record)); },
          put: async record => { next.set(record.id,structuredClone(record)); },
          delete: async key => { next.delete(key); },
        };
        const result = await work(store);
        if(mode==='readwrite') records=next;
        return result;
      });
      tail = task.catch(()=>{});
      return task;
    },
  });
  return createProjectRepository({open,now:()=>++time,uuid:()=>String(++id)});
}
const content = value => createProject({},value,[]);
test('repository CRUD preserves portable format, metadata and independent copies',async()=>{
  const repo=memory();
  const one=await repo.create(' First ',content('print(1)'));
  assert.equal(one.name,'First');
  assert.equal(one.revision,0);
  assert.equal((await repo.get(one.id)).project.manualCode,'print(1)');
  const two=await repo.duplicate(one.id,'Copy');
  assert.notEqual(two.id,one.id);
  await repo.rename(one.id,'Renamed');
  const saved=await repo.save(one.id,content('print(2)'),one.revision);
  assert.equal(saved.name,'Renamed');
  assert.equal(saved.revision,1);
  assert.equal((await repo.get(two.id)).project.manualCode,'print(1)');
  const metadata=await repo.list();
  assert.equal(metadata[0].id,one.id);
  assert.ok(!('project' in metadata[0]));
  await repo.remove(two.id);
  assert.equal(await repo.get(two.id),undefined);
  await assert.rejects(repo.create('  '),{code:'projectNameInvalid'});
  await assert.rejects(repo.create('invalid',{}),{code:'projectInvalid'});
});
test('revision conflicts and deletion are never silently overwritten',async()=>{
  const repo=memory(), record=await repo.create('A',content('old'));
  const first=await openProjectSession(record.id,{repository:repo});
  const second=await openProjectSession(record.id,{repository:repo});
  assert.equal(first.load().manualCode,'old');
  await Promise.all([first.save(content('one')),first.save(content('two'))]);
  assert.equal((await repo.get(record.id)).project.manualCode,'two');
  await assert.rejects(second.save(content('stale')),{code:'projectConflict'});
  await repo.remove(record.id);
  await assert.rejects(first.save(content('deleted')),{code:'projectNotFound'});
  assert.equal(await repo.get(record.id),undefined);
  await assert.rejects(openProjectSession(record.id,{repository:repo}),{code:'projectNotFound'});
});
test('standalone editor uses its independent draft, without accessing the repository',async()=>{
  let draft=content('draft');
  const session=await openProjectSession(null,{
    repository:{get:()=>assert.fail('must not access IndexedDB')},
    readDraft:()=>draft,writeDraft:project=>{draft=project;},
  });
  assert.equal(session.id,null);
  assert.equal(session.load().manualCode,'draft');
  assert.equal(session.save(content('changed')),undefined);
  assert.equal(draft.manualCode,'changed');
});
test('generic adapter resolves only after the transaction commits, and aborts on errors',async()=>{
  let tx, closed=false, upgraded=false;
  const factory={open(name,version){
    assert.equal(name,'test');assert.equal(version,1);
    const request={result:{
      close(){closed=true;},
      transaction(store,mode){
        assert.equal(store,'items');assert.equal(mode,'readwrite');
        tx={objectStore(){return {put(value){
          const r=new EventTarget();r.result=value;
          queueMicrotask(()=>r.dispatchEvent(new Event('success')));
          return r;
        }};},abort(){this.onabort();}};
        return tx;
      }
    }};
    queueMicrotask(()=>{request.onupgradeneeded({oldVersion:0});request.onsuccess();});
    return request;
  }};
  const db=await openDatabase('test',1,(_db,old)=>{assert.equal(old,0);upgraded=true;},factory);
  assert.equal(upgraded,true);
  let done=false;
  const result=db.transaction('items','readwrite',store=>store.put('a')).then(value=>{done=true;return value;});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(done,false);
  tx.oncomplete();
  assert.equal(await result,'a');
  await assert.rejects(db.transaction('items','readwrite',async()=>{throw new Error('abort me');}),/abort me/);
  db.close();assert.equal(closed,true);
});
