import { waterfall } from './falls.js'
import { ice } from './passage.js'
import { rocket } from './launchpad.js'
import * as T from 'three'
import { landmarkModel as model, enamel, cream, ink, gold, coral, blue, light } from './models.js'
import { TAU } from './world.js'
import { turtle } from './turtle.js'
import { pier } from './pier.js'
import { ship } from './marine.js'
import { site, tramway } from './terrainSites.js'
import { windowColor } from './lighting.js'

function temple(root) {
  const { m: rock, terrace, road } = site(root, 'temple')
  const jade = 0x097976,
    stone = 0xd48b47,
    shade = 0x824631,
    limestone = 0xffdc93
  terrace(0, 11, 0, 105, 0xc78b58)
  terrace(209, -36, 5, 38, 0xb79769)
  road(
    [
      [62, 11.5, 6],
      [111, 11.5, 7],
      [151, -4, 8],
      [186, -26, 6],
      [209, -35, 5],
    ],
    6,
    0xb2835c,
  )
  // A broken colonnade at the foot of the processional road.
  for (const z of [-12, 19]) {
    for (const x of [193, 214, 231]) {
      const h = x === 214 && z > 0 ? 9 : 25
      rock.drum(0xd8a465, x, h / 2 - 36, z, 3, 4, h, 7)
      rock.box(shade, x, h - 35, z, 9, 3, 9)
      rock.drum(jade, x, h - 39, z, 3.7, 3.7, 2, 7)
    }
    if (z < 0) rock.box(stone, 212, -7, z, 47, 4, 9)
  }
  for (const s of [-1, 1]) {
    rock.box(limestone, s * 10, 11.35, 0, 1.5, 0.6, 198)
    rock.box(limestone, 0, 11.35, s * 10, 198, 0.6, 1.5)
    for (const k of [-1, 1]) {
      // Paired stone guardians and a gold-edged path at each stair.
      for (const [x, z] of [
        [s * 19, k * 80],
        [s * 80, k * 19],
      ]) {
        rock.rounded(shade, x, 14, z, 12, 6, 12, 1)
        rock.drum(stone, x, 21, z, 4.5, 5.5, 10)
        rock.turn(jade, x, 25, z, [[-2, 4], [0, 6], [2, 6.3], [4, 5.8], [5, 4]])
        rock.drum(gold, x, 30, z, 6.5, 6.5, 1.6)
        rock.turn(0xee9234, x, 30, z, [[0, 5], [2, 5.4], [4, 4.4], [6, 2], [9, 0]])
      }
    }
    for (const k of [-1, 1]) {
      const x = s * 59,
        z = k * 59
      rock.rounded(shade, x, 13, z, 13, 4, 13, 1)
      rock.drum(stone, x, 21, z, 4.5, 6.2, 14)
      rock.drum(jade, x, 27, z, 6.4, 5.5, 4)
      rock.turn(gold, x, 29, z, [[0, 6.5], [1, 6.7], [3, 5.8], [6, 2.5], [10, 0]])
      for (let i = 0; i < 6; i++) {
        const a = i * 1.9
        rock.oval([0x547b32, 0x2c6649, 0x77a044][i % 3], x + 11 * Math.cos(a), 12, z + 10 * Math.sin(a),
          6, 5 + (i % 3), 6)
      }
    }
  }
  rock.finish(true)
  const m = model(root, 0, 11)
  m.group.scale.setScalar(0.72)
  // Stepped masonry faces with recessed turquoise friezes and projecting cornices.
  for (let k = 0; k < 8; k++) {
    const r = 92 - 8.5 * k,
      y = 12 * k
    m.rounded(k % 2 ? stone : 0xc37c45, 0, y + 5, 0, r * 2 - 3, 10, r * 2 - 3, 2)
    m.rounded(shade, 0, y + 9, 0, r * 2, 2, r * 2, 0.85)
    m.rounded(limestone, 0, y + 11.3, 0, r * 2 + 2, 2.6, r * 2 + 2, 1.2)
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2
      const block = (color, u, v, b, w, h, d, tilt = 0) =>
        m.box(
          color,
          u * Math.cos(a) + v * Math.sin(a),
          y + b,
          -u * Math.sin(a) + v * Math.cos(a),
          w,
          h,
          d,
          tilt,
          a,
        )
      for (const sign of [-1, 1]) {
        const width = r - 20
        block(jade, sign * (16 + width / 2), r - 1, 5, width, 4.7, 2.4)
        for (let j = 22; j < r - 6; j += 14) block(gold, sign * j, r + 0.4, 5, 3.6, 3.6, 1, Math.PI / 4)
        block(limestone, sign * (r - 4), r - 1, 5, 6, 9, 3)
      }
      // Four flights of stairs meet the shrine's four open doorways.
      // Each terrace rises 8.64 m. Use a continuous stepped surface so
      // the forty risers can share vertices along the whole flight.
      m.patch(limestone, 1, 80, (u, v) => {
        const j = Math.round(v * 80)
        const x = (u - 0.5) * 24,
          z = r + 10.5 - (Math.floor(j / 2) * 8.5) / 40
        return [
          x * Math.cos(a) + z * Math.sin(a),
          y + Math.ceil(j / 2) * 0.3,
          -x * Math.sin(a) + z * Math.cos(a),
        ]
      })
    }
  }
  for (const side of [-1, 1]) {
    for (const k of [-1, 1]) {
      for (const [x, z, tx, tz] of [
        [14 * side, 103 * k, 14 * side, 35 * k],
        [103 * k, 14 * side, 35 * k, 14 * side],
      ]) {
        m.beam(shade, [x, 0, z], [tx, 97, tz], 3.2)
        m.beam(gold, [x, 4, z], [tx, 101, tz], 1.5)
      }
      const x = side * 23,
        z = k * 23
      m.drum(shade, x, 109, z, 7.4, 8.3, 27)
      m.drum(jade, x, 109, z, 8, 8.4, 16)
      for (const y of [100, 118]) m.drum(gold, x, y, z, 9.5, 9.5, 3)
    }
  }
  m.rounded(shade, 0, 124, 0, 70, 6, 70, 1.8)
  m.rounded(jade, 0, 128, 0, 74, 4, 74, 1.8)
  m.rounded(gold, 0, 132, 0, 78, 4, 78, 1.8)
  for (let i = 0; i < 3; i++)
    m.drum(i === 1 ? stone : limestone, 0, 136 + i * 4, 0, 29 - i * 5, 31 - i * 5, 4)
  // The sun turns slowly about its pedestal while the crystal spins.
  const dial = model(m.group, 0, 168)
  dial.ring(gold, 0, 0, 0, 24, 3.2)
  dial.ring(shade, 0, 0, 0, 20, 1.2)
  for (let i = 0; i < 16; i++) {
    const a = (TAU * i) / 16
    const length = i % 2 ? 12 : 19
    dial.turn(i % 2 ? 0xf18c22 : gold, -24 * Math.sin(a), 24 * Math.cos(a), 0,
      [[0, 3], [3, 4.7], [6, 4.2], [length * 0.75, 1.8], [length, 0]], 16, a)
    for (const side of [-1, 1])
      dial.oval(cream, -24 * Math.sin(a), 24 * Math.cos(a), 3 * side, 1.2, 1.2, 0.7)
  }
  dial.finish(true, enamel)
  const gem = model(dial.group)
  gem.turn(0x08cda5, 0, 0, 0, [
    [-16, 0], [-15, 3], [-10, 8], [-5, 12], [0, 13], [5, 12], [10, 8], [15, 3], [16, 0],
  ], 40)
  gem.ring('*abfff3', 0, 0, 0, 13, 1.1, Math.PI / 2)
  gem.ring(gold, 0, 0, 0, 13, 0.75, Math.PI / 2 - 0.55)
  gem.finish(false, enamel)
  m.finish(true)
  return (t) => {
    gem.group.rotation.y = t * 0.9
    gem.group.position.y = Math.sin(t * 2) * 2
    dial.group.rotation.y = 0.45 * Math.sin(t * 0.38)
  }
}

