import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as Blockly from 'blockly/core';
import { pythonGenerator } from 'blockly/python';
import '../src/blocks/index.js';
import { applyLanguage } from '../src/i18n/index.js';

const b = (type, fields = {}, inputs = {}) => ({
  type, fields, inputs: Object.fromEntries(Object.entries(inputs).map(([k, block]) => [k, {block}])),
});
const num = NUM => b('math_number', {NUM});
const variable = {VAR:{id:'counter'}};
const change = DELTA => b('math_change', variable, {DELTA});
const set = VALUE => b('variables_set', variable, {VALUE});
const get = () => b('variables_get', variable);
const print = () => b('text_print', {}, {TEXT:get()});
const chain = (...blocks) => {
  for (let i=0;i<blocks.length-1;i++) blocks[i].next={block:blocks[i+1]};
  return blocks[0];
};
test('math_change works without the CPython numbers module and preserves real numeric fallback',()=>{
  for (const language of ['en', 'zh-CN']) {
    applyLanguage(language);
    const workspace=new Blockly.Workspace();
    try {
      Blockly.serialization.workspaces.load({
        variables:[{id:'counter',name:'counter'}],
        blocks:{languageVersion:0,blocks:[chain(
          change(num(2)), print(),
          change(num(-1)), print(),
          change(num(0.5)), print(),
          change(b('math_arithmetic',{OP:'MINUS'},{A:num(4),B:num(2)})), print(),
          set(b('text',{TEXT:'not numeric'})), change(num(3)), print(),
        )]},
      },workspace);
      const code=pythonGenerator.workspaceToCode(workspace);
      assert.doesNotMatch(code,/\bnumbers\b|\bNumber\b/);
      const result=spawnSync('python3',['-c',`import builtins
  original_import = builtins.__import__
  def without_numbers(name, *args, **kwargs):
      if name == 'numbers' or name.startswith('numbers.'):
          raise ImportError('no module named numbers')
      return original_import(name, *args, **kwargs)
  builtins.__import__ = without_numbers
  `+code],{encoding:'utf8',timeout:5000});
      assert.equal(result.status,0,result.stderr);
      assert.deepEqual(result.stdout.trim().split('\n'), ['2', '1', '1.5', '3.5', '3']);
    } finally {workspace.dispose();}
  }
});
