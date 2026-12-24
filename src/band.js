import { clamp, random, TAU } from './math.js'
import { sampleRate } from './samples.js'
import {
  again, cheer, close, finale, intro, onward, reprise, rompAgain, strollAgain, strollOn, strutAgain, strutHome,
} from './rag.js'

// A ragtime band plays the club tune: xylophone, banjo, double bass and a
// few woodblocks. The first nine parts run in order, with every repeat in
// the score. The others mark a finish and a discovery.
const parts = [
  [...intro, ...again], onward, strutAgain, strutHome, reprise,
  strollAgain, strollOn, rompAgain, finale,
  cheer, close,
]
const beat = 60 / 98
const bar = 2 * beat
const step = beat / 4
const tail = 3.2
const names = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }

function notes(token) {
  return Array.from(token.matchAll(/([a-g])([#b]?)(\d)/gi), ([, name, sign, octave]) => ({
    bass: name >= 'a',
    key: 12 + 12 * octave + names[name.toLowerCase()] + (sign === '#') - (sign === 'b'),
  }))
}

// Partials as frequency ratio, level and decay in dB/s.
const instruments = {
  xylophone: (hz) => [[1, 1, 34 + hz / 40], [3, 0.3, 75], [6.1, 0.1, 150]],
  banjo(hz) {
    const partials = []
    for (let n = 1; n <= 20 && n * hz < 9000; n++) {
      // Pluck close to the bridge. The drum head soaks up each note fast.
      partials.push([
        n * Math.sqrt(1 + 0.00005 * n * n),
        0.75 * Math.abs(Math.sin(Math.PI * n * 0.1)) / n ** 0.75 * Math.exp(-n * hz / 6000),
        (26 + hz * 0.05) * (1 + 0.07 * (n - 1)),
      ])
    }
    return partials
  },
  bass: () => [
    [1, 0.8, 13], [2, 0.62, 23], [3, 0.24, 28], [4, 0.12, 30],
    [5, 0.045, 34], [6, 0.04, 40], [8, 0.018, 52],
  ],
}

function pluck(kind, key) {
  const hz = 440 * 2 ** ((key - 69) / 12)
  const samples = new Float32Array(sampleRate * 2.4)
  for (const [ratio, level, decay] of instruments[kind](hz)) {
    const step = TAU * hz * ratio / sampleRate
    if (step > 2.7) continue
    // A resonator costs two multiplications per sample. Every partial
    // sheds its first few decibels quickly, then rings.
    const spin = 2 * Math.cos(step)
    const slow = 10 ** (-decay / 20 / sampleRate), fast = 10 ** (-(decay + 70) / 20 / sampleRate)
    let a = 0, b = Math.sin(step), ring = 0.58 * level, snap = 0.42 * level
    for (let i = 0; i < samples.length; i++) {
      samples[i] += a * (ring + snap)
      const next = spin * b - a
      a = b
      b = next
      ring *= slow
      snap *= fast
    }
  }
  // The mallet, fingerpick or string slap at the front of each note.
  const rng = random(key * 97 + kind.length)
  const colour = { xylophone: 0.3, banjo: 0.4, bass: 0.09 }[kind]
  let soft = 0
  for (let i = 0; i < 500; i++) {
    soft += colour * (2 * rng() - 1 - soft)
    samples[i] = samples[i] * Math.min(1, i / (kind === 'bass' ? 130 : 45)) + 0.16 * soft * Math.sin(Math.PI * i / 500) ** 2
  }
  return samples
}

// A small room. Four damped delay lines feed each other through a
// lossless mix, so the tail stays dense without ringing at one pitch.
function room(send, [left, right]) {
  const lines = [1021, 1277, 1559, 1873].map((n) => new Float32Array(n))
  const damp = [0, 0, 0, 0], at = [0, 0, 0, 0]
  for (let i = 0; i < send.length; i++) {
    const out = lines.map((line, n) => (damp[n] += 0.42 * (line[at[n]] - damp[n])))
    const half = (out[0] + out[1] + out[2] + out[3]) / 2
    for (let n = 0; n < 4; n++) {
      lines[n][at[n]] = send[i] + 0.83 * (out[n] - half)
      at[n] = (at[n] + 1) % lines[n].length
    }
    left[i] += out[0] - out[2]
    right[i] += out[1] - out[3]
  }
}

export function band() {
  const strokes = new Map()
  return (index) => {
    const lines = parts[index]
    const rng = random(400 + index)
    const loose = (seconds) => (2 * rng() - 1) * seconds
    const length = lines.length * bar
    const size = Math.ceil((length + tail) * sampleRate)
    const [xylophone, banjo, bass, kit] = Array.from({ length: 4 }, () => new Float32Array(size))
    const buses = { xylophone, banjo, bass }

    function play(kind, key, at, hold, level) {
      const id = kind + key
      if (!strokes.has(id)) strokes.set(id, pluck(kind, key))
      const tape = strokes.get(id), out = buses[kind]
      const start = Math.max(0, Math.round(at * sampleRate))
      const stop = hold * sampleRate, release = sampleRate * 0.06
      const n = Math.min(size - start, tape.length)
      // Softer notes are also darker.
      const tone = clamp(0.4 + 0.6 * level)
      let y = 0, damp = 1
      for (let i = 0; i < n && damp > 0.0005; i++) {
        if (i > stop) damp *= 1 - 1 / release
        y += tone * (tape[i] - y)
        out[start + i] += y * level * damp
      }
    }
    function knock(at, level, hz, decay) {
      const start = Math.max(0, Math.round(at * sampleRate))
      for (let i = 0; i < decay * 6 * sampleRate && start + i < size; i++) {
        const t = i / sampleRate
        kit[start + i] += level * Math.sin(TAU * hz * t * (1 + 0.25 * Math.exp(-t / 0.02))) * Math.exp(-t / decay) * Math.min(1, i / 40)
      }
    }
    function brush(at, level) {
      const start = Math.max(0, Math.round(at * sampleRate))
      let high = 0, low = 0
      for (let i = 0; i < 0.21 * sampleRate && start + i < size; i++) {
        high += 0.9 * (2 * rng() - 1 - high)
        low += 0.3 * (high - low)
        kit[start + i] += (high - low) * level * Math.exp(-i / sampleRate / 0.03) * Math.min(1, i / 30)
      }
    }

    // Lean into the middle of each eight-bar phrase. The four bars of
    // introduction come before the first one, without woodblocks.
    const lead = index ? 0 : intro.length
    const place = (n) => (n - lead + 8) % 8
    const swell = (n) => 0.08 * Math.sin(Math.PI * place(n) / 7) + 0.012 * Math.min(index, 8)
    const hands = [[], []]
    lines.forEach((text, n) => {
      text.split('|').forEach((side, hand) => side.trim().split(/\s+/).forEach((token, at) => {
        const chord = notes(token)
        if (chord.length) hands[hand].push({ chord, bar: n, at, step: 8 * n + at })
      }))
      const time = (beats) => n * bar + beats * beat + loose(0.004)
      brush(time(0.5), 0.42 + swell(n))
      brush(time(1.5), 0.42 + swell(n))
      knock(time(0), 0.4, 60, 0.07)
      knock(time(1), 0.3, 60, 0.07)
      if (n < lead) return
      for (const at of place(n) === 7 ? [0, 0.5, 0.75, 1, 1.5] : [0, 0.75, 1.5]) knock(time(at), 0.16, at % 1 ? 1050 : 820, 0.014)
    })
    hands.forEach((hand, side) => hand.forEach(({ chord, bar, at, step: now }, i) => {
      // Joplin's ties make the offbeats sing.
      const steps = (hand[i + 1]?.step ?? 8 * lines.length) - now
      const accent = at % 4 === 0 ? 0.04 : steps > 1 ? 0.08 : -0.05
      chord.forEach(({ key, bass }, k) => {
        const time = now * step + loose(0.005)
        if (!side) play('xylophone', key, time, steps * step, (0.7 + swell(bar) + accent + loose(0.04)) * (k === chord.length - 1 ? 1 : 0.55))
        else if (bass) play('bass', key, time, Math.min(steps, 4) * step * 1.1, 0.78 + swell(bar))
        else play('banjo', key, time + k * 0.004, Math.min(steps, 4) * step * 0.75, 0.56 + swell(bar))
      })
    }))

    const left = new Float32Array(size), right = new Float32Array(size), send = new Float32Array(size)
    for (let i = 0; i < size; i++) {
      const x = 0.063 * xylophone[i], j = 0.105 * banjo[i], b = 0.052 * bass[i], k = 0.038 * kit[i]
      left[i] = x * 1.08 + j * 0.65 + b + k * 0.85
      right[i] = x * 0.88 + j * 1.2 + b + k * 1.05
      send[i] = 0.12 * (x + j) + 0.02 * b + 0.07 * k
    }
    room(send, [left, right])
    const fade = sampleRate / 2
    for (let i = 0; i < fade; i++) {
      left[size - 1 - i] *= i / fade
      right[size - 1 - i] *= i / fade
    }
    return { samples: [left, right], length, bars: lines.map((_, n) => n * bar) }
  }
}
