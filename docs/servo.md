# Servo components

Servo blocks remain in PWM and are implemented in `src/blocks/hardware/pwm.js`. They compose MicroPython `machine.PWM` at 50 Hz; they are not native machine classes. Standard micro:bit and SPIKE firmware have separate APIs.

## Position servo

Create a named object once with the actual pin, angle range and calibrated minimum/maximum pulses. Use the variable dropdown on subsequent blocks. A 180°, 270° or 360° *position* servo differs in configured angle range, not class.

```python
arm = _Servo(18, 500, 2500, 180)
arm.angle(0)
arm.move_to(180, 3000)
arm.move_to(0, 3000)
arm.deinit()
```

Creation allocates PWM but sends no target until the first angle or pulse command. `angle(degrees)` clamps to the configured range; `pulse(us)` is restricted to the calibrated endpoints and updates the target estimate. `target_angle()` reports the last commanded angle (None initially), never measured shaft position. `move_to(angle, duration_ms)` interpolates target commands at approximately 20 ms intervals and blocks until the final command. Set an initial target before moving; wait for physical settling when necessary. Zero duration is immediate; negative duration is invalid. Actual motion depends on mechanics, load and the servo's speed. Asynchronous movement is intentionally deferred: do not run this blocking helper in IRQ callbacks or latency-sensitive async tasks.

## Continuous rotation servo

```python
wheel = _ContinuousServo(18, 1000, 1500, 2000)
wheel.speed(50)
wheel.speed(-50)
wheel.stop()
wheel.deinit()
```

A continuous-rotation servo interprets pulse width as direction and relative speed, not a target angle. Construction sends the calibrated neutral pulse. Signed speed is clamped to -100…100, with 0 sending neutral. The two sides are mapped independently so asymmetric calibration works. Physical direction and RPM depend on the model, supply and load; ordinary three-wire servos provide no external position feedback. `stop()` continues sending neutral, whereas `deinit()` removes PWM (idempotent). Both types support calibrated raw pulse and release via the same blocks: select the appropriate variable. Do not treat release as power-off or a guaranteed mechanical stop.

## Wiring, calibration and ownership

Use the manufacturer's pulse range and supply requirements. The example's 500–2500 µs positional range is not universal; start with conservative endpoints and avoid mechanical limits. Continuous defaults are 1000/1500/2000 µs; adjust neutral until the unloaded servo stops. Use adequate servo power and common ground. Choose an output-capable GPIO, keep different outputs on separate pins, and avoid frequency conflicts on ports sharing PWM timers. Create one owner per output; release before reusing a pin. Requires a firmware port with `PWM.duty_ns()`, `duty_u16()`, and `deinit()`.

## Examples

- [Immediate sweep](../examples/servo-sweep.blockly.json): alternate 0 and 180 with delays.
- [Slow sweep](../examples/servo-slow-sweep.blockly.json): establish initial target, then interpolate both directions.
- [Continuous rotation](../examples/continuous-servo.blockly.json): rotate, reverse, stop and release.

The old pin-based servo block format is replaced, not migrated. Recreate those blocks in existing saved projects. Tests simulate generated Python with fake PWM/time; physical-board validation is separate.
