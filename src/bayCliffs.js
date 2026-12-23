import * as T from 'three'
import { clamp, height, mix, random, TAU } from './world.js'
import { veil } from './watersheds.js'
import { chalk, chalkTop, stoneZone } from './biomes.js'

// Centre, base radius and height of each major sea stack.
export const stacks = [
  [138, -98, 26, 81], [95, -145, 15, 30], [198, -71, 13, 24], [167, -113, 27, 100],
  [208, -121, 21, 86], [150, -211, 26, 62], [198, -228, 20, 96],
  [414, -116, 24, 138], [440, -92, 26, 115], [468, -84, 24, 130], [405, -84, 14, 44],
  [404, -272, 29, 102], [405, -334, 33, 118], [383, -390, 21, 53], [359, -422, 10, 19],
  [126, -149, 25, 78], [129, -182, 19, 47],
]

// The submerged platform runs out past the detached stacks. Leave a
// deeper tidal channel between the feet of the arch.
export function shoal(x, z, h) {
  if (x > 615 || z < -650) return h
  const reef = Math.min(Math.hypot(x - 175, (z + 154) * 0.66), Math.hypot(x - 431, (z + 254) * 0.47))
  return Math.max(h, Math.min(-0.3, 53 - reef + 7 * Math.sin(z / 14 + x / 9), -110 - 1.6 * z))
}

