import { footprint } from './contactShadows.js'
import { cream, coral, gold, ink, light, model, pedestrian, teal } from './models.js'
import { ripples } from './ripples.js'
import { random, settlements, TAU } from './world.js'

function trawler(root, paint) {
  const m = model(root)
  footprint(m.group, 17, 37, { water: true })
  // The bow points along local +Z. Sweep the bulwarks up at the prow.
  for (const side of [-1, 1]) {
    for (const [base, top, c] of [
      [-1.8, 1.6, paint],
      [1.6, 2.2, cream],
      [2.2, 2.56, ink],
    ])
      m.patch(c, 14, 1, (u, v) => {
        const h = base + (top - base) * v
        return [
          side * (3.6 + 0.31 * h) * (1 - u ** 5) * (1 - 0.38 * (1 - u) ** 5),
          h + 1.6 * u ** 5,
          u * 23 - 11,
        ]
      })
    m.beam(gold, [0, 11, 0], [side * 7, 7, -5], 0.21)
    m.beam(ink, [0, 14, 0], [side * 7, 7, -5], 0.067)
    m.beam(ink, [side * 7, 7, -5], [side * 4, 2, -9], 0.09)
    m.oval(0x388284, side * 2.2, 3, -6, 1.4, 1, 2.7)
    for (let i = 0; i < 5; i++) m.oval(gold, side * 2.7, 3.8, -8 + i, 0.4, 0.4, 0.4)
  }
  m.box(paint, 0, 0.8, -11, 5.1, 3.5, 0.32)
  m.oval(0xa9633a, 0, 2, 0, 4.05, 0.51, 10.8)
  m.box(cream, 0, 4, 3.6, 5.7, 3.4, 6)
  m.box(ink, 0, 5.6, 3.6, 5.92, 1.8, 6.25)
  m.box(paint, 0, 6.64, 3.6, 6.5, 0.61, 6.9)
  for (let i = -2; i <= 2; i++) m.box(cream, i * 1.38, 5.6, 6.76, 0.2, 1.9, 0.2)
  m.drum(cream, 0, 8, 0, 0.17, 0.36, 13)
  m.drum(light, 0, 14.66, 0, 0.34, 0.34, 0.54)
  m.drum(ink, -2, 6, -1, 0.51, 0.68, 6)
  m.drum(coral, -2, 8, -1, 0.54, 0.54, 0.9)
  m.finish(true)
  return m.group
}

function harbour(root, paint) {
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
  boat.position.set(32, -4, 68)
  boat.rotation.y = -Math.PI / 2
  return (t) => {
    boat.position.y = -4 + 0.21 * Math.sin(t * 1.7)
    crane.group.rotation.y = 0.82 + 0.78 * Math.sin(t * 0.31)
    cable.group.scale.y = 6 + 3 * Math.cos(t * 0.62)
    load.group.position.y = 9 - cable.group.scale.y
  }
}

function lantern(root, paint) {
  const m = model(root)
  m.drum(ink, 0, -7, 0, 10, 15, 21)
  for (let i = 0; i < 5; i++) m.drum(i % 2 ? paint : cream, 0, 7 + 7 * i, 0, 7 - i * 0.6, 7.6 - i * 0.6, 7)
  for (let i = 0; i < 6; i++) {
    const a = i * 2.1,
      r = 7.4 - i * 0.52
    m.box(ink, r * Math.sin(a), 6 + 5.5 * i, r * Math.cos(a), 1.4, 2, 1, 0, a)
  }
  m.drum(ink, 0, 39, 0, 7, 5, 2)
  m.drum(light, 0, 43, 0, 4, 4, 6)
  m.drum(paint, 0, 48, 0, 0.5, 6.2, 4)
  m.drum(gold, 0, 50, 0, 0.32, 0.38, 3)
  m.ring(cream, 0, 41.3, 0, 6.6, 0.16, Math.PI / 2)
  for (let i = 0; i < 10; i++) {
    const a = (i * TAU) / 10
    m.drum(ink, 4 * Math.sin(a), 43, 4 * Math.cos(a), 0.24, 0.24, 6, 5)
    m.drum(ink, 6.6 * Math.sin(a), 40.6, 6.6 * Math.cos(a), 0.16, 0.16, 1.6, 5)
  }
  m.finish(true)
  const lens = model(root, 0, 43, 0)
  lens.patch(ink, 12, 1, (u, v) => [4.22 * Math.sin(u * 4.2), 6 * v - 3, 4.22 * Math.cos(u * 4.2)])
  lens.finish()
  return (t) => (lens.group.rotation.y = t * 1.4)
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
export function shipping(site) {
  for (const [name, paint] of [
    ['Sunset harbour', coral],
    ['Violet Quay', teal],
    ['Lagoon ferry', gold],
  ]) {
    const { x, y, z, yaw } = settlements.streets.find((s) => s.name === name).wharf
    site(x, y, z, 110, 'Harbour', (root) => {
      root.rotation.y = yaw
      if (name === 'Violet Quay') root.scale.x = -1
      return harbour(root, paint)
    })
  }
  for (const [x, z, paint] of [
    [-3550, -2900, coral],
    [3080, -5300, teal],
  ])
    site(x, null, z, 78, 'Lighthouse', (root) => lantern(root, paint))

  for (const [i, [x, z]] of fishingGrounds.entries())
    site(x, 0, z, 370, 'Fishing boat', (root) => {
      const boat = trawler(root, [coral, teal, gold, 0x465297][i % 4])
      ripples(boat, [
        [0, -14, 8, 13],
        [0, -31, 11, 19],
      ])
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
        const a = t * 0.032 + i
        boat.position.set(297 * Math.sin(a), 0.32 * Math.sin(t * 1.45), 191 * Math.cos(a))
        boat.rotation.set(
          0.027 * Math.cos(t),
          Math.atan2(297 * Math.cos(a), -191 * Math.sin(a)),
          0.06 * Math.sin(t * 1.6),
          'YXZ',
        )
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
