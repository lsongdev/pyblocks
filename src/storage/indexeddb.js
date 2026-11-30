// Small IndexedDB adapter; no application schema or domain objects.
const requestResult = request => new Promise((resolve, reject) => {
  request.addEventListener('success', () => resolve(request.result), { once: true });
  request.addEventListener('error', () => reject(request.error), { once: true });
});

export function openDatabase(name, version, upgrade, factory = globalThis.indexedDB) {
  return new Promise((resolve, reject) => {
    if (!factory) throw new Error('IndexedDB unavailable');
    const request = factory.open(name, version);
    let blocked = false;
    let upgradeError;
    request.onupgradeneeded = event => {
      try { upgrade(request.result, event.oldVersion, request.transaction); }
      catch (error) { upgradeError = error; request.transaction.abort(); }
    };
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Database upgrade blocked by another tab'));
    };
    request.onerror = () => reject(upgradeError ?? request.error);
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) { db.close(); return; }
      db.onversionchange = () => db.close();
      resolve({
        close: () => db.close(),
        async transaction(name, mode, work) {
          const tx = db.transaction(name, mode);
          const done = new Promise((resolve, reject) => {
            tx.oncomplete = resolve;
            tx.onabort = () => reject(tx.error ?? new Error('Transaction aborted'));
          });
          // Observe early aborts even while a request or callback is pending.
          done.catch(() => {});
          const store = tx.objectStore(name);
          const api = {
            get: key => requestResult(store.get(key)),
            getAll: () => requestResult(store.getAll()),
            add: value => requestResult(store.add(value)),
            put: value => requestResult(store.put(value)),
            delete: key => requestResult(store.delete(key)),
          };
          try {
            // Only await requests from this transaction inside work.
            const result = await work(api);
            await done;
            return result;
          } catch (error) {
            try { tx.abort(); } catch {}
            await done.catch(() => {});
            throw error;
          }
        },
      });
    };
  });
}
