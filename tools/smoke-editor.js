// Test the actual production bundle in Chromium, without adding a runtime dependency.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { preview } from 'vite';

async function until(check, label, timeout = 30_000) {
  const deadline = Date.now() + timeout;
  do {
    const result = await check();
    if (result) return result;
    await sleep(100);
  } while (Date.now() < deadline);
  throw new Error('Timed out: ' + label);
}

const profile = await mkdtemp(join(tmpdir(), 'pyblocks-browser-'));
let server, chrome, socket;
try {
  const base = '/pyblocks/';
  server = await preview({ base, preview: { host: '127.0.0.1', port: 0 } });
  const site = 'http://127.0.0.1:' + server.httpServer.address().port + base;
  chrome = spawn(process.env.CHROME_BIN || 'google-chrome', [
    '--headless', '--no-sandbox', '--disable-dev-shm-usage', '--no-first-run',
    '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
  ], { stdio: 'ignore' });
  let launchError;
  chrome.on('error', error => { launchError = error; });
  const port = await until(async () => {
    if (launchError) throw launchError;
    if (chrome.exitCode !== null) throw new Error('Chrome exited: ' + chrome.exitCode);
    try { return (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }, 'Chrome debugging port');
  const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const page = targets.find(target => target.type === 'page');
  if (!page) throw new Error('No browser page');
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  const pending = new Map();
  const exceptions = [];
  let sequence = 0;
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') {
      const details = message.params.exceptionDetails;
      exceptions.push(details.exception?.description || details.text);
    }
    if (message.method === 'Page.javascriptDialogOpening') {
      exceptions.push('Unexpected browser dialog: ' + message.params.message);
      void command('Page.handleJavaScriptDialog', { accept: false });
    }
    const request = pending.get(message.id);
    if (request) {
      pending.delete(message.id);
      if (message.error) request.reject(new Error(message.error.message));
      else request.resolve(message.result);
    }
  });
  function command(method, params = {}) {
    const id = ++sequence;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  await command('Runtime.enable');
  await command('Page.enable');
  await command('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await command('Page.navigate', { url: site + '#/editor' });
  // Page.reload may return while the old document is still active. Wait for a new
  // frame loader before polling the new page, including when the network is offline.
  async function reload() {
    const previous = (await command('Page.getFrameTree')).frameTree.frame.loaderId;
    await command('Page.reload');
    await until(async () => {
      const current = (await command('Page.getFrameTree')).frameTree.frame.loaderId;
      return current !== previous;
    }, 'new document after reload');
  }
  async function ready() {
    return until(async () => {
      if (exceptions.length) throw new Error(exceptions.join('\n'));
      const result = await command('Runtime.evaluate', {
        expression: "document.querySelector('#workspace .blocklySvg') && document.querySelector('#editor-panels')?.inert === false && document.querySelector('#python') && new URLSearchParams(location.hash.split('?')[1]).get('id')",
        returnByValue: true,
      });
      return result.result?.value;
    }, 'editor workspace');
  }
  const id = await ready();
  if (!/^[a-z]+-[a-z]+(?:-[0-9a-f]{8})?$/.test(id)) throw new Error('Unexpected project ID: ' + id);
  // Reload the actual ID URL to exercise the existing-project startup path.
  await reload();
  if (await ready() !== id) throw new Error('Editor changed project ID');
  async function evaluate(expression) {
    const result = await command('Runtime.evaluate', { expression, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }
  for (const [handle, panel, dimension, key, storage] of [
    ['panel-resizer', 'blocks-panel', 'width', 'ArrowLeft', 'pyblocks.panel-width'],
    ['output-resizer', 'device-panel', 'height', 'ArrowUp', 'pyblocks.device-height'],
  ]) {
    await until(() => evaluate(`document.getElementById('${handle}')?.hasAttribute('aria-valuenow')`), handle + ' initialized');
    const result = await evaluate(`(() => {
      const handle = document.getElementById('${handle}');
      const panel = document.getElementById('${panel}');
      const before = panel.getBoundingClientRect().${dimension};
      handle.dispatchEvent(new KeyboardEvent('keydown', {key: '${key}', bubbles: true, cancelable: true}));
      return {before, after: panel.getBoundingClientRect().${dimension}, saved: localStorage.getItem('${storage}')};
    })()`);
    if (!(result.before - result.after > 1 && result.saved !== null)) {
      throw new Error(handle + ' failed to resize: ' + JSON.stringify(result));
    }
    const rect = await evaluate(`(() => {
      const r = document.getElementById('${handle}').getBoundingClientRect();
      return { x: r.x+r.width/2, y: r.y+r.height/2, before: document.getElementById('${panel}').getBoundingClientRect().${dimension} };
    })()`);
    await command('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', buttons: 1, clickCount: 1 });
    const x = rect.x - (dimension === 'width' ? 24 : 0);
    const y = rect.y - (dimension === 'height' ? 24 : 0);
    await command('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 });
    await command('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    const after = await evaluate(`document.getElementById('${panel}').getBoundingClientRect().${dimension}`);
    if (!(rect.before - after > 1)) throw new Error(handle + ' failed pointer drag: ' + rect.before + ' → ' + after);
  }
  async function checkOutputLayout() {
    // Let the splitter recalculate after the viewport changes.
    await until(() => evaluate(`(() => {
        const get = id => document.getElementById(id);
        const box = element => element.getBoundingClientRect();
        const clear = get('serial-clear');
        const consoleBody = box(clear.parentElement);
        const button = box(clear);
        const body = box(get('code-body'));
        const code = box(get('python'));
        const clearInConsole = clear.offsetParent === clear.parentElement &&
          button.top >= consoleBody.top && button.bottom <= consoleBody.bottom &&
          button.left >= consoleBody.left && button.right <= consoleBody.right;
        const codeFillsBody = code.height > 0 && Math.abs(code.height - body.height) < 1 &&
          Math.abs(code.width - body.width) < 1;
        return clearInConsole && codeFillsBody;
      })()`), 'clear button inside console and code filling its panel', 3000);
  }

  await checkOutputLayout();
  await command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await checkOutputLayout();
  await evaluate("document.querySelector('#toggle-code').click()");
  if (!await evaluate("document.querySelector('#code-body').hidden && document.querySelector('#output-resizer').hidden")) {
    throw new Error('Collapsing code did not hide the editor and its splitter');
  }
  await evaluate("document.querySelector('#toggle-code').click()");
  await checkOutputLayout();
  await command('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  if (exceptions.length) throw new Error(exceptions.join('\n'));
  console.log('Production editor and both splitters initialized successfully: ' + id);

  async function check(expression, label) {
    return until(async () => {
      if (exceptions.length) throw new Error(exceptions.join('\n'));
      return evaluate(expression);
    }, label);
  }

  await evaluate(`document.querySelector('#open-firmware').focus();
    document.querySelector('#open-firmware').click()`);
  await check("document.querySelector('#firmware-dialog.dialog[open]') && document.activeElement === document.querySelector('#firmware-family input:checked')", 'shared firmware modal opens with focused family');
  await evaluate("document.querySelector('#firmware-close').click()");
  await check("!document.querySelector('#firmware-dialog[open]') && document.activeElement === document.querySelector('#open-firmware')", 'firmware modal closes and restores focus');

  await evaluate(`window.editorNavigationMarker = true;
    document.querySelector('#toggle-language').click();
    if (document.querySelector('.editor').dataset.theme !== 'dark') document.querySelector('#toggle-theme').click();
    const name = document.querySelector('#project-name');
    name.value = 'Saved on leaving';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('.app-brand').click()`);
  await check(`window.editorNavigationMarker && !document.querySelector('#workspace') && document.documentElement.lang === 'zh-CN' && document.documentElement.dataset.theme === 'dark' &&
    document.querySelector('#hero-title')?.textContent.includes('让硬件动起来')`, 'homepage preferences');
  await evaluate("document.querySelector('#language').click()");
  await check(`document.documentElement.lang === 'en' && localStorage.getItem('pyblocks.language') === 'en' &&
    document.querySelector('#hero-title')?.textContent.includes('Build with blocks')`, 'language switch');
  await check(`[...document.querySelectorAll('a.button-primary')].map(a => a.href).join('|') ===
    ${JSON.stringify([site + '#/editor', site + '#/editor', site + '#/projects'].join('|'))}`, 'homepage calls to action');

  await evaluate("window.siteNavigationMarker = true; document.querySelector('.closing a').click()");
  await check(`window.siteNavigationMarker && location.hash === '#/projects' &&
    document.querySelector('h1')?.textContent === 'My Projects' &&
    document.querySelector('.project h2 a')?.textContent === 'Saved on leaving' &&
    document.querySelector('.project h2 a')?.href === ${JSON.stringify(site + '#/editor?id=' + id)} &&
    document.querySelector('.project-preview')?.href === document.querySelector('.project h2 a')?.href`, 'projects route and editor links');
  await evaluate("history.back()");
  await check("window.siteNavigationMarker && document.querySelector('#hero-title')", 'back to homepage');
  await evaluate("history.forward()");
  await check("window.siteNavigationMarker && document.querySelector('.project')", 'forward to project management');
  await evaluate("document.querySelector('nav a').click()");
  await check("window.siteNavigationMarker && location.hash === '#features' && Math.abs(document.querySelector('#features').getBoundingClientRect().top) < 2", 'homepage section from projects');

  await command('Page.navigate', { url: site + 'index.html#/projects' });
  await check("document.querySelector('.project') && !document.querySelector('#new').disabled", 'direct project entry');

  async function click(selector) {
    const rect = await evaluate(`(() => {
      const node = document.querySelector(${JSON.stringify(selector)});
      node.scrollIntoView({ block: 'nearest' });
      const r = node.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    await command('Input.dispatchMouseEvent', { type: 'mousePressed', ...rect, button: 'left', buttons: 1, clickCount: 1 });
    await command('Input.dispatchMouseEvent', { type: 'mouseReleased', ...rect, button: 'left', buttons: 0, clickCount: 1 });
  }
  const menuOpen = "!!document.querySelector('.project-actions:popover-open')";
  await click('.project-menu-trigger');
  await check(menuOpen, 'native project menu opens');
  await evaluate("document.querySelector('.project-actions:popover-open button').focus()");
  await command('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await check("!" + menuOpen + " && document.activeElement === document.querySelector('.project-menu-trigger')", 'Escape closes menu and restores focus');
  await click('.project-menu-trigger');
  await check(menuOpen, 'reopen project menu');
  await click('h1');
  await check("!" + menuOpen, 'outside click closes native project menu');
  await click('.project-menu-trigger');
  await check(menuOpen, 'reopen for rename');
  if (await evaluate("Array.from(document.querySelectorAll('.project-actions:popover-open button'), button => button.textContent).join(',')") !== 'Rename,Duplicate,Export,Delete') {
    throw new Error('Project actions are missing');
  }
  await click('.project-actions:popover-open button');
  await check("document.querySelector('dialog.dialog[open] input') === document.activeElement", 'rename prompt focuses input');
  await evaluate(`document.querySelector('dialog.dialog[open] input').value = 'Smoke test project';
    document.querySelector('dialog.dialog[open] button[value=confirm]').click()`);
  await check("document.querySelector('.project h2')?.textContent === 'Smoke test project' && !document.querySelector('#import').disabled", 'rename via project menu');
  await evaluate(`const search = document.querySelector('#search'); search.value = 'does not match';
    search.dispatchEvent(new Event('input', { bubbles: true }))`);
  await check("document.querySelector('#empty h2')?.textContent === 'No matching projects'", 'project search and empty state');
  await evaluate("search.value = ''; search.dispatchEvent(new Event('input', { bubbles: true }))");
  await check("document.querySelector('#count').textContent === '1 project'", 'reset project search');
  const openDuplicate = `document.querySelector('.project-menu-trigger').click();
    document.querySelectorAll('.project-actions:popover-open button')[1].click()`;
  await evaluate(openDuplicate);
  await check("!!document.querySelector('dialog.dialog[open] input')", 'duplicate prompt');
  await evaluate("document.querySelector('dialog.dialog[open] button[value=cancel]').click()");
  await check("!document.querySelector('dialog.dialog[open]') && document.querySelector('#count').textContent === '1 project' && !document.querySelector('#import').disabled", 'cancel duplication');
  await evaluate(openDuplicate);
  await check("!!document.querySelector('dialog.dialog[open] input')", 'reopen duplicate prompt');
  await evaluate(`document.querySelector('dialog.dialog[open] input').value = 'Project copy';
    document.querySelector('dialog.dialog[open] button[value=confirm]').click()`);
  await check("document.querySelector('#count').textContent === '2 projects' && !document.querySelector('#import').disabled", 'duplicate project');

  await evaluate(`(() => {
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (!this.download) return click.call(this);
      window.exportedProject = fetch(this.href).then(response => response.blob()).then(blob => ({ blob, name: this.download }));
      HTMLAnchorElement.prototype.click = click;
    };
    document.querySelector('.project-menu-trigger').click();
    document.querySelectorAll('.project-actions:popover-open button')[2].click();
  })()`);
  await check("window.exportedProject && !document.querySelector('#import').disabled", 'export project');
  await evaluate(`void window.exportedProject.then(({ blob, name }) => {
    const files = new DataTransfer();
    files.items.add(new File([blob], name, { type: 'application/json' }));
    const input = document.querySelector('#file');
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  })`);
  await check("document.querySelector('dialog.dialog[open] input')?.value === 'Project copy'", 'import prompt preserves suggested name');
  await evaluate(`document.querySelector('dialog.dialog[open] input').value = 'Imported project';
    document.querySelector('dialog.dialog[open] button[value=confirm]').click()`);
  await check("document.querySelector('#count').textContent === '3 projects' && document.querySelector('.project h2').textContent === 'Imported project' && !document.querySelector('#import').disabled", 'import project');

  const openDelete = `document.querySelector('.project-menu-trigger').click();
    document.querySelectorAll('.project-actions:popover-open button')[3].click()`;
  await evaluate(openDelete);
  await check("document.querySelector('dialog.dialog[open] button[value=cancel]') === document.activeElement", 'delete confirmation defaults to cancel');
  await evaluate("document.querySelector('dialog.dialog[open] button[value=cancel]').click()");
  await check("!document.querySelector('dialog.dialog[open]') && document.querySelector('#count').textContent === '3 projects' && !document.querySelector('#import').disabled", 'cancel deletion');
  await evaluate(openDelete);
  await check("!!document.querySelector('dialog.dialog[open] button[value=confirm]')", 'reopen delete confirmation');
  await evaluate("document.querySelector('dialog.dialog[open] button[value=confirm]').click()");
  await check("!document.querySelector('dialog.dialog[open]') && document.querySelector('#count').textContent === '2 projects'", 'delete project');
  await evaluate("document.querySelector('#new').click()");
  const newId = await ready();
  if (newId === id) throw new Error('New project reused the editor ID');
  await evaluate(`const code = document.querySelector('#python');
    code.value = 'print("Saved with Back")';
    code.dispatchEvent(new Event('input', { bubbles: true }));
    history.back()`);
  await check("location.hash === '#/projects' && !document.querySelector('#workspace') && document.querySelector('#count')?.textContent === '3 projects'", 'browser back releases editor');
  await evaluate("history.forward()");
  if (await ready() !== newId) throw new Error('Forward navigation did not reopen the project');
  await check(`document.querySelectorAll('#workspace > .injectionDiv').length === 1 &&
    document.querySelector('#python')?.value === 'print("Saved with Back")'`, 'one Blockly instance with saved code after remount');
  await evaluate("document.querySelector('#my-projects').click()");
  await check(`location.href === ${JSON.stringify(site + 'index.html#/projects')} &&
    document.querySelector('#count')?.textContent === '3 projects'`, 'project route from the editor');
  await reload();
  await check(`location.hash === '#/projects' && document.querySelector('#count')?.textContent === '3 projects'`, 'reload project route');
  await check('Boolean(navigator.serviceWorker.controller)', 'offline cache controls the site');
  await command('Network.enable');
  await command('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await evaluate(`location.hash = ${JSON.stringify('#/editor?id=' + newId)}`);
  if (await ready() !== newId) throw new Error('Offline navigation changed the project ID');
  await reload();
  if (await ready() !== newId) throw new Error('Offline reload changed the project ID');
  await check(`document.querySelector('#python')?.value === 'print("Saved with Back")'`, 'offline editor reload retained code');
  console.log('Production homepage, projects and offline editor routed successfully under ' + base);
} finally {
  socket?.close();
  if (chrome && chrome.exitCode === null && chrome.pid) {
    const exited = new Promise(resolve => chrome.once('exit', resolve));
    chrome.kill();
    await Promise.race([exited, sleep(3000)]);
  }
  if (server) await new Promise(resolve => server.httpServer.close(resolve));
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
