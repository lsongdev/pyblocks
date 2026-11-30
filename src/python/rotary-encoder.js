// Full-cycle quadrature decoder. The IRQ produces pending steps; readers consume them.
// A separate bounded producer/consumer cursor per direction avoids shared read-modify-write.
export const rotaryEncoderRuntime = `class _RotaryEncoder:
    _transitions = (0, -1, 1, 0, 1, 0, 0, -1, -1, 0, 0, 1, 0, 1, -1, 0)

    def __init__(self, clk, dt):
        if clk == dt:
            raise ValueError("Encoder CLK and DT must be different pins")
        self._clk = _encoder_pin(clk, _encoder_pin.IN, _encoder_pin.PULL_UP)
        self._dt = _encoder_pin(dt, _encoder_pin.IN, _encoder_pin.PULL_UP)
        self._previous = (self._clk.value() << 1) | self._dt.value()
        self._partial = 0
        self._produced = [0, 0]
        self._consumed = [0, 0]
        callback = self._edge
        trigger = _encoder_pin.IRQ_RISING | _encoder_pin.IRQ_FALLING
        self._clk.irq(handler=callback, trigger=trigger)
        try:
            self._dt.irq(handler=callback, trigger=trigger)
        except:
            self._clk.irq(handler=None)
            raise

    def _edge(self, pin):
        current = (self._clk.value() << 1) | self._dt.value()
        previous = self._previous
        if current == previous:
            return
        self._previous = current
        delta = self._transitions[(previous << 2) | current]
        if delta == 0:
            self._partial = 0
            return
        self._partial += delta
        if self._partial == 4 or self._partial == -4:
            direction = 1 if self._partial > 0 else 0
            self._partial = 0
            following = (self._produced[direction] + 1) & 1023
            if following != self._consumed[direction]:
                self._produced[direction] = following

    def _take(self, direction):
        consumed = self._consumed[direction]
        if consumed == self._produced[direction]:
            return False
        self._consumed[direction] = (consumed + 1) & 1023
        return True

    def left(self):
        return self._take(0)

    def right(self):
        return self._take(1)
`;
