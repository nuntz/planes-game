// Use real frame intervals, independent of the simulation's time cap.
// Drop quality quickly and require longer stretches of headroom to raise it.
export function adaptiveQuality(coarse) {
  let high = !coarse
  let optics = high
  let last, elapsed, frames, slow, fast
  let recovery = 5
  function reset() {
    last = undefined
    elapsed = frames = slow = fast = 0
  }
  reset()
  return {
    get high() {
      return high
    },
    get optics() {
      return optics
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
      slow = fps < 38 ? slow + 1 : 0
      fast = fps >= 55 ? fast + 1 : 0
      if (high) {
        // Shed atmospheric optics first. Keep resolution and close shadows
        // if that alone brings the next window back above the threshold.
        if (slow) optics = false
        if (fast >= recovery) optics = true
        if (slow < 2) return false
        high = false
      } else {
        if (fast < recovery) return false
        recovery = Math.min(60, recovery * 2)
        high = optics = true
      }
      reset()
      return true
    },
  }
}
