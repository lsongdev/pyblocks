import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('device panel keeps device actions and identity in its header, clear in console', () => {
  const html = readFileSync(new URL('../editor.html', import.meta.url), 'utf8');
  const panel = html.slice(html.indexOf('id="device-panel"'), html.indexOf('id="output-resizer"'));
  const header = panel.match(/<div class="device-heading-actions"[^>]*>([\s\S]*?)<\/div>/)[1];
  assert.match(header, /id="serial-connect"[\s\S]*id="upload"/);
  for (const id of ['change-device', 'change-slot', 'serial-interrupt', 'serial-reset', 'spike-stop', 'serial-connect', 'upload']) {
    assert.match(header, new RegExp('id="' + id + '"'));
    assert.equal(panel.split('id="' + id + '"').length, 2);
  }
  assert.doesNotMatch(panel, /class="device-actions"/);
  assert.equal((header.match(/aria-label=/g) || []).length, 7);
  assert.equal((header.match(/<svg/g) || []).length, 8);
  assert.doesNotMatch(header, /id="serial-clear"/);
  assert.match(panel, /class="device-meta"[\s\S]*?id="device-label"[\s\S]*?id="deployment-device"/);
  assert.match(panel, /class="console-body"[\s\S]*?id="serial-clear"[\s\S]*?id="serial-output"/);
  assert.equal(panel.split('id="serial-clear"').length, 2);
  assert.doesNotMatch(panel, /serial-heading|serial-label|device-details|deployment-result|upload-status|serial-status|device-toast/);
  assert.match(html, /id="device-toast"[^>]*hidden/);
  assert.ok(html.indexOf('id="device-toast"') > html.indexOf('</main>'));
});

test('SPIKE program slot uses a labelled native radio grid, not a dropdown', () => {
  const html = readFileSync(new URL('../editor.html', import.meta.url), 'utf8');
  assert.match(html, /<fieldset id="spike-slot-fieldset">[\s\S]*?<legend[^>]*>Program slot<\/legend>[\s\S]*?id="spike-device-slot" class="spike-slot-grid"/);
  assert.doesNotMatch(html, /<select id="spike-device-slot"/);
});

test('vertical splitter stays transparent in both themes', () => {
  const css = readFileSync(new URL('../src/styles/editor.css', import.meta.url), 'utf8');
  assert.match(css, /\.vertical-resize\s*\{[^}]*background:\s*transparent/);
  assert.doesNotMatch(css, /data-theme="dark"\]\s+\.vertical-resize\s*\{/);
});

test('all editor panels share the same header height and padding', () => {
  const css = readFileSync(new URL('../src/styles/editor.css', import.meta.url), 'utf8');
  const heading = css.match(/^\.panel-heading\s*\{([^}]+)\}/m)[1];
  assert.match(heading, /min-height:\s*64px/);
  assert.match(heading, /padding:\s*10px 12px/);
  assert.match(heading, /flex:\s*0 0 auto/);
  assert.match(heading, /align-items:\s*center/);
  assert.doesNotMatch(css, /#(?:device|code|blocks)-panel\s+\.panel-heading\s*\{/);
});

