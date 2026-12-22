import { TAU } from './math.js'

// Paint schemes, drawn on an aircraft's sheet beneath the panel lines. Wings are addressed by span (0 to 1) and chord (-.5 to .54),
// fins by the outline of the fin, and the body by its length and height.
const cream = '#fffbee', ink = '#172438'

function tools(sheet, spot) {
  const fill = (color, points) => sheet.shape(color, points.map((point) => spot(...point)))
  const rect = (color, a, b, c = -0.7, d = 0.7) => {
    // Follow the curve of a long edge.
    const n = 24, along = (v) => Array.from({ length: n + 1 }, (_, i) => [a + ((b - a) * i) / n, v])
    fill(color, [...along(c), ...along(d).reverse()])
  }
  const slant = (color, a, b, c, d, lean) => fill(color, [[a, c], [b, c], [b + lean, d], [a + lean, d]])
  const disc = (color, a, b, r) => fill(color, Array.from({ length: 40 }, (_, i) => [a + r * Math.cos((TAU * i) / 40), b + r * Math.sin((TAU * i) / 40)]))
  const checks = (color, a, b, c, d, n, m) => {
    for (let i = 0; i < n; i++)
      for (let j = i % 2; j < m; j += 2) rect(color, a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n, c + ((d - c) * j) / m, c + ((d - c) * (j + 1)) / m)
  }
  // Black and white identification stripes.
  const invasion = (a, b, c, d) => {
    for (let i = 0; i < 5; i++) rect(i % 2 ? ink : cream, a + ((b - a) * i) / 5, a + ((b - a) * (i + 1)) / 5, c, d)
  }
  const roundel = (color, paint, a, b, r) => {
    disc(color, a, b, r)
    disc(ink, a, b, r * 0.8)
    disc(color, a, b, r * 0.56)
    disc(paint, a, b, r * 0.3)
  }
  return { fill, rect, slant, disc, checks, invasion, roundel }
}

function hazard(m, trim, a, b, c, d, step) {
  m.rect(trim, a, b, c, d)
  for (let t = a; t < b - step * 0.4; t += step) m.slant(ink, t, t + step * 0.5, c, d, step * 0.5)
}
const zigzag = (m, t, points, w) => m.fill(t, [...points, ...points.slice().reverse().map(([a, b]) => [a, b - w])])

