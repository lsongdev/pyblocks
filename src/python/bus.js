import { Order } from 'blockly/python';
import { t } from '../i18n/index.js';
import { PythonBlockError } from './errors.js';

export const busValue = (block, generator, name, fallback) =>
  generator.valueToCode(block, name, Order.NONE) || fallback;

function encodeData(block, generator) {
  generator.definitions_.bus_bytes = `def _bus_bytes(data):
    if isinstance(data, str):
        return data.encode("utf-8")
    return bytes(data)`;
  return `_bus_bytes(${busValue(block, generator, 'DATA', "b''")})`;
}

export function busMethod(socket, method, args, statement = false) {
  return (block, generator) => {
    const receiver = generator.valueToCode(block, socket, Order.MEMBER);
    if (!receiver) throw new PythonBlockError(t('requiredExpression', socket === 'BUS' ? 'I2C' : t('uart')));
    const parameters = args.map(arg => arg === 'DATA'
      ? encodeData(block, generator)
      : busValue(block, generator, arg, arg === 'COUNT' ? '1' : '0'));
    const expression = `${receiver}.${method}(${parameters.join(', ')})`;
    return statement ? expression + '\n' : [expression, Order.FUNCTION_CALL];
  };
}
