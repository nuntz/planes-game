// Pine Apple Rag by Scott Joplin (1868–1917), published in 1908 and in the
// public domain. Melody from the CC0 Mutopia Project edition:
// https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1899
//
// One bar per line: a note or chord for each eighth, with a dash to hold it
// for another, then the chords that sum up Joplin's left hand. Chords share
// the bar evenly unless they give a length in eighths.
export const bars = (text) => text.trim().split(/\s*\n\s*/)

const intro = bars(`
  G4 F4- Eb4 D4 C#4 D4 C4 | F7
  Bb3 C4 D4 F4 | Bb
  G4 G4- F#4 G4 A4 Bb4 | Eb Eo7
  C5- F4--- F4 | F7
`)
const hook = bars(`
  Bb4D5G5 F5- Eb5 D5 C#5 D5 C5 | Bb
  Bb4 C5 D5 F5- Bb5 F5D6 | Bb
  Bb4D5G5 F5- Eb5 D5 C#5 D5 Eb5 | Bb
  Bb4D5F5- Bb4F5 D5 Bb4F5 D5 Bb4F5 | Bb7
`)
const answer = bars(`
  Bb4 Eb5Bb5- Bb4 Eb5Bb5- Bb4 Eb5Bb5 | Eb/G Ebm/Gb
  - D6 Bb5 D5 Bb4F5 E5 F5 G5 | Bb/F Bb/D
  A5 C5F5- A5 Bb4E5G5- Bb4E5A5 A4F5 | F/C:4 C7:3 F:1
  -- A4 Bb4 C5 D5 Eb5 F5 | F7
`)
const turn = bars(`
  Bb4 Eb5Bb5- Bb4 Eb5Bb5- Bb4 Eb5Bb5 | Eb/G Ebm/Gb
  - D6 Bb5 F5 D5 F5 G5 Bb5 | Bb/F
  E4Bb4- Eb4- Eb4A4C5 D5- D4Bb4 | C7/G:2 Ebm/Gb:2 F7:3 Bb:1
  -- Bb4 C5 D5 Eb5 A4Eb5F5 | Bb:6 F7:2
`)
const strut = bars(`
  A4 C5Eb5A5- G4 C5Eb5G5- A4 C5Eb5A5 | F7/C F7
  - G4 C5Eb5G5- A4C5Eb5A5- G4C5Eb5G5 | F7/C F7
  G4 Bb4D5G5- F4 Bb4D5F5- G4 Bb4D5G5 | Bb Bb/F
  - F4 Bb4D5F5- G4Bb4D5G5- F4Bb4D5F5 | Bb Bb/F
`)
const reply = bars(`
  F5 A5C6F6- Eb5 A5C6Eb6- D5 F5A5D6 | F7/A F7
  - Eb5 A5C6Eb6- D5F5D6- C5F5C6 | F7/A F7
  C5 F5C6- Bb4 F5Bb5- G4Bb4C#5G5 | Bb:6 Eo7/Bb:2
  F4Bb4D5F5- F4 E4 F4 F#4 G4 Ab4 | Bb/F Bb
`)
// The last bar here is ours. It climbs into the closing key of E flat.
const climb = bars(`
  F#4 Bb4Eb5F#5- Bb4 Eb5F#5Bb5- F#4Bb4Eb5F#5 | Ebm Ebm/Gb
  F4 Bb4D5F5- E4 Bb4C#5E5- F4Bb4D5F5 | Bb/D:3 Eo7/C#:3 Bb/D:2
  Eb5 A5C6- F5 A5D6- Eb5A5C6 | F7
  D5Bb5---- D5 Eb5 F5 | Bb Bb7
`)
const romp = bars(`
  F#4B4Eb5F#5 F#4B4Eb5F#5- F#4B4Eb5F#5 | B
  - B4Eb5 F#4F#5 B4 Eb5 F#4F#5- B4Eb5 | B
  G4Bb4Eb5G5 G4Bb4Eb5G5- G4Bb4Eb5G5 | Eb/Bb
  - Eb5G5 Bb4Bb5 Eb5 F5 Bb4Eb5G5 | Eb/Bb
`)
const run = bars(`
  Ab5C6 G5Bb5- F5Ab5- Eb5G5 D5F5 | Bb7/D
  C#5E5 D5F5- D5F5- Eb5G5 F5Ab5 | Bb7
  Eb5G5C6 Bb5- Bb4G5- Ab4F5 G4Eb5 | Eb
  A4F#5 Bb4G5- Bb4G5- D4D5 Eb4Eb5 F4F5 | Eb
`)
const close = bars(`
  C5Eb5G5 C5Eb5G5- C5Eb5F5 F5 Eb5 B4Eb5F5 | Ab Abm6
  Bb4Eb5G5 Bb4Eb5G5- Bb4Eb5Bb5 Bb5 Eb5 Bb4Eb5G5 | Eb/Bb
  Bb4D5Bb5 Ab5- Ab4D5G5- F5 Ab4D5G5 | Bb7
  G4Bb4Eb5--- Eb5G5Bb5Eb6 | Eb
`)

export const rag = [
  ...intro, ...hook, ...answer, ...hook, ...turn,
  ...strut, ...reply, ...strut, ...climb,
  ...romp, ...run, ...romp, ...close,
]
