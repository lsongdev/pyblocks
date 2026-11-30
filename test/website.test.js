import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { JSDOM } = createRequire(import.meta.url)('jsdom');
const read = name => readFileSync(new URL('../'+name, import.meta.url),'utf8');
test('product homepage is independent and links directly to the existing editor',()=>{
  const home=read('index.html'),editor=read('editor.html');
  assert.match(home, /<h1 id="hero-title">/);
  assert.match(home, /id="features"/);
  assert.match(home, /id="boards"/);
  assert.match(home, /href="\.\/editor\.html"/);
  assert.doesNotMatch(home, /id="workspace"|src="\/src\/main\.js"|from ['"]blockly/);
  assert.match(home, /pyblocks\.language/);
  assert.match(home, /pyblocks\.theme/);
  assert.match(editor, /class="app-brand" href="\.\/"/);
  assert.match(editor, /id="workspace"/);
  assert.match(editor, /src="\/src\/main\.js"/);
});
test('all three pages are build inputs and PWA launches the editor without a homepage fallback',()=>{
  const config=read('vite.config.js');
  assert.match(config, /home: fileURLToPath\(new URL\('\.\/index\.html'/);
  assert.match(config, /editor: fileURLToPath\(new URL\('\.\/editor\.html'/);
  assert.match(config, /projects: fileURLToPath\(new URL\('\.\/projects\.html'/);
  assert.match(config, /start_url: '\.\/editor\.html'/);
  assert.match(config, /navigateFallback: null/);
  assert.doesNotMatch(read('src/project/storage.js'), /localStorage|readAutosave|writeAutosave/);
});

test('homepage restores shared preferences and switches both languages without loading the editor',t=>{
  const dom = new JSDOM(read('index.html'), {url:'https://example.org/pyblocks/', runScripts:'outside-only'});
  t.after(()=>dom.window.close());
  const {window}=dom;
  window.localStorage.setItem('pyblocks.language','zh-CN');
  window.localStorage.setItem('pyblocks.theme','dark');
  for(const script of window.document.querySelectorAll('script')) window.eval(script.textContent);
  assert.equal(window.document.documentElement.lang,'zh-CN');
  assert.equal(window.document.documentElement.dataset.theme,'dark');
  assert.match(window.document.querySelector('h1').textContent,/让硬件动起来/);
  window.document.querySelector('#language').click();
  assert.equal(window.document.documentElement.lang,'en');
  assert.equal(window.localStorage.getItem('pyblocks.language'),'en');
  assert.match(window.document.querySelector('h1').textContent,/Build with blocks/);
  assert.equal(window.document.querySelector('.hero .primary').href,'https://example.org/pyblocks/editor.html');
});

test('projects page and editor communicate through URLs and repository, not UI imports',()=>{
  assert.match(read('index.html'), /href="\.\/projects\.html"/);
  assert.match(read('editor.html'), /href="\.\/projects\.html"/);
  assert.match(read('projects.html'), /src="\.\/src\/projects\/app\.js"/);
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

test('all brand links return to the deployment directory and firmware has a short toolbar label',()=>{
  for (const path of ['index.html','editor.html','projects.html']) {
    const dom=new JSDOM(read(path),{url:'https://example.org/pyblocks/'+path});
    try {
      assert.equal(dom.window.document.querySelector('.app-brand, .brand').href,'https://example.org/pyblocks/');
    } finally { dom.window.close(); }
  }
  assert.match(read('editor.html'),/id="open-firmware"[^>]*data-i18n="firmwareMenu"[^>]*>Firmware<\/button>/);
  assert.match(read('editor.html'),/id="firmware-title"[^>]*data-i18n="firmwareTitle"/);
});

test('home primary calls to action include two editor links and one project manager link',()=>{
  const dom=new JSDOM(read('index.html'),{url:'https://example.org/pyblocks/'});
  try {
    assert.deepEqual([...dom.window.document.querySelectorAll('a.button.primary')].map(a=>a.getAttribute('href')),['./editor.html','./editor.html','./projects.html']);
    assert.equal(dom.window.document.querySelector('.closing .primary').textContent.trim(),'My Projects→');
  } finally { dom.window.close(); }
});
test('project cards open via preview and title, with secondary actions in a native disclosure',()=>{
  const manager=read('src/projects/app.js');
  assert.match(manager,/preview\.href = editorURL\(record\.id\)/);
  assert.match(manager,/titleLink\.href = preview\.href/);
  assert.match(manager,/const menu = document\.createElement\('details'\)/);
  assert.match(manager,/const summary = document\.createElement\('summary'\)/);
  assert.match(manager,/actions\.append\([\s\S]*button\('rename'[\s\S]*button\('duplicate'[\s\S]*button\('export'[\s\S]*button\('remove'/);
  assert.match(manager,/menu\.append\(summary, actions\)/);
  assert.match(manager,/if \(event\.key !== 'Escape'\) return;/);
  assert.match(manager,/closeMenus\(event\.target\.closest\('\.project-menu'\)\)/);
});
