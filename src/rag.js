// Pine Apple Rag by Scott Joplin (1868–1917), published in 1908 and in the
// public domain. Notes from the CC0 Mutopia Project edition:
// https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1899
//
// One bar per line, right hand then left, with a token for each sixteenth
// note and a dash to hold or rest. Lowercase notes in the left hand are for
// the bass and uppercase ones for the banjo. Black keys are always written
// C#, Eb, F#, Ab and Bb.
const bars = (text) => text.trim().split(/\s*\n\s*/)

export const intro = bars(`
  G4 F4 - Eb4 D4 C#4 D4 C4 | G3 F3 - eb3 d3 c#3 d3 c3
  Bb3 C4 D4 F4 | bb2 c3 d3 F3
  G4 G4 - F#4 G4 A4 Bb4 | G3 G3 - F#3 G3 A3 Bb3
  C5 - F4 - - - F4 | C4 - F3 - - - F3
`)

const hook = bars(`
  Bb4D5G5 F5 - Eb5 D5 C#5 D5 C5 | bb2 - F3Bb3D4 - f2 - F3Bb3D4
  Bb4 C5 D5 F5 - Bb5 F5D6 | bb2 - F3Bb3D4 - f2 - F3Bb3D4
  Bb4D5G5 F5 - Eb5 D5 C#5 D5 Eb5 | bb2 - F3Bb3D4 - f2 - F3Bb3D4
  Bb4D5F5 - Bb4F5 D5 Bb4F5 D5 Bb4F5 | bb2 - d3 - F3 - Ab3
`)
const answer = bars(`
  Bb4 Eb5Bb5 - Bb4 Eb5Bb5 - Bb4 Eb5Bb5 | g2 - G3Bb3Eb4 - f#2 - F#3Bb3Eb4
  - D6 Bb5 D5 Bb4F5 E5 F5 G5 | f2 - F3Bb3D4 - d2 - c#2
  A5 C5F5 - A5 Bb4E5G5 - Bb4E5A5 A4F5 | c2 - A3C4F4 - c2 - Bb3C4E4
  - - A4 Bb4 C5 D5 Eb5 F5 | f2 - c3 - a2 - f2
`)
const turn = bars(`
  Bb4 Eb5Bb5 - Bb4 Eb5Bb5 - Bb4 Eb5Bb5 | g2 - G3Bb3Eb4 - f#2 - F#3Bb3Eb4
  - D6 Bb5 F5 D5 F5 G5 Bb5 | f2 - F3Bb3D4 - f2 - F3Bb3D4
  E4Bb4 - Eb4 - Eb4A4C5 D5 - D4Bb4 | g2 - f#2 - f2
`)
const first = [...hook, ...answer, ...hook, ...turn]
export const again = [...first, ...bars(`
  - - Bb4 C5 D5 Eb5 A4Eb5F5 | bb2 - - - - - f2
`)]
export const onward = [...first, ...bars(`
  - - F4 E4 F4 F#4 G4 Ab4 | bb2 - - - - - b2
`)]
export const reprise = [...hook, ...bars(`
  Bb4 Eb5Bb5 - Bb4 Eb5Bb5 - Bb4 D5Bb5 | g2 - G3Bb3Eb4 - f#2 - F#3Bb3Eb4
`), ...answer.slice(1), ...hook, ...turn, ...bars(`
  - - - - - Ab4C5 G4Bb4 F4Ab4 | bb2 - F3 - bb2
`)]

const strut = bars(`
  A4 C5Eb5A5 - G4 C5Eb5G5 - A4 C5Eb5A5 | c3 - F3A3Eb4 - f2 - F3A3Eb4
  - G4 C5Eb5G5 - A4C5Eb5A5 - G4C5Eb5G5 | c3 - F3A3Eb4 - f2 - F3A3Eb4
  G4 Bb4D5G5 - F4 Bb4D5F5 - G4 Bb4D5G5 | bb2 - F3Bb3D4 - f2 - F3Bb3D4
  - F4 Bb4D5F5 - G4Bb4D5G5 - F4Bb4D5F5 | bb2 - F3Bb3D4 - f2 - F3Bb3D4
`)
const second = [...strut, ...bars(`
  F5 A5C6F6 - Eb5 A5C6Eb6 - D5 F5A5D6 | a2 - F3A3Eb4 - f2 - F3A3Eb4
  - Eb5 A5C6Eb6 - D5F5D6 - C5F5C6 | a2 - F3A3Eb4 - f2 - F3A3Eb4
  C5 F5C6 - Bb4 F5Bb5 - G4Bb4C#5G5 | bb2 - F3Bb3D4 - bb2 - E3Bb3C#4
  F4Bb4D5F5 - F4 E4 F4 F#4 G4 Ab4 | F3Bb3D4 - - - - - b2
`), ...strut, ...bars(`
  F#4 Bb4Eb5F#5 - Bb4 Eb5F#5Bb5 - F#4Bb4Eb5F#5 | eb2 - F#3Bb3Eb4 - f#2 - eb2
  F4 Bb4D5F5 - E4 Bb4C#5E5 - F4Bb4D5F5 | d2 - F3Bb3D4 - c#2 - d2
  Eb5 A5C6 - F5 A5D6 - Eb5A5C6 | f2 - F3A3Eb4 - f2 - F3A3Eb4
`)]
export const strutAgain = [...second, ...bars(`
  D5Bb5 - F4 E4 F4 F#4 G4 Ab4 | bb2 - - - - - b2
`)]
export const strutHome = [...second, ...bars(`
  D5Bb5 - Bb4 C5 D5 Eb5 A4Eb5F5 | bb2 - - - - - f2
`)]

