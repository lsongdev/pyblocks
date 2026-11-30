# Rotary encoder

Pins → Rotary encoder has three blocks: create CLK/DT, read left rotation, read right rotation. The create expression returns an encoder object, saved in an ordinary variable. Each direction reader returns Boolean and consumes one pending full-cycle step. SW is a separate GPIO button; connect + to a compatible supply and − to ground. Use 3.3 V signal levels on 3.3 V boards and verify the module's pull-up circuit.

The component generates a small standalone Python class with `machine.Pin` inputs and pull-ups and registers both-edge callbacks for both pins. It does not add an event scheduler or require asyncio. Initialize once, retain the object, and reserve both pins for the encoder. Multiple encoders on distinct pins have independent state. It uses the port's default Pin.irq callback behavior, not an assumed hard IRQ mode. Supported on compatible MicroPython firmware with both-edge Pin IRQs; not stock micro:bit or SPIKE. Pin numbering and pull-up support are board-specific. [Pin API](https://docs.micropython.org/en/latest/library/machine.Pin.html), [IRQ rules](https://docs.micropython.org/en/latest/reference/isr_rules.html).

Each valid Gray-code transition contributes +1 or −1. Reverse bounce cancels; simultaneous two-bit jumps reset the partial cycle, and repeated levels are ignored. Four net legal transitions produce one event. CLK-leading falling sequence 11→01→00→10→11 is called right; swap CLK/DT if the physical direction differs. Encoders with half-cycle detents may produce one event per two detents. This is not timed switch debounce or a high-speed encoder guarantee. Missed IRQ transitions, long blocking operations or overflow may lose steps.

Each direction has 1023 pending slots; excess steps in that direction are dropped until read. The separate producer and consumer cursors are bounded and written by different sides. Only one program consumer per direction is supported; cross-direction order is not retained. The callback does not invoke user handlers, sleep, print, allocate new collections or await. A main-loop example:

```python
encoder = _RotaryEncoder(32, 33)
while True:
    if encoder.left():
        print("left")
    if encoder.right():
        print("right")
    time.sleep_ms(5)
```

In asyncio use the same readers and yield with `await asyncio.sleep_ms(5)`. Consuming readers can also go directly into the shared event condition socket. Do not wrap them in edge/debounce detectors: repeated true results are distinct events, not one held state.

Automated tests simulate pin transitions, bounce, invalid jumps, repeated steps, independent instances, queue bounds and generation. Actual direction, firmware callback latency and physical detents require board testing.

The generated-code integration tests also exercise 100-step bursts between checks, simultaneous left/right backlogs, consecutive true readings, new IRQs during a handler, cursor wrap and the asyncio start-events shortcut. Each check consumes at most one pending step per direction; at a 20 ms interval this is at most 50 steps/s per direction before handler overhead. Bursts can drain later; a sustained higher rate can fill the 1023-slot backlog, and software simulation cannot establish actual hardware IRQ capture reliability.
