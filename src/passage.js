import * as T from 'three'
import { model, cream, ink, gold } from './models.js'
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
    const inner = 95 + 19 * rng(),
      outer = 159 + 29 * rng() + 14 * Math.cos(a * 5),
      depth = 34 + 23 * rng()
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
        m.drum(0xc1fdff, x, y + 3 - h / 2, z, width, 0.1, h + 3, 6)
        m.drum(0x70d5e7, x + 4, y - h * 0.2, z - s * 4, width * 0.72, 0.1, h * 0.62, 5)
      }
    }
    if (i > 0 && i < 22 && i % 4 === 2) {
      const [x, y, z] = arch(outer + 1, 0)
      m.put(
        new T.DodecahedronGeometry(1).scale(12, 9 + detail() * 12, 27),
        0xebfcff,
        x,
        y,
        z,
        0.38 * Math.cos(i),
      )
    }
  }
  const layers = [
    0x3577b3, 0x479aca, 0x72e3ef, 0x2fb6cf, 0x92f5fb, 0x78c6ec, 0xaee9ff, 0xe9fcff, 0xffffff, 0xe7ffff,
    0xd4f5ff, 0x98e2ff, 0x67b9ec, 0x35bacd, 0x8af6ff,
  ]
  for (let i = 0; i < 22; i++) {
    layers.forEach((color, j) => {
      const tint = new T.Color(color).multiplyScalar(0.86 + 0.22 * detail())
      m.patch(tint, 1, 1, (u, v) => rings[i + u][(j + v) % layers.length])
    })
    if (i % 3 === 1) {
      // Tapered fissures run down from the snow shelf on both faces.
      for (const side of [1, -1]) {
        const lip = rings[i][side === 1 ? 7 : 11],
          mid = rings[i][side === 1 ? 6 : 12],
          end = rings[i][side === 1 ? 4 : 13]
        m.patch(0x3587ab, 1, 2, (u, v) => {
          const [x, y, z] = v === 0 ? lip : v === 1 ? end : mid
          return [x + (u - 0.5) * (1 - v) * 6, y, z + side * 1.2]
        })
      }
    }
  }
  const wash = []
  for (const s of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      const x = s * (i < 3 ? 140 : 124 + rng() * 103),
        z = i < 3 ? (i - 1) * 69 : (rng() - 0.5) * 329
      const r = i < 3 ? 52 : 8 + 21 * rng()
      m.drum(0x73cee3, x, 0, z, r, r * 1.14, 12, 7)
      m.drum(0xf4ffff, x, 7, z, r * 0.91, r, 2.5, 7)
      wash.push([x, z, r * 1.62])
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
        adult.finish(true).name = 'Penguin'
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
  m.finish(true)
  return (t) =>
    colony.forEach((bird, i) => {
      const waddle = Math.sin(t * 4 + i * 1.9)
      const hop = Math.max(0, Math.sin(t * 1.6 + i * 2.4)) ** 12
      bird.rotation.z = waddle * (0.055 + 0.12 * hop)
      bird.rotation.x = 0.11 * Math.sin(t * 1.7 + i)
      bird.position.y = snow + hop * (i % 3 === 1 ? 0.84 : 0.42)
    })
}
