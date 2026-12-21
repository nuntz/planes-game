import * as T from 'three'
import { footprint } from './contactShadows.js'
import { model, cream, ink, gold, light, coral } from './models.js'
import { height, random } from './world.js'
import { ripples } from './ripples.js'
import { fishingGrounds, shipping } from './shipping.js'
import { valleys } from './watersheds.js'

const meadows = [
  [-830, 436, 'sheep'],
  [5164, -6502, 'horse'],
  [551, -5402, 'deer'],
]
const chapel = [-5712, 1490],
  ruins = [-5564, 6272]
const clearings = [...meadows, chapel, ruins]
export const inClearing = (x, z) => clearings.some(([u, v]) => (u - x) ** 2 + (v - z) ** 2 < 34 ** 2)

function sanctuary(root) {
  const m = model(root),
    slate = 0x436472
  m.box(0x84777b, 0, -3, 0, 22, 8, 31)
  m.box(cream, 0, 7, 0, 15, 13, 26)
  for (const s of [-1, 1]) {
    m.box(slate, 4.5 * s, 16, 0, 11.2, 1.2, 28, -s * 0.61)
    for (let k = -2; k <= 2; k++) {
      m.box(ink, 7.5 * s, 8, k * 5, 0.4, 5, 2.1)
      m.oval(ink, 7.5 * s, 10.5, k * 5, 0.21, 1.1, 1.05)
      m.box(gold, 7.54 * s, 8, k * 5, 0.44, 4, 1.2)
      m.box(0xe6c596, 7.7 * s, 4.5, k * 5 + 2, 1.5, 8, 1)
    }
  }
  m.box(cream, 0, 13, 10, 9, 24, 9)
  m.box(0x693934, 0, 4, 14.5, 4, 6, 0.3)
  m.oval(0x693934, 0, 7, 14.5, 2, 2, 0.18)
  m.box(ink, 0, 22, 10, 9.3, 5, 9.3)
  for (const i of [-4, 4]) for (const j of [-4, 4]) m.box(cream, i, 22, 10 + j, 1.31, 6, 1.31)
  m.drum(slate, 0, 32, 10, 0.3, 8.5, 16, 4)
  m.drum(gold, 0, 41, 10, 0.23, 0.23, 5)
  m.box(gold, 0, 42, 10, 2.6, 0.48, 0.48)
  m.oval(light, 0, 16, 14.53, 1.54, 1.54, 0.1)
  for (let i = 0; i < 4; i++) m.box(0xccb698, 0, 0.6 - i * 0.34, 16 + i, 6 + i, 0.82, 1.4)
  m.finish(true)
}

function arcade(root) {
  const m = model(root),
    stone = 0xf1ae71
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 4; i++) {
      const x = i * 8 - 16,
        z = side * 8
      const intact = side === 1 ? i < 4 : i === 0 || i === 1
      const count = intact ? 5 : 1 + (i % 3)
      m.box(0x974731, x, -2, z, 5, 7, 5)
      for (let j = 0; j < count; j++)
        m.drum(j % 2 ? stone : 0xe39160, x, 2.6 + 2.12 * j, z, 1.43, 1.56, 2.13, 8)
      if (!intact) continue
      m.box(stone, x, 12.5, z, 3.6, 1.1, 3.6)
      if (i >= (side === 1 ? 3 : 1)) continue
      for (let k = 0; k < 11; k++) {
        const a = ((k + 0.5) * Math.PI) / 11
        m.box(k % 2 ? stone : 0xd37a46, x + 4 + 4 * Math.cos(a), 13 + 4 * Math.sin(a), z, 1.62, 1.43, 2.7, a)
      }
    }
    for (let i = 0; i < 7; i++)
      m.box(stone, side * (14 - i * 2.3), 0.76, side * Math.sin(i) * 4, 2, 1.9, 2.2, i * 0.37, i)
  }
  m.finish(true)
}

function spillway(root) {
  const m = model(root)
  // Three open sluices preserve the river profile at the outlet.
  for (const i of [-3, -1, 1, 3]) {
    m.box(0x858687, i * 9, -11, 0, 5, 28, 12)
    m.box(cream, i * 9, 3, 0, 5.6, 1, 13)
    m.box(coral, i * 9, 6, 0, 3.8, 6, 5)
    m.box(ink, i * 9, 8.6, 0, 4.5, 1, 5.8)
  }
  for (const side of [-1, 1]) {
    m.box(0xa39c90, side * 37, -6, 0, 18, 19, 11)
    m.box(cream, side * 37, 3.5, 0, 18, 1, 11)
    m.box(ink, 0, 6.7, side * 2.8, 91, 0.25, 0.25)
    for (let j = -10; j <= 10; j++) m.box(ink, j * 4.5, 6, side * 2.8, 0.25, 1.55, 0.25)
  }
  m.box(0xd8c8a6, 0, 4.6, 0, 94, 1.6, 6.5)
  m.finish(true)
}

