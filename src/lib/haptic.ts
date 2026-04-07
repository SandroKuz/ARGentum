/**
 * Haptic feedback — wraps navigator.vibrate() safely.
 * On devices without vibration API, silently no-ops.
 */
export const haptic = {
  light:   () => navigator.vibrate?.(10),
  medium:  () => navigator.vibrate?.(20),
  heavy:   () => navigator.vibrate?.(40),
  success: () => navigator.vibrate?.([10, 50, 20]),
  error:   () => navigator.vibrate?.([30, 30, 30]),
  tap:     () => navigator.vibrate?.(8),
};
