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
  server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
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
  await command('Page.navigate', { url: origin + '/editor.html' });
  async function ready() {
    return until(async () => {
      if (exceptions.length) throw new Error(exceptions.join('\n'));
      const result = await command('Runtime.evaluate', {
        expression: "document.querySelector('#workspace .blocklySvg') && document.querySelector('#project-name')?.value && new URLSearchParams(location.search).get('id')",
        returnByValue: true,
      });
      return result.result?.value;
    }, 'editor workspace');
  }
  const id = await ready();
  if (!/^[a-z]+-[a-z]+(?:-[0-9a-f]{8})?$/.test(id)) throw new Error('Unexpected project ID: ' + id);
  // Reload the actual ID URL to exercise the existing-project startup path.
  await command('Page.navigate', { url: origin + '/editor.html?id=' + encodeURIComponent(id) });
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
  if (exceptions.length) throw new Error(exceptions.join('\n'));
  console.log('Production editor and both splitters initialized successfully: ' + id);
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
