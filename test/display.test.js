import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { pythonGenerator } from 'blockly/python';
import { applyLanguage } from '../src/i18n/index.js';
import { createToolbox } from '../src/editor/toolbox.js';
import '../src/blocks/index.js';

applyLanguage('en');
const number = NUM => ({block:{type:'math_number',fields:{NUM}}});
const text = TEXT => ({block:{type:'text',fields:{TEXT}}});
const oled = (width=128,height=64) => ({type:'display_ssd1306_init',inputs:{
  WIDTH:number(width),HEIGHT:number(height),I2C:number(0),SCL:number(22),SDA:number(23),ADDRESS:number(60),
}});
const tft = (width=160,height=128,rotation='1') => ({type:'display_st7735_init',fields:{ROTATION:rotation},inputs:{
  WIDTH:number(width),HEIGHT:number(height),SPI:number(2),BAUD:number(20000000),
  SCK:number(18),MOSI:number(23),CS:number(5),DC:number(4),RES:number(19),
}});
function generate(...blocks) {
  const workspace = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load({blocks:{languageVersion:0,blocks}},workspace);
    const code = pythonGenerator.workspaceToCode(workspace);
    assert.equal(pythonGenerator.workspaceToCode(workspace), code);
    return code;
  } finally { workspace.dispose(); }
}
function compile(code) {
  const result = spawnSync('python3', ['-c', 'compile('+JSON.stringify(code)+', "<display>", "exec")'], {encoding:'utf8'});
  assert.equal(result.status, 0, result.stderr);
}
const draw = (type, DISPLAY, inputs={}) => ({type,fields:{DISPLAY},inputs});
const variable = name => ({name,id:name});
const oledDriver = () => ({type:'display_ssd1306_driver'});
const tftDriver = () => ({type:'display_st7735_driver'});

test('Display toolbox includes framebuffer and TM1637 blocks', () => {
  const display = createToolbox().contents.find(category => category.name === 'Display');
  assert.deepEqual(display.contents.filter(block => block.type).map(block => block.type), [
    'display_ssd1306_driver', 'display_st7735_driver',
    'display_ssd1306_init', 'display_st7735_init',
    'framebuf_create', 'framebuf_format',
    'display_text', 'display_pixel', 'display_fill', 'display_show',
    'display_tm1637_init', 'display_tm1637_numbers', 'display_tm1637_number',
    'display_tm1637_text', 'display_tm1637_brightness',
  ]);
  for (const old of ['display_setup','display_oled_config','display_st7735_config','matrixbit_display_config','xiaomiao_display_config']) {
    assert.equal(Blockly.Blocks[old], undefined);
  }
});

