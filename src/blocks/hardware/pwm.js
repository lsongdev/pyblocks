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
const motor = { type: 'field_variable', name: 'VAR', variable: 'motor' };
const variable = (block, generator) => generator.getVariableName(block.getFieldValue('VAR'));

common.defineBlocksWithJsonArray([
  { type: 'servo_create', message0: blockMessage('servoCreate'), args0: [servo, pin], message1: blockMessage('servoRange'), args1: [input('MAX_ANGLE'), input('MIN'), input('MAX')], tooltip: blockMessage('servoHint'), ...statement, colour: 155 },
  { type: 'servo_angle', message0: blockMessage('servoAngle'), args0: [servo, input('ANGLE')], tooltip: blockMessage('servoAngleHint'), ...statement, colour: 155 },
  { type: 'servo_move', message0: blockMessage('servoMove'), args0: [servo, input('ANGLE'), input('DURATION')], tooltip: blockMessage('servoMoveHint'), ...statement, colour: 155 },
  { type: 'servo_target', message0: blockMessage('servoTarget'), args0: [servo], output: 'Number', tooltip: blockMessage('servoTargetHint'), colour: 155 },
  { type: 'servo_pulse', message0: blockMessage('servoPulse'), args0: [servo, input('PULSE')], tooltip: blockMessage('servoPulseHint'), ...statement, colour: 155 },
  { type: 'servo_release', message0: blockMessage('servoRelease'), args0: [servo], tooltip: blockMessage('servoReleaseHint'), ...statement, colour: 155 },
  { type: 'continuous_servo_create', message0: blockMessage('continuousServoCreate'), args0: [motor, pin], message1: blockMessage('continuousServoRange'), args1: [input('MIN'), input('NEUTRAL'), input('MAX')], tooltip: blockMessage('continuousServoHint'), ...statement, colour: 155 },
  { type: 'continuous_servo_speed', message0: blockMessage('continuousServoSpeed'), args0: [motor, input('SPEED')], tooltip: blockMessage('continuousServoSpeedHint'), ...statement, colour: 155 },
  { type: 'continuous_servo_stop', message0: blockMessage('continuousServoStop'), args0: [motor], ...statement, colour: 155 },
  { type: 'buzzer_tone', message0: blockMessage('buzzerTone'), args0: [pin, input('FREQ'), input('DURATION')], tooltip: blockMessage('buzzerHint'), inputsInline: true, ...statement, colour: 155 },
  { type: 'buzzer_start', message0: blockMessage('buzzerStart'), args0: [pin, input('FREQ')], tooltip: blockMessage('buzzerStartHint'), inputsInline: true, ...statement, colour: 155 },
  { type: 'buzzer_stop', message0: blockMessage('buzzerStop'), args0: [pin], ...statement, colour: 155 },
  { type: 'pwm_create', message0: blockMessage('pwmCreate'), tooltip: blockMessage('pwmDutyHint'), args0: [pin, input('FREQ'), input('DUTY')], output: 'PWM', colour: 155 },
  { type: 'pwm_frequency', message0: blockMessage('pwmFrequency'), args0: [pwm, input('FREQ')], ...statement, colour: 155 },
  { type: 'pwm_duty', message0: blockMessage('pwmDuty'), tooltip: blockMessage('pwmDutyHint'), args0: [pwm, input('DUTY')], ...statement, colour: 155 },
  { type: 'pwm_stop', message0: blockMessage('pwmStop'), args0: [pwm], ...statement, colour: 155 },
  { type: 'neopixel_create', message0: blockMessage('neoCreate'), args0: [pin, input('COUNT')], output: 'NeoPixel', colour: 290 },
  { type: 'neopixel_set', message0: blockMessage('neoSet'), args0: [pixels, input('INDEX'), ...rgb], ...statement, colour: 290 },
  { type: 'neopixel_fill', message0: blockMessage('neoFill'), args0: [pixels, ...rgb], ...statement, colour: 290 },
  { type: 'neopixel_write', message0: blockMessage('neoWrite'), args0: [pixels], ...statement, colour: 290 },
]);

pythonGenerator.addReservedWords('_output_pin,_output_pwm,_output_neopixel,_buzzer_channels,_buzzer_start,_buzzer_stop,_buzzer_tone,_buzzer_sleep_ms,_ServoPWM,_Servo,_ContinuousServo,_servo_sleep_ms');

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
  generator.definitions_.import_buzzer_sleep = 'from time import sleep_ms as _buzzer_sleep_ms';
  generator.definitions_.buzzer_helpers = `_buzzer_channels = {}

def _buzzer_stop(pin):
    channel = _buzzer_channels.pop(pin, None)
    if channel is not None:
        try:
            channel.duty_u16(0)
        finally:
            channel.deinit()

def _buzzer_start(pin, frequency):
    _buzzer_stop(pin)
    _buzzer_channels[pin] = _output_pwm(_output_pin(pin), freq=int(frequency), duty_u16=32768)

def _buzzer_tone(pin, frequency, duration):
    _buzzer_start(pin, frequency)
    try:
        _buzzer_sleep_ms(int(duration))
    finally:
        _buzzer_stop(pin)`;
}