function herd(root, kind) {
  const sheep = kind === 'sheep',
    horse = kind === 'horse'
  const rng = random(7896)
  for (let i = 0; i < (sheep ? 10 : 6); i++) {
    const a = i * 2.4,
      r = 5 + 1.38 * i
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r
    const u = x + root.position.x,
      v = z + root.position.z
    const m = model(root, x, height(u, v) - root.position.y, z)
    footprint(m.group, 5.4, 3.25, {
      dx: (height(u + 1, v) - height(u - 1, v)) * 0.5,
      dz: (height(u, v + 1) - height(u, v - 1)) * 0.5,
    })
    m.group.rotation.y = rng() * 1.4 + (i % 4 === 0 ? Math.PI : 0)
    const coat = sheep ? cream : horse ? [0xbf6035, 0x65312e, cream][i % 3] : 0xc47439
    const head = sheep ? ink : coat
    const h = sheep ? 1.1 : 1.82
    m.oval(coat, 0, h, 0, 1.49, 0.86, 0.83)
    const low = i % 3 === 1
    const y = low ? 0.76 : sheep ? 1.32 : 2.97
    m.beam(coat, [1, h, 0], [1.68, y, 0], 0.46)
    m.oval(head, 1.95, y, 0, 0.71, 0.48, 0.48, -0.44)
    m.oval(ink, 2.39, y - 0.27, 0, 0.27, 0.23, 0.31)
    for (const s of [-1, 1]) {
      m.oval(head, 1.68, y + 0.34, s * 0.37, 0.18, sheep ? 0.17 : 0.38, 0.17)
      for (const end of [-1, 1])
        m.beam(sheep ? ink : coat, [end * 0.8, h, s * 0.43], [end * 1.02, -0.38, s * 0.46], 0.137)
      if (!sheep && !horse && !low) {
        m.beam(0x673729, [1.7, y + 0.3, s * 0.22], [1.37, y + 1.37, s * 0.93], 0.086)
        m.beam(0x673729, [1.57, y + 0.75, s * 0.52], [1.97, y + 1.24, s * 0.57], 0.077)
      }
    }
    if (horse) {
      m.oval(ink, -1.56, 1.25, 0, 0.32, 1, 0.31, -0.32)
      m.beam(ink, [0.79, h + 0.49, 0], [1.35, y + 0.32, 0], 0.22)
    }
    m.finish(true)
  }
}

function flamingos(root) {
  const m = model(root),
    pink = 0xff5683
  for (let i = 0; i < 17; i++) {
    const x = Math.sin(i * 7) * 6 + i * 0.8,
      z = 3 * i
    const y = 2.22 + 0.28 * Math.sin(i)
    for (const s of [-1, 1]) m.beam(coral, [x, y, z + s * 0.2], [x + 0.18 * s, -0.4, z + s * 0.24], 0.082)
    m.oval(pink, x, y, z, 1.14, 0.67, 0.59)
    m.oval(0xffacb0, x + 0.1, y + 0.16, z, 0.81, 0.42, 0.69)
    const neck = [
      [x + 0.66, y, z],
      [x + 1.1, y + 0.74, z],
      [x + 0.63, y + 1.37, z],
      [x + 0.83, y + 1.96, z],
    ]
    for (let k = 0; k < 3; k++) m.beam(pink, neck[k], neck[k + 1], 0.16)
    m.oval(pink, x + 0.96, y + 1.97, z, 0.36, 0.34, 0.34)
    m.oval(ink, x + 1.41, y + 1.82, z, 0.33, 0.18, 0.18, -0.55)
  }
  m.finish(true)
  ripples(root, [
    [4, 12, 11, 19],
    [11, 34, 9, 21],
  ])
}

