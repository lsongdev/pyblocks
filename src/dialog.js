import { confirmDialog, promptDialog } from '@lsongdev/scripts/dom/dialog.js';

function cancelText() {
  return document.documentElement.lang === 'zh-CN' ? '取消' : 'Cancel';
}

// Page cancellation is an ordinary dismissal in PyBlocks, not an error.
async function withPageLifetime(open, message, options, dismissed) {
  if (options.signal?.aborted) return dismissed;
  try {
    const result = await open(message, options);
    return options.signal?.aborted ? dismissed : result;
  } catch (error) {
    if (options.signal?.aborted) return dismissed;
    throw error;
  }
}

export function confirmAction(message, { title, signal, danger = false }) {
  return withPageLifetime(confirmDialog, message, {
    title, confirmText: title, cancelText: cancelText(), signal,
    ...(danger ? { confirmClass: 'button button-danger' } : {}),
  }, false);
}

export function promptAction(message, { title, value, signal }) {
  return withPageLifetime(promptDialog, message, {
    title, value, signal, cancelText: cancelText(),
    confirmText: document.documentElement.lang === 'zh-CN' ? '确定' : 'OK',
  }, null);
}
