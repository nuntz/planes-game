// Use real frame intervals, independent of the simulation's time cap.
// Drop quality quickly and require longer stretches of headroom to raise it.
export function adaptiveQuality(coarse) {
  let high = !coarse
  let last, elapsed, frames, windows
  let recovery = 5
  function reset() {
    last = undefined
    elapsed = frames = windows = 0
  }
  reset()
  return {
    get high() {
      return high
    },
    reset,
    sample(now) {
      const delta = now - last
      last = now
      if (!(delta > 0)) return false
      if (delta > 2000) {
        reset()
        last = now
        return false
      }
      elapsed += delta
      frames++
      if (elapsed < 2000) return false
      const fps = (frames * 1000) / elapsed
      elapsed = frames = 0
      windows = (high ? fps < 38 : fps >= 55) ? windows + 1 : 0
      if (windows < (high ? 2 : recovery)) return false
      // Back off if high quality repeatedly proves too expensive.
      if (!high) recovery = Math.min(60, recovery * 2)
      high = !high
      reset()
      return true
    },
  }
}