export function* bayCliffs(tri, trees, grass, solid) {
  const rng = random(618), grove = random(563)
  const shade = new T.Color(0xb59f8d)
  const moss = new T.Color(0x779957)
  function quad(a, b, c, d, color, zone) {
    tri(a, b, c, color, zone)
    tri(c, b, d, color, zone)
  }

  // Sections across the headland, from the seaward toe back into
  // the island. Let the turf roll over both edges of the cliff.
  const rows = []
  for (let x = 115; x <= 600; x += 5) {
    const centre = -178 + 13 * Math.sin(x / 58) + 5 * Math.cos(x / 22)
    const width = 39 + 9 * Math.sin(x / 25) + 48 * clamp((x - 330) / 160)
    const rim = 18 + 9 * Math.sin(x / 16) + 24 * clamp((x - 350) / 100)
    const inland = clamp((x - 430) / 140)
    const opening = 1 - ((x - 311) / 91) ** 2
    const floor = opening > 0 ? 113 * opening ** 0.51 + 3 * Math.sin(x / 9) : -18
    const ridge = 151 + 7 * Math.cos(x / 26) + 42 * clamp((x - 305) / 135)
      - 190 * clamp((187 - x) / 72) ** 2
    const turf = []
    for (let j = -7; j <= 7; j++) {
      const u = j / 7
      const z = centre + u * (width + 4 * Math.cos(x / 8 + u * 2))
      const y = ridge + 5 * Math.sin(x / 18 + z / 24) + 3 * Math.sin(z / 13) - rim * u ** 4
      turf.push([x, inland ? mix(y, height(x, z) - 14, inland) : y, z])
    }
    const side = (s) => {
      const [, y, z] = turf[7 + s * 7]
      const flute = 5 * Math.sin(x / 4.4 + s) + 4 * rng()
      const edge = (t, r) => [x, mix(floor, y, t), z + s * r]
      return [
        edge(0, -9), edge(0.09, 4 + flute), edge(0.33, 7 + flute),
        edge(0.58, 4 + flute), edge(0.64, 5 + flute + 2 * Math.sin(x / 10)),
        edge(0.86 + 0.08 * rng(), 5 + flute * 0.6),
        turf[7 + s * 7],
      ]
    }
    const left = side(-1), right = side(1)
    const roof = []
    for (let j = 0; j <= 8; j++) {
      const u = j / 8
      const z = mix(left[0][2], right[0][2], u)
      roof.push([x, floor - Math.sin(u * Math.PI) * (6 + 3 * Math.sin(x / 7 + z / 9)), z])
    }
    // Wind the sides outwards and the ceiling downwards. Surface
    // normals also control where moss can grow on the chalk.
    rows.push({ turf, left, right: right.reverse(), roof: roof.reverse() })
  }
  // Average across the meadow only, keeping the broken rim sharp.
  const offset = (a, b) => new T.Vector3().fromArray(a).sub(new T.Vector3().fromArray(b))
  for (const [i, row] of rows.entries()) {
    if (i % 10 === 0) yield
    for (const [j, p] of row.turf.entries()) {
      const across = offset(row.turf[j + 1] ?? p, row.turf[j - 1] ?? p)
      const along = offset(rows[i + 1]?.turf[j] ?? p, rows[i - 1]?.turf[j] ?? p)
      p.normal = across.cross(along).normalize()
      const [x, y, z] = p
      if (trees && x < 510 && p.normal.y > 0.76 && j && j < 14 &&
        grove() < 0.063 + 0.08 * Math.sin(x / 16 + z / 23) + 0.04 * Math.cos(z / 12)) {
        trees.plant(x, y, z, 7 + grove() * 17, 0, grove(), grove() < 0.45 ? 'canopy' : 'pine')
      }
    }
    if (!i) continue
    const prev = rows[i - 1]
    for (const key of ['turf', 'left', 'right', 'roof']) {
      const a = prev[key], b = row[key]
      for (let j = 1; j < a.length; j++) {
        const undercut = key === 'roof' || (key === 'right' && j === 6) || (key === 'left' && j === 1)
        if (key === 'turf') quad(a[j - 1], a[j], b[j - 1], b[j], grass, chalkTop)
        else quad(a[j - 1], a[j], b[j - 1], b[j], undercut ? shade : chalk, 9)
      }
    }
  }

  // Fractured buttresses descend into smaller wave-cut stacks.
  function stack(x, z, r, h, base = -12, color = chalk) {
    const tilt = (rng() - 0.5) * 0.6
    const n = r > 11 ? 8 : 5
    const rim = Array.from({ length: n }, (_, j) => {
      const a = (j + rng() * 0.46) * TAU / n, w = r * (0.74 + 0.43 * rng())
      return [w * Math.sin(a), w * Math.cos(a), w * rng() * 0.27]
    })
    let prev
    const zone = color === chalk ? 9 : stoneZone
    for (const [t, size] of [[0, 1.35], [0.46, 1.07], [0.9, 0.86], [1, 0.62]]) {
      const y = mix(base, h, t)
      const row = rim.map(([u, v, chip]) => [x + size * u + (y - base) * 0.045, y + tilt * u + chip, z + v * size])
      if (prev) for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        quad(prev[i], prev[j], row[i], row[j], color, zone)
      }
      prev = row
    }
    const green = h - base > 48 && rng() > 0.41
    const cap = green ? moss : color
    for (let i = 2; i < n; i++) tri(prev[0], prev[i - 1], prev[i], cap, green ? stoneZone : zone)
    if (trees && green && r > 13 && grove() < 0.52)
      trees.plant(x + (h - base) * 0.045, h, z, 10 + grove() * 9, 0, grove(), 'pine')
  }
  for (const [x, z, radius, h] of stacks) {
    yield
    stack(x, z, radius, h)
    for (let i = 0; i < 9; i++) {
      const a = TAU * rng(), d = radius * (0.7 + rng() * 1.33)
      stack(x + d * Math.sin(a), z + d * Math.cos(a), radius * (0.18 + 0.42 * rng()), radius * rng() ** 2 + 2)
    }
  }
  solid('Chalk arch')
  const slate = [0x596872, 0x687780, 0x78888a, 0x58696a].map((c) => new T.Color(c))
  for (const { lip, pool, spur } of veil.drops) {
    const rock = () => slate[Math.floor(4 * rng())]
    // Broad fractured shelves fan out from each lip. The same beds
    // crop out in smaller fragments along the bends.
    for (let i = 0; i < 190; i++) {
      if (i % 20 === 0) yield
      const side = i % 2 ? 1 : -1
      const large = i < 95
      const r = large ? 8 + rng() * 12 : 3 + rng() * 9
      const bank = large ? 84 * rng() ** 1.5 : rng() * 18
      const d = large ? lip.d + rng() * 84 - 18 + 14 * Math.sin(bank / 22) : lip.d + rng() * 330 - 88
      const s = veil.sections[Math.round(d / 2)]
      const z = s.z + side * (s.width + bank + 0.55 * r)
      const y = height(s.x, z)
      const top = y + r * (0.21 + rng() * (large ? 1.15 - bank / 98 : 0.47))
      stack(s.x, z, r, top, large ? Math.min(pool.y - 16, y - r * 3) : y - r * 3, rock())
    }
    stack(lip.x - 5, lip.z + lip.width * spur, 6, lip.y + 3, pool.y - 9, rock())
  }
  solid(veil.name)
}
