import { common } from 'blockly/core';
import { Order, pythonGenerator } from 'blockly/python';
import { blockMessage, t } from '../../i18n/index.js';
import { requiredValue, memberReceiver } from '../../python/expressions.js';

const input = (name, check = 'Number') => ({ type: 'input_value', name, check });
const pin = name => input(name, ['Number', 'String']);
const statement = { previousStatement: null, nextStatement: null, inputsInline: true, };
const spiColour = 175;
const spi = input('SPI', 'SPI');
const binary = name => ({ type: 'input_value', name });
const bit = name => ({ type: 'field_dropdown', name, options: [['0', '0'], ['1', '1']] });

common.defineBlocksWithJsonArray([
  {
    type: 'spi_create', message0: blockMessage('spiCreate'), args0: [input('ID'), input('BAUD')],
    message1: blockMessage('spiMode'), args1: [bit('POLARITY'), bit('PHASE')],
    message2: blockMessage('spiPins'), args2: [pin('SCK'), pin('MOSI'), pin('MISO')], output: 'SPI', colour: spiColour, tooltip: blockMessage('spiCreateHint')
  },
  { type: 'spi_write', message0: blockMessage('spiWrite'), args0: [spi, binary('DATA')], ...statement, colour: spiColour, tooltip: blockMessage('busRawHint') },
  { type: 'spi_close', message0: blockMessage('spiClose'), args0: [spi], ...statement, colour: spiColour },
]);

pythonGenerator.addReservedWords('_bus_pin,_bus_spi');

Object.assign(pythonGenerator.forBlock, {
  spi_create: (b, g) => {
    g.definitions_.import_bus_pin = 'from machine import Pin as _bus_pin';
    g.definitions_.import_bus_spi = 'from machine import SPI as _bus_spi';
    const id = requiredValue(b, g, 'ID', Order.NONE, 'SPI');
    const baud = requiredValue(b, g, 'BAUD', Order.NONE, t('expressionLabel'));
    const args = [id, `baudrate=${baud}`, `polarity=${b.getFieldValue('POLARITY')}`, `phase=${b.getFieldValue('PHASE')}`];
    for (const pin of ['SCK', 'MOSI', 'MISO']) {
      const code = g.valueToCode(b, pin, Order.NONE);
      if (code) args.push(`${pin.toLowerCase()}=_bus_pin(${code})`);
    }
    return [`_bus_spi(${args.join(', ')})`, Order.FUNCTION_CALL];
  },
  spi_write(block, generator) {
    const receiver = memberReceiver(block, generator, 'SPI');
    const data = requiredValue(block, generator, 'DATA', Order.NONE, t('expressionLabel'));
    return `${receiver}.write(${data})\n`;
  },
  spi_close: (b, g) => `${memberReceiver(b, g, 'SPI')}.deinit()\n`,
});