test('TM1637 blocks call the upstream driver with selected pins and native arguments', () => {
  const display = variable('clock');
  const block = draw('display_tm1637_init', display, { CLK:number(33), DIO:number(32) });
  const code = generate(block,
    draw('display_tm1637_numbers', display, { LEFT:number(12), RIGHT:number(34) }),
    draw('display_tm1637_number', display, { VALUE:number(-123) }),
    draw('display_tm1637_text', display, { TEXT:text('HELP') }),
    draw('display_tm1637_brightness', display, { BRIGHTNESS:number(0) }));
  assert.match(code, /from tm1637 import TM1637 as _DisplayTM1637/);
  assert.ok(code.includes('clock = _DisplayTM1637(clk=_display_pin(33), dio=_display_pin(32))'));
  assert.ok(code.includes('clock.numbers(12, 34, colon=True)'));
  assert.ok(code.includes('clock.number(-123)'));
  assert.match(code, /clock\.show\(['"]HELP['"], colon=False\)/);
  assert.ok(code.includes('clock.brightness(0)'));
  assert.ok(generate({ ...block, inputs: { ...block.inputs, BRIGHTNESS: number(0) } }).includes('brightness=0'));
  compile(code);
});

test('OLED initialization only emits its constructor, without driver or implicit drawing', () => {
  const code = generate(oled());
  assert.doesNotMatch(code, /class _DisplayOLED|import machine|from machine import|import framebuf/);
  assert.match(code, /display = _DisplayOLED\(128, 64, 0, 22, 23, 60\)/);
  assert.doesNotMatch(code, /_display_create|class _DisplayST7735|display\.fill\(|display\.show\(/);
  compile(code);
});

test('multiple named screens share drivers and drawing addresses the selected variable', () => {
  const a = variable('display'), b = variable('second'), d = variable('third');
  const code = generate(
    {...oled(),fields:{DISPLAY:a}}, {...oled(128,32),fields:{DISPLAY:b}},
    {...tft(128,160,'0'),fields:{DISPLAY:d,ROTATION:'0'}},
    draw('display_text', b, {TEXT:text('Hi'),X:number(4),Y:number(8),COLOR:number(1)}),
    draw('display_pixel', d, {X:number(1),Y:number(2),COLOR:number(65535)}),
    draw('display_fill', a, {COLOR:number(0)}), draw('display_show', b),
    oledDriver(), oledDriver(), tftDriver(),
  );
  assert.equal(code.match(/class _DisplayOLED/g)?.length, 1);
  assert.equal(code.match(/class _DisplayST7735/g)?.length, 1);
  assert.ok(code.indexOf('class _DisplayOLED') < code.indexOf('display = _DisplayOLED'));
  assert.ok(code.indexOf('class _DisplayST7735') < code.indexOf('third = _DisplayST7735'));
  assert.match(code, /display = _DisplayOLED\(128, 64, 0, 22, 23, 60\)/);
  assert.match(code, /second = _DisplayOLED\(128, 32, 0, 22, 23, 60\)/);
  assert.match(code, /third = _DisplayST7735\(128, 160, 2, 20000000, 18, 23, 5, 4, 19, 0\)/);
  assert.match(code, /second\.text\(str\('Hi'\), int\(4\), int\(8\), int\(1\)\)/);
  assert.match(code, /third\.pixel\(int\(1\), int\(2\), int\(65535\)\)/);
  assert.match(code, /display\.fill\(int\(0\)\)/);
  assert.match(code, /second\.show\(\)/);
  assert.doesNotMatch(code, /_display_create/);
  compile(code);
});

test('onboard initializers and drawing share the default variable without showing a selector', () => {
  for (const [type, driver] of [['matrixbit_display_init','OLED'],['xiaomiao_display_init','ST7735']]) {
    const workspace = new Blockly.Workspace();
    try {
      const setup = workspace.newBlock(type);
      const refresh = workspace.newBlock('display_show');
      assert.equal(setup.getField('DISPLAY').isVisible(), false);
      assert.equal(setup.getFieldValue('DISPLAY'), refresh.getFieldValue('DISPLAY'));
      setup.nextConnection.connect(refresh.previousConnection);
      const code = pythonGenerator.workspaceToCode(workspace);
      assert.match(code, new RegExp('display = _Display'+driver+'\\('));
      assert.match(code, /display\.show\(\)/);
      assert.doesNotMatch(code, /class _Display|from machine import|import framebuf/);
      compile(code);
    } finally { workspace.dispose(); }
  }
});

test('drawing alone does not inject any driver; blocks generate in both languages', () => {
  for (const [language, name] of [['en','Display'],['zh-CN','显示']]) {
    applyLanguage(language);
    assert.ok(createToolbox().contents.some(category => category.name === name));
    assert.doesNotThrow(() => generate(oled()));
    assert.doesNotThrow(() => generate(tft()));
    const code = generate({type:'display_show'});
    assert.match(code, /display\.show\(\)/);
    assert.doesNotMatch(code, /class _Display|_display_create/);
    compile(code);
  }
  applyLanguage('en');
});

test('driver blocks alone emit only their own class and imports, once per type', () => {
  for (const [driver, expected, other] of [[oledDriver,'OLED','ST7735'],[tftDriver,'ST7735','OLED']]) {
    const code = generate(driver(), driver());
    assert.equal(code.match(new RegExp('class _Display'+expected,'g'))?.length, 1);
    assert.doesNotMatch(code, new RegExp('class _Display'+other));
    assert.doesNotMatch(code, /display = _Display/);
    compile(code);
  }
});

test('ST7735 initialization does not inject driver or imports', () => {
  const code = generate(tft());
  assert.match(code, /display = _DisplayST7735\(/);
  assert.doesNotMatch(code, /class _Display|from machine import|import framebuf/);
  compile(code);
});

test('missing driver is advisory and clears when matching top-level driver is present', () => {
  const workspace = new Blockly.Workspace();
  try {
    const setup = workspace.newBlock('display_ssd1306_init');
    let warning;
    setup.setWarningText = message => { warning = message; };
    pythonGenerator.workspaceToCode(workspace);
    assert.match(warning, /SSD1306/);
    workspace.newBlock('display_st7735_driver');
    pythonGenerator.workspaceToCode(workspace);
    assert.match(warning, /SSD1306/);
    const driver = workspace.newBlock('display_ssd1306_driver');
    assert.match(pythonGenerator.workspaceToCode(workspace), /class _DisplayOLED/);
    assert.equal(warning, null);
    driver.dispose();
    assert.doesNotMatch(pythonGenerator.workspaceToCode(workspace), /class _DisplayOLED/);
    assert.match(warning, /SSD1306/);
  } finally { workspace.dispose(); }
});
