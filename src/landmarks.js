import { waterfall } from './falls.js'
import { ripples } from './ripples.js'
import * as T from 'three'
import { model, cream, ink, gold, coral, teal, blue, light } from './models.js'
import { TAU, clamp, random } from './world.js'
import { pier } from './pier.js'
import { ship } from './marine.js'
import { site, tramway } from './terrainSites.js'
import { windowColor } from './lighting.js'

function temple(root) {
  const { m: rock, terrace, road } = site(root, 'temple')
  terrace(0, 11, 0, 99, 0xf3ead6)
  terrace(209, -36, 5, 38, 0xb79769)
  road(
    [
      [62, 11.5, 6],
      [111, 11.5, 7],
      [151, -4, 8],
      [186, -26, 6],
      [209, -35, 5],
    ],
    12,
    0xb2835c,
  )
  for (const z of [-12, 19]) {
    for (const x of [193, 214, 231]) {
      const h = x === 214 && z > 0 ? 9 : 25
      rock.drum(0xd8a465, x, h / 2 - 36, z, 3, 4, h, 7)
      rock.box(0x8b704d, x, h - 35, z, 9, 3, 9)
    }
  }
  rock.finish(true)
  const m = model(root, 0, 11),
    gem = model(m.group, 0, 136, 0)
  m.group.scale.setScalar(0.72)
  for (let k = 0; k < 8; k++) {
    const w = 184 - 17 * k
    m.box(0xc18b50, 0, 6 + k * 12, 0, w, 13, w)
    m.box(0xffd778, 0, 12 + k * 12, 0, w + 4, 3, w + 4)
    for (const side of [-1, 1]) {
      for (let j = -2; j <= 2; j++) {
        const x = j * w * 0.17
        m.box(0x815235, x, 7 + 12 * k, side * (w / 2 + 0.1), w * 0.113, 5, 0.5)
        m.box(0xefbd78, side * (w / 2 + 0.1), 7 + 12 * k, x, 0.6, 7, w * 0.1)
      }
      for (let j = 0; j < 6; j++)
        m.box(j % 2 ? 0xf0cc91 : 0xffe4af, 0, 1 + 12 * k + 2 * j, side * (w / 2 + 9 - 1.5 * j), 24, 2.1, 4)
    }
  }
  for (const s of [-1, 1]) {
    m.beam(gold, [s * 14, 1, 103], [s * 14, 97, 34], 2.2)
    for (const k of [-1, 1]) {
      m.box(0xf6c485, s * 23, 109, k * 23, 9, 26, 9)
      m.box(0x845738, s * 23, 118, k * 23, 13, 5, 13)
      m.drum(0xa87942, s * 82, 13, k * 82, 5, 7, 26, 6)
      m.drum(teal, s * 82, 29, k * 82, 0, 6, 9, 6)
    }
  }
  m.box(gold, 0, 123, 0, 68, 8, 68)
  gem.put(new T.OctahedronGeometry(17), '*68ffdd', 0, 16, 0)
  gem.ring(gold, 0, 16, 0, 26, 3)
  gem.finish()
  m.finish(true)
  return (t) => {
    gem.group.rotation.y = t * 0.9
    gem.group.position.y = 136 + Math.sin(t * 2) * 4
  }
}

