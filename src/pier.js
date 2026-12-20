import { ripples } from './ripples.js'
import { model, cream, ink, gold, coral, teal, blue, light } from './models.js'
import { TAU, random } from './world.js'
import { windowColor } from './lighting.js'

const timber = 0x814534,
  deck = 14

function kiosk(m, x, y, z, c) {
  m.box(cream, x, y + 3, z, 13, 6, 9)
  for (const s of [-1, 1]) {
    m.box(c, x, y + 7.2, z + s * 2.7, 15, 0.7, 6.5, 0, 0, s * 0.5)
    m.box(timber, x + s * 6, y + 3, z + 4.5, 0.6, 6, 0.6)
    m.box(windowColor, x, y + 3.6, z + s * 4.55, 9, 3, 0.2)
    m.box(c, x, y + 2, z + s * 4.9, 11, 0.6, 1.4)
  }
  m.drum(c, x, y + 7.4, z, 0, 7.8, 3, 4)
  for (let i = -4; i <= 4; i++)
    m.box(i % 2 ? cream : c, x + i * 1.4, y + 5, z + 5.8, 1.4, 0.45, 3.4, 0, 0, 0.31)
}

function promenade(m, start, end, halfWidth, approach = false) {
  const n = Math.ceil((end - start) / 12),
    step = (end - start) / n
  m.box(timber, (start + end) / 2, deck - 1.4, 0, end - start, 2, halfWidth * 2)
  for (let i = 0; i < n * 5; i++) {
    m.box(
      [0xe6a564, 0xf6be7b, 0xedb273][i % 3],
      start + ((i + 0.5) * step) / 5,
      deck - 0.29,
      0,
      step / 5,
      0.58,
      halfWidth * 2,
    )
  }
  for (const side of [-1, 1]) {
    const z = side * (halfWidth - 1)
    for (let i = 0; i <= n; i++) {
      const x = start + step * i
      m.drum(timber, x, 4, z, 1, 1.25, 22, 8)
      m.drum(cream, x, 15, z, 1.05, 1.05, 0.55, 8)
      if (i < n) {
        m.beam(timber, [x, 3, z], [x + step, 12, z], 0.55)
        m.beam(timber, [x, 12, z], [x + step, 3, z], 0.55)
        if (!approach) m.box(timber, x, 11.5, 0, 2, 2, 2 * halfWidth)
      }
      if (i % 2 === 0) {
        m.drum(ink, x, 17, z, 0.18, 0.33, 6, 6)
        m.oval(light, x, 20, z, 0.84, 1, 0.84)
        m.drum(ink, x, 21, z, 0.15, 1.1, 0.7, 8)
      }
    }
    for (const y of [14.6, 15.5]) m.box(cream, (start + end) / 2, y, z, end - start, 0.22, 0.26)
  }
}

// The approach ends on the low sand saddle west of the bay. The ticket
// court and steps overlap dry land even at the coarsest terrain detail.
function approach(root) {
  const m = model(root)
  promenade(m, -203, -80, 8, true)
  m.box(0xa77b62, -208, 4, 1, 38, 19, 30)
  m.box(0xffcf87, -208, 13.6, 1, 39, 0.8, 31)
  for (let i = 0; i < 8; i++) m.box(0xcf9565, -227 - i, 12.9 - i * 0.42, 0, 2, 2, 14)
  kiosk(m, -210, 14, -8, teal)
  kiosk(m, -211, 14, 10, coral)
  for (const s of [-1, 1]) {
    m.drum(teal, -183, 19, s * 6, 0.7, 1, 10)
    m.box(gold, -183, 24, s * 6, 2, 1, 2)
  }
  m.box(coral, -183, 23, 0, 1.6, 3, 13)
  for (let k = -2; k <= 2; k++) m.oval(light, -182, 23, 2.4 * k, 0.35, 0.75, 0.75)
  // Strings of pennants along the walk.
  for (const s of [-1, 1])
    for (let i = 0; i < 5; i++) {
      const start = -203 + (246 * i) / 11
      for (let j = 0; j < 8; j++) {
        const h = 19.5 - 1.8 * Math.sin((Math.PI * j) / 8)
        const next = 19.5 - 1.8 * Math.sin((Math.PI * (j + 1)) / 8)
        const x = start + (246 * j) / 88,
          z = s * 7
        m.beam(ink, [x, h, z], [x + 246 / 88, next, z], 0.09)
        m.patch([coral, cream, teal, gold][j % 4], 1, 1, (u, v) => [
          x + 1.3 + (u - 0.5) * 2 * (1 - v),
          h + (next - h) * u - 2.3 * v,
          z + 0.55 * v,
        ])
      }
    }
  m.finish(true).userData.site = true
}

