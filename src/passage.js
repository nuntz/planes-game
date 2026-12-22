import * as T from 'three'
import { landmarkModel as model, enamel, cream, ink, gold } from './models.js'
import { ripples } from './ripples.js'
import { TAU, random } from './world.js'

const snow = 8.25
// Each group starts with a waving adult. The remaining triples give
// offsets across and along the floe, then the bird's height in metres.
const families = [
  [
    114,
    82,
    [
      [-5, -3, 3.9],
      [5, 2, 2.4],
      [8, 6, 2.6],
    ],
  ],
  [
    136,
    94,
    [
      [-6, 1, 3.8],
      [5, -4, 4.1],
      [-3, 5, 2.4],
      [4, 5, 2.6],
    ],
  ],
  [
    158,
    78,
    [
      [4, 5, 4.1],
      [-5, 1, 2.7],
    ],
  ],
]

// Draw in units of body height. The broad white bib, orange feet and
// outstretched flippers keep the outline legible against blue ice.
function penguin(m, x, y, z, height, yaw, chick = false, waving = false) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  function part(color, dx, dy, dz, w, h, d, tilt = 0) {
    m.oval(
      color,
      x + height * (dx * c + dz * s),
      y + height * dy,
      z + height * (dz * c - dx * s),
      height * w,
      height * h,
      height * d,
      tilt,
      yaw,
    )
  }
  const down = chick ? 0x596b83 : ink
  part(down, 0, 0.41, 0, 0.32, 0.39, 0.28)
  part(cream, 0, 0.4, 0.11, 0.275, 0.34, 0.22)
  part(0x101e38, 0, 0.78, 0.025, 0.27, 0.23, 0.24)
  for (const side of [-1, 1]) {
    const raised = waving && side === 1
    part(down, side * 0.37, raised ? 0.64 : 0.46, 0, 0.076, 0.25, 0.105, side * (raised ? -1 : 0.77))
    part(0xff9017, side * 0.15, 0.05, 0.14, 0.15, 0.06, 0.22)
    part(cream, side * 0.105, 0.78, 0.191, 0.115, 0.129, 0.08)
    part(ink, side * 0.104, 0.8, 0.255, 0.046, 0.059, 0.04)
  }
  part(gold, 0, 0.71, 0.29, 0.113, 0.067, 0.135)
}

