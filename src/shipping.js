import * as T from 'three'
import { windowColor } from './lighting.js'
import { lights } from './atmosphere.js'
import { cabin, hull, lifeRing, pennant } from './boatParts.js'
import { pose } from './explore.js'
import { wake, updateWake } from './marine.js'
import { footprint } from './contactShadows.js'
import { cream, coral, enamel, gold, ink, light, model, pedestrian, teal } from './models.js'
import { ripples } from './ripples.js'
import { random, settlements, TAU } from './world.js'

// Share the rig and deck gear between the working fleet and the quays.
const trawlers = new Map()
export function trawler(root, paint) {
  if (!trawlers.has(paint)) trawlers.set(paint, fishingBoat(paint))
  const boat = trawlers.get(paint).clone()
  root.add(boat)
  return boat
}

function fishingBoat(paint) {
  const m = model(new T.Group())
  footprint(m.group, 37, 17, { water: true })
  const edge = hull(m, 23, 8.6, 2.48, paint)
  cabin(m, 2.85, 2.36, 6.4, 5.72, 4.41, paint, 3)
  for (const s of [-1, 1]) {
    // Outriggers, lifting blocks and falls returning to the stern rollers.
    const tip = [-5, 7.9, s * 7.35]
    m.beam(gold, [-0.92, 11.6, 0], tip, 0.21)
    m.beam(gold, [-1, 4, s * 3.46], tip, 0.14)
    m.beam(ink, [-0.92, 14, 0], tip, 0.063)
    m.beam(ink, tip, [-9, 3.52, s * 2.93], 0.076)
    m.oval(ink, ...tip, 0.42, 0.48, 0.38)
    m.drum(gold, -1, 3.26, s * 3.46, 0.19, 0.29, 1.76)
    m.drum(ink, -9, 3, s * 2.93, 0.37, 0.31, 1.25)
    lifeRing(m, 1.56, 3.59, s * 3.03, 0.88)
    m.box(paint, 4.13, 3.51, s * 2.86, 1.72, 1.8, 0.12)
    m.box(windowColor, 4.13, 3.83, s * 2.94, 1.28, 0.72, 0.09)
    for (const u of [0.18, 0.38, 0.63]) {
      const [x, y, z] = edge(u, 1, s)
      for (const k of [-1, 1]) m.beam(cream, [x + k * 0.61, y + 0.85, z], [x + k * 0.3, y - 0.36, z + s * 0.13], 0.052)
      m.ring(ink, x, y - 0.78, z + s * 0.14, 0.66, 0.24)
    }
    // Bins of marker floats secured under the gantry.
    m.box(0x86462d, -3.13, 3.01, s * 2.6, 2.42, 1.11, 1.74)
    for (let j = 0; j < 6; j++)
      m.oval(j % 2 ? gold : 0xff5921, -3.9 + (j % 3) * 0.77, 3.62, s * (2.21 + 0.76 * Math.floor(j / 3)), 0.4, 0.4, 0.4)
  }
  // Net winch with steel cheeks and a mesh of crossed rope.
  for (const s of [-1, 1]) {
    m.box(ink, -6.73, 3.13, s * 2.45, 2.7, 1.43, 0.38)
    m.drum(gold, -6.73, 3.94, s * 2.15, 1.51, 1.51, 0.23, 18, 0, Math.PI / 2)
    m.drum(ink, -6.73, 3.94, s * 2.47, 0.48, 0.48, 0.62, 10, 0, Math.PI / 2)
  }
  m.panels(32, 16, (u, v) => [
    -6.73 + 1.29 * Math.cos(TAU * u), 3.94 + 1.29 * Math.sin(TAU * u), 4.1 * v - 2.05,
  ], (i, j) => (i + j) % 6 === 0 || (i - j) % 6 === 0 ? 0x60c8b4 : 0x126865)
  pedestrian(m, -4.3, 2.5, 0.36, gold)
  m.drum(cream, -0.92, 8.5, 0, 0.15, 0.32, 12.4)
  m.drum(light, -0.92, 14.93, 0, 0.3, 0.3, 0.53)
  m.box(ink, -0.92, 12.16, 0, 0.24, 0.23, 4.6)
  pennant(m, -0.92, 14.32, 4.2, paint)
  m.drum(ink, 1.34, 7.84, 1.26, 0.54, 0.68, 2.05)
  m.drum(coral, 1.34, 8.21, 1.26, 0.62, 0.66, 0.46)
  m.drum(cream, 3.55, 7.53, 0, 0.29, 0.53, 1.22)
  m.box(cream, 3.55, 8.21, 0, 0.45, 0.42, 3.52, 0, 0.48)
  m.group.add(lights([[-0.92, 12.36, -2.25, 0xff3827], [-0.92, 12.36, 2.25, 0x37ffaf]]))
  return m.finish(true, enamel)
}

