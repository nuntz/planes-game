import { clamp } from './math.js'
import { instruments, mallet, sampleRate, theme } from './samples.js'

// Four bars per buffer. Each digit cuts two beats from the original
// six-eight theme (0–5) or its finish (6–7). Double-length cuts leave
// space for the scenery between choruses.
const edits = [
  '01230145', '23014567', '0123', '2345',
  '23012345', '01230123', '01234567', '4501',
  '0123', '4567', '01234545', '01234567',
]

export function remix() {
  const cuts = []
  const strikes = new Map()
  for (const finish of [false, true]) {
    const { lead, chords } = theme(finish)
    for (let at = 0; at < (finish ? 12 : 36); at += 6) {
      const slice = (part) => part.filter(([t]) => t >= at && t < at + 6)
      cuts.push({ lead: slice(lead), chords: slice(chords) })
    }
  }
  function strike(key) {
    if (!strikes.has(key)) strikes.set(key, mallet(key))
    return strikes.get(key)
  }
  // Cut the snare and cymbals from the train's exhaust and turbine hiss.
  const steam = instruments.steam(), air = instruments.jet()
  const hat = air.map((x, i) => x - (air[i - 1] || 0))
  return (index) => {
    const win = index === -1
    const part = index % edits.length
    const edit = win ? '67' : edits[part]
    const chorus = [1, 4, 6, 10, 11].includes(part)
    const stretch = edit.length === 4 ? 2 : 1
    const beat = sampleRate * 0.45
    const length = win ? Math.round(sampleRate * 4.2) : 16 * beat
    const layers = Array.from({ length: 4 }, () => new Float32Array(length))
    const [bed, hook, drums, shimmer] = layers
    // All cuts taper at both ends, even if the next section is muted.
    function dub(layer, at, beats, tape, level, rate = 1, drive = 0, offset = 0, bend = 0) {
      const start = Math.round(at * beat)
      const n = Math.min(length - start, Math.round(beats * beat))
      let pos = offset
      for (let i = 0; i < n && pos < tape.length - 1; i++) {
        const j = pos | 0
        const x = tape[j] + (pos - j) * (tape[j + 1] - tape[j])
        const fade = Math.min(1, i / 60, (n - i) / Math.min(1300, n * 0.4))
        const decay = layer === drums ? (1 - i / n) ** 2 : 1
        layer[start + i] += level * fade * decay * (drive ? Math.tanh(drive * x) : x)
        pos += rate + bend
        bend *= 0.995
      }
    }
    for (let cell = 0; cell < edit.length; cell++) {
      const { lead, chords } = cuts[edit[cell]]
      const at = cell * 2 * stretch
      const time = (tick) => at + (tick % 6) * stretch / 3
      for (const [tick, root, middle, top] of chords) {
        const start = time(tick)
        const long = win && cell === 1
        const span = long ? 7 : (chords.length === 2 ? 1 : 2) * stretch
        const low = strike(root)
        // Parallel tape saturation keeps the bass audible on phone speakers.
        dub(bed, start, span, low, 0.022, 0.5, 14)
        dub(bed, start, span, low, 0.08)
        for (const key of [middle, top]) {
          const tape = strike(key)
          dub(bed, start, span + 0.25, tape, 0.007, 0.996, 18)
          dub(bed, start + 0.026, span + 0.28, tape, 0.008, 1.004, 20)
          dub(shimmer, start, span, tape, 0.085, 2)
        }
        // A gated repeat of each chord, opening up between kick transients.
        for (let b = 0.5; b < span && !long; b++) {
          dub(bed, start + b, 0.42, low, 0.016, 1, 17)
          if (chorus) dub(bed, start + b + 0.25, 0.24, low, 0.014, 0.5, 12)
          dub(shimmer, start + b, 0.38, strike(top), 0.01, 2, 15)
          dub(shimmer, start + b + 0.25, 0.34, strike(middle), 0.007, 2, 17)
        }
      }
      if ([2, 5, 7, 8].includes(part) && cell < edit.length - 1) continue
      for (const [tick, key] of lead) {
        const tape = strike(key)
        const start = time(tick)
        const span = win && cell === 1 ? 6 : 1.65 * stretch
        const rate = !win && (part === 4 || part === 10) ? 2 : 1
        dub(hook, start, span, tape, 0.014, rate, 14, 0, -0.04)
        dub(hook, start + 0.015, span, tape, 0.009, rate * 1.006, 15)
        // Open the upper octave like a brass section on the loudest passes.
        dub(shimmer, start, span, tape, chorus || win ? 0.012 : 0.009, rate === 1 ? 2 : 0.5, 19, 0, -0.13)
        if (chorus || win) dub(hook, start + 0.04, span, tape, 0.006, rate * 0.993, 24)
      }
    }

    const kick = strike(48)
    function thump(b, level) {
      dub(drums, b, 0.59, kick, 0.068 * level, 0.41, 12, 250, 1.9)
      dub(drums, b, 0.07, steam, 0.23 * level, 1.7)
    }
    function clap(b, level) {
      dub(drums, b, 0.47, hat, 0.64 * level, 0.59)
      dub(drums, b + 0.03, 0.22, hat, 0.48 * level, 0.5)
      dub(drums, b, 0.36, steam, 0.55 * level, 1.31)
      dub(drums, b + 0.025, 0.28, steam, 0.44 * level, 1.6)
      dub(drums, b, 0.26, kick, 0.019 * level, 1.42, 11, 100, 0.72)
    }
    // Pull the jet wash backwards into the lift out of the breakdown.
    if ([2, 5, 9].includes(part)) {
      for (let i = 0; i < beat * 4; i++) {
        const amount = (1 - i / (4 * beat)) ** 3
        shimmer[length - 1 - i] += air[i] * amount * Math.min(1, i / 200) * 0.62
      }
    }
    const sparse = stretch > 1
    for (let b = 0; b < (win ? 3 : 16); b++) {
      if (part === 8 || (part === 5 && b >= 15)) continue
      if (!b || (win && b === 2)) dub(drums, b, 2, hat, 0.45, 0.78)
      if (win || b % 2 === 0 || chorus) thump(b, b % 2 ? 0.66 : 1)
      if (win ? b === 2 : sparse ? b % 4 === 2 : b % 2) clap(b, 1)
      if (win) continue
      dub(drums, b + 0.5, b % 4 === 3 ? 0.5 : 0.26, hat, 0.55, 1, 0, b * 713)
      if (!sparse) {
        dub(drums, b, 0.095, hat, 0.27)
        if (b % 4 === 2) thump(b + (part % 2 ? 0.75 : 0.5), 0.64)
        if (b % 4 === 0 && !chorus) thump(b + 0.75, 0.73)
        if (b % 4 === 1 && chorus) clap(b + 0.76, 0.32)
        if (b % 4 === 3) dub(drums, b + 0.76, 0.12, hat, 0.32, 0.85)
        if (b === 15 && chorus) {
          clap(b + 0.5, 0.57)
          clap(b + 0.75, 0.71)
        }
      }
    }
    for (let i = 0; i < length; i++) {
      const pump = win ? 1 : 0.48 + 0.52 * clamp((i % beat) / (beat * 0.32))
      bed[i] *= pump
      shimmer[i] *= pump
    }
    return layers
  }
}
