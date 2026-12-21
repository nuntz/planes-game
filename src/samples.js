import { clamp, random, TAU } from './math.js'

// Short mono recordings made in a worker. Mix in cycles and seconds so
// the same instrument works at any device rate, including offline.
export const sampleRate = 22050
const wave = (cycles) => Math.sin(TAU * cycles)

function clip(duration, loop = false) {
  const rng = random(2731)
  const noise = () => 2 * rng() - 1
  const samples = new Float32Array(Math.round(sampleRate * duration))
  function add(start, length, play) {
    const at = Math.round(start * sampleRate)
    const end = Math.min(samples.length - at, Math.round(length * sampleRate))
    for (let i = 0; i < end; i++) samples[at + i] += play(i / sampleRate)
  }
  // Two low passes on the same noise make a broad band of spray, roar or breath.
  function wash(low, high) {
    let bass = 0,
      treble = 0
    const a = 1 - Math.exp((-TAU * low) / sampleRate)
    const b = 1 - Math.exp((-TAU * high) / sampleRate)
    return () => {
      const n = noise()
      bass += a * (n - bass)
      treble += b * (n - treble)
      return treble - bass
    }
  }
  function finish(rms) {
    // Crossfade a short tail over the start for seamless noise loops.
    const overlap = loop ? 882 : 0
    const n = samples.length - overlap
    let energy = 0,
      peak = 0
    for (let i = 0; i < n; i++) {
      if (i < overlap) {
        const w = i / overlap
        samples[i] = samples[i] * w + samples[n + i] * (1 - w)
      }
      if (!loop) samples[i] *= Math.min(1, i / 180, (n - i) / 1200)
      energy += samples[i] ** 2
      peak = Math.max(peak, Math.abs(samples[i]))
    }
    const scale = Math.min(0.15 / peak, rms / Math.sqrt(energy / n))
    for (let i = 0; i < n; i++) samples[i] *= scale
    return samples.subarray(0, n)
  }
  return { add, wash, finish, noise, rng }
}

function water(kind) {
  const { add, wash, finish, rng, noise } = clip(5.04, true)
  const swell = wash(48, 390),
    spray = wash(580, 3800)
  if (kind === 'drops') {
    // Individual taps on the canopy, with a different resonance per drop.
    for (let i = 0; i < 340; i++) {
      const hz = 670 + rng() * 2500,
        strength = 0.1 + rng() ** 3
      add(rng() * 5, 0.038, (t) => strength * (noise() + wave(hz * t)) * Math.exp(-t * 155))
    }
    return finish(0.012)
  }
  if (kind === 'surf') {
    add(0, 5.04, (t) => {
      const crest = 0.5 + 0.5 * wave(0.4 * t + 0.1 * wave(0.2 * t))
      return swell() * (0.45 + crest) + spray() * (0.04 + 0.4 * crest ** 3)
    })
  } else add(0, 5.04, (t) => 2 * swell() + (0.34 + 0.04 * wave(1.4 * t)) * spray())
  return finish(kind === 'surf' ? 0.023 : 0.034)
}

function thunder() {
  const { add, wash, finish } = clip(4.8)
  for (const [start, top, decay, power] of [
    [0, 1750, 10, 1],
    [0.13, 285, 2, 3],
    [0.52, 150, 1.1, 3],
    [1.35, 105, 1.5, 2],
  ]) {
    const rumble = wash(34, top)
    add(start, 4.8, (t) => rumble() * power * clamp(t * decay * 5) * Math.exp(-t * decay))
  }
  return finish(0.026)
}

function gulls() {
  const { add, wash, finish } = clip(1.82)
  const air = wash(800, 2200)
  for (const [start, pitch, length] of [
    [0, 850, 0.61],
    [0.74, 915, 0.33],
    [1.34, 764, 0.4],
  ]) {
    let phase = 0
    add(start, length, (t) => {
      const u = t / length
      phase += (pitch + 410 * Math.sin(3.9 * u) + 26 * wave(18 * t)) / sampleRate
      return wave(u / 2) * (wave(phase) + 0.44 * wave(phase * 2) + 0.3 * air())
    })
  }
  return finish(0.015)
}

function horn(kind) {
  const ship = kind === 'ship'
  const pitches = {
    ship: [98, 123.5, 147],
    boat: [196, 246.9],
    whistle: [392, 494, 587],
    horn: [247, 311, 370],
  }[kind]
  const boat = kind === 'boat'
  const { add, wash, finish } = clip(ship ? 3.5 : boat ? 1.7 : 2.25)
  const breath = wash(290, 1700)
  const blasts = ship ? [[0, 2.6]] : boat ? [[0, 0.24], [0.42, 0.68]] : [[0, 0.35], [0.57, 1.1]]
  for (const [start, length] of blasts) {
    for (const hz of pitches) {
      add(start, length + 0.55, (t) => {
        const phase = hz * (t + 0.004 * Math.exp(-22 * t)) + 0.035 * wave(4.7 * t)
        const gain = clamp(t * 11) * Math.exp(-8 * Math.max(0, t - length))
        return gain * (wave(phase) + 0.32 * wave(2 * phase) + 0.18 * wave(3 * phase) + 0.25 * breath())
      })
    }
  }
  return finish(ship ? 0.026 : boat ? 0.03 : 0.022)
}

