import { common } from 'blockly/core';
import { Order, pythonGenerator } from 'blockly/python';
import { blockMessage } from '../../i18n/index.js';
import { requiredValue } from '../../python/expressions.js';
import { ultrasonicRuntime } from '../../python/ultrasonic.js';

const pin = name => ({ type: 'input_value', name, check: ['Number', 'String'] });
const sensor = { type: 'field_variable', name: 'VAR', variable: 'sensor' };
const variable = (block, generator) => generator.getVariableName(block.getFieldValue('VAR'));
const colour = 155;
common.defineBlocksWithJsonArray([
  { type: 'ultrasonic_init', message0: blockMessage('ultrasonicInit'), args0: [sensor, pin('TRIG'), pin('ECHO')],
    previousStatement: null, nextStatement: null, colour, inputsInline: true, tooltip: blockMessage('ultrasonicInitHint') },
  { type: 'ultrasonic_distance', message0: blockMessage('ultrasonicDistance'), args0: [sensor],
    output: 'Number', colour, tooltip: blockMessage('ultrasonicDistanceHint') },
]);
pythonGenerator.addReservedWords('_Ultrasonic,_ultrasonic_pin,_ultrasonic_pulse_us,_ultrasonic_sleep_us');
pythonGenerator.forBlock.ultrasonic_init = (block, generator) => {
  const trig = requiredValue(block, generator, 'TRIG', Order.NONE, 'Trig');
  const echo = requiredValue(block, generator, 'ECHO', Order.NONE, 'Echo');
  generator.definitions_.import_ultrasonic_machine = 'from machine import Pin as _ultrasonic_pin, time_pulse_us as _ultrasonic_pulse_us';
  generator.definitions_.import_ultrasonic_time = 'from time import sleep_us as _ultrasonic_sleep_us';
  generator.definitions_.ultrasonic_runtime = ultrasonicRuntime;
  return `${variable(block, generator)} = _Ultrasonic(${trig}, ${echo})\n`;
};
pythonGenerator.forBlock.ultrasonic_distance = (block, generator) =>
  [`${variable(block, generator)}.distance_cm()`, Order.FUNCTION_CALL];
