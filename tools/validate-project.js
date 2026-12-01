import { readFileSync } from 'node:fs';
import * as Blockly from 'blockly/core';
import { pythonGenerator } from 'blockly/python';
import { parseProject } from '../src/project/storage.js';
import { applyLanguage } from '../src/i18n/index.js';
import '../src/blocks/index.js';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('Usage: npm run validate:project -- <project.pyblocks.json> [more projects...]');
  process.exitCode = 1;
}
applyLanguage('en');

for (const file of files) {
  const workspace = new Blockly.Workspace();
  try {
    const project = parseProject(readFileSync(file, 'utf8'));
    Blockly.serialization.workspaces.load(project.workspace, workspace);
    const code = pythonGenerator.workspaceToCode(workspace);
    if (pythonGenerator.workspaceToCode(workspace) !== code) throw new Error('Non-deterministic code generation');
    console.error(file + ': workspace and Python generation passed');
    console.log(code);
    if (project.manualCode !== null) console.error(file + ': manualCode is present; generated blocks shown, not manual source');
  } catch (error) {
    console.error(file + ': ' + error.message);
    process.exitCode = 1;
  } finally {
    workspace.dispose();
  }
}
