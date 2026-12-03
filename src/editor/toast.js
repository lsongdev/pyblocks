import { createToast as bindToast } from '@lsongdev/scripts/dom/toast.js';

// Keep localization and application status policy here; delegate presentation and timing.
export function createToast({ element, message, dismiss, translate, errors = new Set(), progress = new Set(), schedule, cancel }) {
  let current;
  const toast = bindToast({ element, message, dismiss, schedule, cancel, onClose() { current = undefined; } });
  function show(key, detail) {
    if (!key) return toast.clear();
    const error = errors.has(key);
    current = [key, detail];
    toast.show(translate(...current), { duration: error || progress.has(key) ? 0 : 3000, variant: error ? 'danger' : 'info' });
  }
  function render() {
    if (current) toast.update(translate(...current));
  }
  return { show, render, clear: toast.clear, dispose: toast.dispose, get key() { return current?.[0]; } };
}