test('collapsed code panel preserves the same gap as the expanded splitter', () => {
  const css = readFileSync(new URL('../src/styles/editor.css', import.meta.url), 'utf8');
  assert.match(css, /#right-panels\s*\{[^}]*--panel-spacing:\s*12px/);
  assert.match(css, /#code-panel\.collapsed\s*\{[^}]*margin-top:\s*var\(--panel-spacing\)/);
  assert.match(css, /\.vertical-resize\s*\{[^}]*flex:\s*0 0 var\(--panel-spacing\)/);
});

test('all code actions live in the code header without an extra synchronization row', () => {
  const html = readFileSync(new URL('../editor.html', import.meta.url), 'utf8');
  const panel = html.slice(html.indexOf('id="code-panel"'), html.indexOf('</main>'));
  const header = panel.match(/<div class="code-actions">([\s\S]*?)<\/div>/)[1];
  assert.match(header, /id="use-block-code"[\s\S]*id="download"[\s\S]*id="toggle-code"/);
  assert.equal(panel.split('id="use-block-code"').length, 2);
  assert.doesNotMatch(panel, /code-sync/);
});

test('project feedback is a subtitle in the blocks header, not a separate row', () => {
  const html = readFileSync(new URL('../editor.html', import.meta.url), 'utf8');
  const panel = html.slice(html.indexOf('id="blocks-panel"'), html.indexOf('id="panel-resizer"'));
  assert.match(panel, /class="panel-heading"[\s\S]*?class="project-meta"[\s\S]*?id="workspace-label"[\s\S]*?id="project-status"[\s\S]*?<\/div>[\s\S]*?class="code-actions project-actions"/);
  assert.equal(panel.split('id="project-status"').length, 2);
  const css = readFileSync(new URL('../src/styles/editor.css', import.meta.url), 'utf8');
  assert.match(css, /\.project-meta, \.device-meta\s*\{[^}]*justify-content:\s*center/);
  assert.match(css, /\.device-identity, #project-status\s*\{[^}]*font-size:\s*\.6875rem/);
});

test('SPIKE confirmation presents identity, six informational capabilities, slots and actions', () => {
  const html = readFileSync(new URL('../editor.html', import.meta.url), 'utf8');
  const dialog = html.slice(html.indexOf('id="spike-device-dialog"'), html.indexOf('id="firmware-dialog"'));
  assert.match(dialog, /class="spike-device-summary"[\s\S]*?id="spike-device-version"[\s\S]*?id="spike-device-protocol"[\s\S]*?class="spike-device-detected"/);
  const features = dialog.match(/<ul class="spike-capability-grid">([\s\S]*?)<\/ul>/)[1];
  assert.equal((features.match(/<li>/g) || []).length, 6);
  assert.doesNotMatch(features, /<button|<input/);
  assert.match(dialog, /spikeCapabilityNote/);
  assert.match(dialog, /id="spike-device-slot"[\s\S]*?id="spike-device-warning"[\s\S]*?id="spike-device-cancel"[\s\S]*?id="spike-device-confirm"/);
  assert.match(readFileSync(new URL('../public/icons/spike-hub.svg', import.meta.url), 'utf8'), /<svg/);
});

test('SPIKE dialog places overview and deployment side by side, stacking on narrow screens', () => {
  const html = readFileSync(new URL('../editor.html', import.meta.url), 'utf8');
  const dialog = html.slice(html.indexOf('id="spike-device-dialog"'), html.indexOf('id="firmware-dialog"'));
  const overview = dialog.slice(dialog.indexOf('class="spike-dialog-overview"'), dialog.indexOf('class="spike-dialog-deployment"'));
  const deployment = dialog.slice(dialog.indexOf('class="spike-dialog-deployment"'));
  assert.match(dialog, /class="spike-dialog-layout"/);
  assert.match(overview, /spike-device-summary[\s\S]*?spike-capability-grid/);
  assert.match(deployment, /id="spike-device-slot"[\s\S]*?id="spike-device-warning"[\s\S]*?id="spike-device-confirm"/);
  assert.doesNotMatch(overview, /id="spike-device-slot"/);
  const css = readFileSync(new URL('../src/styles/editor.css', import.meta.url), 'utf8');
  assert.match(css, /\.spike-dialog-layout\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\) minmax\(0, 1fr\)/);
  assert.match(css, /@media \(max-width: 760px\)\s*\{[^}]*#spike-device-dialog[^}]*\}\s*\.spike-dialog-layout\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\);/);
});

test('project save is beside its name, with import and export grouped separately', () => {
  const html = readFileSync(new URL('../editor.html', import.meta.url), 'utf8');
  assert.match(html, /class="project-name-row"[\s\S]*?id="project-name"[\s\S]*?id="save-project"[^>]*>[\s\S]*?<\/button>[\s\S]*?id="project-status"[\s\S]*?class="code-actions project-actions"[\s\S]*?id="import-project"[\s\S]*?id="export-project"/);
  assert.equal(html.split('id="save-project"').length, 2);
  const app = readFileSync(new URL('../src/editor/app.js', import.meta.url), 'utf8');
  assert.match(app, /saveProject\.addEventListener\('click', async \(\) => \{[\s\S]*?queueAutosave\(\);\s*await saveLocally\(\)/);
  assert.match(app, /if \(!window\.confirm\(t\('projectImportConfirm'\)\)\) return;\s*applyProject\(project\)/);
});

test('project icon actions share device button dimensions and keep localized accessible names', () => {
  const html = readFileSync(new URL('../editor.html', import.meta.url), 'utf8');
  for (const [id, key, label] of [['save-project','projectSave','Save'], ['import-project','projectImport','Import'], ['export-project','projectExport','Export']]) {
    const button = html.match(new RegExp('<button id="' + id + '"[^>]*>[\\s\\S]*?<\\/button>'))[0];
    assert.ok(button.includes('data-i18n-title="' + key + '"'));
    assert.ok(button.includes('data-i18n-aria="' + key + '"'));
    assert.ok(button.includes('aria-label="' + label + '"'));
    assert.match(button, /<svg aria-hidden="true"/);
    assert.doesNotMatch(button, / data-i18n="/);
  }
  const css = readFileSync(new URL('../src/styles/editor.css', import.meta.url), 'utf8');
  assert.match(css, /#device-panel \.device-heading-actions button, #device-panel #serial-clear, #blocks-panel \.project-actions button, #blocks-panel #save-project\s*\{[^}]*width:\s*30px;[^}]*height:\s*30px/);
  assert.match(css, /\.device-heading-actions svg, #serial-clear svg, \.project-actions svg, #save-project svg\s*\{[^}]*width:\s*18px;[^}]*height:\s*18px/);
});
