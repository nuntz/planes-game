import { clamp, random, TAU } from './math.js'
import { sampleRate } from './samples.js'
import { answer, close, coda, intro, refrain, reply, turn, verse } from './waltz.js'

// A café trio plays the club waltz: vibraphone, nylon guitar and double
// bass. The first six parts run in order. The others mark a finish and a
// discovery. `slow` stretches the last bars into a ritardando.
const parts = [
  { bars: [...intro, ...refrain], from: 5, lead: 'vibes' },
  { bars: [...answer, ...turn], lead: 'vibes', low: 0.3 },
  { bars: verse, lead: 'guitar', low: 0.4 },
  { bars: reply, lead: 'guitar', low: 0.4, high: 0.34, slow: [1.06, 1.16, 1.3] },
  { bars: refrain, lead: 'vibes', low: 0.42, broken: true },
  { bars: [...answer, ...close, ...coda], lead: 'vibes', low: 0.42, broken: true, slow: [1.04, 1.1, 1.18, 1.3, 1.5] },
  { bars: close, lead: 'vibes', low: 0.42, slow: [1.03, 1.12, 1.35] },
  { bars: [intro[0], ...refrain.slice(0, 3)], lead: 'vibes', slow: [1.05, 1.3] },
]
const beat = 60 / 172
const tail = 3.2
const names = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }

