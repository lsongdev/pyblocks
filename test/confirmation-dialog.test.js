import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('application confirmations use the shared dialog rather than browser confirm', () => {
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  assert.match(read('src/dialog.js'), /@lsongdev\/scripts\/dom\/dialog\.js/);
  assert.match(read('src/styles/site.css'), /@lsongdev\/stylesheets\/dialog\.css/);
  for (const path of ['src/projects.js', 'src/editor/app.js', 'src/editor/libraries.js', 'src/editor/device-files.js']) {
    const source = read(path);
    assert.doesNotMatch(source, /\b(?:window\.)?confirm\s*\(/, path);
    assert.match(source, /await confirmAction\(/, path);
  }
});

test('project names use the shared prompt, not the blocking browser API', () => {
  const source = readFileSync(new URL('../src/projects.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\b(?:window\.)?prompt\s*\(/);
  assert.equal([...source.matchAll(/await promptAction\(/g)].length, 3);
});
