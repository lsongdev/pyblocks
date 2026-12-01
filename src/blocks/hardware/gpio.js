import { common } from 'blockly/core';
import { Order, pythonGenerator } from 'blockly/python';
import { blockMessage } from '../../i18n/index.js';
import { requiredValue, memberReceiver } from '../../python/expressions.js';
import { t } from '../../i18n/index.js';
import { eventHandler } from '../../python/events.js';
import '../../editor/io-variables.js';

const colour = 155;
const pin = { type: 'input_value', name: 'PIN', check: ['Number', 'String'] };
const pinVariable = { type: 'field_variable', name: 'VAR', variable: 'pin0' };
const level = {
  type: 'field_dropdown',
  name: 'LEVEL',
  options: [[blockMessage('pinLow'), '0'], [blockMessage('pinHigh'), '1']],
};

const pullField = (keep = false) => ({
  type: 'field_dropdown', name: 'PULL', options: [
    ...(keep ? [[blockMessage('pullKeep'), 'KEEP']] : []),
    [blockMessage('pullDown'), 'DOWN'], [blockMessage('pullUp'), 'UP'], [blockMessage('pullNone'), 'NONE'],
  ],
});
const statement = { previousStatement: null, nextStatement: null, colour };

const irqTriggers = {
  rising: '_gpio_pin.IRQ_RISING',
  falling: '_gpio_pin.IRQ_FALLING',
  both: '_gpio_pin.IRQ_RISING | _gpio_pin.IRQ_FALLING',
};

common.defineBlocksWithJsonArray([
  { type: 'gpio_time_pulse_us', message0: blockMessage('gpioTimePulse'), args0: [pin, level, { type: 'input_value', name: 'TIMEOUT', check: 'Number' }], output: 'Number', colour, tooltip: blockMessage('gpioTimePulseHint'), inputsInline: true },
  { type: 'gpio_pin_create', message0: blockMessage('gpioPinCreate'), args0: [pinVariable, pin, {
    type: 'field_dropdown', name: 'MODE', options: [['IN', 'IN'], ['OUT', 'OUT'], ['OPEN_DRAIN', 'OPEN_DRAIN']],
  }], message1: blockMessage('gpioPinOptions'), args1: [pullField(true), { type: 'input_value', name: 'VALUE', check: ['Number', 'Boolean'] }],
    ...statement, extensions: ['suggest_io_variable'], tooltip: blockMessage('gpioPinCreateHint') },
  { type: 'gpio_pin_read', message0: blockMessage('gpioPinRead'), args0: [{ type: 'input_value', name: 'OBJECT', check: 'Pin' }], output: 'Number', colour },
  { type: 'gpio_pin_write', message0: blockMessage('gpioPinWrite'), args0: [pinVariable, { type: 'input_value', name: 'VALUE', check: ['Number', 'Boolean'] }], inputsInline: true, ...statement },
  {
    type: 'gpio_set_pull', message0: blockMessage('gpioSetPull'), args0: [pin, pullField()],
    tooltip: blockMessage('gpioSetPullHint'), inputsInline: true, ...statement,
  },
  {
    type: 'gpio_read_digital',
    message0: blockMessage('pinRead'),
    args0: [pin],
    message1: blockMessage('gpioInputPull'),
    args1: [pullField(true)],
    tooltip: blockMessage('gpioReadHint'),
    inputsInline: true,
    output: 'Number',
    colour,
  },
  {
    type: 'gpio_write_digital',
    message0: blockMessage('pinWrite'),
    args0: [pin, level],
    tooltip: blockMessage('gpioWriteHint'),
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour,
  },
  {
    type: 'gpio_on_edge',
    message0: blockMessage('gpioOnEdge'),
    args0: [
      pin,
      {
        type: 'field_dropdown',
        name: 'EDGE',
        options: [
          [blockMessage('gpioRising'), 'rising'],
          [blockMessage('gpioFalling'), 'falling'],
          [blockMessage('gpioBoth'), 'both'],
        ],
      },
    ],
    message1: blockMessage('gpioInputPull'),
    args1: [pullField(true)],
    message2: blockMessage('buttonEventBody'),
    args2: [{ type: 'input_statement', name: 'DO' }],
    tooltip: blockMessage('gpioOnEdgeHint'),
    colour,
    hat: 'cap',
  },
]);

pythonGenerator.addReservedWords('_gpio_pin,_gpio_irq_inputs,_gpio_callback_pin,_gpio_time_pulse_us');

function pinId(block, generator) {
  generator.definitions_.import_gpio_pin = 'from machine import Pin as _gpio_pin';
  return generator.valueToCode(block, 'PIN', Order.NONE) || '0';
}

function pullOption(block) {
  const pull = block.getFieldValue('PULL');
  if (pull === 'KEEP') return '';
  return `, pull=${{DOWN: '_gpio_pin.PULL_DOWN', UP: '_gpio_pin.PULL_UP', NONE: 'None'}[pull]}`;
}

Object.assign(pythonGenerator.forBlock, {
  gpio_time_pulse_us: (block, generator) => {
    const id = pinId(block, generator);
    const timeout = generator.valueToCode(block, 'TIMEOUT', Order.NONE) || '30000';
    generator.definitions_.import_gpio_time_pulse = 'from machine import time_pulse_us as _gpio_time_pulse_us';
    return [`_gpio_time_pulse_us(_gpio_pin(${id}, _gpio_pin.IN), ${block.getFieldValue('LEVEL')}, int(${timeout}))`, Order.FUNCTION_CALL];
  },
  gpio_pin_create: (block, generator) => {
    const id = pinId(block, generator);
    const mode = block.getFieldValue('MODE');
    const initial = generator.valueToCode(block, 'VALUE', Order.NONE);
    const variable = generator.getVariableName(block.getFieldValue('VAR'));
    return `${variable} = _gpio_pin(${id}, _gpio_pin.${mode}${pullOption(block)}${initial ? `, value=${initial}` : ''})\n`;
  },
  gpio_pin_read: (block, generator) => [`${memberReceiver(block, generator, 'OBJECT')}.value()`, Order.FUNCTION_CALL],
  gpio_pin_write: (block, generator) => {
    const pin = generator.getVariableName(block.getFieldValue('VAR'));
    const value = requiredValue(block, generator, 'VALUE', Order.NONE, t('expressionLabel'));
    return `${pin}.value(${value})\n`;
  },
  gpio_set_pull: (block, generator) => `_gpio_pin(${pinId(block, generator)}, _gpio_pin.IN${pullOption(block)})\n`,
  gpio_on_edge: (block, generator) => {
    const pin = pinId(block, generator);
    const trigger = irqTriggers[block.getFieldValue('EDGE')];
    const { name, code } = eventHandler(block, generator, '_on_gpio_edge', { parameters: ['_gpio_callback_pin'] });
    generator.definitions_.gpio_irq_inputs = '_gpio_irq_inputs = []';
    return code +
      `_gpio_irq_inputs.append(_gpio_pin(${pin}, _gpio_pin.IN${pullOption(block)}))\n` +
      `_gpio_irq_inputs[-1].irq(handler=${name}, trigger=${trigger})\n`;
  },
  gpio_read_digital: (block, generator) => [
    `_gpio_pin(${pinId(block, generator)}, _gpio_pin.IN${pullOption(block)}).value()`, Order.FUNCTION_CALL,
  ],
  gpio_write_digital: (block, generator) =>
    `_gpio_pin(${pinId(block, generator)}, _gpio_pin.OUT, value=${block.getFieldValue('LEVEL')})\n`,
});
