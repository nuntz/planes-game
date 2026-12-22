import { cream, gold, ink } from './models.js'
import { windowColor } from './lighting.js'
import { TAU, mix } from './world.js'

// All boats face +X. Sample the same stations for the sheer, paint, deck,
// rails and fittings so even the outermost planks meet the flared sides.
export function hull(m, length, beam, height, paint, timber = false) {
  const edge = (u, v, side) => [
    length * (u - 0.5) * (0.89 + 0.11 * v),
    height * (1.85 * v - 0.85 + 0.32 * u ** 5 + 0.12 * (1 - u) ** 5),
    side * beam * 0.5 * (1 - u ** 3.8) * (1 - 0.39 * (1 - u) ** 9) * (0.48 + 0.52 * Math.sqrt(v)),
  ]
  const levels = [0, 0.39, 0.49, 0.54, 0.84, 0.91, 0.97, 1]
  const bands = timber
    ? [ink, 0x693225, gold, 0x99492a, ink, 0x733221, gold]
    : [0x90382e, ink, cream, paint, cream, ink, 0xf2ad54]
  const n = timber ? 48 : 24
  for (const side of [-1, 1, 0]) {
    m.panels(side ? n : 1, 7, (u, v) => edge(side ? u : 0, levels[Math.round(v * 7)], side || 2 * u - 1),
      (_, j) => bands[j])
  }
  m.panels(n, 12, (u, v) => edge(u, 1, 2 * v - 1),
    (_, j) => j === 0 || j === 11 ? 0xa9522e : j % 2 ? 0xd9944b : 0xe5a75e)

  const railHeight = length * (timber ? 0.029 : 0.038)
  for (const s of [-1, 1]) {
    const rail = (i, rise) => {
      const [x, y, z] = edge(i / 12, 1, s)
      return [x, y + rise * railHeight, z]
    }
    for (let i = 0; i < 12; i++) {
      m.beam(timber ? ink : cream, rail(i, 0), rail(i, 1), length * 0.003)
      m.beam(timber ? gold : cream, rail(i, 1), rail(i + 1, 1), length * 0.003)
    }
    const [ax, ay] = rail(0, 1)
    if (timber) {
      for (let i = 1; i <= 2; i++) {
        const [x, y, z] = edge(0, 1, s * i / 3)
        m.beam(ink, [x, y, z], [x, ay, z], 0.34)
      }
    }
    m.beam(timber ? gold : cream, rail(0, 1), [ax, ay, 0], length * 0.003)
    // Fit the brass bezels flush against the curved topsides.
    for (let j = 0; j < (timber ? 10 : 6); j++) {
      const center = 0.15 + j * (timber ? 0.072 : 0.119)
      m.panels(16, 2, (u, v) => {
        const r = v === 0.5 ? 0.7 : v
        const p = edge(center + 0.013 * r * Math.cos(TAU * u), 0.69 + 0.069 * r * Math.sin(TAU * u), s)
        p[2] += s * length * 0.0018
        return p
      }, (_, k) => k ? gold : ink)
    }
  }
  const [x, y] = edge(1, 1, 0)
  m.beam(gold, [x, y, 0], [x, y + railHeight, 0], length * 0.004)
  return edge
}

// Chamfered wheelhouse with a raked windscreen, wraparound glazing,
// mullions, contrasting fascia and an overhanging visor.
export function cabin(m, x, y, length, breadth, height, paint, panes) {
  const outline = []
  for (const s of [1, -1]) {
    for (let i = 0; i <= panes; i++) outline.push([s * (i / panes - 0.5) * 0.82, s * 0.5])
    for (let i = -1; i <= 1; i++) outline.push([s * 0.5, -s * i * 0.31])
  }
  const point = (i, h, scale) => {
    const [a, b] = outline[i % outline.length]
    return [x + a * length * scale, y + height * h, b * breadth * scale]
  }
  const rim = [
    [0, 1, cream], [0.43, 0.99, paint], [0.49, 0.99, windowColor],
    [0.9, 0.91, ink], [0.9, 1.06, cream], [0.94, 1.06, paint],
    [1.02, 1.04, paint], [1.05, 0.96, paint], [1.05, 0],
  ]
  for (let j = 0; j < rim.length - 1; j++) {
    m.patch(rim[j][2], outline.length, 1, (u, v) => {
      const [h, scale] = rim[j + v]
      return point(Math.round(u * outline.length), h, scale)
    })
  }
  for (let i = 0; i < outline.length; i++)
    m.beam(cream, point(i, 0.48, 0.99), point(i, 0.91, 0.91), breadth * 0.019)
}

export function lifeRing(m, x, y, z, radius) {
  m.panels(24, 6, (u, v) => {
    const r = radius * (0.76 + 0.24 * Math.cos(TAU * v))
    return [x + r * Math.cos(TAU * u), y + r * Math.sin(TAU * u), z + 0.24 * radius * Math.sin(TAU * v)]
  }, (i) => i % 6 < 2 ? cream : 0xff4a17)
}

export function pennant(m, x, y, length, paint) {
  m.panels(12, 4, (u, v) => [
    x - length * u * (1 - Math.sin(Math.PI * v) * u * 0.22),
    y - length * (mix(0.36, 0.28, u) * v + 0.1 * u),
    length * 0.09 * Math.sin(8 * u),
  ], (i) => i === 2 || i === 3 ? cream : paint)
}
