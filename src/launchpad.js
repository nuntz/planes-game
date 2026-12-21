import { Color } from 'three'
import { vapor } from './vapor.js'
import { landmarkModel as model, enamel, cream, ink, coral, gold, light } from './models.js'
import { site } from './terrainSites.js'
import { TAU, clamp, random } from './world.js'

export function rocket(root) {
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
    8,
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
  const steel = 0x475972,
    orange = 0xf67924,
    white = 0xfff6de
  base.drum(ink, 0, 11, 0, 85, 85, 3, 36)
  base.drum(0x778395, 0, 13, 0, 81, 82, 2, 36)
  base.drum(steel, 0, 14, 0, 47, 47, 1, 24)
  base.ring(cream, 0, 14.25, 0, 59, 1.5, Math.PI / 2)
  for (let i = 0; i < 32; i++) {
    const a = (i * TAU) / 32
    base.box(i % 2 ? gold : ink, 45 * Math.sin(a), 14.65, 45 * Math.cos(a), 8.85, 0.5, 4, 0, a)
    if (i % 4 === 0) base.oval(light, 78 * Math.sin(a), 14.8, 78 * Math.cos(a), 1.5, 1, 1.5)
  }
  base.box(ink, 0, 14.65, 0, 38, 1, 75)
  for (const s of [-1, 1]) {
    base.box(orange, 21 * s, 15, 0, 3, 1, 74)
    for (const k of [-1, 1]) {
      base.box(ink, 22 * s, 19, 10 * k, 10, 10, 9)
      base.box(gold, 22 * s, 24, 10 * k, 11, 2, 10)
    }
    base.drum(ink, s * 38, 44, 49, 0.6, 1.4, 60)
    base.oval('*ff5c47', s * 38, 74, 49, 1.6, 1.6, 1.6)
    for (const x of [-66, -49]) {
      base.box(coral, x, 82, s * 8, 3, 136, 3)
      for (let j = 0; j < 4; j++) base.box(white, x, 25 + j * 34, s * 8, 3.2, 16, 3.2)
    }
    for (let i = 0; i < 8; i++) {
      const y = 14 + i * 17
      base.beam(white, [-65, y, s * 8], [-50, y + 17, s * 8], 0.74)
      base.beam(coral, [-50, y, s * 8], [-65, y + 17, s * 8], 0.74)
      base.beam(steel, [-57 + s * 8, y, -8], [-57 + s * 8, y + 17, 8], 0.83)
      if (s === 1) base.box(steel, -57.5, y + 17, 0, 22, 1.8, 20)
    }
    base.beam(steel, [-65, 151, s * 7], [-65, 165, s * 7], 0.45)
    base.oval('*ff5545', -65, 165, s * 7, 1, 1, 1)
  }
  // The two access bridges swing away before ignition, clearing the boosters.
  const arms = []
  for (const y of [82, 116]) {
    const arm = model(root, -48, y, 0)
    const length = y === 82 ? 31 : 33
    arm.box(ink, length / 2, 0, 0, length, 2, 9)
    for (const s of [-1, 1]) {
      arm.box(gold, length / 2, 5, 4 * s, length, 0.8, 0.8)
      for (let j = 0; j < 6; j++)
        arm.beam(
          cream,
          [(j * length) / 6, (j % 2) * 5, 4 * s],
          [((j + 1) * length) / 6, (1 - (j % 2)) * 5, 4 * s],
          0.52,
        )
    }
    arm.finish(true).name = 'Access bridge'
    arms.push(arm.group)
  }
  // A flared bell, ribbed interstage and tapered crew capsule.
  r.turn(ink, 0, 0, 0, [[21, 6], [15.5, 11], [15.5, 12], [17, 12], [21, 9], [26, 7]], 40)
  r.drum(steel, 0, 27, 0, 17, 10, 9, 24)
  // Match the shoulder and nose rings exactly to avoid overlapping paint.
  const sections = 48
  r.turn(white, 0, 0, 0, [[29, 17], [104, 16]], sections)
  for (const y of [32, 63, 99]) r.drum(y === 63 ? steel : coral, 0, y, 0, 17.2, 17.2, 4, 24)
  for (let i = 0; i < 12; i++) {
    const a = (TAU * i) / 12
    r.box(i % 2 ? white : ink, 16.5 * Math.sin(a), 55, 16.5 * Math.cos(a), 4.4, 12, 1, 0, a)
  }
  for (const s of [-1, 1]) {
    // Paired strap-on boosters with a swept stabiliser on the outer edge.
    const x = s * 23
    r.drum(ink, x, 20, 0, 3.8, 6, 9)
    r.drum(white, x, 42.75, 0, 7, 7, 38.5, 32)
    r.turn(coral, x, 0, 0, [[62, 7], [65, 6.8], [69, 5.9], [73, 4.4], [76, 2.7], [78, 1.1], [78.4, 0]])
    for (const y of [26, 53]) r.drum(coral, x, y, 0, 7.25, 7.25, 4)
    // A thick root blends into the booster and narrows to a rounded tip.
    r.panels(16, 12, (u, v) => {
      const a = TAU * u
      const chord = (3.5 + 11 * (1 - v) ** 1.6) * Math.sqrt(1 - v ** 12)
      return [x + s * (5 + 11 * v), 18 + chord * (1 + Math.cos(a)), (2.2 - v) * Math.sin(a) * Math.sqrt(1 - v)]
    }, (_, j) => j === 9 ? white : coral)
    r.drum(ink, 0, 81, s * 15, 10, 10, 5, 24, 0, Math.PI / 2)
    r.ring(gold, 0, 81, s * 18, 8.1, 1)
    r.oval(0x126a98, 0, 81, s * 18, 7.3, 7.3, 2.3)
    r.oval('*9fefff', -2, 83, s * 20, 3, 2, 0.45, -0.4)
  }
  // Keep the racing stripe flush with the ogive, including in silhouette.
  const nose = [[104, 16], [108, 15.9], [112, 15.5], [116, 14.8], [121, 13.4],
    [126, 11.5], [131, 9.1], [135, 6.6], [139, 3.6], [141, 1.6], [141.5, 0]]
  r.panels(sections, nose.length - 1, (u, v) => {
    const [y, radius] = nose[Math.round(v * (nose.length - 1))]
    return [radius * Math.sin(TAU * u), y, radius * Math.cos(TAU * u)]
  }, (_, j) => j === 2 ? white : coral)
  r.drum(steel, 0, 145, 0, 0.5, 1.1, 9, 8)
  const flame = model(r.group, 0, 16, 0)
  for (const x of [-23, 0, 23]) {
    const size = x === 0 ? 1 : 0.52
    const jet = (color, points) =>
      flame.turn(color, x, 0, 0, points.map(([y, r]) => [y * size, r * size]))
    jet('*ff7621', [[-58, 0], [-40, 3], [-25, 7], [-14, 9], [0, 10]])
    jet(light, [[-32, 0], [-22, 8.4], [-14, 10.5], [-6, 11], [0, 10]])
    jet('*72edff', [[-14, 0], [-9, 11.3], [-4, 12], [0, 11]])
  }
  flame.finish().name = 'Exhaust'
  flame.group.userData.effect = true
  const rng = random(183)
  for (let i = 0; i < 9; i++) {
    const cloud = vapor(7)
    root.add(cloud)
    for (let j = 0; j < 7; j++) {
      const a = (TAU * j) / 7
      cloud.setPuff(
        j,
        15 * Math.cos(a),
        rng() * 11,
        15 * Math.sin(a),
        23 + rng() * 8,
        new Color(j % 2 ? 0xffe4c7 : cream),
        0.87,
      )
    }
    cloud.userData.site = true
    smoke.push(cloud)
  }
  base.finish(true)
  r.finish(true, enamel).name = 'Rocket'
  return (t, sky) => {
    const release = clamp((t - 6) / 3.5)
    for (const arm of arms) arm.rotation.y = -1.35 * release * release * (3 - 2 * release)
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
        14 + i * i * 0.76 + age * 1.3,
        (sky?.windZ || 0) * age + Math.sin(i * 2) * age * 4,
      )
    })
  }
}
