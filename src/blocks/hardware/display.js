import { common } from 'blockly/core';
import { Order, pythonGenerator } from 'blockly/python';
import { blockMessage, t } from '../../i18n/index.js';
import { displayName, displayVariableField, oledDisplay, st7735Display, prepareOledDisplay, prepareSt7735Display, warnMissingDisplayDriver } from '../../python/display.js';

import { requiredValue } from '../../python/expressions.js';

const colour = 155;
const formats = ['MONO_VLSB', 'MONO_HLSB', 'MONO_HMSB', 'GS2_HMSB', 'GS4_HMSB', 'GS8', 'RGB565'];
const fbImport = generator => {
  generator.definitions_.import_display_framebuf = 'import framebuf as _display_framebuf';
};
const statement = { previousStatement: null, nextStatement: null, colour };
const number = name => ({ type: 'input_value', name, check: 'Number' });
const value = (block, generator, name, fallback) =>
  generator.valueToCode(block, name, Order.NONE) || fallback;

const tm1637Variable = () => ({ ...displayVariableField(), variable: 'tm1637_display' });
const colonField = enabled => ({
  type: 'field_checkbox', name: 'COLON', checked: enabled,
});
pythonGenerator.addReservedWords('_DisplayTM1637');

const rotationField = {
  type: 'field_dropdown', name: 'ROTATION', options: [
    [blockMessage('displayLandscape'), '1'],
    [blockMessage('displayPortrait'), '0'],
    [blockMessage('displayLandscapeFlip'), '3'],
    [blockMessage('displayPortraitFlip'), '2'],
  ],
};

common.defineBlocksWithJsonArray([
  {
    type: 'display_tm1637_init', message0: blockMessage('tm1637Init'),
    args0: [tm1637Variable(), number('CLK'), number('DIO'), number('BRIGHTNESS')],
    tooltip: blockMessage('tm1637InitHint'), inputsInline: true, ...statement,
  },
  {
    type: 'display_tm1637_number', message0: blockMessage('tm1637Number'),
    args0: [tm1637Variable(), number('VALUE')],
    tooltip: blockMessage('tm1637NumberHint'), ...statement,
  },
  {
    type: 'display_tm1637_numbers', message0: blockMessage('tm1637Numbers'),
    args0: [tm1637Variable(), number('LEFT'), number('RIGHT'), colonField(true)],
    tooltip: blockMessage('tm1637NumbersHint'), inputsInline: true, ...statement,
  },
  {
    type: 'display_tm1637_text', message0: blockMessage('tm1637Text'),
    args0: [tm1637Variable(), { type: 'input_value', name: 'TEXT', check: 'String' }, colonField(false)],
    tooltip: blockMessage('tm1637TextHint'), inputsInline: true, ...statement,
  },
  {
    type: 'display_tm1637_brightness', message0: blockMessage('tm1637Brightness'),
    args0: [tm1637Variable(), number('BRIGHTNESS')],
    tooltip: blockMessage('tm1637BrightnessHint'), ...statement,
  },
  {
    type: 'framebuf_create', message0: blockMessage('framebufCreate'),
    args0: [displayVariableField(), { type: 'input_value', name: 'BUFFER' }, number('WIDTH'), number('HEIGHT')],
    message1: blockMessage('framebufOptions'), args1: [number('FORMAT'), number('STRIDE')],
    tooltip: blockMessage('framebufCreateHint'), inputsInline: true, ...statement
  },
  {
    type: 'framebuf_format', message0: blockMessage('framebufFormat'),
    args0: [{ type: 'field_dropdown', name: 'FORMAT', options: formats.map(format => [format, format]) }],
    output: 'Number', colour
  },
  {
    type: 'display_ssd1306_driver', message0: blockMessage('displayOledDriver'),
    tooltip: blockMessage('displayDriverHint'), hat: 'cap', colour
  },
  {
    type: 'display_st7735_driver', message0: blockMessage('displaySt7735Driver'),
    tooltip: blockMessage('displayDriverHint'), hat: 'cap', colour
  },
  {
    type: 'display_ssd1306_init',
    message0: blockMessage('displayOledSetup'), args0: [displayVariableField()],
    message1: blockMessage('displayOledSize'), args1: [number('WIDTH'), number('HEIGHT')],
    message2: blockMessage('displayOledBus'), args2: [number('I2C'), number('SCL'), number('SDA'), number('ADDRESS')],
    tooltip: blockMessage('displayOledSetupHint'),
    inputsInline: true,
    ...statement,
  },
  {
    type: 'display_st7735_init',
    message0: blockMessage('displaySt7735Setup'), args0: [displayVariableField()],
    message1: blockMessage('displaySt7735Size'), args1: [number('WIDTH'), number('HEIGHT')],
    message2: blockMessage('displaySt7735Rotation'), args2: [rotationField],
    message3: blockMessage('displaySt7735Bus'), args3: [number('SPI'), number('BAUD')],
    message4: blockMessage('displaySt7735Data'), args4: [number('SCK'), number('MOSI')],
    message5: blockMessage('displaySt7735Select'), args5: [number('CS'), number('DC')],
    message6: blockMessage('displaySt7735Reset'), args6: [number('RES')],
    tooltip: blockMessage('displaySt7735SetupHint'),
    ...statement,
  },
  {
    type: 'display_text',
    message0: blockMessage('displayText'),
    args0: [
      displayVariableField(), { type: 'input_value', name: 'TEXT', check: 'String' },
      number('X'), number('Y'), number('COLOR'),
    ],
    tooltip: blockMessage('displayTextHint'),
    inputsInline: true,
    ...statement,
  },
  {
    type: 'display_pixel',
    message0: blockMessage('displayPixel'),
    args0: [displayVariableField(), number('X'), number('Y'), number('COLOR')],
    tooltip: blockMessage('displayPixelHint'),
    inputsInline: true,
    ...statement,
  },
  {
    type: 'display_fill',
    message0: blockMessage('displayFill'),
    args0: [displayVariableField(), number('COLOR')],
    tooltip: blockMessage('displayFillHint'),
    ...statement,
  },
  {
    type: 'display_show',
    message0: blockMessage('displayShow'), args0: [displayVariableField()],
    tooltip: blockMessage('displayShowHint'),
    ...statement,
  },
]);

