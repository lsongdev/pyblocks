import test from 'node:test';
import assert from 'node:assert/strict';
import { createProjectRepository } from '../src/project/repository.js';
import { newProject, projectIdentity, projectURL } from '../src/project/identity.js';
import { createProject, parseProject, projectFilename, projectNameFromFilename, PROJECT_EXTENSION } from '../src/project/storage.js';
import { openDatabase } from '../src/storage/indexeddb.js';

// Serialized, atomic in-memory store for testing domain logic independently of the browser.
function memory() {
  let records = new Map(), tail = Promise.resolve(), time=0;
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
  return createProjectRepository({open,now:()=>++time});
}
const content = value => createProject({},value,[]);
test('shared save/load accepts metadata-only creation and updates without losing program content',async()=>{
  const repo=memory();
  const one=await repo.save({id:'build-robot',name:'build-robot',revision:null});
  assert.equal(one.name,one.id);
  assert.deepEqual(one.project,createProject({}));
  const edited=await repo.save({id:one.id,project:content('print(1)'),revision:one.revision});
  const renamed=await repo.save({id:one.id,name:' Robot ',revision:edited.revision});
  assert.equal(renamed.id,one.id);
  assert.equal(renamed.name,'Robot');
  assert.equal(renamed.project.manualCode,'print(1)');
  const copy=await newProject(repo,{identity:{id:'draw-star',name:'draw-star'},name:'Copy',project:renamed.project});
  assert.notEqual(copy.id,one.id);
  await repo.save({id:one.id,project:content('print(2)'),revision:renamed.revision});
  assert.equal((await repo.load(copy.id)).project.manualCode,'print(1)');
  const metadata=await repo.list();
  assert.equal(metadata[0].id,one.id);
  assert.ok(!('project' in metadata[0]));
  await assert.rejects(repo.save({id:'invalid',name:'  ',revision:null}),{code:'projectNameInvalid'});
  await assert.rejects(repo.save({id:'invalid',project:{},revision:null}),{code:'projectInvalid'});
});
test('readable default identity is the initial name and collisions never overwrite existing projects',async()=>{
  const repo=memory(), identity=projectIdentity(()=>0);
  assert.deepEqual(identity,{id:'create-ideas',name:'create-ideas'});
  const first=await newProject(repo,{identity});
  const second=await newProject(repo,{identity});
  assert.equal(first.id,identity.id);
  assert.equal(first.name,first.id);
  assert.equal(second.name,second.id);
  assert.notEqual(second.id,first.id);
  assert.match(second.id,/^[a-z]+-[a-z]+-[0-9a-f]{8}$/);
  assert.deepEqual(await repo.load(first.id),first);
  assert.equal(projectURL(first.id,'https://example.org/pyblocks/editor.html').href,'https://example.org/pyblocks/editor.html?id=create-ideas');
});
test('stale metadata/content updates, duplicate IDs and deleted records are rejected',async()=>{
  const repo=memory(), first=await repo.save({id:'blink-star',name:'blink-star',revision:null});
  await assert.rejects(repo.save({id:first.id,revision:null}),{code:'projectIdExists'});
  const results=await Promise.allSettled([
    repo.save({id:first.id,project:content('one'),revision:first.revision}),
    repo.save({id:first.id,name:'new name',revision:first.revision}),
  ]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(results.find(r=>r.status==='rejected').reason.code,'projectConflict');
  const current=await repo.load(first.id);
  await repo.remove(first.id);
  await assert.rejects(repo.save({id:first.id,project:content('deleted'),revision:current.revision}),{code:'projectNotFound'});
  assert.equal(await repo.load(first.id),undefined);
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

test('generated project identities are topic-neutral across the word lists',()=>{
  const verbs = new Set(), nouns = new Set();
  for (let i=0;i<120;i++) {
    const {id,name}=projectIdentity(()=>i/120);
    assert.equal(name,id);
    assert.match(id,/^[a-z]+-[a-z]+$/);
    const [verb,noun]=id.split('-');
    verbs.add(verb); nouns.add(noun);
  }
  assert.equal(verbs.size,12);
  assert.deepEqual([...nouns],['ideas','concepts','patterns','possibilities','approaches','designs','solutions','projects','experiments','variations','examples','prototypes']);
});

test('portable project filenames use the PyBlocks extension without changing JSON format',()=>{
  assert.equal(PROJECT_EXTENSION,'.pyblocks.json');
  assert.equal(projectFilename(' My robot '),'My robot.pyblocks.json');
  assert.equal(projectFilename('a/b:c*?'),'a_b_c__.pyblocks.json');
  assert.equal(projectFilename('','create-ideas'),'create-ideas.pyblocks.json');
  assert.equal(projectNameFromFilename('My robot.pyblocks.json'),'My robot');
  assert.equal(projectNameFromFilename('My robot.PYBLOCKS.JSON'),'My robot');
  assert.equal(projectNameFromFilename('My robot.blockly.json'),'My robot');
  assert.equal(projectNameFromFilename('My robot.json'),'My robot');
  const project=createProject({blocks:{languageVersion:0,blocks:[]}});
  assert.deepEqual(parseProject(JSON.stringify(project)),project);
});
