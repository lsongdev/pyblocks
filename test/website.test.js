import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { JSDOM } = createRequire(import.meta.url)('jsdom');
const read = name => readFileSync(new URL('../'+name, import.meta.url),'utf8');
test('home and projects use one htm app entry while the editor boots separately', () => {
  const home = read('index.html');
  const editor = read('editor.html');
  const entry = read('src/site/main.js');
  assert.match(home, /<div id="site"><\/div>/);
  assert.match(home, /src="\.\/src\/site\/main\.js"/);
  assert.match(home, /pyblocks\.theme/);
  assert.equal(existsSync(new URL('../projects.html', import.meta.url)), false);
  assert.match(entry, /@lsongdev\/scripts\/react\/index\.js/);
  assert.match(entry, /createRouter/);
  assert.match(entry, /hash: true/);
  assert.match(read('src/site/app.js'), /RouterView/);
  assert.match(read('src/styles/site.css'), /@lsongdev\/stylesheets\/button\.css/);
  assert.doesNotMatch(entry, /from ['"].*\/editor\/|from ['"]blockly/);
  assert.match(editor, /id="workspace"/);
  assert.match(editor, /src="\/src\/main\.js"/);
});
test('the site and editor are build inputs and PWA launches the editor without a homepage fallback',()=>{
  const config=read('vite.config.js');
  assert.match(config, /home: fileURLToPath\(new URL\('\.\/index\.html'/);
  assert.match(config, /editor: fileURLToPath\(new URL\('\.\/editor\.html'/);
  assert.doesNotMatch(config, /projects\.html/);
  assert.match(config, /start_url: '\.\/editor\.html'/);
  assert.match(config, /navigateFallback: null/);
  assert.doesNotMatch(read('src/project/storage.js'), /localStorage|readAutosave|writeAutosave/);
});

test('projects page and editor communicate through URLs and repository, not UI imports',()=>{
  const dom = new JSDOM(read('editor.html'), { url: 'https://example.org/pyblocks/editor.html?id=test' });
  try {
    assert.equal(dom.window.document.querySelector('#my-projects').href, 'https://example.org/pyblocks/#/projects');
  } finally {
    dom.window.close();
  }
  const manager=read('src/projects/app.js'), editor=read('src/editor/app.js');
  assert.match(read('src/project/identity.js'), /url\.searchParams\.set\('id', id\)/);
  assert.match(manager, /projects\.save\(/);
  assert.match(manager, /projects\.load\(/);
  assert.match(editor, /projects\.save\(/);
  assert.match(editor, /projects\.load\(/);
  assert.match(editor, /new URLSearchParams\(location\.search\)\.get\('id'\)/);
  assert.doesNotMatch(manager, /from ['"].*\/editor\/|from ['"]blockly/);
  assert.doesNotMatch(editor, /from ['"].*\/projects\/app/);
});

test('editor creates and redirects when ID is absent, with no draft mode',()=>{
  const boot=read('src/main.js'), editor=read('editor.html'), app=read('src/editor/app.js');
  assert.match(boot,/if \(!id\)[\s\S]*await newProject\(projects\)[\s\S]*location\.replace\(projectURL\(record\.id\)\.href\)/);
  assert.match(editor,/id="project-name" type="text"/);
  assert.match(editor,/id="import-project"[^>]*aria-label="Import"[^>]*><svg/);
  assert.match(editor,/id="export-project"[^>]*aria-label="Export"[^>]*><svg/);
  assert.doesNotMatch(editor,/save-project-copy/);
  assert.doesNotMatch(app,/openProjectSession|readAutosave|writeAutosave/);
});

test('editor loads a single dependency graph with explicit block registration',()=>{
  const boot=read('src/main.js'), editor=read('src/editor/app.js');
  assert.match(boot,/await import\('\.\/editor\/app\.js'\)/);
  assert.doesNotMatch(boot,/import\('\.\/blocks\/index\.js'\)/);
  assert.match(editor,/^import '\.\.\/blocks\/index\.js';/);
  assert.match(read('src/blocks/shared/async-procedures.js'),/import 'blockly\/blocks';/);
});

test('the editor links back to the deployment directory and has a short firmware toolbar label', () => {
  const editor = read('editor.html');
  const dom = new JSDOM(editor, { url: 'https://example.org/pyblocks/editor.html' });
  try {
    assert.equal(dom.window.document.querySelector('.app-brand').href, 'https://example.org/pyblocks/');
  } finally {
    dom.window.close();
  }
  assert.match(editor, /id="open-firmware"[^>]*data-i18n="firmwareMenu"[^>]*>Firmware<\/button>/);
  assert.match(editor, /id="firmware-title"[^>]*data-i18n="firmwareTitle"/);
});