function turtle(root) {
  const family = []
  for (let i = 0; i < 4; i++) {
    const adult = i === 0
    const swimmer = new T.Group()
    root.add(swimmer)
    const body = model(swimmer),
      fins = []
    const r = adult ? 122 : 46
    ripples(swimmer, [[0, 0, r, r * 0.79]])
    body.group.scale.setScalar(adult ? 1 : 0.35)
    body.oval(0x218f79, 0, 2, 0, 90, 29, 69)
    body.oval(0xa1d540, 0, 16, 0, 83, 29, 60)
    for (let j = 0; j < 7; j++) {
      const a = (TAU * j) / 6
      body.drum(
        j === 6 ? 0xf1bd38 : 0x468e44,
        j === 6 ? 0 : 44 * Math.cos(a),
        j === 6 ? 44 : 35,
        j === 6 ? 0 : 32 * Math.sin(a),
        17,
        22,
        7,
        6,
      )
    }
    body.oval(0x72cf7c, -90, 18, 0, 31, 24, 29)
    for (const s of [-1, 1]) {
      body.oval(cream, -100, 26, s * 23, 9, 10, 8)
      body.oval(ink, -103, 27, s * 28, 5, 6, 5)
      body.oval(0x41c892, 52, 1, s * 59, 16, 7, 34, 0, s * 0.72)
      const fin = model(body.group, -48, 0, s * 44)
      fin.oval(0x41c892, -11, 2, s * 27, 17, 7, 43, 0, -s * 0.45)
      for (let j = 0; j < 3; j++) fin.oval(0xccee75, -10 - j * 5, 9 - j * 0.5, s * (23 + 8 * j), 4, 1, 4)
      fins.push(fin.finish())
    }
    body.finish()
    family.push({ swimmer, fins, body: body.group })
  }
  return (t) =>
    family.forEach(({ swimmer, body, fins }, i) => {
      const a = t * 0.047 - (i ? 0.77 + 0.18 * i : 0),
        r = i ? 156 + 56 * (i - 2) : 156
      swimmer.position.set(-r * Math.sin(a), 0, -r * Math.cos(a))
      swimmer.rotation.y = a
      body.position.y = (i ? 0.6 : 2) * Math.cos(t * 1.22 + i)
      fins.forEach((fin, j) => {
        const s = j ? 1 : -1
        fin.rotation.y = s * 0.32 * Math.cos(t * 1.22 + i)
        fin.rotation.x = s * 0.4 * Math.sin(t * 1.22 + i)
      })
    })
}

function rocket(root) {
  const base = model(root),
    r = model(root),
    smoke = []
  const { m, terrace, road, lodge } = site(root, 'rocket')
  terrace(0, 11, 0, 92, 0xcd8057)
  terrace(-58, -27, 195, 55, 0xd28560)
  road(
    [
      [0, 14, 58],
      [-17, 12, 103],
      [-45, -9, 127],
      [-60, -26, 174],
    ],
    15,
    0x695864,
  )
  lodge(-69, -27, 204, coral)
  for (const x of [-52, -29]) {
    m.drum(cream, x, -7, 181, 8, 8, 40)
    m.oval(cream, x, 13, 181, 8, 5, 8)
    m.drum(coral, x, 6, 181, 8.2, 8.2, 4)
    m.beam(ink, [x, -21, 181], [x, -21, 164], 1)
  }
  m.finish(true)
  base.drum(ink, 0, 10, 0, 85, 85, 4, 28)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const y = 18 + i * 16
      base.beam(ink, [-65, y, s * 4], [-52, y + 16, s * 4], 0.72)
      base.beam(ink, [-52, y, s * 4], [-65, y + 16, s * 4], 0.72)
    }
    base.drum(ink, s * 38, 44, 49, 0.6, 1.4, 60)
    base.oval('*ff5c47', s * 38, 74, 49, 1.6, 1.6, 1.6)
  }
  base.drum(cream, 0, 12, 0, 80, 80, 3)
  base.ring(coral, 0, 15, 0, 60, 4, Math.PI / 2)
  for (const x of [-65, -52]) {
    base.box(coral, x, 77, 0, 6, 138, 6)
    for (let j = 0; j < 8; j++) base.box(cream, x, 28 + j * 15, 0, 7, 6, 7)
  }
  for (let j = 0; j < 5; j++) base.box(ink, -46, 29 + j * 25, 0, 48, 4, 12)
  r.drum(cream, 0, 57, 0, 21, 21, 84, 18)
  r.drum(coral, 0, 122, 0, 1, 21, 46, 18)
  r.drum(coral, 0, 86, 0, 22, 22, 9)
  for (const s of [-1, 1]) {
    r.oval(ink, 0, 64, 19 * s, 11, 11, 4)
    r.oval('*72dfff', 0, 64, 22 * s, 8, 8, 3)
    r.oval(coral, 20 * s, 24, 0, 11, 29, 9, -s * 0.39)
  }
  const flame = model(r.group, 0, 15, 0)
  flame.drum('*ff8327', 0, -23, 0, 14, 0, 46)
  flame.drum(light, 0, -14, 0, 15, 1, 30)
  flame.finish()
  flame.group.userData.effect = true
  const rng = random(183)
  for (let i = 0; i < 7; i++) {
    const puff = model(root)
    for (let j = 0; j < 7; j++) {
      const a = (TAU * j) / 7
      puff.oval(
        j % 2 ? 0xffe4c7 : cream,
        15 * Math.cos(a),
        rng() * 11,
        15 * Math.sin(a),
        13 + rng() * 6,
        12,
        14,
      )
    }
    const cloud = puff.finish()
    cloud.userData.effect = true
    cloud.userData.site = true
    smoke.push(cloud)
  }
  base.finish(true)
  r.finish()
  return (t, sky) => {
    const rise = Math.max(0, t - 10)
    r.group.visible = rise < 45
    flame.group.visible = t >= 9.7
    flame.group.scale.y = 0.96 + 0.08 * Math.sin(t * 32)
    r.group.position.y = 5 * rise * rise
    r.group.position.x = 1.2 * rise * rise * clamp(rise / 10)
    r.group.rotation.z = -0.24 * clamp(rise / 10)
    smoke.forEach((cloud, i) => {
      const age = t - 9.4 - i * 0.65
      cloud.visible = age >= 0 && age < 12
      if (!cloud.visible) return
      const radius = clamp(age * 1.3) * (0.85 + age * 0.15) * clamp((12 - age) / 6)
      cloud.scale.setScalar(Math.max(0.001, radius))
      cloud.position.set(
        (sky?.windX || 1) * age + Math.cos(i * 2) * age * 4,
        15 + i * i * 1.5 + age * 3,
        (sky?.windZ || 0) * age + Math.sin(i * 2) * age * 4,
      )
    })
  }
}

