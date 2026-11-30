import test from 'node:test';
import assert from 'node:assert/strict';
import { Blocks, Workspace } from 'blockly/core';
import { pythonGenerator } from 'blockly/python';
import { applyLanguage } from '../src/i18n/index.js';
// Deliberately do not import the block registry first.
import '../src/blocks/shared/async-procedures.js';

test('async procedure module registers its own native dependencies', () => {
  applyLanguage('en');
  const workspace = new Workspace();
  try {
    for (const type of ['procedures_defnoreturn', 'procedures_defreturn']) {
      assert.equal(typeof Blocks[type].init, 'function');
      const block = workspace.newBlock(type);
      assert.ok(block.getField('ASYNC'));
      block.setFieldValue('TRUE', 'ASYNC');
    }
    assert.equal(typeof Blocks.procedures_call_expression.init, 'function');
    assert.match(pythonGenerator.workspaceToCode(workspace), /async def /);
  } finally {
    workspace.dispose();
  }
});
