import { common, Names } from 'blockly/core';
import { Order, pythonGenerator } from 'blockly/python';
import { blockMessage, t } from '../../i18n/index.js';
import { PythonBlockError } from '../../python/errors.js';
import { eventHandler } from '../../python/events.js';
import { functionContext } from '../../python/async-context.js';
import { conditionEventRuntime, changeRuntime } from '../../python/condition-events.js';
import { registerCondition, updateEvents, asyncUpdateEventsName } from '../../python/event-scheduler.js';

const colour = 30;
const predicate = { type: 'input_value', name: 'CONDITION', check: 'Boolean' };
const statement = { previousStatement: null, nextStatement: null };
common.defineBlocksWithJsonArray([
  { type: 'events_when', message0: blockMessage('eventsWhen'), args0: [predicate],
    message1: blockMessage('eventsAsyncOption'), args1: [{ type: 'field_checkbox', name: 'ASYNC', checked: false }],
    message2: blockMessage('buttonEventBody'), args2: [{ type: 'input_statement', name: 'DO' }],
    hat: 'cap', colour, tooltip: blockMessage('eventsWhenHint') },
  { type: 'events_update', message0: blockMessage('eventsUpdate'), ...statement, colour,
    tooltip: blockMessage('eventsUpdateHint') },
  { type: 'events_update_async', message0: blockMessage('eventsUpdateAsync'), output: null, colour,
    tooltip: blockMessage('eventsUpdateAsyncHint') },
  { type: 'events_change', message0: blockMessage('eventsChange'), args0: [
    { type: 'input_value', name: 'VALUE' },
    { type: 'field_dropdown', name: 'MODE', options: [
      [blockMessage('eventsChanged'), 'change'], [blockMessage('eventsRising'), 'rise'], [blockMessage('eventsFalling'), 'fall'],
    ] },
  ], output: 'Boolean', colour, tooltip: blockMessage('eventsChangeHint') },
  { type: 'events_debounced_rise', message0: blockMessage('eventsDebouncedRise'), args0: [
    predicate, { type: 'field_number', name: 'STABLE', value: 25, min: 0, max: 60000, precision: 1 },
  ], output: 'Boolean', colour, tooltip: blockMessage('eventsDebouncedRiseHint') },
]);

pythonGenerator.addReservedWords('_event_change,_condition_time,_condition_sample');
function required(block, generator, input) {
  const value = generator.valueToCode(block, input, Order.NONE);
  if (!value) throw new PythonBlockError(t('requiredExpression', t('eventCondition')));
  return value;
}
function memory(generator) {
  const name = generator.nameDB_.getDistinctName('_event_state', Names.NameType.VARIABLE);
  generator.definitions_[name] = name + ' = []';
  return name;
}
pythonGenerator.forBlock.events_when = (block, generator) => {
  if (block.getParent()) throw new PythonBlockError(t('eventsScope'));
  const condition = functionContext(generator, false, () => required(block, generator, 'CONDITION'));
  const asynchronous = block.getFieldValue('ASYNC') === 'TRUE';
  const { name, code } = eventHandler(block, generator, '_on_condition', { condition, asynchronous });
  generator.definitions_[name] = code;
  registerCondition(generator, block, name, asynchronous);
  return '';
};
pythonGenerator.forBlock.events_update = (block, generator) => updateEvents(generator, block);
pythonGenerator.forBlock.events_update_async = (block, generator) => [asyncUpdateEventsName(generator, block) + '()', Order.FUNCTION_CALL];
pythonGenerator.forBlock.events_change = (block, generator) => {
  const value = required(block, generator, 'VALUE');
  generator.definitions_.event_change = changeRuntime;
  return ['_event_change(' + memory(generator) + ', ' + value + ', "' + block.getFieldValue('MODE') + '")', Order.FUNCTION_CALL];
};
pythonGenerator.forBlock.events_debounced_rise = (block, generator) => {
  const value = required(block, generator, 'CONDITION');
  generator.definitions_.import_condition_time = 'import utime as _condition_time';
  generator.definitions_.condition_edges = conditionEventRuntime;
  return ['_condition_sample(' + memory(generator) + ', ' + value + ', ' + block.getFieldValue('STABLE') + ')', Order.FUNCTION_CALL];
};