function mill(root) {
  const slope = site(root, 'mill')
  const { m: hill, terrace, road } = slope
  terrace(16, 14, -7, 31, 0x91c466)
  waterfall(root, slope)
  road(
    [
      [16, 15, 14],
      [22, 15, 27],
      [70, 15, 25],
      [121, -3, 39],
      [193, -6, 76],
    ],
    8,
    0xd09658,
  )
  terrace(193, -7, 76, 29, 0x86b85c)
  for (const x of [179, 199]) {
    hill.box(cream, x, -2, 78, 14, 10, 12)
    for (const s of [-1, 1]) hill.box(coral, x, 5, 78 + s * 3.4, 17, 1, 9, 0, 0, s * 0.6)
    hill.box(windowColor, x, 0, 84, 6, 4, 1)
  }
  const m = model(root, 16, 14, -7),
    blades = model(m.group, 0, 60, 25)
  m.drum(cream, 0, 34, 0, 15, 22, 68, 16)
  m.drum(0xb74524, 0, 77, 0, 2, 25, 25, 16)
  m.drum(0x70382b, 0, 28, 0, 24, 24, 2, 16)
  m.drum(0x894028, 0, 3, 0, 23, 23, 5, 16)
  for (let i = 0; i < 16; i++) {
    const a = (TAU * i) / 16
    m.drum(0x753433, 23 * Math.sin(a), 31, 23 * Math.cos(a), 0.48, 0.48, 6, 6)
    if (i % 2 === 1) m.box(windowColor, 18 * Math.sin(a), 45, 18 * Math.cos(a), 5, 9, 2, 0, a)
  }
  m.ring(cream, 0, 34, 0, 23, 0.6, Math.PI / 2)
  m.box(0x763f2e, 0, 8, 21, 11, 16, 3)
  m.oval(0x763f2e, 0, 16, 21, 5.5, 5, 2)
  m.beam(ink, [0, 60, 0], [0, 60, 26], 3)
  for (let i = 0; i < 4; i++) {
    const a = (TAU * i) / 4,
      c = Math.cos(a),
      s = Math.sin(a)
    blades.box(0x8a4524, 26 * c, 26 * s, 0, 54, 2, 2, a)
    blades.box(cream, 33 * c - 6 * s, 33 * s + 6 * c, 0, 38, 10, 0.9, a)
    for (let j = 0; j <= 6; j++) {
      const r = 14 + j * 6.25
      blades.box(0xa2542a, r * c - 6 * s, r * s + 6 * c, 0.69, 1, 12, 0.65, a)
    }
  }
  blades.oval(coral, 0, 0, 2, 6, 6, 5)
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
    for (let j = 0; j < 3; j++) hill.drum(j ? 0x1f925a : 0x13605a, x, 28 + 7 * j, z, 0, 10 - 1.6 * j, 22, 7)
  }
  hill.finish(true)
  m.finish(true)
  blades.finish(true)
  return (t, sky) => {
    blades.group.rotation.z = -t * 0.12 - (sky?.windTravel ?? 0) * 0.068 + 0.02 * Math.sin(t * 1.4)
  }
}