// The fixed canopy shelters a revolving platform. Alternate mounts rise
// and fall in opposite phases, sliding along the full-height brass poles.
function carousel(root, pier) {
  promenade(pier, 80, 143, 31)
  pier.box(cream, 143, 15.4, 0, 0.45, 0.45, 60)
  const x = 111,
    turntable = model(root, x, deck, 0)
  pier.drum(0x873b3a, x, 15, 0, 24, 25, 2, 32)
  turntable.drum(gold, 0, 2.55, 0, 23, 23, 1.1, 32)
  turntable.drum(cream, 0, 3.35, 0, 22.6, 22.6, 0.5, 32)
  pier.drum(teal, x, 28, 0, 7, 7, 25, 16)
  pier.drum(coral, x, 39, 0, 25, 25, 5, 32)
  for (const y of [37, 41]) pier.ring(gold, x, y, 0, 25.1, 0.62, Math.PI / 2)
  const horses = []
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16,
      c = Math.cos(a),
      s = Math.sin(a)
    pier.patch(i % 2 ? coral : cream, 3, 3, (u, v) => {
      const theta = ((i + u) * TAU) / 16
      return [x + 26 * v * Math.sin(theta), 55 - 14 * v - 2 * Math.sin(Math.PI * v), 26 * v * Math.cos(theta)]
    })
    pier.oval(light, x + 25 * c, 39, 25 * s, 1, 1, 1)
    pier.drum(gold, x + 7 * s, 27, 7 * c, 0.56, 0.56, 20, 6)
    if (i % 2) continue
    const color = [cream, 0xbd5a2b, cream, 0x714434][(i / 2) % 4]
    turntable.drum(gold, 16 * s, 13, 16 * c, 0.32, 0.32, 23, 7)
    const horse = model(turntable.group, 16 * s, 11, 16 * c)
    horse.group.rotation.y = a
    horse.oval(color, 0, 0, 0, 4.3, 1.85, 1.55)
    horse.oval(color, 3, 2, 0, 1.2, 3, 1.25, -0.4)
    horse.oval(color, 4.6, 4, 0, 2.1, 1.1, 1.1, -0.2)
    horse.oval(ink, -4, -0.8, 0, 2.4, 0.75, 0.9, 0.48)
    horse.box(i % 4 ? teal : coral, -0.5, 0.5, 0, 3, 2.8, 3.3)
    for (const k of [-1, 1]) {
      horse.oval(ink, 4.4, 4.4, k, 0.32, 0.32, 0.32)
      horse.drum(color, 3.8, 5.4, 0.54 * k, 0, 0.46, 1.6, 5)
      for (const j of [-1, 1]) horse.box(color, j * 3, -2.4, k * 0.87, 0.84, 4, 0.77, 0.48 * j)
    }
    horse.finish(true).name = 'Horse'
    horses.push(horse.group)
  }
  pier.drum(gold, x, 55, 0, 0.5, 3, 5)
  pier.drum(gold, x, 60, 0, 0.32, 0.32, 10)
  pier.patch(teal, 5, 1, (u, v) => [x + 11 * u, 64 - 6 * v - u, 1.2 * Math.sin(6 * u)])
  turntable.finish(true).name = 'Carousel'
  return (t) => {
    turntable.group.rotation.y = 0.28 * t
    horses.forEach((horse, i) => (horse.position.y = 10.5 + 1.65 * Math.sin(1.9 * t + i * Math.PI)))
  }
}

