import test from 'node:test';
import assert from 'node:assert/strict';
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { pythonGenerator } from 'blockly/python';
import { applyLanguage } from '../src/i18n/index.js';
import { createToolbox } from '../src/editor/toolbox.js';
import '../src/blocks/boards/matrixbit.js';
import '../src/blocks/shared/condition-events.js';
import '../src/blocks/hardware/gpio.js';
import '../src/blocks/hardware/touch.js';
import '../src/blocks/hardware/pwm.js';
import '../src/blocks/hardware/uart.js';
import '../src/blocks/hardware/neopixel.js';

applyLanguage('en');
function generate(...blocks) {
  const workspace = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load({blocks: {languageVersion: 0, blocks}}, workspace);
    return pythonGenerator.workspaceToCode(workspace);
  } finally { workspace.dispose(); }
}
const number = NUM => ({block: {type: 'math_number', fields: {NUM}}});

test('Microbit image blocks are available in Display without a separate Images category', () => {
  const microbit = createToolbox().contents.find(category => category.name === 'Micro:bit');
  assert.ok(!microbit.contents.some(category => category.name === 'Images'));
  const display = microbit.contents.find(category => category.name === 'Display');
  for (const type of ['microbit_image_builtin', 'microbit_image_custom', 'microbit_image_transform', 'microbit_image_shift', 'microbit_show']) {
    assert.ok(display.contents.some(block => block.type === type), type);
  }
});

test('Matrixbit pin mapping annotates input-only pins, buzzer, touch keys and A/B buttons', () => {
  for (const [language, buttonA, buttonB, touchP, touchN] of [
    ['en', 'P5 → GPIO0 (button A)', 'P11 → GPIO2 (button B)', 'P23 → GPIO27 (touch key P)', 'P28 → GPIO4 (touch key N)'],
    ['zh-CN', 'P5 → GPIO0 (按键 A)', 'P11 → GPIO2 (按键 B)', 'P23 → GPIO27 (触摸键 P)', 'P28 → GPIO4 (触摸键 N)'],
  ]) {
    applyLanguage(language);
    const workspace = new Blockly.Workspace();
    try {
      const options = workspace.newBlock('matrixbit_pin_number').getField('PIN').getOptions(false);
      const labels = Object.fromEntries(options.map(([label, value]) => [value, label]));
      assert.equal(labels['0'], 'P0 → GPIO33');
      const inputOnly = language === 'en' ? 'input only' : '仅输入';
      for (const [pin, gpio] of [['2', 35], ['3', 34], ['4', 39], ['10', 36]]) {
        assert.equal(labels[pin], `P${pin} → GPIO${gpio} (${inputOnly})`);
      }
      assert.deepEqual(Object.keys(labels).filter(pin => labels[pin].includes(`(${inputOnly})`)).sort(), ['10','2','3','4']);
      assert.equal(labels['5'], buttonA);
      assert.equal(labels['6'], language === 'en' ? 'P6 → GPIO16 (buzzer)' : 'P6 → GPIO16 (蜂鸣器)');
      assert.equal(labels['16'], 'P16 → GPIO5');
      assert.equal(labels['11'], buttonB);
      assert.equal(labels['23'], touchP);
      assert.equal(labels['28'], touchN);
    } finally { workspace.dispose(); }
  }
  applyLanguage('en');
  for (const old of [
    'matrixbit_touch_pin', 'matrixbit_touch_read', 'matrixbit_touch_is_touched',
  ]) assert.equal(Blockly.Blocks[old], undefined);
});

test('Matrixbit A/B button block reads active-low pins with pull-up', () => {
  for (const [BUTTON, pin, name] of [['a', 0, '_matrixbit_button_a'], ['b', 2, '_matrixbit_button_b']]) {
    const code = generate({type:'matrixbit_button_is_pressed',fields:{BUTTON}});
    assert.ok(code.includes(`${name} = _matrixbit_pin(${pin}, _matrixbit_pin.IN, _matrixbit_pin.PULL_UP)`));
    assert.ok(code.includes(`${name}.value() == 0`));
  }
});

test('Matrixbit touch and button pins work through generic TouchPad and GPIO blocks', () => {
  const pin = PIN => ({block:{type:'matrixbit_pin_number',fields:{PIN}}});
  const touch = generate({type:'touchpad_read', inputs:{PIN:pin('23')}});
  assert.ok(touch.includes('_touchpad_type(_touchpad_pin(27)).read()'));
  const button = generate({type:'gpio_read_digital', fields:{PULL:'UP'}, inputs:{PIN:pin('5')}});
  assert.match(button, /_gpio_pin\(0, _gpio_pin.IN, pull=_gpio_pin.PULL_UP\)\.value\(\)/);
});

test('same touch key events keep independent thresholds through the pin mapping', () => {
  const event = threshold => ({type:'events_debounced_rise', fields:{STABLE:25}, inputs:{
    CONDITION:{block:{type:'touchpad_is_touched',inputs:{
      PIN:{block:{type:'matrixbit_pin_number',fields:{PIN:'23'}}}, THRESHOLD:number(threshold),
    }}},
  }});
  const code = generate(event(200), event(400));
  assert.match(code, /_touchpad_type\(_touchpad_pin\(27\)\)\.read\(\) < int\(200\), 25/);
  assert.match(code, /_touchpad_type\(_touchpad_pin\(27\)\)\.read\(\) < int\(400\), 25/);
});

