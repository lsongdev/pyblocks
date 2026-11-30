import { common } from 'blockly/core';
import { Order, pythonGenerator } from 'blockly/python';
import { blockMessage, t } from '../../i18n/index.js';
import { PythonBlockError } from '../../python/errors.js';

const input = (name, check = 'Number') => ({ type: 'input_value', name, check });
const pin = input('PIN', ['Number', 'String']);
const pwm = input('PWM', 'PWM');
const pixels = input('PIXELS', 'NeoPixel');
const rgb = [input('RED'), input('GREEN'), input('BLUE')];
const statement = { previousStatement: null, nextStatement: null };
const servo = { type: 'field_variable', name: 'VAR', variable: 'servo' };
const buzzer = { type: 'field_variable', name: 'VAR', variable: 'buzzer' };
const dutyMode = { type: 'field_dropdown', name: 'DUTY_MODE', options: [
  [blockMessage('pwmDutyRatio'), 'duty_u16'], [blockMessage('pwmPulseWidth'), 'duty_ns'],
] };
const variable = (block, generator) => generator.getVariableName(block.getFieldValue('VAR'));

common.defineBlocksWithJsonArray([
  { type: 'servo_create', message0: blockMessage('servoCreate'), args0: [servo, pin], message1: blockMessage('servoRange'), args1: [input('MIN'), input('MAX')], message2: blockMessage('servoCalibration'), args2: [input('MAX_ANGLE'), input('NEUTRAL')], tooltip: blockMessage('servoHint'), ...statement, colour: 155 },
  { type: 'servo_angle', message0: blockMessage('servoAngle'), args0: [servo, input('ANGLE')], tooltip: blockMessage('servoAngleHint'), ...statement, colour: 155 },
  { type: 'servo_target', message0: blockMessage('servoTarget'), args0: [servo], output: 'Number', tooltip: blockMessage('servoTargetHint'), colour: 155 },
  { type: 'servo_pulse', message0: blockMessage('servoPulse'), args0: [servo, input('PULSE')], tooltip: blockMessage('servoPulseHint'), ...statement, colour: 155 },
  { type: 'servo_release', message0: blockMessage('servoRelease'), args0: [servo], tooltip: blockMessage('servoReleaseHint'), ...statement, colour: 155 },
  { type: 'servo_speed', message0: blockMessage('servoSpeed'), args0: [servo, input('SPEED')], tooltip: blockMessage('servoSpeedHint'), ...statement, colour: 155 },
  { type: 'servo_stop', message0: blockMessage('servoStop'), args0: [servo], tooltip: blockMessage('servoStopHint'), ...statement, colour: 155 },
  { type: 'buzzer_create', message0: blockMessage('buzzerCreate'), args0: [buzzer, pin], tooltip: blockMessage('buzzerHint'), ...statement, colour: 155 },
  { type: 'buzzer_play', message0: blockMessage('buzzerPlay'), args0: [buzzer, input('FREQ')], tooltip: blockMessage('buzzerPlayHint'), ...statement, colour: 155 },
  { type: 'buzzer_stop', message0: blockMessage('buzzerStop'), args0: [buzzer], tooltip: blockMessage('buzzerStopHint'), ...statement, colour: 155 },
  { type: 'buzzer_release', message0: blockMessage('buzzerRelease'), args0: [buzzer], ...statement, colour: 155 },
  { type: 'pwm_create', message0: blockMessage('pwmCreate'), args0: [pin, input('FREQ'), dutyMode, input('DUTY')], message1: blockMessage('pwmInvert'), args1: [{ type: 'field_checkbox', name: 'INVERT', checked: false }], tooltip: blockMessage('pwmConfigHint'), output: 'PWM', colour: 155 },
  { type: 'pwm_init', message0: blockMessage('pwmInit'), args0: [pwm, input('FREQ'), dutyMode, input('DUTY')], tooltip: blockMessage('pwmInitHint'), ...statement, colour: 155 },
  { type: 'pwm_frequency', message0: blockMessage('pwmFrequency'), args0: [pwm, input('FREQ')], ...statement, colour: 155 },
  { type: 'pwm_get_frequency', message0: blockMessage('pwmGetFrequency'), args0: [pwm], output: 'Number', colour: 155 },
  { type: 'pwm_duty', message0: blockMessage('pwmDuty'), tooltip: blockMessage('pwmDutyHint'), args0: [pwm, input('DUTY')], ...statement, colour: 155 },
  { type: 'pwm_get_duty', message0: blockMessage('pwmGetDuty'), tooltip: blockMessage('pwmDutyHint'), args0: [pwm], output: 'Number', colour: 155 },
  { type: 'pwm_duty_ns', message0: blockMessage('pwmDutyNs'), tooltip: blockMessage('pwmPulseHint'), args0: [pwm, input('DUTY')], ...statement, colour: 155 },
  { type: 'pwm_get_duty_ns', message0: blockMessage('pwmGetDutyNs'), tooltip: blockMessage('pwmPulseHint'), args0: [pwm], output: 'Number', colour: 155 },
  { type: 'pwm_stop', message0: blockMessage('pwmStop'), args0: [pwm], ...statement, colour: 155 },
  { type: 'neopixel_create', message0: blockMessage('neoCreate'), args0: [pin, input('COUNT')], output: 'NeoPixel', colour: 290 },
  { type: 'neopixel_set', message0: blockMessage('neoSet'), args0: [pixels, input('INDEX'), ...rgb], ...statement, colour: 290 },
  { type: 'neopixel_fill', message0: blockMessage('neoFill'), args0: [pixels, ...rgb], ...statement, colour: 290 },
  { type: 'neopixel_write', message0: blockMessage('neoWrite'), args0: [pixels], ...statement, colour: 290 },
]);

