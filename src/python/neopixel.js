import { pythonGenerator } from 'blockly/python';

pythonGenerator.addReservedWords('Pin,NeoPixel');

export function createNeoPixel(block, generator, pin, count) {
  generator.definitions_.import_neopixel_pin = 'from machine import Pin';
  generator.definitions_.import_neopixel = 'from neopixel import NeoPixel';
  const name = generator.getVariableName(block.getFieldValue('VAR'));
  return `${name} = NeoPixel(Pin(${pin}), ${count})\n`;
}
