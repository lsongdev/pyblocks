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