export function pier(root) {
  approach(root)
  const wash = []
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 14; i++) wash.push([-80 + (i * 160) / 14, s * 30, 5])
    for (let i = 1; i <= 6; i++) wash.push([80 + i * 10.5, s * 30, 5])
    for (let i = 2; i < 11; i++) wash.push([-203 + (i * 123) / 11, s * 7, 4])
  }
  ripples(root, wash)
  const m = model(root),
    wheel = model(root, 0, 77, 0),
    cabins = []
  promenade(m, -80, 80, 31)
  const spin = carousel(root, m)
  for (const s of [-1, 1]) {
    for (const z of [-20, 20]) {
      kiosk(m, 66 * s, deck, z, z < 0 ? teal : coral)
      m.drum(ink, 80 * s, 5, z, 1.1, 1.35, 23, 8)
      m.box(cream, 79.6 * s, 15.4, z, 0.38, 0.38, 21)
    }
    for (const k of [-1, 1]) {
      m.box(ink, s * 30, 15, k * 12, 9, 2.5, 8)
      m.beam(teal, [s * 30, 16, k * 12], [0, 77, k * 9], 2.1)
      m.beam(cream, [s * 30, 16, k * 14], [0, 77, k * 11], 0.62)
      m.beam(teal, [s * 30, 16, k * 12], [s * 20, 16, -k * 12], 1.1)
    }
    wheel.ring(coral, 0, 0, s * 5, 55, 1.05)
    wheel.ring(gold, 0, 0, s * 5, 51, 0.68)
    wheel.ring(light, 0, 0, s * 5.8, 55, 0.3)
    wheel.drum(coral, 0, 0, s * 11, 8, 8, 2, 24, 0, Math.PI / 2)
    wheel.drum(gold, 0, 0, s * 12.2, 6, 6, 1, 16, 0, Math.PI / 2)
    wheel.oval(light, 0, 0, s * 13, 3, 3, 1)
    // Boarding platform clear of the moving cars.
    m.box(teal, 0, 15, s * 10, 30, 2, 9)
    for (let i = 0; i < 5; i++) m.box(cream, 0, 14.8 - i * 0.2, s * (15 + i), 14, 2, 1.1)
    for (const x of [-12, 12]) m.box(gold, x, 17, s * 10, 1, 2, 9)
  }
  m.drum(ink, 0, 77, 0, 4, 4, 23, 16, 0, Math.PI / 2)
  const count = 20
  for (let i = 0; i < count; i++) {
    const a = (i * TAU) / count
    const point = (r, z, offset = 0) => [r * Math.cos(a + offset), r * Math.sin(a + offset), z]
    for (const s of [-1, 1]) {
      wheel.beam(cream, [0, 0, s * 8], point(51, s * 5), 0.54)
      for (const k of [-1, 1])
        wheel.beam(coral, point(55, s * 5), point(51, s * 5, (k * Math.PI) / count), 0.48)
      wheel.oval(light, ...point(55, s * 6), 0.9, 0.9, 0.9)
    }
    for (const s of [-1, 1]) {
      wheel.patch(i % 2 ? gold : coral, 1, 1, (u, v) => point(7 + 10 * v, s * 9.6, (u - 0.5) * 0.3 * (1 - v)))
    }
    wheel.beam(ink, point(55, -5), point(55, 5), 0.6)
    const cab = model(wheel.group, ...point(55, 0)),
      color = [gold, blue, coral, teal, 0xf56b98][i % 5]
    cab.drum(color, 0, -5, 0, 4.1, 3, 2, 10)
    cab.drum(windowColor, 0, -2.8, 0, 3.7, 3.9, 2.5, 10)
    cab.drum(color, 0, -1, 0, 2.4, 4.4, 1.3, 10)
    for (let j = 0; j < 6; j++)
      cab.drum(cream, 3.85 * Math.cos((TAU * j) / 6), -2.75, 3.85 * Math.sin((TAU * j) / 6), 0.17, 0.17, 3, 5)
    cabins.push(cab.finish())
  }
  const rng = random(819)
  for (const s of [-1, 1])
    for (const k of [-1, 1]) {
      const x = s * 47,
        z = k * 20
      m.drum(ink, x, 16, z, 0.18, 0.18, 4)
      m.drum(cream, x, 15, z, 2.3, 2.3, 0.3)
      for (let j = 0; j < 10; j++)
        m.patch(j % 2 ? cream : s > 0 ? coral : teal, 1, 1, (u, v) => [
          x + v * 5 * Math.sin(((j + u) * TAU) / 10),
          19 - 2 * v,
          z + v * 5 * Math.cos(((j + u) * TAU) / 10),
        ])
    }
  for (let i = 0; i < 52; i++) {
    const x = i < 20 ? -190 + rng() * 135 : (rng() - 0.5) * 110,
      z = i < 20 ? 8 * rng() - 4 : (i % 2 ? 1 : -1) * (20 + 7 * rng())
    m.drum([coral, teal, blue, gold, ink][i % 5], x, 14.95, z, 0.5, 0.36, 1.9, 6)
    m.oval(0xf6b085, x, 16.15, z, 0.45, 0.45, 0.45)
  }
  m.finish(true)
  wheel.finish(true)
  return (t) => {
    spin(t)
    wheel.group.rotation.z = t * 0.035
    cabins.forEach((c, i) => (c.rotation.z = -t * 0.035 + 0.024 * Math.sin(t * 1.5 + i)))
  }
}