function harbour(root, paint, boats) {
  // Tie into the end of the existing passenger pier, leaving the
  // boarding shelter and ferry berth on the other side.
  const m = model(root)
  m.box(ink, 30, -1.4, 55, 34, 2.4, 15)
  m.box(0xd89b59, 30, -0.2, 55, 34, 0.45, 15.5)
  for (const x of [15, 25, 35, 45])
    for (const z of [48, 62]) {
      m.drum(0x673f35, x, -12, z, 0.74, 1, 27, 7)
      m.drum(cream, x, 1.52, z, 0.82, 0.82, 0.52)
      m.ring(ink, x, -1, z + (z === 62 ? 0.75 : -0.75), 0.96, 0.29)
    }
  for (let i = 0; i < 7; i++) {
    const x = 17 + 3.32 * (i % 3),
      y = 1.3 + Math.floor(i / 3) * 2.64
    m.box(i % 2 ? paint : 0xad6038, x, y, 52, 3.21, 2.6, 4)
    for (const s of [-1, 1]) m.box(cream, x + s, y, 52, 0.21, 2.67, 4.1)
  }
  pedestrian(m, 28, 0, 52, gold)
  pedestrian(m, 20, 0, 59, teal)
  m.drum(ink, 36, 2.3, 55, 2.8, 3.3, 4.6)
  m.drum(cream, 46, 3.6, 55, 1.25, 2, 7.2)
  m.drum(paint, 46, 5, 55, 1.44, 1.57, 2)
  m.drum(ink, 46, 7.4, 55, 1.7, 1.7, 0.55)
  m.drum(light, 46, 8.4, 55, 1, 1, 1.6)
  m.finish(true)
  const crane = model(root, 36, 4.6, 55)
  crane.box(gold, 0, 1, 0, 5, 2.1, 7)
  crane.box(ink, 0, 3, -1, 4.2, 3, 3.5)
  crane.box(gold, 0, 4.6, -1, 4.5, 0.5, 3.9)
  for (const side of [-1, 1]) {
    crane.beam(gold, [side * 1.8, 1, 2], [side * 0.55, 12, 14], 0.48)
    crane.beam(ink, [side * 1.9, 1, -3], [side * 0.55, 12, 14], 0.1)
  }
  for (let j = 0; j <= 6; j++) {
    const w = 1.8 - j * 0.21
    crane.box(gold, 0, 1 + (j * 11) / 6, 2 + j * 2, w * 2, 0.38, 0.4)
  }
  crane.finish(true)
  const cable = model(crane.group, 0, 12, 14)
  cable.drum(ink, 0, -0.5, 0, 0.11, 0.11, 1)
  cable.finish()
  const load = model(crane.group, 0, 0, 14)
  load.box(0xe38f45, 0, 0, 0, 3, 2.6, 3)
  for (const side of [-1, 1]) load.beam(ink, [side * 1.4, 1.3, 0], [0, 3, 0], 0.1)
  load.finish(true)
  const boat = trawler(root, paint)
  boats?.push(boat)
  boat.position.set(32, -4, 68)
  boat.rotation.y = Math.PI
  return (t) => {
    boat.position.y = -4 + 0.21 * Math.sin(t * 1.7)
    crane.group.rotation.y = 0.82 + 0.78 * Math.sin(t * 0.31)
    cable.group.scale.y = 6 + 3 * Math.cos(t * 0.62)
    load.group.position.y = 9 - cable.group.scale.y
  }
}

