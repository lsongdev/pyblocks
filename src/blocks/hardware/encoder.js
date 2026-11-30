import { common } from 'blockly/core';
import { Order, pythonGenerator } from 'blockly/python';
import { blockMessage, t } from '../../i18n/index.js';
import { requiredValue, memberReceiver } from '../../python/expressions.js';
import { rotaryEncoderRuntime } from '../../python/rotary-encoder.js';

const pin = name => ({ type: 'input_value', name, check: ['Number', 'String'] });
const encoder = { type: 'input_value', name: 'ENCODER', check: 'RotaryEncoder' };
const colour = 155;

common.defineBlocksWithJsonArray([
  { type: 'encoder_create', message0: blockMessage('encoderCreate'), args0: [pin('CLK'), pin('DT')],
    inputsInline: true, output: 'RotaryEncoder', colour, tooltip: blockMessage('encoderCreateHint') },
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
  return [`_RotaryEncoder(${clk}, ${dt})`, Order.FUNCTION_CALL];
};
for (const [type, direction] of [['encoder_left', 'left'], ['encoder_right', 'right']]) {
  pythonGenerator.forBlock[type] = (block, generator) => [
    `${memberReceiver(block, generator, 'ENCODER')}.${direction}()`, Order.FUNCTION_CALL,
  ];
}
