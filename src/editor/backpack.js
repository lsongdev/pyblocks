import { Backpack, backpackChange } from '@blockly/workspace-backpack';
import { backpackStore } from '../storage/backpack.js';

let pendingWrite = Promise.resolve();

// Preserve the plugin's native drag, context menu and flyout behavior.
export async function setupBackpack(workspace, { store = backpackStore, onError = console.error, signal } = {}) {
  const backpack = new Backpack(workspace, {
    skipSerializerRegistration: true,
    useFilledBackpackImage: true,
  });
  backpack.init();
  signal?.addEventListener('abort', () => {
    backpack.dispose();
    backpack.getFlyout()?.dispose();
  }, { once: true });

  let saved;
  try {
    await pendingWrite;
    const contents = await store.load();
    if (signal?.aborted) return backpack;
    backpack.setContents(contents);
    saved = JSON.stringify(backpack.getContents());
  } catch (error) {
    // Do not replace unreadable storage with an empty snapshot.
    if (!signal?.aborted) onError(error);
    return backpack;
  }

  workspace.addChangeListener(event => {
    if (signal?.aborted || event.type !== backpackChange) return;
    const contents = backpack.getContents();
    const snapshot = JSON.stringify(contents);
    // setContents also emits a change; loading must not write to storage.
    if (snapshot === saved) return;
    saved = snapshot;
    pendingWrite = pendingWrite.then(() => store.save(contents)).catch(error => {
      if (saved === snapshot) saved = undefined;
      if (!signal?.aborted) onError(error);
    });
  });
  return backpack;
}