// Planes with a number on the wing keep everything outboard of .69.
const wings = {
  stripes: (m, t) => { m.rect(t, 0.69, 0.746); m.rect(t, 0.79, 0.89) },
  tips: (m, t) => { m.rect(t, 0.87, 1.02); m.rect(t, 0.835, 0.85) },
  // Start clear of the fairing at the root.
  edge: (m, t, p, root) => { m.rect(t, root, 1, -0.6, -0.4); m.rect(t, root + 0.06, 0.93, -0.35, -0.33) },
  hi: (m, t) => { m.rect(t, 0.8, 1.02); m.rect(t, 0.76, 0.775) },
  checks: (m, t) => m.checks(t, 0.74, 1, -0.52, 0.56, 4, 5),
  band: (m, t) => m.rect(t, 0.7, 0.86),
  walk: (m) => { for (const [a, b, c, d] of [[0.14, 0.6, -0.24, -0.225], [0.14, 0.6, 0.2, 0.215], [0.597, 0.6, -0.24, 0.215]]) m.rect('#9aa7b5', a, b, c, d) },
  slash: (m, t) => { m.slant(t, 0.7, 0.8, -0.6, 0.6, 0.08); m.slant(t, 0.84, 0.87, -0.6, 0.6, 0.08) },
  hazard: (m, t) => hazard(m, t, 0.76, 0.96, -0.6, 0.6, 0.055),
  arrow: (m, t) => { m.rect(t, 0.1, 1, -0.38, -0.31); m.rect(t, 0.1, 1, -0.28, -0.26) },
  invasion: (m) => m.invasion(0.69, 0.86),
  chevron: (m, t) => { for (const a of [0.71, 0.82]) m.fill(t, [[a, -0.6], [a + 0.07, -0.6], [a + 0.13, 0], [a + 0.07, 0.6], [a, 0.6], [a + 0.06, 0]]) },
  pins: (m, t) => { for (const a of [0.72, 0.75, 0.78, 0.96]) m.rect(t, a, a + (a > 0.9 ? 0.06 : 0.012)) },
  half: (m, t) => { m.rect(t, 0.7, 1.02); m.rect(ink, 0.7, 0.715) },
  candy: (m, t) => { for (const a of [0.7, 0.78, 0.86, 0.94]) m.slant(t, a, a + 0.04, -0.6, 0.6, 0.05) },
}
// The centre of the upper wing, or of a plain one, in units from the nose.
const flat = {
  burst: (m, t) => {
    const edge = [0, 0.3, 0.7, 1.2, 1.85, 2.7, 3.8, 5.4, 9]
    for (let i = 1; i < 8; i += 2) m.fill(t, [[0, -0.2], [edge[i], -1.9], [edge[i + 1], -1.9]])
  },
  roundel: (m, t, p, [x, z]) => m.roundel(t, p, x, z, 0.52),
}
const fins = {
  stripes: (m, t) => { m.rect(t, -3, 2, 1.085, 1.275); m.rect(t, -3, 2, 1.4025, 1.4775) },
  rudder: (m, t) => { for (let i = 0; i < 4; i++) m.rect(t, 0.12, 2, 0.3 + i * 0.36, 0.48 + i * 0.36) },
  flash: (m, t) => { m.slant(t, -0.62, -0.2, 0.4, 1.7, 0.3); m.slant(t, 0, 0.14, 0.4, 1.7, 0.3) },
  tip: (m, t) => m.rect(t, -3, 2, 1.2, 1.7),
  pale: (m, t) => m.slant(t, 0.1, 2, 0, 1.8, 0),
  checks: (m, t) => m.checks(t, -0.6, 0.9, 0.62, 1.7, 6, 4),
  wave: (m, t) => zigzag(m, t, Array.from({ length: 25 }, (_, i) => [-1.4 + i / 10, 1.32 + 0.12 * Math.sin(i * 0.8)]), 0.32),
  solid: (m, t) => m.fill(t, [[-1.02, 0.42], [1.3, 0.42], [1.3, 1.8], [-0.4, 1.8]]),
  slash: (m, t) => { m.slant(t, -0.55, 0.1, 0.5, 1.7, 0.35); m.slant(t, 0.22, 0.32, 0.5, 1.7, 0.35) },
  chevron: (m, t) => { for (const b of [0.55, 1.05]) m.fill(t, [[-2, b], [-0.1, b + 0.35], [2, b], [2, b + 0.22], [-0.1, b + 0.57], [-2, b + 0.22]]) },
  bars: (m, t) => { m.rect(t, -3, 2, 0.6, 1.4); m.rect(ink, -3, 2, 0.6, 0.66); m.rect(ink, -3, 2, 1.34, 1.4) },
  bolt: (m, t) => m.fill(t, [[0.05, 1.7], [-0.45, 0.95], [-0.12, 0.95], [-0.5, 0.35], [0.4, 1.12], [0.05, 1.12], [0.45, 1.7]]),
}
const hulls = {
  slash: (m, t) => m.slant(t, 1.1, 1.45, -0.8, 0.9, -0.35),
  bees: (m) => { for (const z of [0.98, 1.5, 2.02]) m.rect(ink, z, z + 0.26, -1, 0.72) },
  cheat: (m, t) => { m.rect(t, -6, 6, -0.02, 0.1); m.rect(t, -6, 6, -0.12, -0.08) },
  belly: (m, t) => m.rect(t, -6, 6, -0.44, -0.4),
  arrow: (m, t) => m.fill(t, [[-3.75, 0.04], [2.2, 0.3], [2.2, 0.12], [-3.75, -0.06]]),
  wedge: (m, t) => m.fill(t, [[-6, -0.4], [-3.6, -0.12], [0.4, -0.14], [3.4, 0.24], [6, 0.4], [6, -1.1], [-6, -1.1]]),
  bolt: (m, t) => m.fill(t, [[-3.4, 0.12], [-0.6, 0.22], [-0.75, 0.05], [2.9, 0.26], [0.2, -0.16], [0.4, 0.02], [-3.4, 0]]),
  hazard: (m, t) => hazard(m, t, 1.95, 2.95, -0.7, 0.75, 0.26),
  invasion: (m) => m.invasion(1.3, 2.2, -0.9, 0.7),
  roundel: (m, t, p) => { m.roundel(t, p, 1.75, 0.05, 0.31); m.rect(t, 2.6, 2.8, -1, 0.6) },
}

// Which of these the tailplane repeats, and where the bold parts begin and
// end along the wings of the simplified traffic.
export const tails = { stripes: 'stripes', burst: 'hi', tips: 'tips', hi: 'hi', checks: 'checks', hazard: 'hazard', band: 'band', half: 'hi', slash: 'slash', candy: 'candy' }
export const bands = {
  stripes: [0.69, 0.746, 0.79, 0.89], tips: [0.86, 1], hi: [0.78, 1], checks: [0.74, 1], band: [0.7, 0.86], slash: [0.74, 0.86],
  hazard: [0.76, 0.96], chevron: [0.76, 0.95], pins: [0.72, 0.79, 0.96, 1], half: [0.7, 1], candy: [0.72, 0.78, 0.84, 0.9],
}

export function markings(sheet, name, part, spot, trim, paint, at) {
  const m = tools(sheet, spot)
  const draw = { wing: wings, flat, fin: fins, body: hulls }[part]?.[name]
  if (part === 'pod') m.invasion(1.5, 2.6, -0.7, 0.7)
  else draw?.(m, trim, paint, at)
}
