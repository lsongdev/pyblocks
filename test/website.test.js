import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { JSDOM } = createRequire(import.meta.url)('jsdom');
const read = name => readFileSync(new URL('../'+name, import.meta.url),'utf8');
test('home, projects and editor use one app entry with an on-demand editor', () => {
  const home = read('index.html');
  const editor = read('src/editor/view.js');
  const entry = read('src/main.js');
  assert.match(home, /<div id="site"><\/div>/);
  assert.match(home, /src="\.\/src\/main\.js"/);
  assert.match(home, /pyblocks\.theme/);
  assert.equal(existsSync(new URL('../projects.html', import.meta.url)), false);
  assert.equal(existsSync(new URL('../editor.html', import.meta.url)), false);
  assert.equal(existsSync(new URL('../src/site', import.meta.url)), false);
  assert.equal(existsSync(new URL('../src/projects', import.meta.url)), false);
  assert.match(entry, /@lsongdev\/scripts\/react\/index\.js/);
  assert.match(entry, /createRouter/);
  assert.match(entry, /hash: true/);
  assert.match(read('src/app.js'), /RouterView/);
  assert.match(read('src/app.js'), /export function App\(/);
  assert.match(read('src/app.js'), /export const useApp/);
  assert.match(read('src/home.js'), /export function HomePage/);
  assert.match(read('src/projects.js'), /export function ProjectsPage/);
  assert.match(read('src/styles/site.css'), /@lsongdev\/stylesheets\/button\.css/);
  assert.doesNotMatch(entry, /from ['"].*\/editor\/|from ['"]blockly/);
  assert.match(editor, /id="workspace"/);
  assert.match(entry, /lazy\(\(\) => import\('\.\/editor\/page\.js'\)\)/);
});
test('the PWA starts at the editor hash route on the single HTML entry', () => {
  const config = read('vite.config.js');
  assert.doesNotMatch(config, /(?:projects|editor)\.html/);
  assert.match(config, /start_url: '\.\/#\/editor'/);
  assert.match(config, /navigateFallback: null/);
  assert.doesNotMatch(read('src/project/storage.js'), /localStorage|readAutosave|writeAutosave/);
});

test('projects page and editor communicate through URLs and repository, not UI imports',()=>{
  const dom = new JSDOM(read('src/editor/view.js'), { url: 'https://example.org/pyblocks/#/editor?id=test' });
  try {
    assert.equal(dom.window.document.querySelector('#my-projects').href, 'https://example.org/pyblocks/#/projects');
  } finally {
    dom.window.close();
  }
  const manager=read('src/projects.js'), editor=read('src/editor/app.js');
  assert.match(manager, /projects\.save\(/);
  assert.match(manager, /projects\.load\(/);
  assert.match(editor, /projects\.save\(/);
  assert.match(editor, /projects\.load\(/);
  assert.doesNotMatch(manager, /from ['"].*\/editor\/|from ['"]blockly/);
  assert.doesNotMatch(editor, /from ['"].*\/projects\.js/);
});

test('editor creates and redirects when ID is absent, with no draft mode',()=>{
  const boot=read('src/editor/page.js'), editor=read('src/editor/view.js'), app=read('src/editor/app.js');
  assert.match(boot, /if \(id\) return;[\s\S]*newProject\(projects\)[\s\S]*router\.navigate\(projectRoute\(record\.id\), \{ replace: true \}\)/);
  assert.match(editor,/id="project-name" type="text"/);
  assert.match(editor,/id="import-project"[^>]*aria-label="Import"[^>]*><svg/);
  assert.match(editor,/id="export-project"[^>]*aria-label="Export"[^>]*><svg/);
  assert.doesNotMatch(editor,/save-project-copy/);
  assert.doesNotMatch(app,/openProjectSession|readAutosave|writeAutosave/);
});

test('editor loads a single dependency graph with explicit block registration',()=>{
  const boot=read('src/editor/page.js'), editor=read('src/editor/app.js');
  assert.match(boot,/import\('\.\/app\.js'\)/);
  assert.doesNotMatch(boot,/import\('\.\.\/blocks\/index\.js'\)/);
  assert.match(editor,/^import '\.\.\/blocks\/index\.js';/);
  assert.match(read('src/blocks/shared/async-procedures.js'),/import 'blockly\/blocks';/);
});

test('the editor links back to the deployment directory and has a short firmware toolbar label', () => {
  const editor = read('src/editor/view.js');
  const dom = new JSDOM(editor, { url: 'https://example.org/pyblocks/#/editor' });
  try {
    assert.equal(dom.window.document.querySelector('.app-brand').href, 'https://example.org/pyblocks/#');
  } finally {
    dom.window.close();
  }
  assert.match(editor, /id="open-firmware"[^>]*data-i18n="firmwareMenu"[^>]*>Firmware<\/button>/);
  assert.match(read('src/editor/firmware-dialog-view.js'), /id="firmware-title"[^>]*data-i18n="firmwareTitle"/);
});