export function ice(root) {
  const m = model(root),
    rng = random(390)
  const rings = [],
    colony = []
  const detail = random(779)
  // Glacier tunnel with a fissured crown, narrow throat and flared feet.
  for (let i = 0; i <= 22; i++) {
    const a = (Math.PI * i) / 22
    const arch = (radius, z) => [radius * Math.cos(a), radius * Math.sin(a) * 0.85 - 7, z]
    const inner = 99 + 11 * rng(),
      outer = 166 + 15 * rng() + 13 * Math.cos(a * 5),
      depth = 39 + 13 * rng()
    // Bands of compressed blue ice follow the opening. Adjacent
    // sections share all points so the crevasses never open a gap.
    const ridge = inner + (outer - inner) * (0.29 + 0.11 * Math.sin(a * 9))
    rings.push([
      arch(inner, -depth + 4),
      arch(inner - 6, 0),
      arch(inner, depth - 4),
      arch(inner + 5, depth + 3),
      arch(ridge, depth + 9 * detail()),
      arch(ridge + 5, depth + 6),
      arch(outer - 22, depth + 9),
      arch(outer - 13, depth + 11),
      arch(outer, depth - 6),
      arch(outer + 7, 0),
      arch(outer, -depth + 5),
      arch(outer - 17, -depth - 7),
      arch(outer - 24, -depth - 6),
      arch(ridge, -depth - 8),
      arch(inner + 6, -depth - 3),
    ])
    if (i > 3 && i < 19) {
      const width = 3 + rng() * 3,
        length = 14 + 23 * rng()
      // Embed the root in the inside lip. Keep the central flight path clear.
      for (const s of [-1, 1]) {
        const [x, y, z] = arch(inner + 3, s * (depth - 5))
        const h = Math.abs(x) < 33 ? Math.min(length, y - 51) : length
        m.turn(0xc1fdff, x, y, z, [
          [-h, 0], [-h * 0.84, width * 0.2], [-h * 0.34, width * 0.48], [0, width], [4, width * 1.4],
        ], 16)
        m.turn(0x70d5e7, x + 4, y, z - s * 4, [
          [-h * 0.51, 0], [-h * 0.16, width * 0.34], [4, width],
        ], 14)
      }
    }
    if (i > 0 && i < 22 && i % 4 === 2) {
      const [x, y, z] = arch(outer + 1, 0)
      m.oval(0xebfcff, x, y, z, 16, 8 + detail() * 9, 27, 0.38 * Math.cos(i))
    }
  }
  // Interpolate along the arch and around each closed cross section.
  // Use the same surface for the strata and the fine cracks in the lip.
  const layers = [
    0x3577b3, 0x479aca, 0x72e3ef, 0x39b9d6, 0x92f5fb, 0x78c6ec, 0xaee9ff, 0xe9fcff, 0xffffff, 0xe7ffff,
    0xd4f5ff, 0x98e2ff, 0x67b9ec, 0x35bacd, 0x8af6ff,
  ]
  const curves = layers.map((_, j) => new T.CatmullRomCurve3(rings.map((row) => new T.Vector3(...row[j]))))
  const columns = (rings.length - 1) * 5
  const sections = Array.from({ length: columns + 1 }, (_, i) =>
    new T.CatmullRomCurve3(curves.map((curve) => curve.getPoint(i / columns)), true),
  )
  m.panels(columns, layers.length * 3,
    (u, v) => sections[Math.round(u * columns)].getPoint(v).toArray(),
    (_, j) => layers[Math.floor(j / 3)],
  )
  for (let i = 1; i < rings.length - 1; i += 3) {
    for (const side of [1, -1]) {
      // Meander across adjacent sections as each fracture tapers out.
      const length = 0.78 + 0.21 * Math.sin(4 * i + side)
      m.patch(0x3587ab, 1, 12, (u, v) => {
        const offset = 5 * i + 1.4 * v * Math.sin(i) + 0.38 * Math.sin(14 * v + i)
        const j = Math.floor(offset)
        const t = (side === 1 ? 7 - 3 * v * length : 11 + 2 * v * length) / layers.length
        const point = sections[j].getPoint(t).lerp(sections[j + 1].getPoint(t), offset - j)
        return [point.x + (u - 0.5) * (1 - v) * 2.5, point.y, point.z + side * 0.85]
      })
    }
  }
  const wash = []
  const fragments = random(773)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 30; i++) {
      const perch = i < 3
      const chip = i >= 16
      const x = s * (perch ? 140 : chip ? 130 + fragments() * 168 : 124 + rng() * 103),
        z = perch ? (i - 1) * 69 : chip ? (fragments() - 0.5) * 517 : (rng() - 0.5) * 329
      const r = perch ? 52 : chip ? 4 + fragments() * 14 : 8 + 21 * rng()
      const relief = perch ? 1 : (0.28 + 0.05 * r) * (0.46 + 0.62 * fragments())
      const stretch = perch ? 1 : 0.54 + fragments() * 0.46
      // A scalloped, rolled snow edge surrounds a level perch for the birds.
      const rim = [[-6, 1.09], [3, 1.03], [5, 1], [7, 0.98], [snow, 0.89], [snow, 0]]
      m.panels(i < 3 ? 48 : 24, rim.length - 1, (u, v) => {
        const a = TAU * u
        const [y, scale] = rim[Math.round(v * (rim.length - 1))]
        const edge = Math.sin(4 * a + i) + 0.85 * Math.cos(3 * a - i)
        const d = scale * r * (1 + (perch ? 0.052 : 0.112) * edge)
        const tilt = perch ? 0 : 0.13 * d * Math.sin(a + i)
        return [x + d * Math.cos(a), y * relief + tilt, z + stretch * d * Math.sin(a)]
      }, (_, j) => [0x59b6d7, 0x73cee3, 0xb1eafa, 0xe4fbff, 0xf4ffff][j])
      wash.push([x, z, r * 1.62, r * stretch * 1.62])
    }
    // Leave open snow between families on both approaches. Only the
    // waving adults need pivots. The other birds batch with the floe.
    for (const face of [-1, 1]) {
      for (const [offset, distance, companions] of families) {
        const x = s * offset,
          z = face * (distance + 4 * detail())
        const yaw = Math.atan2(-s * (0.15 + 0.6 * detail()), face)
        const adult = model(m.group, x, snow, z)
        adult.group.rotation.y = yaw
        penguin(adult, 0, 0, 0, 4.6, 0, false, true)
        adult.finish(true, enamel).name = 'Penguin'
        colony.push(adult.group)
        m.oval(0x90c8e3, x, snow, z, 1.85, 0.06, 1.36)
        for (const [dx, dz, h] of companions) {
          const px = x + s * (dx + detail()),
            pz = z + face * (dz + 2 * detail())
          penguin(m, px, snow, pz, h, yaw + 1.5 * (detail() - 0.5), h < 3)
          m.oval(0x90c8e3, px, snow, pz, 0.4 * h, 0.05, 0.31 * h)
        }
      }
    }
  }
  ripples(root, wash)
  m.finish(true, enamel)
  return (t) =>
    colony.forEach((bird, i) => {
      const waddle = Math.sin(t * 4 + i * 1.9)
      const hop = Math.max(0, Math.sin(t * 1.6 + i * 2.4)) ** 12
      bird.rotation.z = waddle * (0.055 + 0.12 * hop)
      bird.rotation.x = 0.11 * Math.sin(t * 1.7 + i)
      bird.position.y = snow + hop * (i % 3 === 1 ? 0.84 : 0.42)
    })
}