function mill(root) {
  const slope = site(root, 'mill')
  const { m: hill, terrace, road } = slope
  terrace(16, 14, -7, 31, 0x91c466)
  waterfall(root, slope)
  road(
    [
      [16, 15, 2],
      [22, 15, 27],
      [70, 15, 25],
      [121, -3, 39],
      [193, -6, 76],
    ],
    5,
    0xd09658,
  )
  terrace(193, -7, 76, 29, 0x86b85c)
  for (const x of [179, 199]) {
    hill.box(cream, x, -2, 78, 14, 10, 12)
    for (const s of [-1, 1]) hill.box(coral, x, 5, 78 + s * 3.4, 17, 1, 9, 0, 0, s * 0.6)
    hill.box(0x68412e, x, -5.86, 84, 1.35, 2.28, 0.32)
    hill.box(0x793f30, x + 4, 6, 76, 2, 8, 2)
    for (const s of [-1, 1]) {
      for (const y of [-5.2, -1.94, 1.15]) hill.box(windowColor, x + s * 4.4, y, 84, 1.56, 1.68, 0.42)
      hill.patch(cream, 1, 1, (u, v) => [x + s * 7, 3 + 4 * v, 78 + 12 * (u - 0.5) * (1 - v)])
    }
  }
  const m = model(root, 16, 14, -7),
    blades = model(m.group, 0, 60, 30)
  m.group.scale.setScalar(0.43)
  m.turn(cream, 0, 0, 0, [[0, 22], [8, 21.2], [24, 19.6], [44, 17.5], [60, 15.8], [68, 15]], 48)
  m.turn(0x66352e, 0, 0, 0, [[64, 15], [66, 19], [67, 23], [69, 24], [70, 23]], 48)
  // Curved tile skirts overlap at the drip edges.
  for (let j = 0; j < 3; j++) {
    const r = 25 - 7 * j
    m.turn(j === 1 ? 0xdc5031 : 0xb83628, 0, 69 + 7 * j, 0,
      [[-1, r - 4], [0, r], [1, r], [2, r - 2], [4, r - 5], [8, r - 9], [9, j === 2 ? 0 : r - 10]], 48)
  }
  m.drum(gold, 0, 91, 0, 0.6, 1.25, 7, 8)
  m.oval(gold, 0, 95, 0, 2, 2, 2)
  for (const y of [5, 24, 53, 64]) {
    const r = 22 - y * 0.103
    m.drum(0x91432c, 0, y, 0, r + 0.7, r + 1, 1.75, 16)
  }
  m.drum(0x70382b, 0, 28, 0, 24, 24, 2, 16)
  m.drum(0x894028, 0, 3, 0, 23, 23, 5, 16)
  for (let i = 0; i < 16; i++) {
    const a = (TAU * i) / 16
    m.drum(0x753433, 23 * Math.sin(a), 31, 23 * Math.cos(a), 0.48, 0.48, 6, 6)
    const radial = (r, h) => [r * Math.sin(a), h, r * Math.cos(a)]
    m.beam(0x723c26, radial(19.5, 20), radial(23, 27.5), 0.76)
    if (i % 2 === 1) {
      m.box(0x723c26, ...radial(17.5, 44), 6.5, 12, 2.4, 0, a)
      m.box(windowColor, ...radial(18.35, 44), 4.7, 9.5, 1.3, 0, a)
      m.box(cream, ...radial(19, 44), 0.78, 10, 0.5, 0, a)
      m.box(cream, ...radial(19, 45), 5, 0.78, 0.5, 0, a)
      m.box(0x1b725e, ...radial(18.35, 38.5), 8, 1.5, 3.4, 0, a)
    }
  }
  m.ring(cream, 0, 34, 0, 23, 0.6, Math.PI / 2)
  m.box(0x763f2e, 0, 4.8, 22.6, 6.1, 6, 2.3)
  m.oval(0x763f2e, 0, 7.8, 22.5, 3, 2.1, 1.2)
  m.beam(ink, [0, 60, 0], [0, 60, 31], 3)
  for (const s of [-1, 1]) {
    m.box(0x673023, s * 2.88, 5, 23, 0.5, 6.6, 1.6)
    m.oval(gold, s * 0.55, 4.75, 23.8, 0.28, 0.28, 0.28)
  }
  m.ring(cream, 0, 31.5, 0, 23, 0.44, Math.PI / 2)
  for (let i = 0; i < 4; i++) {
    const a = (TAU * i) / 4,
      c = Math.cos(a),
      s = Math.sin(a)
    const sail = (r, b, z) => [r * c - b * s, r * s + b * c, z]
    blades.box(0x733921, ...sail(27, 0, 0), 56, 2.3, 2.3, a)
    // Slightly bellied canvas bends between the two edges of each sail.
    for (let j = 0; j < 8; j++) {
      const color = j === 6 ? coral : j === 7 ? 0x1f9386 : cream
      blades.patch(color, 4, 10, (u, v) =>
        sail(14 + 5 * (j + u), 1 + 11 * v, (1.7 + 0.56 * Math.sin(Math.PI * u)) * Math.sin(Math.PI * v) - v),
      )
    }
    for (const u of [0, 6, 12])
      blades.box(0x713c27, ...sail(34, u, u === 6 ? 1.25 : -u / 12), 41, 0.77, 0.8, a)
    for (let j = 0; j <= 8; j++) blades.box(0x995632, ...sail(14 + 5 * j, 6, 1.6), 0.85, 13, 0.74, a)
  }
  blades.drum(0x763828, 0, 0, 1, 6, 7, 6, 16, 0, Math.PI / 2)
  blades.ring(gold, 0, 0, 4, 5.6, 0.85)
  blades.oval(coral, 0, 0, 4, 4.7, 4.7, 3)
  blades.oval(gold, 0, 0, 7, 1.6, 1.6, 1.2)
  // A timber footbridge spans the stream just above the first drop.
  road(
    [
      [18, 15, 24],
      [-13, 16, 31],
      [-23, 17, 31],
      [-55, 17, 31],
      [-71, 15, 26],
    ],
    4,
    0xad6743,
  )
  for (const z of [29, 33]) {
    hill.beam(0x77402a, [-56, 18.7, z], [-22, 18.7, z], 0.27)
    for (let x = -55; x <= -22; x += 5.5) hill.drum(0x77402a, x, 17.6, z, 0.3, 0.32, 2.6, 6)
  }
  for (const [x, z] of [
    [39, -19],
    [26, -28],
    [3, -24],
  ]) {
    hill.drum(0x764026, x, 20, z, 1.5, 2, 12, 6)
    for (let j = 0; j < 3; j++) {
      const r = 10 - 1.6 * j
      hill.turn(j ? 0x1f925a : 0x13605a, x, 20 + 7 * j, z,
        [[-1, 0], [0, r * 0.9], [2, r], [6, r * 0.74], [15, r * 0.35], [19, 0]], 18)
    }
  }
  hill.finish(true)
  m.finish(true)
  blades.finish(true, enamel)
  return (t, sky) => {
    blades.group.rotation.z = -t * 0.12 - (sky?.windTravel ?? 0) * 0.068 + 0.02 * Math.sin(t * 1.4)
  }
}

