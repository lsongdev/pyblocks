import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('device panel keeps device actions and identity in its header, clear in console', () => {
  const panel = readFileSync(new URL('../src/editor/device-panel-view.js', import.meta.url), 'utf8');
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
  const html = readFileSync(new URL('../src/editor/view.js', import.meta.url), 'utf8');
  assert.match(html, /id="device-toast"[^>]*hidden/);
  assert.ok(html.indexOf('id="device-toast"') > html.indexOf('</main>'));
});

test('SPIKE program slot uses a labelled native radio grid, not a dropdown', () => {
  const html = readFileSync(new URL('../src/editor/spike-dialog-view.js', import.meta.url), 'utf8');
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
  const panel = readFileSync(new URL('../src/editor/code-panel-view.js', import.meta.url), 'utf8');
  const header = panel.match(/<div class="code-actions">([\s\S]*?)<\/div>/)[1];
  assert.match(header, /id="use-block-code"[\s\S]*id="download"[\s\S]*id="toggle-code"/);
  assert.equal(panel.split('id="use-block-code"').length, 2);
  assert.doesNotMatch(panel, /code-sync/);
});

test('project feedback uses the toast stack outside the panels', () => {
  const html = readFileSync(new URL('../src/editor/view.js', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /id="project-status"/);
  assert.match(html, /class="toasts"[\s\S]*?id="project-toast" class="toast" hidden[\s\S]*?id="device-toast" class="toast" hidden/);
  assert.ok(html.indexOf('id="project-toast"') > html.indexOf('</main>'));
  const css = readFileSync(new URL('../src/styles/editor.css', import.meta.url), 'utf8');
  assert.match(readFileSync(new URL('../src/styles/site.css', import.meta.url), 'utf8'), /@lsongdev\/stylesheets\/toast\.css/);
  assert.match(css, /\.editor \.toasts\s*\{[^}]*pointer-events:\s*none/);
  assert.match(css, /\.project-meta, \.device-meta\s*\{[^}]*justify-content:\s*center/);
});

test('SPIKE confirmation presents identity, six informational capabilities, slots and actions', () => {
  const dialog = readFileSync(new URL('../src/editor/spike-dialog-view.js', import.meta.url), 'utf8');
  assert.match(dialog, /class="spike-device-summary"[\s\S]*?id="spike-device-version"[\s\S]*?id="spike-device-protocol"[\s\S]*?class="spike-device-detected"/);
  const features = dialog.match(/<ul class="spike-capability-grid">([\s\S]*?)<\/ul>/)[1];
  assert.equal((features.match(/<li>/g) || []).length, 6);
  assert.doesNotMatch(features, /<button|<input/);
  assert.match(dialog, /spikeCapabilityNote/);
  assert.match(dialog, /id="spike-device-slot"[\s\S]*?id="spike-device-warning"[\s\S]*?id="spike-device-cancel"[\s\S]*?id="spike-device-confirm"/);
  assert.match(readFileSync(new URL('../public/icons/spike-hub.svg', import.meta.url), 'utf8'), /<svg/);
});

test('SPIKE dialog places overview and deployment side by side, stacking on narrow screens', () => {
  const dialog = readFileSync(new URL('../src/editor/spike-dialog-view.js', import.meta.url), 'utf8');
  const overview = dialog.slice(dialog.indexOf('class="spike-dialog-overview"'), dialog.indexOf('class="spike-dialog-deployment"'));
  const deployment = dialog.slice(dialog.indexOf('class="spike-dialog-deployment"'));
  assert.match(dialog, /class="dialog-body spike-dialog-layout"/);
  assert.match(overview, /spike-device-summary[\s\S]*?spike-capability-grid/);
  assert.match(deployment, /id="spike-device-slot"[\s\S]*?id="spike-device-warning"[\s\S]*?id="spike-device-confirm"/);
  assert.doesNotMatch(overview, /id="spike-device-slot"/);
  const css = readFileSync(new URL('../src/styles/editor.css', import.meta.url), 'utf8');
  assert.match(css, /\.spike-dialog-layout\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\) minmax\(0, 1fr\)/);
  assert.match(css, /@media \(max-width: 760px\)\s*\{[^}]*#spike-device-dialog[^}]*\}\s*\.spike-dialog-layout\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\);/);
});

test('project save, import and export share the right-side toolbar', () => {
  const html = readFileSync(new URL('../src/editor/view.js', import.meta.url), 'utf8');
  assert.match(html, /class="project-meta"[\s\S]*?id="project-name"[\s\S]*?<\/div>\s*<div class="code-actions project-actions">[\s\S]*?id="save-project"[\s\S]*?id="import-project"[\s\S]*?id="export-project"/);
  assert.equal(html.split('id="save-project"').length, 2);
  const app = readFileSync(new URL('../src/editor/app.js', import.meta.url), 'utf8');
  assert.match(app, /saveProject\.addEventListener\('click', async \(\) => \{[\s\S]*?queueAutosave\(\);\s*if \(await saveLocally\(\)\) setProjectStatus\(\x27projectSavedLocally\x27\)/);
  assert.match(app, /if \(!await confirmAction\(t\('projectImportConfirm'\), \{[\s\S]*?\}\)\) return;\s*if \(signal\.aborted\) return;\s*applyProject\(project\)/);
});

test('project icon actions share device button dimensions and keep localized accessible names', () => {
  const html = readFileSync(new URL('../src/editor/view.js', import.meta.url), 'utf8');
  for (const [id, key, label] of [['save-project','projectSave','Save'], ['import-project','projectImport','Import'], ['export-project','projectExport','Export']]) {
    const button = html.match(new RegExp('<button id="' + id + '"[^>]*>[\\s\\S]*?<\\/button>'))[0];
    assert.ok(button.includes('data-i18n-title="' + key + '"'));
    assert.ok(button.includes('data-i18n-aria="' + key + '"'));
    assert.ok(button.includes('aria-label="' + label + '"'));
    assert.match(button, /<svg aria-hidden="true"/);
    assert.doesNotMatch(button, / data-i18n="/);
  }
  const css = readFileSync(new URL('../src/styles/editor.css', import.meta.url), 'utf8');
  assert.match(css, /#device-panel \.device-heading-actions button, #device-panel #serial-clear, #blocks-panel \.project-actions button\s*\{[^}]*width:\s*30px;[^}]*height:\s*30px/);
  assert.match(css, /\.device-heading-actions svg, #serial-clear svg, \.editor \.project-actions svg\s*\{[^}]*width:\s*18px;[^}]*height:\s*18px/);
});

test('project import uses the upload arrow and export uses the download arrow',()=>{
  const html=readFileSync(new URL('../src/editor/view.js',import.meta.url),'utf8');
  const button=id=>html.match(new RegExp('<button id="'+id+'"[^>]*>[\\s\\S]*?<\\/button>'))[0];
  assert.ok(button('import-project').includes('d="M12 15V3m-5 5 5-5 5 5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"'));
  assert.ok(button('export-project').includes('d="M12 3v12m-5-5 5 5 5-5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"'));
});

test('firmware and SPIKE dialogs use shared dialog slots and button variants', () => {
  for (const [file, id] of [['firmware-dialog-view.js', 'firmware-dialog'], ['spike-dialog-view.js', 'spike-device-dialog']]) {
    const dialog = readFileSync(new URL('../src/editor/' + file, import.meta.url), 'utf8');
    assert.match(dialog, new RegExp('<dialog id="' + id + '" class="dialog"'));
    assert.match(dialog, /class="dialog-body/);
    assert.match(dialog, /class="dialog-footer/);
    assert.match(dialog, /class="button button-primary"/);
    assert.match(dialog, /class="button button-secondary"/);
  }
});

test('editor composes dialog views instead of defining their markup', () => {
  const editor = readFileSync(new URL('../src/editor/view.js', import.meta.url), 'utf8');
  assert.doesNotMatch(editor, /<dialog\b/);
  for (const [name, file] of [['SpikeDialogView', 'spike-dialog-view.js'], ['LibraryImportView', 'library-import-view.js'], ['FirmwareDialogView', 'firmware-dialog-view.js']]) {
    assert.ok(editor.includes("import { " + name + " } from './" + file + "'"));
    assert.ok(editor.includes('<${' + name + '} />'));
    assert.match(readFileSync(new URL('../src/editor/' + file, import.meta.url), 'utf8'), /<dialog\b/);
  }
});