function engines(kind) {
  const { add, wash, finish } = clip(2.04, true)
  const low = wash(42, 350),
    hiss = wash(700, 2900)
  if (kind === 'jet') {
    add(0, 2.04, (t) => low() + 0.39 * hiss() + 0.067 * wave(735 * t) + 0.035 * wave(1472 * t))
  } else if (kind === 'prop') {
    add(
      0,
      2.04,
      (t) => (wave(93 * t) + 0.55 * wave(187 * t) + 0.3 * wave(279 * t) + low()) * (1 + 0.55 * wave(23 * t)),
    )
  } else {
    const steam = kind === 'steam'
    add(0, 2.04, (t) => {
      const chuff = Math.exp(-19 * (t % 0.25))
      const motor = steam ? hiss() * chuff : 0.31 * wave(81 * t) + 0.19 * wave(162 * t)
      return low() + motor
    })
    for (const at of [0.12, 0.26, 1.12, 1.26]) {
      add(at, 0.12, (t) => Math.exp(-43 * t) * (wave(310 * t) + hiss()))
    }
  }
  return finish(0.032)
}

function settlement(port) {
  const { add, wash, finish, rng } = clip(6.04, true)
  const crowd = wash(160, 760),
    water = wash(60, 350)
  add(0, 6.04, (t) => (port ? water() + 0.065 * wave(75 * t) : crowd() * (0.67 + 0.22 * wave(t * 1.5))))
  // Rigging tapping masts at the quay, distant clock bells in town.
  for (const at of port ? [0.2, 0.47, 2.9, 3.68, 3.91] : [0.3, 1.1]) {
    const hz = port ? 840 + 320 * rng() : at === 0.3 ? 659 : 494
    add(at, 2, (t) => (wave(hz * t) + 0.5 * wave(hz * t * 2.63)) * Math.exp(-(port ? 9 : 3) * t) * 0.53)
  }
  return finish(0.015)
}

// Original six-eight tune. The finish answers the opening pickup an
// octave higher, with the same soft mallet and a sustained sixth.
function theme(finishLine) {
  const { add, finish } = clip(finishLine ? 3.65 : 8.55)
  function note(beat, midi, gain, length) {
    const hz = 440 * 2 ** ((midi - 69) / 12)
    add(beat * 0.185, length, (t) => {
      const u = t / length,
        p = t * hz
      const strike = 0.38 * wave(p * 2) + 0.19 * wave(p * 4.01)
      return (
        gain * clamp(t * 90) * Math.exp(-5 * u) * (wave(p) + 0.25 * wave(p * 1.004) + (1 - u) ** 6 * strike)
      )
    })
  }
  const lead = finishLine
    ? [
        [0, 72],
        [1, 76],
        [2, 79],
        [3, 81],
        [5, 79],
        [6, 84],
      ]
    : [
        [0, 60],
        [1, 64],
        [2, 67],
        [3, 69],
        [5, 67],
        [6, 74],
        [9, 72],
        [11, 69],
        [12, 67],
        [15, 64],
        [17, 62],
        [18, 60],
        [20, 64],
        [21, 67],
        [23, 69],
        [24, 72],
        [27, 69],
        [28, 67],
        [30, 62],
        [32, 64],
        [33, 60],
      ]
  const chords = finishLine
    ? [
        [0, 43, 59, 65],
        [6, 48, 64, 69],
      ]
    : [
        [0, 41, 57, 60],
        [6, 43, 59, 62],
        [12, 45, 60, 64],
        [18, 48, 64, 67],
        [24, 41, 57, 64],
        [30, 43, 59, 65],
        [33, 48, 64, 69],
      ]
  for (const [beat, midi] of lead) {
    note(beat, midi, 1, 1.55)
    note(beat + 1.5, midi, 0.16, 1)
  }
  for (const [beat, root, third, top] of chords) {
    note(beat, root, 0.95, 2.3)
    note(beat + 0.14, third, 0.36, 1.8)
    note(beat + 0.28, top, 0.32, 1.8)
  }
  return finish(finishLine ? 0.034 : 0.026)
}

export const instruments = {
  menu: () => theme(false),
  finish: () => theme(true),
  surf: () => water('surf'),
  falls: () => water('falls'),
  drops: () => water('drops'),
  thunder,
  gulls,
  town: () => settlement(false),
  port: () => settlement(true),
  prop: () => engines('prop'),
  jet: () => engines('jet'),
  steam: () => engines('steam'),
  diesel: () => engines('diesel'),
  whistle: () => horn('whistle'),
  horn: () => horn('horn'),
  boat: () => horn('boat'),
  ship: () => horn('ship'),
}