export const fishingGrounds = [
  [-3070, 180],
  [1400, -3300],
  [3050, 4900],
  [-3700, 3200],
  [3000, -1670],
  [3910, -3810],
  [810, 3120],
]
export function shipping(site, boats) {
  for (const [name, paint] of [
    ['Sunset harbour', coral],
    ['Violet Quay', teal],
    ['Lagoon ferry', gold],
  ]) {
    const { x, y, z, yaw } = settlements.streets.find((s) => s.name === name).wharf
    site(x, y, z, 110, 'Harbour', (root) => {
      root.rotation.y = yaw
      if (name === 'Violet Quay') root.scale.x = -1
      return harbour(root, paint, boats)
    })
  }

  for (const [i, [x, z]] of fishingGrounds.entries())
    site(x, 0, z, 370, 'Fishing boat', (root) => {
      const boat = trawler(root, [coral, teal, gold, 0x465297][i % 4])
      boats?.push(boat)
      const trail = wake(root)
      const course = { radius: 297, aspect: 191 / 297, phase: i, rate: 0.032 }
      const gear = model(root)
      const rng = random(17 + i)
      for (const side of [-1, 1]) {
        const u = side * 172,
          v = side * 92
        gear.drum(ink, u, 0.25, v, 2, 2.8, 1.9)
        gear.drum(side < 0 ? coral : teal, u, 2.6, v, 0.63, 1.6, 3.5)
        gear.drum(cream, u, 2.6, v, 1.04, 1.3, 0.8)
        gear.drum(light, u, 4.7, v, 0.5, 0.5, 0.8)
        for (let j = 0; j < 38; j++) {
          const a = u + 44 * rng() - 22,
            b = v + 85 * rng() - 42
          gear.oval(
            j % 2 ? 0x407351 : 0x809943,
            a,
            0.03,
            b,
            1 + rng(),
            0.21,
            2 + 4 * rng(),
            0,
            0.32 + rng() * 0.64,
          )
        }
      }
      gear.finish()
      ripples(root, [
        [-172, -92, 6],
        [172, 92, 6],
      ])
      return (t) => {
        const p = pose(course, t)
        boat.position.set(p.x, 0.32 * Math.sin(t * 1.45), p.z)
        boat.rotation.set(0.06 * Math.sin(t * 1.6), p.yaw, -0.027 * Math.cos(t), 'YXZ')
        updateWake(trail, course, t, p, 23, 8.6)
      }
    })
  for (const [i, [x, z]] of [
    [-5300, -3000],
    [-3000, -5620],
    [-2450, -7410],
  ].entries())
    site(x, 0, z, 405, 'Iceberg', (root) => {
      const m = model(root)
      const rng = random(i + 721)
      const edges = []
      for (let j = 0; j < 7; j++) {
        const a = j * 95 - 265,
          b = rng() * 194 - 100,
          r = j === 3 ? 82 : 12 + 34 * rng()
        // Uneven fracture planes lean into a snow cap. Adjacent rings
        // share vertices, including the blue waterline undercut.
        const peak = 0.57 + 0.62 * rng()
        const rim = Array.from({ length: 10 }, (_, n) => {
          const angle = ((n + 0.32 * rng()) * TAU) / 10
          const width = 0.68 + 0.47 * rng()
          const dx = width * Math.cos(angle),
            dz = width * Math.sin(angle)
          const h = peak * (0.44 + 0.33 * rng() + 0.27 * dx)
          return [
            [dx, -0.18, dz],
            [0.96 * dx, 0.06 + 0.13 * rng(), dz],
            [0.82 * dx + 0.07, h, 0.74 * dz],
            [0.39 * dx + 0.24, h + 0.24, 0.48 * dz],
            [0.32, peak + 0.06, 0.16],
          ]
        })
        for (const [layer, color] of [0x45b9e4, 0x94defb, 0xdcf7ff, 0xf6fdff].entries())
          m.patch(color, 10, 1, (u, v) => {
            const [x, y, z] = rim[Math.round(u * 10) % 10][layer + v]
            return [a + x * r, y * r, b + z * r]
          })
        edges.push([a, b, r * 1.38])
      }
      m.finish(true)
      ripples(root, edges)
      return (t) => {
        root.position.x = x + Math.sin(t * 0.017) * 49
        root.position.z = z + Math.cos(t * 0.021) * 41
      }
    })
}
