import { bindSplitter } from '@lsongdev/scripts/dom/resizable.js';

export function setupPanelResize(root) {
  const disposePanels = bindSplitter(root.querySelector('#panel-resizer'), {
    minBefore: 320,
    minAfter: 270,
    media: '(min-width: 761px)',
    storageKey: 'pyblocks.panel-width',
  });
  const disposeOutput = bindSplitter(root.querySelector('#output-resizer'), {
    axis: 'vertical',
    minBefore: 240,
    minAfter: 110,
    initialRatio: .60,
    storageKey: 'pyblocks.device-height',
  });
  return () => { disposePanels(); disposeOutput(); };
}