function eagles(root) {
  const birds = []
  for (let i = 0; i < 3; i++) {
    const m = model(root),
      chestnut = 0x663325
    m.oval(chestnut, 0, 0, 0, 0.53, 0.46, 1.46)
    m.oval(cream, 0, 0.15, 1.23, 0.44, 0.43, 0.58)
    m.oval(gold, 0, 0.1, 1.74, 0.19, 0.19, 0.39)
    m.box(cream, 0, 0, -1.44, 1.19, 0.16, 1.21)
    for (const s of [-1, 1]) {
      m.oval(chestnut, s * 1.93, 0.19, 0, 2.14, 0.19, 0.91, s * 0.1)
      for (let j = 0; j < 6; j++)
        m.oval(
          ink,
          s * (3.45 + j * 0.08),
          0.42,
          0.49 - j * 0.29,
          1.11,
          0.125,
          0.21,
          s * 0.1,
          s * (j - 1) * 0.12,
        )
    }
    birds.push(m.finish())
  }
  return (t) =>
    birds.forEach((bird, i) => {
      const a = t * 0.21 + i * 2
      bird.position.set(137 * Math.sin(a), 19 * i + 21 * Math.sin(a * 2), 94 * Math.cos(a))
      bird.rotation.set(0, Math.atan2(137 * Math.cos(a), -94 * Math.sin(a)), 0.39 + 0.17 * Math.sin(a), 'YXZ')
    })
}

function dolphins(root) {
  const pod = []
  for (let i = 0; i < 5; i++) {
    const m = model(root)
    const blue = 0x3887b3
    m.oval(blue, 0, 0, 0, 0.59, 0.67, 2.56)
    m.oval(cream, 0, -0.26, 0.25, 0.49, 0.48, 2)
    m.oval(blue, 0, 0, 2.28, 0.23, 0.23, 0.84)
    m.oval(blue, 0, 0.59, -0.32, 0.1, 0.61, 0.31)
    for (const s of [-1, 1]) {
      m.oval(blue, s * 0.63, 0, -2.24, 0.87, 0.16, 0.33, 0, s * 0.36)
      m.oval(blue, s * 0.64, -0.16, 0.4, 0.83, 0.12, 0.25, s * -0.32, s * 0.47)
    }
    const wake = new T.Group()
    root.add(wake)
    ripples(wake, [[0, 0, 3, 6]])
    pod.push([m.finish(), wake])
  }
  return (t) =>
    pod.forEach(([body, wake], i) => {
      const a = t * 0.073 - i * 0.073,
        r = 128 + i * 7
      const f = ((t + i * 0.32) % 2.8) - 1.4
      const y = 3.6 - 4.9 * f * f
      body.position.set(r * Math.sin(a), y, r * Math.cos(a))
      body.rotation.set(Math.atan2(9.8 * f, r * 0.073), a + Math.PI / 2, 0, 'YXZ')
      wake.position.set(body.position.x, 0, body.position.z)
      wake.rotation.y = body.rotation.y
      wake.scale.setScalar(0.56 + 0.71 * Math.exp(-y * y * 0.26))
    })
}

export function islandLife(scene) {
  const sites = []
  function site(x, y, z, radius, label, build) {
    const root = new T.Group()
    root.position.set(x, y ?? height(x, z), z)
    scene.add(root)
    const pose = build(root)
    sites.push({ root, pose, label, radius })
  }
  shipping(site)
  site(chapel[0], null, chapel[1], 70, 'Hill chapel', sanctuary)
  site(ruins[0], null, ruins[1], 56, 'Ruins', arcade)
  const lip = valleys.find((v) => v.name === 'Mirror Tarn').sections.find((p) => p.d === 318)
  site(lip.x, lip.y, lip.z, 80, 'Dam', spillway)
  for (const [x, z, kind] of meadows) site(x, null, z, 40, null, (root) => herd(root, kind))
  site(4421, 0, 27, 60, null, flamingos)
  site(-1070, 714, -5940, 180, null, eagles)
  site(-550, 452, -7670, 180, null, eagles)
  for (const [x, z] of fishingGrounds) site(x, 0, z, 200, null, dolphins)
  return {
    update(camera, time) {
      for (const { root, pose, label } of sites) {
        root.visible = root.position.distanceToSquared(camera) < (label ? 3100 : 1350) ** 2
        if (root.visible) pose?.(time)
      }
    },
    solids(s, visit) {
      for (const { root, pose, label, radius } of sites) {
        if (!label || root.position.distanceToSquared(s) > radius ** 2) continue
        root.visible = true
        pose?.(s.time + (s.parkedTime || 0))
        visit(root, label)
      }
    },
  }
}
