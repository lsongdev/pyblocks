# Ultrasonic distance (HC-SR04)

Pins → Ultrasonic distance contains **Initialize ultrasonic** (assigns a selected variable) and **distance (cm)** (returns the latest measurement after triggering). Use a compatible MicroPython firmware with machine.Pin, machine.time_pulse_us and time.sleep_us. No external library, IRQ, or asyncio scheduler is required. Standard micro:bit and SPIKE do not expose this API.

## Wiring a 5 V module to a 3.3 V ESP32

Power off before wiring. Use a regulated 5 V supply for VCC, share ground with the controller, and never feed 5 V Echo directly into a 3.3 V GPIO. Verify the module and board pinout; do not assume a board connector supplies 5 V.

| HC-SR04 | Connection |
| --- | --- |
| VCC | Regulated 5 V |
| GND | Common ground |
| Trig | GPIO25 (Matrix:bit P9), 3.3 V output for TTL-compatible input |
| Echo | GPIO26 (Matrix:bit P8), via level conversion |

Example divider: Echo → 1 kΩ → junction → GPIO26; junction → 1.8 kΩ → GND. At 5 V the junction is nominally 3.21 V. Use appropriate resistor tolerances and verify voltage; a suitable logic-level converter is another option. Most HC-SR04 modules accept 3.3 V Trig; if yours does not, use a suitable 3.3-to-5 V translator. Confirm P8/P9 are available on your exact board revision.

### Matrix:bit input-only pins

Board labels are not raw GPIO numbers. P2 (GPIO35), P3 (GPIO34), P4 (GPIO39) and P10 (GPIO36) are input-only and have no internal pull-up/down. They can receive a level-shifted Echo but cannot drive Trig. The pin selector marks these options as input only.

A reported wiring of Echo → P0 and Trig → P2 fails because Trig maps to input-only GPIO35 (`ValueError: pin can only be input`). To use the same two connectors, swap the signal assignments: Trig → P0 (GPIO33), Echo → P2 (GPIO35), **moving the Echo voltage divider with the Echo signal**. Initialize with `_Ultrasonic(33, 35)` or use the corresponding Matrix:bit pin mapping blocks. This alternative wiring has not yet been hardware verified. The P8/P9 example remains unchanged.

## Example

Import [ultrasonic-distance.pyblocks.json](../examples/ultrasonic-distance.pyblocks.json) in the editor. Adjust pins if necessary. It initializes once, prints a reading (including None on timeout) and waits 100 ms before repeating.

Generated driver pulls Trig low for 2 µs, high for 10 µs, then low. It calls time_pulse_us(echo, 1, 30000). A negative result becomes None, not zero distance. Successful values use duration / 58.0 in centimetres, approximately correct at typical room temperature. The usual nominal range is 2–400 cm; outside that range or with angled/absorbing targets readings may be invalid. A successful pulse is not proof of a valid physical target. Check for None and apply range checks before obstacle-control decisions. The sensor does not implement rate limiting or filtering; trigger intervals should exceed 60 ms, and 100 ms is a convenient default.

The measurement blocks the calling task. The native timeout applies separately to waiting for the pulse and timing it; worst-case delay can approach 60 ms. Do not call it from a hard IRQ. In an asyncio program this synchronous measurement can delay other tasks.

## Native building blocks

Pins includes **Measure pin … pulse … timeout … µs**, emitting machine.time_pulse_us(Pin(id, Pin.IN), level, timeout). It returns microseconds, -2 when waiting for the pulse times out, and -1 when waiting for its end times out. Timing includes **Wait … µs**, emitting time.sleep_us. These primitives can be used to build other pulse-based components without the ultrasonic driver.

References: [HC-SR04 datasheet](https://cdn.sparkfun.com/datasheets/Sensors/Proximity/HCSR04.pdf), [MicroPython machine](https://docs.micropython.org/en/latest/library/machine.html), [MicroPython time](https://docs.micropython.org/en/latest/library/time.html). Automated tests simulate GPIO and timing; physical signal levels and measurement accuracy require hardware validation.
