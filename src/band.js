import { boost } from './boost.js'
import { desk } from './synth.js'

// The arrangement below covers the whole tune, and each part is a run of its
// bars. The last two parts mark a finish and a discovery.
export const parts = [[0, 4], [4, 12], [12, 20], [20, 28], [28, 38], [32, 38], [36, 38]]

const names = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const tone = (name) => names[name[0]] + (name[1] === '#') - (name[1] === 'b')
const chordTones = {
  '': [0, 4, 7], 7: [0, 4, 7, 10], 9: [2, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11],
  add9: [0, 2, 4, 7], '7sus4': [0, 5, 7, 10],
}

// Read the tune into notes and chords, both timed in beats.
function read(lines) {
  const notes = [], chords = []
  let last
  lines.forEach((text, bar) => {
    const [melody, harmony] = text.split('|').map((side) => side.trim().split(/\s+/))
    let step = 0
    const now = () => 4 * bar + step / 4
    const stop = () => {
      if (last) last.beats = now() - last.at
      last = null
    }
    for (const token of melody) {
      const [, pitch, dashes, dots] = token.match(/^([^-.]*)(-*)(\.*)/)
      if (pitch) {
        stop()
        notes.push((last = { at: now(), key: 12 + 12 * pitch.at(-1) + tone(pitch) }))
        step++
      }
      step += dashes.length
      if (dots) stop()
      step += dots.length
    }
    const beats = 4 / harmony.length
    harmony.forEach((symbol, i) => {
      const [, name, kind] = symbol.match(/^([A-G][#b]?)(.*)$/)
      const root = tone(name)
      chords.push({ at: 4 * bar + i * beats, beats, root, tones: chordTones[kind].map((n) => (n + root) % 12) })
    })
  })
  if (last) last.beats = 4 * lines.length - last.at
  return { notes, chords }
}
const lift = (n, low) => low + ((n - low) % 12 + 12) % 12
const voicing = (chord, low) => chord.tones.map((n) => lift(n, low)).sort((a, b) => a - b)
const during = (chords, at) => chords.findLast((chord) => chord.at <= at + 1e-6)

const saws = (cents, side) => [['saw', -cents, 0.5, -side], ['saw', cents, 0.5, side]]
const lead = {
  osc: [...saws(7, 0.35), ['pulse', 0, 0.3, 0, 0.35]], attack: 0.008, decay: 0.5, sustain: 0.75, release: 0.12,
  cut: 2000, sweep: 1.8, open: 0.01, close: 0.35, hold: 0.45, res: 0.25, follow: 0.5, vibrato: [5.4, 16, 0.22],
}
const pad = {
  osc: [...saws(8.5, 0.8), ['pulse', -1200, 0.22, 0, 0.42]], attack: 0.12, decay: 1, sustain: 0.85, release: 0.35,
  cut: 950, sweep: 1.7, open: 0.5, close: 2, hold: 0.6, res: 0.15,
}
const pair = (detune, level, other, shape, mods, otherMods) => [
  { ...shape, level, detune, mods }, { ...shape, level: other, detune: -detune, mods: otherMods },
]
const brass = {
  release: 0.05,
  ops: pair(0.6, 0.55, 0.45, { attack: 0.018, decay: 0.8, sustain: 0.7 },
    [{ level: 2.6, attack: 0.03, decay: 0.22, sustain: 0.45, feedback: 0.6 }], [{ level: 2.1, attack: 0.03, decay: 0.22, sustain: 0.45 }]),
}
const slap = { release: 0.02, ops: [{ level: 0.9, decay: 0.45, sustain: 0.2, mods: [{ level: 3.2, decay: 0.09, sustain: 0.2, feedback: 0.7 }, { ratio: 5, level: 1.3, decay: 0.025 }] }] }
const keys = { release: 0.08, ops: [{ level: 0.6, decay: 0.9, detune: 0.4, mods: [{ level: 1.3, decay: 0.5, sustain: 0.1 }] }, { level: 0.4, decay: 0.6, detune: -0.4, mods: [{ ratio: 14, level: 0.5, decay: 0.06 }] }] }
const whistle = {
  release: 0.06, vibrato: [5.8, 18, 0.18],
  ops: pair(0.7, 0.6, 0.4, { decay: 0.8, sustain: 0.75 },
    [{ ratio: 2, level: 1.5, decay: 0.25, sustain: 0.55, feedback: 0.5 }], [{ level: 1.1, decay: 0.3, sustain: 0.6 }]),
}

const drumTracks = {
  kick: { gain: 0.35 }, snare: { gain: 0.42, space: 0.28 }, hat: { gain: 1.15 },
  cymbal: { gain: 0.5, space: 0.2 }, tom: { gain: 0.25, space: 0.4 }, percussion: { gain: 0.26, space: 0.15 },
}

// Play a melody. A lead slides between neighbouring notes.
function sing(play, track, patch, notes, { level = 1, length = 0.94, slide, pan } = {}) {
  notes.forEach(({ at, key, beats }, i) => {
    const before = notes[i - 1]
    const from = slide && before && at - before.at <= 0.8 && Math.abs(before.key - key) < 8 && before.key
    play(track, patch, { key, at, beats: beats * length, level: level * (at % 1 ? 0.92 : 0.96), pan, from })
  })
}
// One digit per sixteenth of a bar gives each drum its level out of nine.
function beat(drum, from, to, patterns) {
  for (let bar = from; bar < to; bar++) {
    for (const [name, text] of Object.entries(patterns)) {
      for (let i = 0; i < text.length; i++) if (text[i] !== '.') drum(name, 4 * bar + i / 4, text[i] / 9)
    }
  }
}
// Tumble down the toms, highest digit first.
function fill(drum, at, beats = 2, text = '99.88.7766.55.44') {
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '.') drum('tom', at + i * beats / text.length, 0.85, 82 * 1.19 ** (text[i] - 4), (6.5 - text[i]) / 4)
  }
}
const pads = (analogue, chords, low) => chords.forEach((chord) => voicing(chord, low).forEach((key, i, all) =>
  analogue('pad', pad, { key, at: chord.at, beats: chord.beats * 0.98, level: 0.8, pan: 0.6 * (i / (all.length - 1) - 0.5) })))

const song = {
  bpm: 138, ...read(boost), room: [1.5, 0.8], echo: 0.3, level: 0.16,
  tracks: {
    ...drumTracks,
    bass: { gain: 0.33 }, keys: { gain: 0.13, wide: 0.45, space: 0.22 }, lead: { gain: 0.17, space: 0.22, repeat: 0.2 },
    harmony: { gain: 0.09, space: 0.25 }, brass: { gain: 0.1, wide: 0.3, space: 0.28 }, pad: { gain: 0.05, wide: 0.5, space: 0.4, duck: 0.4 },
  },
  play({ analogue, fm, drum }, { notes, chords }) {
    const between = (from, to) => notes.filter(({ at }) => at >= 4 * from && at < 4 * to)
    // Follow the tune on the nearest chord tone at least a third below.
    const below = (tune) => tune.map((note) => {
      const { tones } = during(chords, note.at)
      let key = note.key - 3
      while (!tones.includes(key % 12)) key--
      return { ...note, key }
    })
    sing(fm, 'lead', whistle, [...between(4, 20), ...between(28, 38)], { length: 0.88 })
    sing(fm, 'harmony', whistle, below([...between(12, 20), ...between(28, 38)]), { length: 0.88, pan: 0.4 })
    sing(analogue, 'lead', lead, between(20, 28), { level: 0.95, slide: true })
    sing(fm, 'harmony', brass, below(between(20, 28)), { pan: -0.35 })
    pads(analogue, chords.filter(({ at }) => at >= 80 && at < 112), 60)

    const comp = (track, patch, bar, hits, low, level, spread) => hits.forEach((hit) => {
      const at = 4 * bar + hit / 4
      voicing(during(chords, at), low).forEach((key, i) => fm(track, patch, { key, at, beats: 0.3, level: level * (hit ? 0.9 : 1), pan: spread * (i - 1.4) }))
    })
    const push = [0, 3, 6, 8, 11, 14]
    for (let bar = 0; bar < 37; bar++) comp('keys', keys, bar, bar === 36 ? push : bar >= 20 && bar < 28 ? [0, 6, 10] : [0, 3, 6, 10, 13], 57, 0.8, 0.2)
    for (const bar of [2, 3, 11, 19, 22, 23, 26, 27, 35]) comp('brass', brass, bar, bar === 3 || bar === 27 ? push : [6, 8], 62, 0.95, 0.25)

    // Slap bass: sixteenth, semitones above the root, length.
    const groove = [[0, 0, 2], [3, 0, 1], [4, 12, 1], [6, 0, 2], [8, 0, 1], [10, 12, 1], [11, 7, 1], [12, 0, 1], [14, 12, 1], [15, 10, 1]]
    for (let bar = 2; bar < 37; bar++) {
      for (const [step, up, length] of groove) {
        const at = 4 * bar + step / 4, { root, tones } = during(chords, at)
        const interval = up === 10 && !tones.includes((root + 10) % 12) ? 7 : up
        fm('bass', slap, { key: lift(root, 29) + interval, at, beats: length * 0.19, level: up === 12 ? 1 : 0.88 })
      }
    }

    const bell = '7...7...7...7...', conga = '..5..58...5.588.'
    const groovy = { kick: '9..5..7.9.....5.', snare: '....9.......9...', hat: '7.5.7.5.7.5.7.55', bell, conga }
    const drop = { ...groovy, snare: '....9...........' }
    beat(drum, 0, 2, { bell, conga, hat: '..5...5...5...5.' })
    beat(drum, 2, 3, groovy)
    beat(drum, 3, 4, { kick: '9.....9.....9...', bell: '7.......7.......' })
    beat(drum, 4, 11, groovy)
    beat(drum, 11, 12, drop)
    beat(drum, 12, 19, groovy)
    beat(drum, 19, 20, drop)
    beat(drum, 20, 27, { kick: '9...9...9...9...', snare: groovy.snare, hat: '..8...8...8...8.', conga })
    beat(drum, 28, 36, groovy)
    beat(drum, 36, 37, { kick: '9..9..9.9..9..9.', snare: '....9.......9999' })
    for (const at of [14, 46, 78, 142]) fill(drum, at)
    fill(drum, 108, 4, '9988.77.66.55.44')
    for (const at of [16, 48, 80, 112, 148]) drum('crash', at, 0.75)
    drum('kick', 148, 1)
    drum('snare', 148, 1)
    fm('bass', slap, { key: 29, at: 148, beats: 1.4 })
    ;[57, 60, 65, 67, 72].forEach((key, i) => fm('brass', brass, { key, at: 148, beats: 1.4, pan: i / 4 - 0.5 }))
  },
}

export function perform(part) {
  const studio = desk(song, ...parts[part])
  song.play(studio, song)
  return studio.mix()
}