function castle(root) {
  const move = tramway(root)
  const m = model(root, 0, 10),
    flags = []
  m.group.scale.setScalar(0.75)
  const slate = 0x233d83,
    brick = 0xbb795f
  m.rounded(0xdba98d, 0, 19, 0, 101, 38, 79, 2)
  m.box(cream, 0, 37, 0, 104, 5, 82)
  m.box(brick, 0, 4, 0, 103, 8, 81)
  // Gatehouse with a recessed portcullis, radial voussoirs and a timber bridge.
  m.box(ink, 0, 10, 42, 19, 20, 4)
  m.oval(ink, 0, 20, 42, 9.5, 9.5, 2)
  for (let i = -4; i <= 4; i++) {
    const h = 20 + Math.sqrt(90 - 4 * i * i)
    m.box(0x965133, i * 2, h / 2, 44, 1.65, h, 1)
  }
  for (let i = 0; i <= 10; i++) {
    const a = (Math.PI * i) / 10
    m.box(i === 5 ? gold : cream, 11 * Math.cos(a), 20 + 11 * Math.sin(a), 43, 4.4, 3.1, 5, a)
  }
  for (const y of [5, 17]) m.box(ink, 0, y, 44.6, 18, 1.1, 0.7)
  for (let j = 0; j < 12; j++) m.box(j % 2 ? 0xae6447 : 0x994d37, 0, 0.6, 46 + j * 3, 21, 1.5, 3)
  for (let i = -6; i <= 6; i++) {
    for (const s of [-1, 1]) {
      m.box(cream, i * 8, 42, 39 * s, 5, 7, 5)
      m.rounded(0xf4fbff, i * 8, 46, 39 * s, 6, 1.7, 6, 0.83)
    }
  }
  for (const s of [-1, 1]) {
    m.box(cream, 11 * s, 10, 43, 4, 20, 5)
    m.beam(ink, [s * 11, 18, 45], [s * 11, 2, 80], 0.65)
    m.box(0xb6223b, 21 * s, 23, 41, 9, 22, 1.5)
    m.box(gold, 21 * s, 22, 42, 5, 5, 1, Math.PI / 4)
    m.box(cream, s * 50, 38, 0, 5, 5, 77)
    for (let i = -4; i <= 4; i++) m.box(cream, s * 50, 42, i * 8, 5, 7, 5)
    // Snow collects on the stepped wall caps and steep flanks of the great hall.

    m.box(0xffe0bf, 26 * s, 49, -10, 26, 24, 43)
    for (const sign of [-1, 1]) m.box(slate, s * 26 + sign * 8, 68, -10, 23, 2.5, 48, -sign * 0.73)
    for (const face of [-1, 1]) {
      const z = -10 + face * 21.5
      m.patch(cream, 1, 1, (u, v) => [26 * s + (u - 0.5) * 29 * (1 - v), 60 + 15 * v, z])
      m.box(brick, 26 * s, 55, z, 12, 19, 1)
      m.box(windowColor, 26 * s, 55, z + face, 9, 16, 1)
      m.box(cream, 26 * s, 55, z + face * 1.6, 1.3, 17, 1)
      m.box(cream, 26 * s, 57, z + face * 1.6, 10, 1.3, 1)
      m.box(gold, 26 * s, 67, z + face, 4, 4, 1, Math.PI / 4)
    }
    for (const z of [-24, -10, 4]) m.box(windowColor, 39 * s, 51, z, 1, 12, 5)
    for (let j = 0; j < 3; j++) {
      const x = s * (23 + 13 * j),
        z = 68 - 7 * j,
        h = 17 + 4 * (j % 2)
      m.drum(0x65392b, x, 4, z, 1.6, 2, 10)
      for (let k = 0; k < 3; k++) {
        const radius = 8 - k
        const y = h * (0.11 + k * 0.25)
        m.turn(0x155b64, x, y, z, [[0, 0], [0.6, radius], [2, radius], [h * 0.64, 0]], 18)
        m.turn(0xe6faff, x, y, z, [
          [1.6, radius * 0.89], [2, radius + 0.2], [3, radius], [h * 0.46, radius * 0.46], [h * 0.72, 0],
        ], 18)
      }
    }
  }
  for (const [x, z, h, r] of [
    [-47, -37, 79, 15],
    [47, -37, 83, 15],
    [-47, 37, 58, 14],
    [47, 37, 58, 14],
    [0, -12, 115, 26],
  ]) {
    m.drum(0xffe0bf, x, h / 2, z, r, r + 2, h, 14)
    m.drum(brick, x, 5, z, r + 2, r + 5, 10, 14)
    for (const y of [10, h - 26, h - 7]) m.drum(brick, x, y, z, r + 2, r + 2.5, 2.2, 14)
    m.turn(cream, x, h, z, [[-7, r], [-5, r + 1.5], [-3, r + 3.8], [0, r + 4.5], [2, r + 4.5]], 40)
    m.turn(slate, x, h, z, [[1, r], [1.5, r + 6], [2.5, r + 7.5], [5, r + 7.5]], 48)
    // Bell-shaped slate roofs with a rolled gold eave and overlapping courses.
    const radius = (v) => 1.4 + (r + 5.6) * (1 - v) ** 1.55
    for (let j = 0; j < 4; j++) {
      const base = radius(j / 4)
      m.turn(j % 2 ? 0x2952bc : blue, x, h + 5 + j * 9, z, [
        [-0.4, base - 1], [0, base + 0.65], [0.85, base + 0.68],
        [3, radius((j + 1 / 3) / 4)], [6, radius((j + 2 / 3) / 4)], [9.5, radius((j + 1) / 4)],
      ], 48)
    }
    m.drum(gold, x, h + 5, z, r + 7.9, r + 7.9, 1.4)
    m.turn(gold, x, h + 41, z, [[-1, 2.4], [0, 2.6], [1.5, 2], [4, 0.8]], 18)
    for (let i = 0; i < 7; i++) {
      const a = (TAU * i) / 7
      const front = (d, y) => [x + d * Math.sin(a), y, z + d * Math.cos(a)]
      m.box(cream, ...front(r + 1, h - 7), 4, 8, 4, 0, a)
      for (const y of [h - 17, h - 35]) {
        if (!x && !i) continue
        for (const [paint, width, offset] of [[brick, 3.2, 0.4], [windowColor, 2.2, 1.15]]) {
          m.put(new T.CylinderGeometry(width, width, 1.8, 20), paint,
            ...front(r + offset, y + 3), 0, a, Math.PI / 2)
          m.box(paint, ...front(r + offset, y - 1), width * 2, 8, 1.8, 0, a)
        }
        m.box(cream, ...front(r + 1, y - 5), 7, 1.5, 3, 0, a)
        m.box(cream, ...front(r + 2.15, y + 2.8), 4.6, 0.5, 0.6, 0, a)
      }
    }
    m.drum(gold, x, h + 44, z, 0.65, 1.1, 17, 7)
    m.oval(gold, x, h + 53, z, 1.9, 1.9, 1.9)
    const flag = model(m.group, x, h + 51, z)
    for (let i = 0; i < 3; i++)
      flag.patch(i === 1 ? gold : coral, 9, 2, (u, v) => {
        const f = (i + v) / 3
        return [u * (21 - 6 * (1 - Math.abs(2 * f - 1))), -10 * f - 2 * u, 0]
      })
    flags.push(flag.finish())
  }
  // The clock on the keep follows the same accelerated day as the HUD.
  m.drum(slate, 0, 88, 16, 13, 13, 5, 24, 0, Math.PI / 2)
  m.ring(gold, 0, 88, 19, 12, 1.5)
  for (let j = 0; j < 12; j++) {
    const a = (TAU * j) / 12
    m.box(cream, 9.8 * Math.sin(a), 88 + 9.8 * Math.cos(a), 19, 1.2, 2.1, 1, -a)
  }
  m.ring(cream, 0, 88, 18.7, 10.9, 0.35)
  m.oval(gold, 0, 88, 21.5, 1.45, 1.45, 0.72)
  const hands = [6, 9].map((length, i) => {
    const hand = model(m.group, 0, 88, 20 + i)
    hand.box(light, 0, length / 2, 0, 1.25, length, 1)
    hand.finish().name = i ? 'Minute hand' : 'Hour hand'
    return hand.group
  })
  m.finish(true)
  return (t, sky) => {
    move(t)
    const hour = sky?.hour ?? 10.14
    hands[0].rotation.z = (-TAU * hour) / 12
    hands[1].rotation.z = -TAU * hour
    for (const flag of flags) {
      const p = flag.children[0].geometry.attributes.position
      const phase = t * 3 + (sky?.windTravel ?? 0) * 0.15 + flag.position.y
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i)
        p.setZ(i, 0.17 * x * Math.sin(0.39 * x - phase))
      }
      p.needsUpdate = true
      flag.children[0].geometry.computeVertexNormals()
    }
  }
}