pythonGenerator.addReservedWords('_output_pin,_output_pwm,_output_neopixel,_Buzzer,_Servo');

const value = (block, generator, name, fallback = '0') =>
  generator.valueToCode(block, name, Order.NONE) || fallback;
function receiver(block, generator, name) {
  const code = generator.valueToCode(block, name, Order.MEMBER);
  if (!code) throw new PythonBlockError(t('requiredExpression', name === 'PWM' ? 'PWM' : 'NeoPixel'));
  return code;
}
const color = (block, generator) =>
  '(' + ['RED', 'GREEN', 'BLUE'].map(name => value(block, generator, name)).join(', ') + ')';

function prepareBuzzer(generator) {
  generator.definitions_.import_output_pin = 'from machine import Pin as _output_pin';
  generator.definitions_.import_output_pwm = 'from machine import PWM as _output_pwm';
  generator.definitions_.buzzer_helpers = `class _Buzzer:
    def __init__(self, pin):
        self._pwm = _output_pwm(_output_pin(pin), freq=440, duty_u16=0)

    def play(self, frequency):
        frequency = int(frequency)
        if frequency <= 0:
            raise ValueError('Buzzer frequency must be positive')
        if self._pwm is None:
            raise RuntimeError('Buzzer released')
        self._pwm.freq(frequency)
        self._pwm.duty_u16(32768)

    def stop(self):
        if self._pwm is None:
            raise RuntimeError('Buzzer released')
        self._pwm.duty_u16(0)

    def deinit(self):
        if self._pwm is not None:
            channel = self._pwm
            self._pwm = None
            try:
                channel.duty_u16(0)
            finally:
                channel.deinit()`;
}

function prepareServo(generator) {
  generator.definitions_.import_output_pin = 'from machine import Pin as _output_pin';
  generator.definitions_.import_output_pwm = 'from machine import PWM as _output_pwm';
  generator.definitions_.servo_helpers = `class _Servo:
    def __init__(self, pin, minimum=500, maximum=2500, max_angle=180, neutral=None):
        if not 0 < minimum < maximum < 20000:
            raise ValueError('Invalid servo pulse range')
        if not max_angle > 0:
            raise ValueError('Invalid servo angle range')
        if neutral is None:
            neutral = (minimum + maximum) / 2
        if not minimum < neutral < maximum:
            raise ValueError('Invalid servo neutral pulse')
        self._minimum = minimum
        self._maximum = maximum
        self._max_angle = max_angle
        self._neutral = neutral
        self._target = None
        self._pwm = _output_pwm(_output_pin(pin), freq=50, duty_u16=0)

    def pulse(self, pulse_us):
        if self._pwm is None:
            raise RuntimeError('Servo released')
        if not self._minimum <= pulse_us <= self._maximum:
            raise ValueError('Pulse outside calibrated range')
        self._pwm.duty_ns(int(pulse_us * 1000))
        self._target = (pulse_us - self._minimum) * self._max_angle / (self._maximum - self._minimum)

    def angle(self, angle):
        angle = max(0, min(self._max_angle, angle))
        self.pulse(self._minimum + (self._maximum - self._minimum) * angle / self._max_angle)
        self._target = angle

    def target_angle(self):
        return self._target

    def speed(self, percent):
        percent = max(-100, min(100, percent))
        span = self._maximum - self._neutral if percent >= 0 else self._neutral - self._minimum
        self.pulse(self._neutral + span * percent / 100)

    def stop(self):
        self.speed(0)

    def deinit(self):
        if self._pwm is not None:
            channel = self._pwm
            self._pwm = None
            try:
                channel.duty_u16(0)
            finally:
                channel.deinit()`;
}

const servoArgs = (block, generator, fields) =>
  fields.map(([name, fallback]) => value(block, generator, name, fallback)).join(', ');