test('new Matrixbit controls generate in both languages', () => {
  for (const language of ['en', 'zh-CN']) {
    applyLanguage(language);
    for (const type of ['matrixbit_pin_number', 'matrixbit_button_is_pressed', 'matrixbit_neopixel']) {
      assert.doesNotThrow(() => generate({type}));
    }
  }
  applyLanguage('en');
});

test('Matrixbit creates its onboard NeoPixel without configurable hardware inputs', () => {
  const matrixbit = createToolbox().contents.find(category => category.name === 'Matrix:bit');
  assert.equal(matrixbit.kind, 'iconCategory');
  assert.ok(matrixbit.contents.some(block => block.type === 'matrixbit_display_init'));
  assert.ok(matrixbit.contents.some(block => block.type === 'matrixbit_pin_number'));
  assert.ok(matrixbit.contents.some(block => block.type === 'matrixbit_button_is_pressed'));
  const onboard = matrixbit.contents.find(block => block.type === 'matrixbit_neopixel');
  const workspace = new Blockly.Workspace();
  try {
    const block = workspace.newBlock(onboard.type);
    assert.ok(block.previousConnection && block.nextConnection);
    assert.equal(block.outputConnection, null);
    assert.ok(block.inputList.every(input => !input.connection));
  } finally { workspace.dispose(); }
  assert.ok(createToolbox().contents.find(category => category.name === 'NeoPixel')
    .contents.some(block => block.type === 'neopixel_create'));
  const variable = { name: 'leds', id: 'leds' };
  const onboardPixels = { type: onboard.type, fields: { VAR: variable } };
  const code = generate({
    ...onboardPixels,
    next: { block: {
      type: 'neopixel_set',
      fields: { VAR: variable },
      inputs: { INDEX: number(1), RED: number(10), GREEN: number(20), BLUE: number(30) },
      next: { block: {
        type: 'neopixel_fill',
        fields: { VAR: variable },
        inputs: { RED: number(3), GREEN: number(4), BLUE: number(5) },
        next: { block: { type: 'neopixel_write', fields: { VAR: variable } } },
      } },
    } },
  });
  assert.match(code, /^from machine import Pin$/m);
  assert.match(code, /^from neopixel import NeoPixel$/m);
  assert.match(code, /leds = NeoPixel\(Pin\(17\), 3\)/);
  assert.match(code, /leds\[1\] = \(10, 20, 30\)/);
  assert.match(code, /leds\.fill\(\(3, 4, 5\)\)/);
  assert.match(code, /leds\.write\(\)/);
  assert.equal(code.match(/NeoPixel\(Pin\(17\), 3\)/g).length, 1);
  assert.match(generate(onboardPixels), /^leds = NeoPixel\(Pin\(17\), 3\)$/m);
});

test('Matrixbit flyout has no submenu categories or removed RGB blocks', () => {
  const matrixbit = createToolbox().contents.find(category => category.name === 'Matrix:bit');
  assert.ok(!matrixbit.contents.some(item => item.contents));
  assert.deepEqual(matrixbit.contents.filter(block => block.type).map(block => block.type), [
    'matrixbit_display_init', 'matrixbit_neopixel', 'matrixbit_pin_number', 'matrixbit_button_is_pressed',
  ]);
  assert.ok(!matrixbit.contents.some(block => block.type === 'matrixbit_rgb_set'));
  assert.equal(Blockly.Blocks.matrixbit_rgb_set, undefined);
});

test('Matrixbit direct display initialization targets the onboard OLED', () => {
  const code = generate({type:'matrixbit_display_init'});
  assert.doesNotMatch(code, /class _Display|from machine import|import framebuf/);
  assert.match(code, /display = _DisplayOLED\(128, 64, 0, 22, 23, 60\)/);
});

test('Matrixbit display blocks moved to the top-level Display category', () => {
  for (const old of ['matrixbit_oled_text', 'matrixbit_oled_pixel', 'matrixbit_oled_clear', 'matrixbit_oled_flush']) {
    assert.equal(Blockly.Blocks[old], undefined);
  }
});

test('Matrixbit board pin numbers plug into generic GPIO, PWM and UART inputs', () => {
  const pin = PIN => ({block:{type:'matrixbit_pin_number',fields:{PIN}}});
  const gpio = generate({type:'gpio_write_digital',inputs:{PIN:pin('0')}});
  assert.match(gpio, /_gpio_pin\(33, _gpio_pin.OUT, value=0\)/);
  const buzzer = generate({type:'buzzer_create',inputs:{PIN:pin('6')}});
  assert.match(buzzer, /buzzer = _Buzzer\(16\)/);
  const uart = generate({type:'uart_create',inputs:{ID:number(1),TX:pin('13'),RX:pin('14'),BAUD:number(9600),TIMEOUT:number(100)}});
  assert.match(uart, /tx=_bus_pin\(18\), rx=_bus_pin\(19\)/);
  assert.ok(!uart.includes('import microbit'));
});

test('Matrixbit pin selector excludes reserved board numbers', () => {
  const workspace = new Blockly.Workspace();
  try {
    const block = workspace.newBlock('matrixbit_pin_number');
    const values = block.getField('PIN').getOptions(false).map(([,value])=>value);
    assert.ok(values.includes('0'));
    for (const reserved of ['12','17','18','21','22']) assert.ok(!values.includes(reserved));
  } finally {workspace.dispose();}
});

test('UART category and messages use the Chinese serial-port translation', () => {
  applyLanguage('zh-CN');
  try {
    assert.ok(createToolbox().contents.some(category=>category.name==='串口'));
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('uart_create');
      assert.match(block.toString(), /^串口 端口/);
    } finally {workspace.dispose();}
  } finally {applyLanguage('en');}
});