function ice(root) {
  const m = model(root),
    rng = random(390)
  const rings = []
  // Glacier tunnel with a fissured crown, narrow throat and flared feet.
  for (let i = 0; i <= 22; i++) {
    const a = (Math.PI * i) / 22
    const arch = (radius, z) => [radius * Math.cos(a), radius * Math.sin(a) * 0.85 - 7, z]
    const inner = 95 + 19 * rng(),
      outer = 159 + 29 * rng() + 14 * Math.cos(a * 5),
      depth = 34 + 23 * rng()
    rings.push([
      arch(inner, -depth),
      arch(inner - 6, 0),
      arch(inner, depth),
      arch(outer - 15, depth + 2),
      arch(outer, depth - 6),
      arch(outer + 7, 0),
      arch(outer, -depth + 5),
      arch(outer - 18, -depth - 4),
    ])
    if (i > 3 && i < 19) {
      const [x, y, z] = arch(inner, depth)
      m.drum(0xbaffff, x, y - 7, z, 3 + rng() * 3, 0.2, 20 + 24 * rng(), 6)
    }
  }
  for (let i = 0; i < 22; i++)
    for (let j = 0; j < 8; j++) {
      const colors = [0x4595c4, 0x63c8eb, 0x93dffb, 0xc9faff, 0xf6ffff, 0xe7ffff, 0xb3eeff, 0x7ad3f8]
      m.patch(colors[j], 1, 1, (u, v) => rings[i + u][(j + v) % 8])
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
      const size = i === 1 ? 0.65 : 1
      const penguin = model(m.group, x, 8, z)
      penguin.group.scale.setScalar(size)
      penguin.group.rotation.y = -s * 0.69 + i * 0.21
      penguin.oval(ink, 0, 12, 0, 7, 12, 7)
      penguin.oval(cream, 0, 10, 3, 6, 9, 5)
      penguin.drum(gold, 0, 17, 8, 0, 2.6, 7, 6, 0, Math.PI / 2)
      for (const k of [-1, 1]) {
        penguin.oval(ink, 7 * k, 12, 0, 2.3, 7, 2.3, k * 0.45)
        penguin.oval(cream, 3 * k, 20, 4, 1.8, 2, 1.5)
        penguin.oval(ink, 3 * k, 20, 5, 1, 1, 1)
        penguin.oval(gold, 3 * k, 1, 3, 3, 1.2, 5)
      }
      penguin.finish(true)
    }
  }
  ripples(root, wash)
  m.finish(true)
}

