import { common } from 'blockly/core';
import { Order, pythonGenerator } from 'blockly/python';
import { blockMessage } from '../../i18n/index.js';
import { busMethod, busValue as value } from '../../python/bus.js';

const input = (name, check = 'Number') => ({ type: 'input_value', name, check });
const pin = name => input(name, ['Number', 'String']);
const uart = input('UART', 'UART');
const count = input('COUNT');
const data = input('DATA', ['String', 'Array', 'Bytes']);
const statement = { previousStatement: null, nextStatement: null, inputsInline: true, };
const uartColour = 205;

common.defineBlocksWithJsonArray([
  {
    type: 'uart_create',
    message0: blockMessage('uartCreate'),
    args0: [input('ID'), pin('TX'), pin('RX'), input('BAUD')],
    message1: blockMessage('uartOptions'),
    args1: [
      { type: 'field_dropdown', name: 'BITS', options: [['8', '8'], ['7', '7'], ['9', '9']] },
      {
        type: 'field_dropdown', name: 'PARITY', options: [
          [blockMessage('uartNoParity'), 'None'], [blockMessage('uartEvenParity'), '0'], [blockMessage('uartOddParity'), '1'],
        ]
      },
      { type: 'field_dropdown', name: 'STOP', options: [['1', '1'], ['2', '2']] },
      input('TIMEOUT'),
    ],
    output: 'UART',
    colour: uartColour,
    ...statement,
  },
  { type: 'uart_any', message0: blockMessage('uartAny'), args0: [uart], output: 'Boolean', colour: uartColour },
  { type: 'uart_read', message0: blockMessage('uartRead'), args0: [uart, count], output: 'Bytes', colour: uartColour },
  { type: 'uart_read_line', message0: blockMessage('uartReadLine'), args0: [uart], output: 'Bytes', colour: uartColour },
  { type: 'uart_write', message0: blockMessage('uartWrite'), args0: [uart, data], ...statement, colour: uartColour },
  { type: 'uart_close', message0: blockMessage('uartClose'), args0: [uart], ...statement, colour: uartColour },
]);

pythonGenerator.addReservedWords('_bus_pin,_bus_uart,_bus_bytes');

const uartAny = busMethod('UART', 'any', []);

Object.assign(pythonGenerator.forBlock, {
  uart_create(block, generator) {
    generator.definitions_.import_bus_pin = 'from machine import Pin as _bus_pin';
    generator.definitions_.import_bus_uart = 'from machine import UART as _bus_uart';
    const id = value(block, generator, 'ID', '1');
    const tx = value(block, generator, 'TX', '25');
    const rx = value(block, generator, 'RX', '26');
    const baud = value(block, generator, 'BAUD', '9600');
    const timeout = value(block, generator, 'TIMEOUT', '100');
    const bits = block.getFieldValue('BITS');
    const parity = block.getFieldValue('PARITY');
    const stop = block.getFieldValue('STOP');
    return [`_bus_uart(${id}, baudrate=${baud}, tx=_bus_pin(${tx}), rx=_bus_pin(${rx}), bits=${bits}, parity=${parity}, stop=${stop}, timeout=${timeout})`, Order.FUNCTION_CALL];
  },
  uart_any(block, generator) {
    const [expression] = uartAny(block, generator);
    return [`bool(${expression})`, Order.FUNCTION_CALL];
  },
  uart_read: busMethod('UART', 'read', ['COUNT']),
  uart_read_line: busMethod('UART', 'readline', []),
  uart_write: busMethod('UART', 'write', ['DATA'], true),
  uart_close: busMethod('UART', 'deinit', [], true),
});
