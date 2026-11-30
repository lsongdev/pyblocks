// A replaceable notification: progress and errors persist; acknowledgments expire.
export function createToast({ element, message, dismiss, translate, errors = new Set(), progress = new Set(), schedule = setTimeout, cancel = clearTimeout }) {
  let current;
  let timer;
  function clear() {
    if (timer !== undefined) cancel(timer);
    timer = undefined;
    current = undefined;
    render();
  }
  function render() {
    element.hidden = !current;
    message.textContent = current ? translate(...current) : '';
    element.classList.toggle('error', Boolean(current && errors.has(current[0])));
  }
  function show(key, detail) {
    clear();
    if (!key) return;
    current = [key, detail];
    render();
    if (!errors.has(key) && !progress.has(key)) timer = schedule(clear, 3000);
  }
  dismiss.addEventListener('click', clear);
  return { show, render, clear, get key() { return current?.[0]; } };
}