function castle(root) {
  const move = tramway(root)
  const m = model(root, 0, 10)
  m.group.scale.setScalar(0.75)
  m.box(0xdba98d, 0, 19, 0, 101, 38, 79)
  m.box(cream, 0, 37, 0, 104, 5, 82)
  m.box(0x815041, 0, 9, 41, 16, 18, 4)
  m.oval(0x815041, 0, 18, 41, 8, 7, 2)
  for (let i = -6; i <= 6; i++) {
    m.box(cream, i * 8, 42, 39, 5, 7, 5)
    if (i % 2 === 0 && i) m.box(windowColor, i * 8, 23, 40, 3, 9, 2)
  }
  for (const s of [-1, 1]) {
    m.box(cream, 10 * s, 14, 43, 3, 28, 4)
    m.box(0xbb4443, 17 * s, 24, 40, 6, 18, 1)
    m.box(gold, 17 * s, 22, 41, 4, 4, 1, Math.PI / 4)
    m.box(cream, s * 50, 38, 0, 5, 5, 77)
    for (let i = -4; i <= 4; i++) m.box(cream, s * 50, 42, i * 8, 5, 7, 5)
  }
  for (const [x, z, h, r] of [
    [-47, -37, 79, 15],
    [47, -37, 83, 15],
    [-47, 37, 58, 14],
    [47, 37, 58, 14],
    [0, -12, 115, 26],
  ]) {
    m.drum(0xffe0bf, x, h / 2, z, r, r + 2, h, 14)
    m.drum(0xb76d56, x, h - 6, z, r + 2, r, 5, 14)
    m.drum(cream, x, h, z, r + 3, r + 3, 7, 14)
    m.drum(blue, x, h + 20, z, 1, r + 7, 38, 14)
    m.drum(0x284795, x, h + 4, z, r + 6, r + 7, 4, 14)
    for (let i = 0; i < 7; i++) {
      const a = (TAU * i) / 7
      for (const y of [h - 17, h - 35]) {
        m.box(windowColor, x + (r + 1) * Math.sin(a), y, z + (r + 1) * Math.cos(a), 4, 10, 2, 0, a)
      }
    }
    m.drum(gold, x, h + 44, z, 0.6, 0.8, 17, 7)
    m.oval(gold, x, h + 53, z, 1.5, 1.5, 1.5)
    m.patch(coral, 8, 1, (u, v) => [x + 18 * u, h + 51 - 9 * v - 2 * u, z + 2 * Math.sin(u * 7)])
  }
  m.finish(true)
  return move
}

function stars(root) {
  const { m: hill, terrace, road, lodge } = site(root, 'stars')
  terrace(0, 13, 0, 83, 0xb5a3cb)
  terrace(210, -29, 20, 47, 0x9f8bb1)
  lodge(224, -29, 12, blue)
  road(
    [
      [60, 13.6, 4],
      [97, 13.6, 6],
      [154, -10, 18],
      [183, -25, 26],
      [211, -28, 28],
    ],
    12,
    0x534963,
  )
  for (const x of [192, 225]) {
    hill.drum(ink, x, -19, 44, 1, 4, 20)
    hill.patch(cream, 16, 5, (u, v) => [
      x + 14 * v * Math.sin(TAU * u),
      -9 + 7 * v * v + 4 * v * Math.sin(TAU * u),
      44 + 14 * v * Math.cos(TAU * u),
    ])
    hill.beam(ink, [x, -9, 44], [x - 4, 6, 44], 0.65)
    hill.oval(gold, x - 4, 6, 44, 2, 2, 2)
  }
  hill.finish(true)
  const m = model(root, 0, 13),
    dome = model(m.group, 0, 45)
  m.drum(cream, 0, 22, 0, 54, 60, 44, 32)
  for (let i = 0; i < 24; i++) {
    const a = (i * TAU) / 24
    m.box(i % 3 ? windowColor : blue, 58 * Math.sin(a), 23, 58 * Math.cos(a), 9, 18, 4, 0, a)
  }
  m.box(ink, 0, 9, 59, 14, 18, 4)
  for (const y of [5, 38, 43]) m.drum(0x485987, 0, y, 0, 62, 62, 3, 36)
  dome.drum(ink, 0, 2, 0, 58, 58, 4, 36)
  dome.oval(ink, 0, 0, 0, 53, 52, 47)
  // Two halves slide around the observing slit.
  for (const s of [-1, 1]) {
    dome.patch(0x9978dd, 24, 12, (u, v) => {
      const r = 57 * Math.cos((v * Math.PI) / 2)
      return [
        r * Math.cos(Math.PI * u),
        57 * Math.sin((v * Math.PI) / 2),
        s * (9 + 0.86 * r * Math.sin(Math.PI * u)),
      ]
    })
    dome.ring(gold, 0, 0, 9 * s, 57, 1.6, 0, Math.PI)
  }
  dome.beam(ink, [0, 0, 0], [79, 70, 0], 8)
  for (const f of [0.59, 0.77, 1]) dome.beam(gold, [79 * f - 3, 70 * f - 2.65, 0], [79 * f, 70 * f, 0], 9)
  dome.beam('*86ffff', [79, 70, 0], [80, 71, 0], 7.8)
  dome.finish()
  m.finish(true)
  return (t) => (dome.group.rotation.y = 0.46 * Math.sin(t * 0.24) - 0.75)
}
export const landmarksArt = { pier, ship, temple, turtle, rocket, mill, ice, castle, stars }
