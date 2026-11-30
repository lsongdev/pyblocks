# Explicit condition events

Public Events blocks define independent synchronous handlers and a single explicit **check all events** statement. Each check evaluates each Boolean condition once, in definition order; every true result invokes its body. No hidden edge detection, debounce, scheduler, hardware update, or runtime registration table.

- **When condition … is met** is a top-level definition, not a statement in a loop.
- **Check all events** calls the generated ordinary Python update_events function once. With no events it does nothing.
- **Value changed / became true / became false** returns Boolean, remembers a separate previous sample per block, and initially returns false. Use it anywhere a Boolean fits. It does not require a clock.
- **Debounced rising edge** is optional and explicitly uses firmware utime.ticks_ms/ticks_diff. The first sample records the initial state, then a stable false-to-true transition triggers once.
- Consuming Boolean sources (micro:bit was_pressed, rotary encoder left/right) go directly into the condition socket; consecutive true samples are separate events.

## micro:bit

Define one event per button using the native was_pressed reader, then put one check-all-events statement inside the micro:bit **every N ms** block, which directly calls the native run_every(callback, ms=N) API. This requires compatible V2 firmware. For other firmware, put check-all-events inside an ordinary main loop instead.

```python
import microbit as _microbit

def on_a():
    if _microbit.button_a.was_pressed():
        print("A pressed")

def on_b():
    if _microbit.button_b.was_pressed():
        print("B pressed")

def update_events():
    on_a()
    on_b()

_microbit.run_every(update_events, ms=20)
while True:
    _microbit.sleep(100)
```

The timer only schedules the callback; it is independent of events. Keep the program active and callbacks short. An uncaught callback exception cancels scheduling. This is not a thread or a hard real-time guarantee. See [native API](https://microbit-micropython.readthedocs.io/en/v2-docs/microbit.html).

## Other boards

The same definitions and check statement may be used in an ordinary loop or an explicit yielding asyncio loop. M5Stack updates remain explicit. No asyncio loop starts automatically. Public handlers remain synchronous; SPIKE's existing native async listeners are unchanged. Choose one scheduling location per program to avoid concurrent consumption. Slow handlers delay later checks, and brief unsampled changes can be missed. GPIO IRQ latching and encoder capture remain separate hardware capabilities.

## Explicit start shortcuts

Each platform's **start checking events every N ms** uses the same update_events function. The micro:bit V2 shortcut calls native run_every(update_events, ms=N), registers and returns. The asyncio shortcut at top level runs an infinite coroutine with asyncio.run; inside an existing async program it schedules that coroutine with create_task. Keep the main coroutine alive. The SPIKE shortcut at top level runs a periodic coroutine through runloop.run; directly inside SPIKE run tasks it adds a concurrent coroutine to that same runloop.run call. Do not nest event loops. Use one event-checking schedule per program.

The general asyncio **run asynchronously every N ms** block uses the same scheduling pattern with a user-defined async body. Each iteration runs immediately, awaits completion, then sleeps; it is a fixed delay rather than a hard real-time period. The shortcuts clamp asyncio/SPIKE sleep intervals to at least 1 ms. No public event implicitly starts a scheduler.

See the micro:bit, Matrix:bit and M5 examples under examples/. Old inline/automatic async condition event projects are not migrated; replace their events with independent definitions, explicit checks, and an explicit edge detector if required.

Automated generation and simulated runtime tests cover plain Boolean events, change detection, debounce, explicit scheduling and micro:bit native API calls. Physical timing and callback behavior require board testing.
