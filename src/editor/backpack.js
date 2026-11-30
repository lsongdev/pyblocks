import { Backpack, backpackChange } from '@blockly/workspace-backpack';
import { backpackStore } from '../storage/backpack.js';

// Preserve the plugin's native drag, context menu and flyout behavior.
export async function setupBackpack(workspace, { store = backpackStore, onError = console.error } = {}) {
  const backpack = new Backpack(workspace, {
    skipSerializerRegistration: true,
    useFilledBackpackImage: true,
  });
  backpack.init();

  let saved;
  try {
    backpack.setContents(await store.load());
    saved = JSON.stringify(backpack.getContents());
  } catch (error) {
    // Do not replace unreadable storage with an empty snapshot.
    onError(error);
    return backpack;
  }

  let tail = Promise.resolve();
  workspace.addChangeListener(event => {
    if (event.type !== backpackChange) return;
    const contents = backpack.getContents();
    const snapshot = JSON.stringify(contents);
    // setContents also emits a change; loading must not write to storage.
    if (snapshot === saved) return;
    saved = snapshot;
    tail = tail.then(() => store.save(contents)).catch(error => {
      if (saved === snapshot) saved = undefined;
      onError(error);
    });
  });
  return backpack;
}
