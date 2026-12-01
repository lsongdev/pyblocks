import { common } from 'blockly/core';
import { Order, pythonGenerator } from 'blockly/python';
import { blockMessage, t } from '../../i18n/index.js';
import { requiredValue, memberReceiver } from '../../python/expressions.js';
import { busMethod, busValue as value } from '../../python/bus.js';

const input = (name, check = 'Number') => ({ type: 'input_value', name, check });
const pin = name => input(name, ['Number', 'String']);
const bus = input('BUS', 'I2C');
const count = input('COUNT');
const address = input('ADDRESS');
const register = input('REGISTER');
const data = input('DATA', ['String', 'Array', 'Bytes']);
const statement = { previousStatement: null, nextStatement: null, inputsInline: true, };
const i2cColour = 175;
const binary = name => ({ type: 'input_value', name });

common.defineBlocksWithJsonArray([
  { type: 'i2c_write_buffer', message0: blockMessage('i2cWriteBuffer'), args0: [bus, address, binary('DATA')], ...statement, colour: i2cColour, tooltip: blockMessage('busRawHint') },
  { type: 'i2c_writev', message0: blockMessage('i2cWriteVector'), args0: [bus, address, binary('DATA')], ...statement, colour: i2cColour, tooltip: blockMessage('i2cWriteVectorHint') },
  {
    type: 'i2c_create', message0: blockMessage('i2cCreate'),
    args0: [input('ID'), pin('SCL'), pin('SDA'), input('FREQ')], output: 'I2C', colour: i2cColour, ...statement,
  },
  { type: 'i2c_scan', message0: blockMessage('i2cScan'), args0: [bus], output: 'Array', colour: i2cColour },
  { type: 'i2c_read', message0: blockMessage('i2cRead'), args0: [bus, address, count], output: 'Bytes', colour: i2cColour },
  { type: 'i2c_write', message0: blockMessage('i2cWrite'), args0: [bus, address, data], ...statement, colour: i2cColour },
  {
    type: 'i2c_read_register', message0: blockMessage('i2cReadRegister'),
    args0: [bus, address, register, count], output: 'Bytes', colour: i2cColour
  },
  {
    type: 'i2c_write_register', message0: blockMessage('i2cWriteRegister'),
    args0: [bus, address, register, data], ...statement, colour: i2cColour
  },
]);

pythonGenerator.addReservedWords('_bus_pin,_bus_i2c,_bus_bytes');

function rawWrite(block, generator, method) {
  const receiver = memberReceiver(block, generator, 'BUS');
  const data = requiredValue(block, generator, 'DATA', Order.NONE, t('expressionLabel'));
  const address = requiredValue(block, generator, 'ADDRESS', Order.NONE, 'I2C address');
  return `${receiver}.${method}(${address}, ${data})\n`;
}

Object.assign(pythonGenerator.forBlock, {
  i2c_write_buffer: (b, g) => rawWrite(b, g, 'writeto'),
  i2c_writev: (b, g) => rawWrite(b, g, 'writevto'),
  i2c_create(block, generator) {
    generator.definitions_.import_bus_pin = 'from machine import Pin as _bus_pin';
    generator.definitions_.import_bus_i2c = 'from machine import I2C as _bus_i2c';
    const id = value(block, generator, 'ID', '0');
    const scl = value(block, generator, 'SCL', '22');
    const sda = value(block, generator, 'SDA', '23');
    const frequency = value(block, generator, 'FREQ', '100000');
    return [`_bus_i2c(${id}, scl=_bus_pin(${scl}), sda=_bus_pin(${sda}), freq=${frequency})`, Order.FUNCTION_CALL];
  },
  i2c_scan: busMethod('BUS', 'scan', []),
  i2c_read: busMethod('BUS', 'readfrom', ['ADDRESS', 'COUNT']),
  i2c_write: busMethod('BUS', 'writeto', ['ADDRESS', 'DATA'], true),
  i2c_read_register: busMethod('BUS', 'readfrom_mem', ['ADDRESS', 'REGISTER', 'COUNT']),
  i2c_write_register: busMethod('BUS', 'writeto_mem', ['ADDRESS', 'REGISTER', 'DATA'], true),
});