function notes(token = '-') {
  return Array.from(token.matchAll(/([a-g])([#b]?)(\d)/gi), ([, name, sign, octave]) => ({
    bass: name >= 'a',
    key: 12 + 12 * octave + names[name.toLowerCase()] + (sign === '#') - (sign === 'b'),
  }))
}

// Partials as frequency ratio, level and decay in dB/s, fitted to
// recordings of the real instruments.
const instruments = {
  vibes(hz) {
    const bright = (330 / hz) ** 2.4
    return [
      [1, 1, 11 + hz / 150], [2, 0.013, 24],
      [3.99, 0.36 * Math.min(1.3, bright), 26], [9.8, 0.035 * bright, 260],
    ]
  },
  guitar(hz) {
    const partials = [[1.0011, 0.13, 5 + hz * 0.026]]
    for (let n = 1; n <= 24 && n * hz < 9000; n++) {
      // Pluck about a sixth of the way along the string. The body
      // reinforces the lowest notes.
      const pluck = Math.abs(Math.sin(Math.PI * n * 0.176)) / n
      const body = 1 + 0.5 * Math.exp(-(((n * hz - 215) / 90) ** 2))
      partials.push([
        n * Math.sqrt(1 + 0.00009 * n * n),
        pluck * body * Math.exp(-n * hz / 5200),
        (5 + hz * 0.034) * (1 + 0.13 * (n - 1)),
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
  const samples = new Float32Array(sampleRate * (kind === 'vibes' ? 3.4 : 2.4))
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
  // The felt, fingertip or string slap at the front of each note.
  const rng = random(key * 97 + kind.length)
  const colour = { vibes: 0.12, guitar: 0.35, bass: 0.09 }[kind]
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

export function trio() {
  const strokes = new Map()
  return (index) => {
    const { bars, from = 0, lead, low, high, broken, slow = [] } = parts[index]
    const rng = random(400 + index)
    const loose = (seconds) => (2 * rng() - 1) * seconds

    // Lean into the middle of each eight-bar phrase and ease out of it.
    const starts = [0]
    const phrase = (bar) => ((bar - from + 8) % 8) / 7
    bars.forEach((_, bar) => {
      const ease = 1.012 - 0.035 * Math.sin(Math.PI * phrase(bar)) + (phrase(bar) === 1 ? 0.025 : 0)
      starts.push(starts[bar] + 3 * beat * ease * (slow[bar - bars.length + slow.length] ?? 1))
    })
    const length = starts.at(-1)
    const size = Math.ceil((length + tail) * sampleRate)
    const buses = { vibes: new Float32Array(size), guitar: new Float32Array(size), solo: new Float32Array(size), bass: new Float32Array(size) }

    // The second beat of a waltz comes a touch early.
    function time(bar, step) {
      const span = starts[bar + 1] - starts[bar]
      return starts[bar] + span * [0, 0.322, 0.664, 1][step]
    }
    function play(bus, key, at, hold, level) {
      const kind = bus === 'solo' ? 'guitar' : bus
      const id = kind + key
      if (!strokes.has(id)) strokes.set(id, pluck(kind, key))
      const tape = strokes.get(id), out = buses[bus]
      const start = Math.max(0, Math.round(at * sampleRate))
      const stop = hold * sampleRate, release = sampleRate * (kind === 'vibes' ? 0.16 : 0.05)
      const n = Math.min(size - start, tape.length)
      // Softer notes are also darker.
      const tone = clamp(0.35 + 0.65 * level)
      let y = 0, damp = 1
      for (let i = 0; i < n && damp > 0.0005; i++) {
        if (i > stop) damp *= 1 - 1 / release
        y += tone * (tape[i] - y)
        out[start + i] += y * level * damp
      }
    }

    const melody = []
    bars.forEach((text, bar) => {
      const [tune, rest] = text.split('|').map((side) => side.trim().split(/\s+/))
      const swell = 0.12 * Math.sin(Math.PI * phrase(bar))
      tune.forEach((token, step) => {
        for (const { key } of notes(token))
          melody.push({ key, at: time(bar, step) + loose(0.009), level: 0.7 + swell + (key - 67) * 0.009 + (step ? -0.05 : 0.03) + loose(0.04) })
      })
      const beats = rest.length === 2 ? [...rest, rest[1]] : rest
      beats.forEach((token, step) => {
        const chord = notes(token)
        const at = time(bar, step) + loose(0.006)
        // Let whole-bar chords ring. Keep the offbeats light.
        const long = beats.slice(step + 1).every((next) => next === '-')
        const hold = (long ? 3 - step : 0.78) * beat
        const strings = chord.filter((note) => !note.bass)
        chord.filter((note) => note.bass).forEach(({ key }) => {
          play('bass', key, at, (long ? 1.9 : 1.45) * beat, 0.78 + swell + loose(0.05))
        })
        strings.forEach(({ key }, i) => {
          const split = broken && step === 1 && rest.length === 2 && i ? beat / 2 : 0
          play('guitar', key, at + i * 0.011 + split, hold - split * 0.4, 0.5 + swell * 0.6 - (step === 2 ? 0.07 : 0) + loose(0.05))
        })
      })
    })
    melody.forEach(({ key, at, level }, i) => {
      const hold = (melody[i + 1]?.at ?? length + 1.5) - at
      const main = lead === 'vibes' ? 'vibes' : 'solo'
      play(main, key, at, hold, level)
      if (low) play('solo', key - 12, at + 0.012 + loose(0.006), hold, level * low)
      if (high) play('vibes', key + 12, at + 0.01 + loose(0.006), hold, level * high)
    })

    const left = new Float32Array(size), right = new Float32Array(size), send = new Float32Array(size)
    const { vibes, guitar, solo, bass } = buses
    for (let i = 0; i < size; i++) {
      // One motor turns the vibraphone's fans, so all bars pulse together.
      const fan = 1 - 0.13 * (1 + Math.sin(TAU * 4.6 * i / sampleRate))
      const v = 0.1 * fan * vibes[i], g = 0.062 * guitar[i], s = 0.108 * solo[i], b = 0.074 * bass[i]
      left[i] = v * 1.1 + g * 0.6 + s * 0.95 + b
      right[i] = v * 0.85 + g * 1.2 + s * 1.05 + b
      send[i] = 0.13 * v + 0.11 * (g + s) + 0.025 * b
    }
    room(send, [left, right])
    const fade = sampleRate / 2
    for (let i = 0; i < fade; i++) {
      left[size - 1 - i] *= i / fade
      right[size - 1 - i] *= i / fade
    }
    return { samples: [left, right], length, bars: starts.slice(0, -1) }
  }
}
