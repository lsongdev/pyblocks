import { common, Names } from 'blockly/core';
import { Order, pythonGenerator } from 'blockly/python';
import { blockMessage, t } from '../../i18n/index.js';
import { PythonBlockError } from '../../python/errors.js';
import { eventHandler } from '../../python/events.js';
import { claimEventSchedule, scheduledUpdate } from '../../python/event-scheduler.js';
import { inAsyncFunction } from '../../python/async-context.js';

const colour = 260;
const statement = { previousStatement: null, nextStatement: null };
const body = { type: 'input_statement', name: 'DO' };
const task = () => ({ type: 'input_value', name: 'TASK', check: 'AsyncTask' });
common.defineBlocksWithJsonArray([
  { type: 'asyncio_run', message0: blockMessage('asyncRun'), message1: blockMessage('buttonEventBody'),
    args1: [body], ...statement, colour, tooltip: blockMessage('asyncRunHint') },
  { type: 'asyncio_create_task', message0: blockMessage('asyncCreateTask'), message1: blockMessage('buttonEventBody'),
    args1: [body], output: 'AsyncTask', colour, tooltip: blockMessage('asyncCreateTaskHint') },
  { type: 'asyncio_run_every', message0: blockMessage('asyncRunEvery'), args0: [{ type: 'input_value', name: 'MS', check: 'Number' }],
    message1: blockMessage('buttonEventBody'), args1: [body], ...statement, colour, tooltip: blockMessage('asyncRunEveryHint') },
  { type: 'asyncio_start_events', message0: blockMessage('startEventChecks'), args0: [{ type: 'input_value', name: 'MS', check: 'Number' }],
    ...statement, colour, tooltip: blockMessage('asyncStartEventsHint') },
  { type: 'asyncio_sleep', message0: blockMessage('asyncSleep'), args0: [
    { type: 'input_value', name: 'DURATION', check: 'Number' },
    { type: 'field_dropdown', name: 'UNIT', options: [[blockMessage('milliseconds'), 'MS'], [blockMessage('asyncSeconds'), 'S']] },
  ], output: null, colour, tooltip: blockMessage('asyncSleepHint') },
  { type: 'asyncio_return', message0: blockMessage('asyncReturn'), args0: [{ type: 'input_value', name: 'VALUE' }],
    previousStatement: null, colour, tooltip: blockMessage('asyncReturnHint') },
  { type: 'asyncio_cancel_task', message0: blockMessage('asyncCancelTask'), args0: [task()], ...statement, colour,
    tooltip: blockMessage('asyncCancelHint') },
]);
pythonGenerator.addReservedWords('_asyncio');
function module(generator) {
  generator.definitions_.import_asyncio = 'import asyncio as _asyncio';
  return '_asyncio';
}
function requireAsync(generator) {
  if (!inAsyncFunction(generator)) throw new PythonBlockError(t('asyncContextRequired'));
}
function taskCode(block, generator, order = Order.NONE) {
  const code = generator.valueToCode(block, 'TASK', order);
  if (!code) throw new PythonBlockError(t('requiredExpression', t('asyncTask')));
  return code;
}
// At top level owns the loop; inside an async program schedules a task.
function periodic(block, generator, callback) {
  const nested = inAsyncFunction(generator);
  if (!nested && block.getSurroundParent()) throw new PythonBlockError(t('asyncContextRequired'));
  const asyncModule = module(generator);
  const ms = generator.valueToCode(block, 'MS', Order.NONE) || '20';
  const name = generator.nameDB_.getDistinctName('_async_periodic', Names.NameType.PROCEDURE);
  generator.definitions_[name] = `async def ${name}(interval):\n    while True:\n        ${callback}\n        await ${asyncModule}.sleep_ms(interval)\n`;
  return `${asyncModule}.${nested ? 'create_task' : 'run'}(${name}(max(1, int(${ms}))))\n`;
}
Object.assign(pythonGenerator.forBlock, {
  asyncio_run_every(block, generator) {
    const { name, code } = eventHandler(block, generator, '_async_periodic_body', { asynchronous: true });
    generator.definitions_[name] = code;
    return periodic(block, generator, `await ${name}()`);
  },
  asyncio_start_events(block, generator) {
    const claim = claimEventSchedule(generator, block);
    return claim + '\n' + periodic(block, generator, scheduledUpdate(generator, block));
  },
  asyncio_run(block, generator) {
    if (inAsyncFunction(generator)) throw new PythonBlockError(t('asyncNestedRun'));
    module(generator);
    const { name, code } = eventHandler(block, generator, '_async_main', { asynchronous: true });
    return code + `${module(generator)}.run(${name}())\n`;
  },
  asyncio_create_task(block, generator) {
    requireAsync(generator);
    const asyncModule = module(generator);
    const { name, code } = eventHandler(block, generator, '_async_task', { asynchronous: true });
    generator.definitions_[name] = code;
    return [`${asyncModule}.create_task(${name}())`, Order.FUNCTION_CALL];
  },
  asyncio_sleep(block, generator) {
    const duration = generator.valueToCode(block, 'DURATION', Order.NONE) || '0';
    const milliseconds = block.getFieldValue('UNIT') === 'MS';
    return [`${module(generator)}.${milliseconds ? 'sleep_ms' : 'sleep'}(${milliseconds ? `int(${duration})` : duration})`, Order.FUNCTION_CALL];
  },
  asyncio_return(block, generator) {
    requireAsync(generator);
    return `return ${generator.valueToCode(block, 'VALUE', Order.NONE) || 'None'}\n`;
  },
  asyncio_cancel_task: (block, generator) => `${taskCode(block, generator, Order.MEMBER)}.cancel()\n`,
});