const stroll = bars(`
  Bb3Eb4G4 A3Eb4F#4 - Bb3Eb4G4 | eb2 - c3 - bb2 eb3 bb2 g2
  Bb3Eb4G4 A3Eb4F#4 - Bb3Eb4G4 | eb2 - c3 - bb2 eb3 bb2 g2
  C4Eb4 F4 - C4Eb4F#4 - F4 Eb4 | ab2 - eb3 - ab2 - eb3
`)
const third = [...stroll, ...bars(`
  Bb3Eb4G4 - - - D4F4Ab4 Ab4C5 G4Bb4 F4Ab4 | eb2 bb2 eb3 G3 Bb3
  Bb3Eb4G4 A3Eb4F#4 - Bb3Eb4G4 - - G4C5Eb5 | eb2 - c3 - bb2 eb3 c3
  G4Bb4Eb5 G4Bb4D5 - G4Bb4D5 - - D5G5Bb5 | d3 - G3 - Bb3 G3 d3
  C5F#5Bb5 A5 - C5F#5A5 C5F#5 Bb5 C5F#5A5 | d3 - C4D4 - d3 - C4D4
  Bb4G5 - - - D4G4Bb4 Ab4C5 G4Bb4 F4Ab4 | G3Bb3D4 - d3 G3 Bb3
`), ...stroll, ...bars(`
  Bb3Eb4G4 - - - - - C#4Eb4Bb4 | eb2 g2 bb2 eb3 bb2 - g2
  C4Eb4Bb4 Ab4 - Eb4Ab4C5 - B4 Eb4F#4C5 | ab2 - eb3 - ab2 - a2
  Eb4G4C5 Bb4 - Bb4Eb5G5 - Eb5 Eb4G4 | bb2 - Bb3 - bb2 - Bb3
  Ab3C4G4 F4 - D4Ab4C5 - Bb4 Ab3D4G4 | bb2 - bb1 - bb2 - bb1
`)]
export const strollAgain = [...third, ...bars(`
  G3Eb4 - Bb3 C4 D4 Eb4 F4 F#4 | Eb2Bb2Eb3 - - - Bb2F3Ab3
`)]
export const strollOn = [...third, ...bars(`
  G3Eb4 - - - - D4D5 Eb4Eb5 F4F5 | Eb2Bb2Eb3 - g2 - bb2 - eb3
`)]

const romp = bars(`
  F#4B4Eb5F#5 F#4B4Eb5F#5 - F#4B4Eb5F#5 | b2 - c#3 - eb3 - F#3
  - B4Eb5 F#4F#5 B4 Eb5 F#4F#5 - B4Eb5 | B3 - F#3 - eb3 - b2
  G4Bb4Eb5G5 G4Bb4Eb5G5 - G4Bb4Eb5G5 | bb2 - eb3 - F3 - G3
  - Eb5G5 Bb4Bb5 Eb5 F5 Bb4Eb5G5 | Bb3 - G3 - eb3 - bb2
`)
export const close = bars(`
  C5Eb5G5 C5Eb5G5 - C5Eb5F5 F5 Eb5 B4Eb5F5 | ab2 - c3 - eb3 - Ab3
  Bb4Eb5G5 Bb4Eb5G5 - Bb4Eb5Bb5 Bb5 Eb5 Bb4Eb5G5 | bb2 - eb3 - G3 - Bb3
  Bb4D5Bb5 Ab5 - Ab4D5G5 - F5 Ab4D5G5 | f2 - Ab3Bb3D4 - bb1 - Ab3Bb3D4
  G4Bb4Eb5 - - - Eb5G5Bb5Eb6 | eb2 - bb2 - eb2
`)
const last = [...romp, ...bars(`
  Ab5C6 G5Bb5 - F5Ab5 - Eb5G5 D5F5 | d2 - Ab3Bb3D4 - bb1 - Ab3Bb3D4
  C#5E5 D5F5 - D5F5 - Eb5G5 F5Ab5 | bb2 - Ab3Bb3D4 - bb1 - Ab3Bb3D4
  Eb5G5C6 Bb5 - Bb4G5 - Ab4F5 G4Eb5 | eb2 - G3Bb3Eb4 - bb1 - G3Bb3Eb4
  A4F#5 Bb4G5 - Bb4G5 - D4D5 Eb4Eb5 F4F5 | eb2 - G3Bb3Eb4 - G3Bb3
`), ...romp]
export const rompAgain = [...last, ...close.slice(0, 3), ...bars(`
  G4Bb4Eb5 - - - - D4D5 Eb4Eb5 F4F5 | eb2 - g2 - bb2 - eb3
`)]
export const finale = [...last, ...close]
export const cheer = [...romp, ...close]
