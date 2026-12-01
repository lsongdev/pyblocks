import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as Blockly from 'blockly/core';
import { pythonGenerator } from 'blockly/python';
import { applyLanguage } from '../src/i18n/index.js';
import { createToolbox } from '../src/editor/toolbox.js';
import '../src/blocks/index.js';

applyLanguage('en');
const num = NUM => ({block:{type:'math_number',fields:{NUM}}});
const ref = name => ({block:{type:'variables_get',fields:{VAR:{name,id:name}}}});
const format = FORMAT => ({block:{type:'framebuf_format',fields:{FORMAT}}});
const assign = (name, block) => ({type:'variables_set',fields:{VAR:{name,id:name}},inputs:{VALUE:{block}}});
const create = (extra={}) => ({type:'framebuf_create',fields:{DISPLAY:{name:'canvas',id:'canvas'}},inputs:{
  BUFFER:ref('buf'), WIDTH:num(128), HEIGHT:num(64), FORMAT:format('MONO_VLSB'), ...extra,
}});
const spi = (extra={}) => ({type:'spi_create',fields:{POLARITY:'1',PHASE:'0'},inputs:{
  ID:num(2),BAUD:num(20000000),SCK:num(18),MOSI:num(23),...extra,
}});
function generate(...blocks) {
  const w = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load({blocks:{languageVersion:0,blocks}},w);
    const code = pythonGenerator.workspaceToCode(w);
    assert.equal(pythonGenerator.workspaceToCode(w),code);
    const result = spawnSync('python3',['-c','compile('+JSON.stringify(code)+', "<driver-primitives>", "exec")'],{encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);
    return code;
  } finally {w.dispose();}
}

test('framebuffer uses caller-owned buffer and optional native pixel stride', () => {
  const code = generate(create());
  assert.match(code,/^import framebuf as _display_framebuf$/m);
  assert.match(code,/^canvas = _display_framebuf\.FrameBuffer\(buf, 128, 64, _display_framebuf\.MONO_VLSB\)$/m);
  assert.doesNotMatch(code,/class _Display|from machine import|bytearray\(|\.show\(|\.fill\(/);
  assert.match(generate(create({STRIDE:num(144)})),/FrameBuffer\(buf, 128, 64, _display_framebuf\.MONO_VLSB, 144\)/);
  const incomplete = create();
  delete incomplete.inputs.BUFFER;
  assert.throws(()=>generate(incomplete),/buffer/i);
});

test('all seven native formats are selectable and reusable with existing drawing', () => {
  for (const f of ['MONO_VLSB','MONO_HLSB','MONO_HMSB','GS2_HMSB','GS4_HMSB','GS8','RGB565']) {
    assert.match(generate(create({FORMAT:format(f)})),new RegExp('_display_framebuf\\.'+f+'\\)'));
  }
  const code=generate(create(),{type:'display_fill',fields:{DISPLAY:{name:'canvas',id:'canvas'}},inputs:{COLOR:num(1)}});
  assert.match(code,/canvas\.fill\(int\(1\)\)/);
  assert.doesNotMatch(code,/class _Display|\.show\(/);
});

test('hardware SPI creates native bus with explicit mode and optional pins', () => {
  assert.match(generate(assign('bus',spi())),/bus = _bus_spi\(2, baudrate=20000000, polarity=1, phase=0, sck=_bus_pin\(18\), mosi=_bus_pin\(23\)\)/);
  assert.match(generate(assign('bus',spi({MISO:num(19)}))),/miso=_bus_pin\(19\)/);
  const code=generate(assign('bus',spi()),{type:'spi_write',inputs:{SPI:ref('bus'),DATA:ref('buf')}},{type:'spi_close',inputs:{SPI:ref('bus')}});
  assert.match(code,/^bus\.write\(buf\)$/m);
  assert.match(code,/^bus\.deinit\(\)$/m);
  assert.doesNotMatch(code,/_bus_bytes|bytes\(buf\)/);
});

test('Pin object creation, initial value, reads and writes reuse the object', () => {
  const out={type:'gpio_pin_create',fields:{VAR:{name:'cs',id:'cs'},MODE:'OUT',PULL:'KEEP'},inputs:{PIN:num(5),VALUE:num(1)}};
  const code=generate(out,{type:'gpio_pin_write',fields:{VAR:{name:'cs',id:'cs'}},inputs:{VALUE:num(0)}},assign('level',{type:'gpio_pin_read',inputs:{OBJECT:ref('cs')}}));
  assert.match(code,/cs = _gpio_pin\(5, _gpio_pin\.OUT, value=1\)/);
  const workspace = new Blockly.Workspace();
  try {
    const write = workspace.newBlock('gpio_pin_write');
    assert.ok(write.previousConnection && write.nextConnection);
    assert.ok(write.getField('VAR') instanceof Blockly.FieldVariable);
    assert.equal(write.getInputsInline(), true);
  } finally { workspace.dispose(); }
  assert.match(code,/^cs\.value\(0\)$/m);
  assert.match(code,/^level = cs\.value\(\)$/m);
  assert.match(generate({type:'gpio_pin_create',fields:{VAR:{name:'pin22',id:'pin22'},MODE:'IN',PULL:'UP'},inputs:{PIN:num(22)}}),/_gpio_pin\(22, _gpio_pin\.IN, pull=_gpio_pin\.PULL_UP\)/);
});

test('I2C raw writes preserve the passed buffer and vector without conversion', () => {
  const inputs={BUS:ref('bus'),ADDRESS:num(60),DATA:ref('buf')};
  const code=generate({type:'i2c_write_buffer',inputs},{type:'i2c_writev',inputs:{...inputs,DATA:ref('chunks')}});
  assert.match(code,/^bus\.writeto\(60, buf\)$/m);
  assert.match(code,/^bus\.writevto\(60, chunks\)$/m);
  assert.doesNotMatch(code,/_bus_bytes|bytes\(/);
});

test('new hardware and framebuffer blocks appear in both localized toolboxes', () => {
  for(const language of ['en','zh-CN']) {
    applyLanguage(language);
    const categories=createToolbox().contents;
    for(const type of ['framebuf_create','framebuf_format','spi_create','spi_write','spi_close','gpio_pin_create','gpio_pin_read','gpio_pin_write','i2c_write_buffer','i2c_writev']) {
      assert.ok(categories.some(c=>c.contents?.some(b=>b.type===type)),type);
      const w=new Blockly.Workspace();
      try {assert.ok(w.newBlock(type));} finally {w.dispose();}
    }
  }
  applyLanguage('en');
});