const tm1637Colon = block => block.getFieldValue('COLON') === 'TRUE' ? 'True' : 'False';

Object.assign(pythonGenerator.forBlock, {
  display_tm1637_init: (block, generator) => {
    const clk = requiredValue(block, generator, 'CLK', Order.NONE, 'CLK GPIO');
    const dio = requiredValue(block, generator, 'DIO', Order.NONE, 'DIO GPIO');
    const brightness = generator.valueToCode(block, 'BRIGHTNESS', Order.NONE);
    generator.definitions_.import_display_pin = 'from machine import Pin as _display_pin';
    generator.definitions_.import_display_tm1637 = 'from tm1637 import TM1637 as _DisplayTM1637';
    const args = [`clk=_display_pin(${clk})`, `dio=_display_pin(${dio})`];
    if (brightness) args.push(`brightness=${brightness}`);
    return `${displayName(block, generator)} = _DisplayTM1637(${args.join(', ')})\n`;
  },
  display_tm1637_number: (block, generator) =>
    `${displayName(block, generator)}.number(${value(block, generator, 'VALUE', '0')})\n`,
  display_tm1637_numbers: (block, generator) => {
    const left = value(block, generator, 'LEFT', '0');
    const right = value(block, generator, 'RIGHT', '0');
    return `${displayName(block, generator)}.numbers(${left}, ${right}, colon=${tm1637Colon(block)})\n`;
  },
  display_tm1637_text: (block, generator) =>
    `${displayName(block, generator)}.show(${value(block, generator, 'TEXT', "''")}, colon=${tm1637Colon(block)})\n`,
  display_tm1637_brightness: (block, generator) =>
    `${displayName(block, generator)}.brightness(${value(block, generator, 'BRIGHTNESS', '7')})\n`,
  framebuf_create: (block, generator) => {
    const buffer = requiredValue(block, generator, 'BUFFER', Order.NONE, t('framebufBuffer'));
    const width = requiredValue(block, generator, 'WIDTH', Order.NONE, t('framebufWidth'));
    const height = requiredValue(block, generator, 'HEIGHT', Order.NONE, t('framebufHeight'));
    const format = requiredValue(block, generator, 'FORMAT', Order.NONE, t('framebufFormatLabel'));
    const stride = generator.valueToCode(block, 'STRIDE', Order.NONE);
    fbImport(generator);
    return `${displayName(block, generator)} = _display_framebuf.FrameBuffer(${[buffer, width, height, format, ...(stride ? [stride] : [])].join(', ')})\n`;
  },
  framebuf_format: (block, generator) => {
    fbImport(generator);
    return [`_display_framebuf.${block.getFieldValue('FORMAT')}`, Order.MEMBER];
  },
  display_ssd1306_driver: (_block, generator) => {
    prepareOledDisplay(generator);
    return '';
  },
  display_st7735_driver: (_block, generator) => {
    prepareSt7735Display(generator);
    return '';
  },
  display_ssd1306_init: (block, generator) => {
    warnMissingDisplayDriver(block, 'display_ssd1306_driver', 'SSD1306');
    const values = Object.fromEntries([
      ['width', 'WIDTH', '128'], ['height', 'HEIGHT', '64'], ['i2c', 'I2C', '0'],
      ['scl', 'SCL', '22'], ['sda', 'SDA', '23'], ['address', 'ADDRESS', '60'],
    ].map(([key, name, fallback]) => [key, value(block, generator, name, fallback)]));
    return `${displayName(block, generator)} = ${oledDisplay(values)}\n`;
  },
  display_st7735_init: (block, generator) => {
    warnMissingDisplayDriver(block, 'display_st7735_driver', 'ST7735');
    const values = Object.fromEntries([
      ['width', 'WIDTH', '160'], ['height', 'HEIGHT', '128'],
      ['spi', 'SPI', '2'], ['baud', 'BAUD', '20000000'], ['sck', 'SCK', '18'],
      ['mosi', 'MOSI', '23'], ['cs', 'CS', '5'], ['dc', 'DC', '4'], ['res', 'RES', '19'],
    ].map(([key, name, fallback]) => [key, value(block, generator, name, fallback)]));
    values.rotation = block.getFieldValue('ROTATION');
    return `${displayName(block, generator)} = ${st7735Display(values)}\n`;
  },
  display_text: (block, generator) => {
    const text = value(block, generator, 'TEXT', "''");
    const [x, y, color] = ['X', 'Y', 'COLOR'].map(name => value(block, generator, name, name === 'COLOR' ? '65535' : '0'));
    return `${displayName(block, generator)}.text(str(${text}), int(${x}), int(${y}), int(${color}))\n`;
  },
  display_pixel: (block, generator) => {
    const [x, y, color] = ['X', 'Y', 'COLOR'].map(name => value(block, generator, name, name === 'COLOR' ? '65535' : '0'));
    return `${displayName(block, generator)}.pixel(int(${x}), int(${y}), int(${color}))\n`;
  },
  display_fill: (block, generator) =>
    `${displayName(block, generator)}.fill(int(${value(block, generator, 'COLOR', '0')}))\n`,
  display_show: (block, generator) => `${displayName(block, generator)}.show()\n`,
});
