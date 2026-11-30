import { common } from 'blockly/core';
import { Order, pythonGenerator } from 'blockly/python';
import { blockMessage } from '../../i18n/index.js';
import { displayName, displayVariableField, oledDisplay, st7735Display, prepareOledDisplay, prepareSt7735Display, warnMissingDisplayDriver } from '../../python/display.js';

const colour = 155;
const statement = { previousStatement: null, nextStatement: null, colour };
const number = name => ({ type: 'input_value', name, check: 'Number' });
const value = (block, generator, name, fallback) =>
  generator.valueToCode(block, name, Order.NONE) || fallback;

const rotationField = {
  type: 'field_dropdown', name: 'ROTATION', options: [
    [blockMessage('displayLandscape'), '1'],
    [blockMessage('displayPortrait'), '0'],
    [blockMessage('displayLandscapeFlip'), '3'],
    [blockMessage('displayPortraitFlip'), '2'],
  ],
};

common.defineBlocksWithJsonArray([
  { type: 'display_ssd1306_driver', message0: blockMessage('displayOledDriver'),
    tooltip: blockMessage('displayDriverHint'), hat: 'cap', colour },
  { type: 'display_st7735_driver', message0: blockMessage('displaySt7735Driver'),
    tooltip: blockMessage('displayDriverHint'), hat: 'cap', colour },
  {
    type: 'display_ssd1306_init',
    message0: blockMessage('displayOledSetup'), args0: [displayVariableField()],
    message1: blockMessage('displayOledSize'), args1: [number('WIDTH'), number('HEIGHT')],
    message2: blockMessage('displayOledBus'), args2: [number('I2C'), number('SCL'), number('SDA'), number('ADDRESS')],
    tooltip: blockMessage('displayOledSetupHint'),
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
    type: 'display_clear',
    message0: blockMessage('displayClear'),
    args0: [displayVariableField(), number('COLOR')],
    tooltip: blockMessage('displayClearHint'),
    ...statement,
  },
  {
    type: 'display_refresh',
    message0: blockMessage('displayShow'), args0: [displayVariableField()],
    tooltip: blockMessage('displayShowHint'),
    ...statement,
  },
]);

Object.assign(pythonGenerator.forBlock, {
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
  display_clear: (block, generator) =>
    `${displayName(block, generator)}.fill(int(${value(block, generator, 'COLOR', '0')}))\n`,
  display_refresh: (block, generator) => `${displayName(block, generator)}.show()\n`,
});
