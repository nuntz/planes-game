import * as T from 'three'
import { model, cream, ink, gold } from './models.js'
import { ripples } from './ripples.js'
import { TAU, random } from './world.js'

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
    for (let i = 0; i < 5; i++) {
      const x = s * (121 + (i % 3) * 18),
        z = i < 3 ? 72 + 10 * Math.sin(i * 5) : -74
      // One animated adult and a cluster of companions on each patch of
      // snow. Batch the companions with the floe to keep draw calls low.
      const penguin = model(m.group, x, 8.25, z)
      penguin.group.rotation.y = (i < 3 ? 0 : Math.PI) - s * 0.69 + i * 0.21
      penguin.oval(ink, 0, 0.59, 0, 0.3, 0.59, 0.29)
      penguin.oval(cream, 0, 0.5, 0.13, 0.26, 0.44, 0.2)
      penguin.drum(gold, 0, 0.88, 0.36, 0, 0.09, 0.32, 6, 0, Math.PI / 2)
      for (const k of [-1, 1]) {
        penguin.oval(ink, 0.31 * k, 0.55, 0, 0.08, 0.33, 0.1, k * 0.45)
        penguin.oval(cream, 0.13 * k, 0.98, 0.18, 0.067, 0.073, 0.063)
        penguin.oval(ink, 0.13 * k, 0.98, 0.22, 0.04, 0.05, 0.04)
        penguin.oval(gold, 0.14 * k, 0.05, 0.13, 0.14, 0.06, 0.22)
      }
      colony.push(penguin.finish(true))
      for (let j = 1; j <= 16; j++) {
        const angle = j * 2.4 + i
        const px = x + 1.36 * Math.sqrt(j) * Math.sin(angle)
        const pz = z + Math.sqrt(j) * Math.cos(angle)
        const h = j % 4 ? 1.12 : 0.62
        const facing = i < 3 ? 1 : -1
        m.oval(j % 4 ? ink : 0x647487, px, 8.25 + h / 2, pz, h * 0.25, h / 2, h * 0.24)
        m.oval(cream, px, 8.25 + h * 0.42, pz + facing * h * 0.12, h * 0.21, h * 0.36, h * 0.16)
        m.oval(gold, px, 8.25 + h * 0.74, pz + facing * h * 0.24, 0.08, 0.06, h * 0.12)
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
      bird.position.y = 8.25 + hop * (i % 5 === 1 ? 0.24 : 0.1)
    })
}
