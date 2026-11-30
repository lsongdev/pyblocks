# Project management

## Product behavior

Three static pages, no framework or backend. `projects.html` lists named projects, creates blank ones, imports/exports portable JSON, renames, duplicates and deletes them. Each record links to `editor.html?id=<id>`. The editor can still be opened directly with no ID; that is the independent, original localStorage draft. The homepage offers both paths. A user does not need to create a project or select a board before programming.

The editor's **Save as Project** action creates a named snapshot in IndexedDB and leaves the current editing session unchanged. **Save Project** still exports portable JSON; **Open Project** imports into the current workspace (and saves into the current session). The standalone draft is never automatically migrated, overwritten or deleted by the manager. A draft can be copied explicitly. The manager does not load Blockly or device code and does not instantiate the editor.

## Layers

```
projects.html -> src/projects/app.js ----+
                                          v
editor.html -> src/editor/app.js -> src/project/session.js
                    |                     |
                    +---------> src/project/repository.js
                                          |
                              src/storage/indexeddb.js
                                          |
                                       IndexedDB
```

The diagram omits the draft path: no-ID session uses the existing `readAutosave/writeAutosave` functions directly. `src/project/storage.js` owns portable format validation, not UI or IndexedDB. No page imports another page's UI. Both named and draft projects use format version 1: workspace, manualCode and libraries. The manager stores project metadata separately from that content.

### Generic database API

```js
const db = await openDatabase('example', 1, db => {
  db.createObjectStore('items', { keyPath: 'id' });
});
try {
  await db.transaction('items', 'readwrite', async store => {
    const item = await store.get('a');
    await store.put({ ...item, id: 'a', value: 1 });
  });
} finally {
  db.close();
}
```

The generic adapter wraps native open, upgrade, request and transaction lifecycle. Store operations are `get/getAll/add/put/delete`. A successful request is not yet a committed transaction: the wrapper waits for transaction completion. Callback errors abort the transaction; only await requests belonging to that transaction, not external work. The adapter has no PyBlocks schema or project-specific dependencies.

### Repository API

```js
const record = await projects.create('My project', project);
const metadata = await projects.list();
const current = await projects.get(record.id);
await projects.save(current.id, nextProject, current.revision);
await projects.rename(record.id, 'New name');
await projects.duplicate(record.id, 'Copy');
await projects.remove(record.id);
```

The database is `pyblocks`, version 1, object store `projects` keyed by UUID. A record is `{id,name,createdAt,updatedAt,revision,project}`. List returns metadata sorted by most recently updated. Get returns undefined if absent. Content saves compare the expected revision and increment it in the same readwrite transaction; renaming preserves the content revision. A deleted record cannot be recreated by a stale save. All user-provided names and imported contents are validated. Export excludes repository metadata and works with existing editor imports.

### Editor session

`openProjectSession(id)` returns a small load/save interface, plus name and ID. No-ID sessions never open IndexedDB. A named session obtains the record before editor initialization and serializes async writes against its current content revision. A missing/unavailable project does not silently fall back to the draft: the editor shows a blank workspace and a visible storage error, allowing export or saving a new copy if available. Changes in another tab cause a conflict instead of being overwritten. Refresh/reopen the project to use its latest version; save a copy first if needed.

Autosave is debounced; explicit navigation to the homepage or manager flushes pending changes, and visibility/pagehide provide best-effort saves. The browser's beforeunload warning protects unsaved changes where supported. Browser termination can interrupt an async write; exporting backups remains important. The manager refreshes its list on focus and restored page navigation. It does not guarantee live synchronization while both tabs remain open. Renames in another tab appear in the editor after reopening.

## Scope and testing

Local only; no cloud synchronization, account requirement, mandatory project selection, device identity, or automatic legacy-data migration. Browser storage is origin-scoped, can be cleared, and is not a backup. Tests exercise storage adapter transaction completion and failure, repository operations, missing/deleted records, revision conflicts, draft independence, session write order, and page wiring. Real-browser IndexedDB and multi-tab/PWA behavior still require verification.
