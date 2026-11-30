import { common } from 'blockly/core';
import { Order, pythonGenerator } from 'blockly/python';
import { blockMessage } from '../../i18n/index.js';
import { requiredValue } from '../../python/expressions.js';
import { rotaryEncoderRuntime } from '../../python/rotary-encoder.js';

const pin = name => ({ type: 'input_value', name, check: ['Number', 'String'] });
const encoder = { type: 'field_variable', name: 'VAR', variable: 'encoder' };
const variable = (block, generator) => generator.getVariableName(block.getFieldValue('VAR'));
const colour = 155;

common.defineBlocksWithJsonArray([
  { type: 'encoder_create', message0: blockMessage('encoderCreate'), args0: [encoder, pin('CLK'), pin('DT')],
    inputsInline: true, previousStatement: null, nextStatement: null, colour, tooltip: blockMessage('encoderCreateHint') },
  { type: 'encoder_left', message0: blockMessage('encoderLeft'), args0: [encoder],
    output: 'Boolean', colour, tooltip: blockMessage('encoderReadHint') },
  { type: 'encoder_right', message0: blockMessage('encoderRight'), args0: [encoder],
    output: 'Boolean', colour, tooltip: blockMessage('encoderReadHint') },
]);

pythonGenerator.addReservedWords('_RotaryEncoder,_encoder_pin');

pythonGenerator.forBlock.encoder_create = (block, generator) => {
  const clk = requiredValue(block, generator, 'CLK', Order.NONE, 'CLK');
  const dt = requiredValue(block, generator, 'DT', Order.NONE, 'DT');
  generator.definitions_.import_encoder_pin = 'from machine import Pin as _encoder_pin';
  generator.definitions_.rotary_encoder = rotaryEncoderRuntime;
  return `${variable(block, generator)} = _RotaryEncoder(${clk}, ${dt})\n`;
};
for (const [type, direction] of [['encoder_left', 'left'], ['encoder_right', 'right']]) {
  pythonGenerator.forBlock[type] = (block, generator) => [
    `${variable(block, generator)}.${direction}()`, Order.FUNCTION_CALL,
  ];
}
