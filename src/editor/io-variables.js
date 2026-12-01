import { Events, Extensions, Variables } from 'blockly/core';

const objectTypes = {
  gpio_pin_create: 'pin',
  pwm_create: 'pwm',
};

function gpioNumber(block) {
  const input = block.getInputTargetBlock('PIN');
  if (!input) return;
  if (input.type === 'math_number') {
    const number = input.getFieldValue('NUM');
    return Number.isSafeInteger(number) && number >= 0 ? String(number) : null;
  }
  if (input.type === 'text') {
    return /^(?:GP|GPIO)(0|[1-9][0-9]*)$/i.exec(input.getFieldValue('TEXT'))?.[1];
  }
  if (block.type === 'pwm_create' && input.type === 'variables_get') {
    const uses = Variables.getVariableUsesById(block.workspace, input.getFieldValue('VAR'));
    const creators = uses.filter(candidate =>
      candidate.type === 'gpio_pin_create' &&
      candidate.getFieldValue('VAR') === input.getFieldValue('VAR'));
    if (creators.length === 1) return gpioNumber(creators[0]);
  }
}

Extensions.register('suggest_io_variable', function () {
  this.setOnChange(event => {
    if (this.isInFlyout || !event.recordUndo) return;
    const input = this.getInputTargetBlock('PIN');
    const pinChanged =
      (event.type === Events.BLOCK_CREATE && event.ids.includes(this.id)) ||
      (event.type === Events.BLOCK_CHANGE && event.blockId === input?.id) ||
      (event.type === Events.BLOCK_MOVE &&
        ((event.oldParentId === this.id && event.oldInputName === 'PIN') ||
          (event.newParentId === this.id && event.newInputName === 'PIN'))) ||
      (event.type === Events.VAR_RENAME && input?.type === 'variables_get' &&
        event.varId === input.getFieldValue('VAR'));
    if (!pinChanged) return;

    const prefix = objectTypes[this.type];
    const field = this.getField('VAR');
    const variable = field.getVariable();
    if (!variable || !new RegExp(`^${prefix}[0-9]+$`).test(variable.getName())) return;
    const number = gpioNumber(this);
    if (number == null) return;
    const name = prefix + number;
    if (name === variable.getName()) return;

    const workspace = this.workspace;
    const variables = workspace.getVariableMap();
    const existing = variables.getVariable(name, variable.getType());
    const uses = Variables.getVariableUsesById(workspace, variable.getId());
    const sharedCreator = uses.some(block =>
      block !== this && (Object.hasOwn(objectTypes, block.type) || block.type === 'variables_set'));
    const group = Events.getGroup();
    Events.setGroup(event.group);
    try {
      if (!existing && !sharedCreator) {
        // Keep the variable ID so downstream reads and writes follow the rename.
        variables.renameVariable(variable, name);
      } else if (sharedCreator || uses.length === 1) {
        field.setValue((existing ?? variables.createVariable(name, variable.getType())).getId());
      }
    } finally {
      Events.setGroup(group);
    }
  });
});