function prepareServo(generator) {
  generator.definitions_.import_output_pin = 'from machine import Pin as _output_pin';
  generator.definitions_.import_output_pwm = 'from machine import PWM as _output_pwm';
  generator.definitions_.import_servo_sleep = 'from time import sleep_ms as _servo_sleep_ms';
  generator.definitions_.servo_helpers = `class _ServoPWM:
    def __init__(self, pin, minimum, maximum):
        if not 0 < minimum < maximum < 20000:
            raise ValueError('Invalid servo pulse range')
        self._minimum = minimum
        self._maximum = maximum
        self._pwm = _output_pwm(_output_pin(pin), freq=50, duty_u16=0)

    def pulse(self, pulse_us):
        if not self._minimum <= pulse_us <= self._maximum:
            raise ValueError('Pulse outside calibrated range')
        if self._pwm is None:
            raise RuntimeError('Servo released')
        self._pwm.duty_ns(int(pulse_us * 1000))

    def deinit(self):
        if self._pwm is not None:
            channel = self._pwm
            self._pwm = None
            try:
                channel.duty_u16(0)
            finally:
                channel.deinit()

class _Servo(_ServoPWM):
    def __init__(self, pin, minimum=500, maximum=2500, max_angle=180):
        if not max_angle > 0:
            raise ValueError('Invalid servo angle range')
        super().__init__(pin, minimum, maximum)
        self._max_angle = max_angle
        self._target = None

    def pulse(self, pulse_us):
        super().pulse(pulse_us)
        self._target = (pulse_us - self._minimum) * self._max_angle / (self._maximum - self._minimum)

    def angle(self, angle):
        angle = max(0, min(self._max_angle, angle))
        self.pulse(self._minimum + (self._maximum - self._minimum) * angle / self._max_angle)
        self._target = angle

    def target_angle(self):
        return self._target

    def move_to(self, angle, duration_ms):
        if self._pwm is None:
            raise RuntimeError('Servo released')
        if duration_ms < 0:
            raise ValueError('Negative movement duration')
        duration_ms = int(duration_ms)
        if duration_ms == 0:
            self.angle(angle)
            return
        if self._target is None:
            raise ValueError('Set an initial target angle before moving')
        start = self._target
        angle = max(0, min(self._max_angle, angle))
        elapsed = 0
        while elapsed < duration_ms:
            step = min(20, duration_ms - elapsed)
            _servo_sleep_ms(step)
            elapsed += step
            self.angle(start + (angle - start) * elapsed / duration_ms)

class _ContinuousServo(_ServoPWM):
    def __init__(self, pin, minimum=1000, neutral=1500, maximum=2000):
        if not minimum < neutral < maximum:
            raise ValueError('Invalid servo neutral pulse')
        super().__init__(pin, minimum, maximum)
        self._neutral = neutral
        self.stop()

    def speed(self, percent):
        percent = max(-100, min(100, percent))
        span = self._maximum - self._neutral if percent >= 0 else self._neutral - self._minimum
        self.pulse(self._neutral + span * percent / 100)

    def stop(self):
        self.speed(0)`;
}

const servoArgs = (block, generator, fields) =>
  fields.map(([name, fallback]) => value(block, generator, name, fallback)).join(', ');

Object.assign(pythonGenerator.forBlock, {
  servo_create(block, generator) {
    prepareServo(generator);
    return `${variable(block, generator)} = _Servo(${servoArgs(block, generator, [['PIN', '18'], ['MIN', '500'], ['MAX', '2500'], ['MAX_ANGLE', '180']])})\n`;
  },
  continuous_servo_create(block, generator) {
    prepareServo(generator);
    return `${variable(block, generator)} = _ContinuousServo(${servoArgs(block, generator, [['PIN', '18'], ['MIN', '1000'], ['NEUTRAL', '1500'], ['MAX', '2000']])})\n`;
  },
  servo_angle(block, generator) {
    return `${variable(block, generator)}.angle(${value(block, generator, 'ANGLE', '90')})\n`;
  },
  servo_move(block, generator) {
    return `${variable(block, generator)}.move_to(${servoArgs(block, generator, [['ANGLE', '90'], ['DURATION', '1000']])})\n`;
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
  continuous_servo_speed(block, generator) {
    return `${variable(block, generator)}.speed(${value(block, generator, 'SPEED', '50')})\n`;
  },
  continuous_servo_stop(block, generator) {
    return `${variable(block, generator)}.stop()\n`;
  },
  buzzer_start(block, generator) {
    prepareBuzzer(generator);
    return `_buzzer_start(${value(block, generator, 'PIN', '16')}, ${value(block, generator, 'FREQ', '440')})\n`;
  },
  buzzer_stop(block, generator) {
    prepareBuzzer(generator);
    return `_buzzer_stop(${value(block, generator, 'PIN', '16')})\n`;
  },
  buzzer_tone(block, generator) {
    prepareBuzzer(generator);
    return `_buzzer_tone(${value(block, generator, 'PIN', '16')}, ${value(block, generator, 'FREQ', '440')}, ${value(block, generator, 'DURATION', '200')})\n`;
  },
  pwm_create(block, generator) {
    generator.definitions_.import_output_pin = 'from machine import Pin as _output_pin';
    generator.definitions_.import_output_pwm = 'from machine import PWM as _output_pwm';
    const gpio = value(block, generator, 'PIN');
    const freq = value(block, generator, 'FREQ', '440');
    const duty = value(block, generator, 'DUTY');
    return [`_output_pwm(_output_pin(${gpio}), freq=${freq}, duty_u16=${duty})`, Order.FUNCTION_CALL];
  },
  pwm_frequency(block, generator) {
    const channel = receiver(block, generator, 'PWM');
    return `${channel}.freq(${value(block, generator, 'FREQ', '440')})\n`;
  },
  pwm_duty(block, generator) {
    const channel = receiver(block, generator, 'PWM');
    return `${channel}.duty_u16(${value(block, generator, 'DUTY')})\n`;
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
