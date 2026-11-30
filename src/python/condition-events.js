// Shared edge state; no board adapters or implicit hardware updates.
export const conditionEventRuntime = `def _condition_sample(state, current, stable_ms):
    current = bool(current)
    now = _condition_time.ticks_ms()
    if not state:
        state.extend((current, current, now))
        return False
    if current != state[1]:
        state[1] = current
        state[2] = now
    if state[1] != state[0] and _condition_time.ticks_diff(now, state[2]) >= stable_ms:
        state[0] = state[1]
        return state[0]
    return False
`;

// First sample establishes a baseline; each detector has independent state.
export const changeRuntime = `def _event_change(state, current, mode):
    if mode != "change":
        current = bool(current)
    if not state:
        state.append(current)
        return False
    previous = state[0]
    state[0] = current
    if mode == "rise":
        return not previous and current
    if mode == "fall":
        return previous and not current
    return previous != current
`;
