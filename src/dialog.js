import { confirmDialog } from '@lsongdev/scripts/dom/dialog.js';

// Use the shared native modal with application styling and page cancellation.
export async function confirmAction(message, { title, confirmText, cancelText, signal, danger = false }) {
  if (signal?.aborted) return false;
  const content = document.createElement('p');
  content.className = 'confirmation-message';
  content.textContent = message;
  try {
    const result = confirmDialog(content, {
      title, confirmText, cancelText, signal,
      confirmClass: danger ? 'button button-danger' : 'button button-primary',
      cancelClass: 'button button-secondary',
    });
    content.closest('dialog')?.setAttribute('aria-label', title);
    return await result && !signal?.aborted;
  } catch (error) {
    if (signal?.aborted) return false;
    throw error;
  }
}