function stars(root) {
  const { m: hill, terrace, road, lodge } = site(root, 'stars')
  terrace(0, 13, 0, 83, 0xb5a3cb)
  terrace(210, -29, 20, 47, 0x9f8bb1)
  lodge(224, -29, 12, blue)
  road(
    [
      [38, 13.4, 4],
      [97, 13.6, 6],
      [154, -10, 18],
      [183, -25, 26],
      [211, -28, 28],
    ],
    6,
    0x534963,
  )
  for (const x of [192, 225]) {
    hill.drum(ink, x, -19, 44, 1, 4, 20)
    hill.patch(cream, 40, 10, (u, v) => [
      x + 14 * v * Math.sin(TAU * u),
      -9 + 7 * v * v + 4 * v * Math.sin(TAU * u),
      44 + 14 * v * Math.cos(TAU * u),
    ])
    hill.beam(ink, [x, -9, 44], [x - 4, 6, 44], 0.65)
    hill.oval(gold, x - 4, 6, 44, 2, 2, 2)
  }
  hill.finish(true)
  const m = model(root, 0, 13)
  m.group.scale.setScalar(0.52)
  const dome = model(m.group, 0, 45)
  const brass = 0xea9c32,
    navy = 0x28335e,
    violet = 0x7546b3
  // Compass rose inlaid in the walk around the observatory.
  m.drum(navy, 0, 0.4, 0, 77, 77, 0.8, 48)
  for (const r of [64, 75]) m.ring(brass, 0, 0.85, 0, r, 0.65, Math.PI / 2)
  for (let i = 0; i < 32; i++) {
    const a = (i * TAU) / 32
    m.box(
      i % 4 ? cream : gold,
      70 * Math.sin(a),
      1,
      70 * Math.cos(a),
      i % 4 ? 1 : 4,
      0.4,
      i % 4 ? 4 : 9,
      0,
      a,
    )
  }
  m.drum(cream, 0, 22, 0, 54, 60, 44, 32)
  for (let i = 0; i < 24; i++) {
    const a = (i * TAU) / 24
    const block = (c, r, y, w, h, d) => m.box(c, r * Math.sin(a), y, r * Math.cos(a), w, h, d, 0, a)
    block(navy, 57, 22, 11, 21, 7)
    block(windowColor, 60.6, 22, 8.7, 17, 0.4)
    block(brass, 61, 22, 0.78, 18, 0.55)
    for (const y of [18, 23, 28]) block(brass, 61, y, 9, 0.69, 0.55)
    block(violet, 58, 35, 10, 3, 5)
    if (i % 3 === 0) {
      block(cream, 62, 23, 13, 28, 6)
      block(blue, 65.1, 24, 9, 22, 0.8)
      m.box(gold, 66 * Math.sin(a), 26, 66 * Math.cos(a), 5, 5, 1, Math.PI / 4, a)
    }
    m.drum(navy, 62 * Math.sin(a), 42, 62 * Math.cos(a), 0.55, 0.65, 7, 6)
  }
  for (const y of [6, 38, 45]) m.drum(navy, 0, y, 0, 63, 63, 3, 36)
  for (const y of [9, 40, 43]) m.ring(brass, 0, y, 0, 62, 0.7, Math.PI / 2)
  for (const s of [-1, 1]) {
    m.box(ink, 0, 15, 66 * s, 14, 19, 2)
    m.box(windowColor, 0, 15, 67.1 * s, 11, 16, 0.6)
    m.box(gold, 0, 15, 67.6 * s, 1, 16, 0.6)
    for (const h of [11.5, 16.5, 21]) m.box(gold, 0, h, 67.6 * s, 11, 0.6, 0.6)
    m.box(blue, 0, 24, 68 * s, 22, 2, 10)
    for (let j = 0; j < 16; j++) m.box(cream, 0, 3.55 - j * 0.18, (68 + j * 0.67) * s, 20, 6 - j * 0.36, 0.76)
    for (const k of [-1, 1]) {
      m.drum(brass, k * 9, 15, s * 71, 0.8, 1.2, 17)
      m.oval(light, k * 9, 25.8, s * 71, 1.65, 1.65, 1.65)
    }
  }
  dome.drum(ink, 0, 2, 0, 58, 58, 4, 36)
  dome.oval(ink, 0, 0, 0, 51, 51, 43)
  // Copper seams follow each curved panel, leaving a full slot for the tube.
  for (const s of [-1, 1]) {
    function skin(u, v, r) {
      const latitude = (v * Math.PI) / 2,
        longitude = u * Math.PI
      return [
        r * Math.cos(latitude) * Math.cos(longitude),
        r * Math.sin(latitude),
        s * (11 + 0.8 * r * Math.cos(latitude) * Math.sin(longitude)),
      ]
    }
    dome.panels(72, 24, (u, v) => skin(u, v, 57), (i) => Math.floor(i / 6) % 2 ? 0x9469dc : 0x8156c8)
    for (let j = 0; j < 12; j++) {
      dome.patch(navy, 1, 24, (u, v) => skin((j + u * 0.14) / 12, v, 57.55))
      dome.patch(gold, 1, 24, (u, v) => skin((j + 0.025 + u * 0.085) / 12, v, 57.8))
    }
    dome.ring(gold, 0, 0, 11 * s, 57, 1.5, 0, Math.PI)
  }
  const scope = model(dome.group)
  function sleeve(color, x, len, front, back = front) {
    scope.drum(color, x, 0, 0, front, back, len, 24, -Math.PI / 2)
  }
  sleeve(navy, 63, 68, 8.7)
  sleeve(blue, 76, 19, 9.2)
  for (const x of [58, 67, 85]) sleeve(brass, x, 3, 10)
  scope.turn(navy, 0, 0, 0, [[90, 8], [92, 10], [99, 10.8], [104, 12.8], [107, 13]], 40, -Math.PI / 2)
  scope.turn(gold, 0, 0, 0, [[105, 12], [106, 13.6], [107, 14], [109, 14], [110, 13], [110, 11]], 40, -Math.PI / 2)
  sleeve(ink, 110.2, 1, 11.7)
  sleeve(0x108cbb, 111, 0.8, 10)
  scope.oval('*65f5ff', 111.5, 0, 0, 0.85, 7.8, 7.8)
  scope.oval('*ffffff', 112.2, 3, 3, 0.5, 1.7, 2.5)
  scope.finish(true, enamel)
  dome.finish(true, enamel)
  m.finish(true)
  return (t) => {
    dome.group.rotation.y = 0.6 * Math.sin(t * 0.24) - 0.87
    scope.group.rotation.z = 0.76 + 0.31 * Math.sin(t * 0.33)
  }
}
export const landmarksArt = { pier, ship, temple, turtle, rocket, mill, ice, castle, stars }
