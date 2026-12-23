// Ignore normal gliding losses. Reserve the continuous note for strong sink.
export function varioTone(rate) {
  if (rate <= -2) return { pitch: 220, beats: 0 }
  if (rate < 0.2) return
  const climb = Math.min(rate, 10)
  return { pitch: 520 + 85 * climb, beats: 1.3 + 0.67 * climb }
}
