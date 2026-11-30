// HC-SR04-style component: native pulse timing, no external dependency.
export const ultrasonicRuntime = `class _Ultrasonic:
    def __init__(self, trig, echo):
        if trig == echo:
            raise ValueError("Trig and Echo must use different pins")
        self._trig = _ultrasonic_pin(trig, _ultrasonic_pin.OUT, value=0)
        self._echo = _ultrasonic_pin(echo, _ultrasonic_pin.IN)

    def distance_cm(self):
        self._trig.value(0)
        _ultrasonic_sleep_us(2)
        self._trig.value(1)
        _ultrasonic_sleep_us(10)
        self._trig.value(0)
        duration = _ultrasonic_pulse_us(self._echo, 1, 30000)
        if duration < 0:
            return None
        return duration / 58.0
`;
