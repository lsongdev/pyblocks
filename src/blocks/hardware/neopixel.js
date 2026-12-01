import { common } from 'blockly/core';
import { Order, pythonGenerator } from 'blockly/python';
import { blockMessage } from '../../i18n/index.js';
import { createNeoPixel } from '../../python/neopixel.js';

const input = (name, check = 'Number') => ({ type: 'input_value', name, check });
const stripVariable = { type: 'field_variable', name: 'VAR', variable: 'pixels' };
const pin = input('PIN', ['Number', 'String']);
const rgb = [input('RED'), input('GREEN'), input('BLUE')];
const statement = { previousStatement: null, nextStatement: null, inputsInline: true, };

common.defineBlocksWithJsonArray([
  { type: 'neopixel_create', message0: blockMessage('neoCreate'), args0: [stripVariable, pin, input('COUNT')], ...statement, colour: 290 },
  { type: 'neopixel_set', message0: blockMessage('neoSet'), args0: [stripVariable, input('INDEX'), ...rgb], ...statement, colour: 290 },
  { type: 'neopixel_fill', message0: blockMessage('neoFill'), args0: [stripVariable, ...rgb], ...statement, colour: 290 },
  { type: 'neopixel_write', message0: blockMessage('neoWrite'), args0: [stripVariable], ...statement, colour: 290 },
]);

const value = (block, generator, name, fallback = '0') =>
  generator.valueToCode(block, name, Order.NONE) || fallback;
const stripName = (block, generator) => generator.getVariableName(block.getFieldValue('VAR'));
const color = (block, generator) =>
  '(' + ['RED', 'GREEN', 'BLUE'].map(name => value(block, generator, name)).join(', ') + ')';

Object.assign(pythonGenerator.forBlock, {
  neopixel_create(block, generator) {
    const gpio = value(block, generator, 'PIN');
    const count = value(block, generator, 'COUNT', '1');
    return createNeoPixel(block, generator, gpio, count);
  },
  neopixel_set(block, generator) {
    const strip = stripName(block, generator);
    return `${strip}[${value(block, generator, 'INDEX')}] = ${color(block, generator)}\n`;
  },
  neopixel_fill(block, generator) {
    const strip = stripName(block, generator);
    return `${strip}.fill(${color(block, generator)})\n`;
  },
  neopixel_write(block, generator) {
    const strip = stripName(block, generator);
    return `${strip}.write()\n`;
  },
});