// Omit unconnected optional native arguments; select exactly one duty unit.
function pwmOptions(block, generator) {
  const args = [];
  const frequency = generator.valueToCode(block, 'FREQ', Order.NONE);
  const duty = generator.valueToCode(block, 'DUTY', Order.NONE);
  if (frequency) args.push(`freq=${frequency}`);
  if (duty) {
    const mode = block.getFieldValue('DUTY_MODE') === 'duty_ns' ? 'duty_ns' : 'duty_u16';
    args.push(`${mode}=${duty}`);
  }
  return args;
}

Object.assign(pythonGenerator.forBlock, {
  servo_create(block, generator) {
    prepareServo(generator);
    return `${variable(block, generator)} = _Servo(${servoArgs(block, generator, [['PIN', '18'], ['MIN', '500'], ['MAX', '2500'], ['MAX_ANGLE', '180'], ['NEUTRAL', 'None']])})\n`;
  },
  servo_angle(block, generator) {
    return `${variable(block, generator)}.angle(${value(block, generator, 'ANGLE', '90')})\n`;
  },
  servo_target(block, generator) {
    return [`${variable(block, generator)}.target_angle()`, Order.FUNCTION_CALL];
  },
  servo_pulse(block, generator) {
    return `${variable(block, generator)}.pulse(${value(block, generator, 'PULSE', '1500')})\n`;
  },
  servo_release(block, generator) {
    return `${variable(block, generator)}.deinit()\n`;
  },
  servo_speed(block, generator) {
    return `${variable(block, generator)}.speed(${value(block, generator, 'SPEED', '50')})\n`;
  },
  servo_stop(block, generator) {
    return `${variable(block, generator)}.stop()\n`;
  },
  buzzer_create(block, generator) {
    prepareBuzzer(generator);
    return `${variable(block, generator)} = _Buzzer(${value(block, generator, 'PIN', '16')})\n`;
  },
  buzzer_play(block, generator) {
    return `${variable(block, generator)}.play(${value(block, generator, 'FREQ', '440')})\n`;
  },
  buzzer_stop(block, generator) {
    return `${variable(block, generator)}.stop()\n`;
  },
  buzzer_release(block, generator) {
    return `${variable(block, generator)}.deinit()\n`;
  },
  pwm_create(block, generator) {
    generator.definitions_.import_output_pin = 'from machine import Pin as _output_pin';
    generator.definitions_.import_output_pwm = 'from machine import PWM as _output_pwm';
    const gpio = value(block, generator, 'PIN');
    const args = [`_output_pin(${gpio})`, ...pwmOptions(block, generator)];
    if (block.getFieldValue('INVERT') === 'TRUE') args.push('invert=True');
    return [`_output_pwm(${args.join(', ')})`, Order.FUNCTION_CALL];
  },
  pwm_init(block, generator) {
    const channel = receiver(block, generator, 'PWM');
    return `${channel}.init(${pwmOptions(block, generator).join(', ')})\n`;
  },
  pwm_frequency(block, generator) {
    const channel = receiver(block, generator, 'PWM');
    return `${channel}.freq(${value(block, generator, 'FREQ', '440')})\n`;
  },
  pwm_get_frequency(block, generator) {
    return [`${receiver(block, generator, 'PWM')}.freq()`, Order.FUNCTION_CALL];
  },
  pwm_duty(block, generator) {
    const channel = receiver(block, generator, 'PWM');
    return `${channel}.duty_u16(${value(block, generator, 'DUTY')})\n`;
  },
  pwm_get_duty(block, generator) {
    return [`${receiver(block, generator, 'PWM')}.duty_u16()`, Order.FUNCTION_CALL];
  },
  pwm_duty_ns(block, generator) {
    return `${receiver(block, generator, 'PWM')}.duty_ns(${value(block, generator, 'DUTY')})\n`;
  },
  pwm_get_duty_ns(block, generator) {
    return [`${receiver(block, generator, 'PWM')}.duty_ns()`, Order.FUNCTION_CALL];
  },
  pwm_stop(block, generator) {
    const channel = receiver(block, generator, 'PWM');
    return `${channel}.deinit()\n`;
  },
  neopixel_create(block, generator) {
    generator.definitions_.import_output_pin = 'from machine import Pin as _output_pin';
    generator.definitions_.import_output_neopixel = 'from neopixel import NeoPixel as _output_neopixel';
    const gpio = value(block, generator, 'PIN');
    const count = value(block, generator, 'COUNT', '1');
    return [`_output_neopixel(_output_pin(${gpio}), ${count})`, Order.FUNCTION_CALL];
  },
  neopixel_set(block, generator) {
    const strip = receiver(block, generator, 'PIXELS');
    return `${strip}[${value(block, generator, 'INDEX')}] = ${color(block, generator)}\n`;
  },
  neopixel_fill(block, generator) {
    const strip = receiver(block, generator, 'PIXELS');
    return `${strip}.fill(${color(block, generator)})\n`;
  },
  neopixel_write(block, generator) {
    const strip = receiver(block, generator, 'PIXELS');
    return `${strip}.write()\n`;
  },
});
