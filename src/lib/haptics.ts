// A short buzz on save. Android supports it; iOS Safari ignores it.
export const tapFeedback = () => {
  try {
    navigator.vibrate?.(10);
  } catch {
    // not supported
  }
};
