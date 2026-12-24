// Full Boost, written for the game. One bar per line: a note for each
// sixteenth, with a dash to hold it and a dot to rest, then the chords,
// which share the bar evenly.
const bars = (text) => text.trim().split(/\s*\n\s*/)

const intro = bars(`
  . | Bbmaj7
  . | C7
  . | Bbmaj7
  . | C7sus4 C7
`)
const tune = bars(`
  D5- F5-- A5-- G5- F5-- D5-- | Bbmaj7
  E5- G5-- Bb5-- A5- G5-- E5-- | C7
  C5- E5-- G5-- A5----- G5- | Am7
  F5----- D5- E5- F5- G5- A5- | Dm7
  Bb5-- A5-- G5-- D5-- F5- G5- | Gm7
  A5-- G5-- E5-- C5-- D5- E5- | C7
  F5----- C5- F5- A5- C6--- | Fmaj7
`)
const again = bars('------...... C5- C#5- | F9')
const onward = bars('------...... C5- Eb5- | F9')
const bridge = bars(`
  F5--- Ab5--- C6-- Bb5-- Ab5- | C#maj7
  Bb5-- G5-- Eb5----- F5- G5- | Eb
  A5----- G5- A5- C6----- | Fadd9
  ----........ C5- E5- | Fadd9
  F5--- Ab5--- C6-- C#6-- C6- | C#maj7
  Bb5-- C6-- Bb5-- G5-- Eb5--- | Eb
  F5-- G5-- Bb5----- A5- G5- | C7sus4
  G5--- E5---.... C5- C#5- | C7
`)
const close = bars(`
  D5- F5-- A5-- G5-- E5-- G5- | Bbmaj7 C7
  F5-----.......... | Fadd9
`)

export const boost = [
  ...intro, ...tune, ...again, ...tune, ...onward,
  ...bridge, ...tune, ...again, ...close,
]
