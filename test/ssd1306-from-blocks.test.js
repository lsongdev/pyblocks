import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import * as Blockly from 'blockly/core';
import { pythonGenerator } from 'blockly/python';
import { applyLanguage } from '../src/i18n/index.js';
import '../src/blocks/index.js';

applyLanguage('en');
const sample = () => JSON.parse(readFileSync(new URL('../examples/ssd1306-from-blocks.blockly.json',import.meta.url),'utf8'));
const n = NUM => ({block:{type:'math_number',fields:{NUM}}});
const text = TEXT => ({block:{type:'text',fields:{TEXT}}});
function generate(state) {
  const w = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(state,w);
    const code=pythonGenerator.workspaceToCode(w);
    assert.equal(pythonGenerator.workspaceToCode(w),code);
    return code;
  } finally {w.dispose();}
}
function reference(height) {
  const display={id:'display',name:'display'};
  return generate({variables:[display],blocks:{languageVersion:0,blocks:[
    {type:'display_ssd1306_driver',x:0,y:0},
    {type:'display_ssd1306_init',x:0,y:100,fields:{DISPLAY:{id:'display'}},inputs:{WIDTH:n(128),HEIGHT:n(height),I2C:n(0),SCL:n(22),SDA:n(23),ADDRESS:n(60)},next:{block:
      {type:'display_clear',fields:{DISPLAY:{id:'display'}},inputs:{COLOR:n(0)},next:{block:
        {type:'display_text',fields:{DISPLAY:{id:'display'}},inputs:{TEXT:text('Hello SSD1306'),X:n(0),Y:n(0),COLOR:n(1)},next:{block:
          {type:'display_pixel',fields:{DISPLAY:{id:'display'}},inputs:{X:n(3),Y:n(10),COLOR:n(1)},next:{block:{type:'display_refresh',fields:{DISPLAY:{id:'display'}}}}}
        }}
      }}
    }},
  ]}});
}
const harness = [
  'import sys, types, json',
  'trace = []',
  'class Pin:',
  '    def __init__(self, pin): self.pin = pin',
  'class I2C:',
  '    def __init__(self, bus, *, scl, sda, freq): trace.append(["init", bus, scl.pin, sda.pin, freq])',
  '    def writeto(self, address, data): trace.append(["write", address, bytes(data).hex()])',
  '    def writevto(self, address, chunks): trace.append(["writev", address, [bytes(c).hex() for c in chunks]])',
  'class FrameBuffer:',
  '    def __init__(self, buffer, width, height, format):',
  '        assert isinstance(buffer, bytearray) and len(buffer) == width*height//8 and format == 0',
  '        self.buffer, self.width, self.height = buffer, width, height',
  '    def fill(self, color): self.buffer[:] = bytes([255 if color else 0])*len(self.buffer)',
  '    def pixel(self, x, y, color):',
  '        i, mask = (y//8)*self.width+x, 1 << (y%8)',
  '        self.buffer[i] = (self.buffer[i] | mask) if color else (self.buffer[i] & ~mask)',
  '    def text(self, s, x, y, color):',
  '        trace.append(["text", s, x, y, color])',
  '        self.pixel(x,y,color)', // stub only; not a font-rendering test
  'machine = types.ModuleType("machine"); machine.Pin = Pin; machine.I2C = I2C',
  'framebuf = types.ModuleType("framebuf"); framebuf.FrameBuffer = FrameBuffer; framebuf.MONO_VLSB = 0',
  'sys.modules["machine"] = machine; sys.modules["framebuf"] = framebuf',
].join('\n');
function execute(code) {
  const result = spawnSync('python3',['-c',harness+'\nexec(compile('+JSON.stringify(code)+', "<generated>", "exec"))\nprint(json.dumps(trace))'],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  return JSON.parse(result.stdout);
}
function withHeight(height) {
  const p=sample();
  let main=p.workspace.blocks.blocks.find(b=>b.type==='variables_set');
  while(main && main.fields?.VAR?.id!=='screen_height') main=main.next?.block;
  assert.ok(main);
  main.inputs.VALUE.block.fields.NUM=height;
  return p;
}
test('SSD1306 sample is composed of blocks only and generates a separate init and flush procedure',()=>{
  const p=sample();
  assert.equal(p.manualCode,null);
  assert.deepEqual(p.libraries,[]);
  assert.doesNotMatch(JSON.stringify(p.workspace),/"type":"(?:display_ssd1306_driver|display_ssd1306_init|matrixbit_display_init|display_refresh)"/);
  const code=generate(p.workspace);
  assert.match(code,/def ssd1306_init\(/);
  assert.match(code,/def ssd1306_show\(/);
  assert.match(code,/\.FrameBuffer\(/);
  assert.match(code,/\.writevto\(/);
  assert.doesNotMatch(code,/class _Display|_display_create|_bus_bytes/);
});
test('block-built SSD1306 matches reference I2C initialization and flush for 128x64 and 128x32',()=>{
  for(const height of [64,32]) {
    const actual=execute(generate(withHeight(height).workspace));
    assert.deepEqual(actual,execute(reference(height)));
    assert.deepEqual(actual[0],['init',0,22,23,400000]);
    const flush=actual.find(t=>t[0]==='writev');
    assert.equal(flush[1],60);
    assert.equal(flush[2][0],'40');
    assert.equal(flush[2][1].length,height*128/4);
    assert.equal(flush[2][1].slice(0,2),'01');
    assert.equal(flush[2][1].slice((128+3)*2,(128+4)*2),'04');
  }
});
test('memoryview conversion produces native view without a helper',()=>{
  const code=generate({blocks:{languageVersion:0,blocks:[{type:'text_print',inputs:{TEXT:{block:{type:'python_convert',fields:{TYPE:'memoryview'},inputs:{VALUE:{block:{type:'python_convert',fields:{TYPE:'bytearray'},inputs:{VALUE:n(16)}}}}}}}}]}});
  assert.match(code,/print\(memoryview\(bytearray\(16\)\)\)/);
});
