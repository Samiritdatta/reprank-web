// Reads the phone's built-in step counter (Android only) and turns new steps into today's steps.
// The sensor counts steps since the phone was switched on; we store the last reading and add the difference.
import { native } from './native.js';

const MAX_DELTA = 60000; // ignore impossible jumps (sensor glitches)

export function stepsSupported() {
  return native.available && native.hasStepSensor();
}

export function readNewSteps(state) {
  if (!state.steps.enabled || !stepsSupported()) return 0;
  if (native.stepPermission() !== 'granted') return 0;
  const counter = native.stepCount();
  if (counter < 0) return 0;
  const last = state.steps.lastCounter;
  state.steps.lastReadAt = Date.now();
  if (last == null) {
    state.steps.lastCounter = counter; // first reading: start counting from now
    return 0;
  }
  let delta = counter >= last ? counter - last : counter; // phone restarted: counter reset to 0
  state.steps.lastCounter = counter;
  if (delta > MAX_DELTA) delta = 0;
  return Math.max(0, Math.round(delta));
}
