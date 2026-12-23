// Je te veux by Erik Satie (1866–1925), published in 1903 and in the
// public domain. Notes from the CC0 OpenScore Lieder edition:
// https://musescore.com/score/6986302
//
// One bar per entry. The tune comes before the bar line, one token per
// beat, with a dash to hold or rest. After it, lowercase notes are for the
// bass and uppercase ones for the guitar. A lone guitar chord fills beats
// two and three.
const bars = (text) => text.trim().split(/\s*\n\s*/)

export const intro = bars(`
  - E4 G4 |
  D4 - - | g2F3A3 - -
  A4 - E4 | g2E3C4E4 - -
  G4 - - | g2F3B3E4 - -
  - E4 G4 | g2 - -
`)

export const refrain = bars(`
  D5 - - | c3 E4G4
  C5 - E5 | g2 E4G4
  B4 - - | c3 E4G4
  A4 - - | g2 E4G4
  B4 - - | c3 E4G4
  A4 - E4 | g2 E4G4
  B4 - - | d3 F4G4
  - D4 E4 | g2 - -
  G4 - - | d3 B3F4
  - D4 E4 | g2 - -
  A4 - - | d3 B3F4
  - D4 E4 | g2 - -
  G4 - F4 | d3 B3F4
  - G4 - | g2 - B3F4
  E4 - - | c3 G3C4
  D4 E4 G4 | b2 - -
`)

export const answer = bars(`
  D5 - - | a2 E4G4
  C5 - E5 | g2 E4G4
  B4 - - | c3 E4G4
  A4 - - | g2 E4G4
  B4 - - | c3 E4G4
  A4 - G4 | g2 E4G4
  A4 - - | d2 C4F4
  D4 F4 G4 | f2 - -
  A4 B4 C5 | g2 F3A3 E3G3
  D5 E5 F5 | f2 G3B3 D3A3C4
`)

const climb = bars(`
  G5 E5 C5 | e2 G3C4 A3C4
  A4 C5 E5 | f#2 F#3A3 F#3C4
`)

// The first time around the tune drops an octave and runs back up.
export const turn = [...climb, ...bars(`
  G4 - F4 | g2 C4E4 a2
  E4 D4 - | f2 g2 F3B3
  C4 D4 E4 | c3 - -
  F#4 B4 C5 | d3 - e3
`)]

export const close = [...climb, ...bars(`
  G5 - F5 | g2 C4E4 a2
  E5 D5 - | f2 g2 F3B3
  C5 - - | c3 E3G3
`)]

export const coda = bars(`
  - D4 E4 | c3 - -
  B3 - G3 | e2 E3G3
  D4 - - | f2 A3C4
  G4 - - | d2 B3F4
  C5 - - | c3 E4G4 -
  - - - | c2C3E3G3 - -
`)

const couplet = bars(`
  E4 - - | a2 F#3C4
  - E4 F#4 | d3 - -
  D4 - - | g2 G3B3
  - F#4 G4 | d3 - -
  D5 - D5 | a2 F#3C4F#4 -
  - D5 - | d3 F#3C4F#4 -
`)

export const verse = [...couplet, ...bars(`
  E5 - - | g2 G4B4
  D5 B4 C5 | d3 - -
`), ...couplet.slice(0, 3), ...bars(`
  - B4 G4 | d3 - -
  F#4 - F#4 | f#2 A#3E4 -
  - F#4 - | c#3 A#3E4 -
  B4 - - | d3 D4F#4
  D5 B4 C5 | c3 E4G4 b2
`)]

export const reply = [...couplet, ...bars(`
  F#5 - - | g2 G4B4
  E5 D5 B4 | d3 - -
`), ...couplet.slice(0, 3), ...bars(`
  - G4 F#4 | d3 - -
  E4 G4 C5 | a2 G3C4 -
  D5 - D5 | ab2 Ab3C4F#4 -
  G5 - - | g2 A3C4F4 G3B3E4
  - E4 G4 | g2G3B3F4 - -
`)]
