import { ripples } from './ripples.js'
import { landmarkModel as model, enamel, pedestrian, cream, ink, gold, coral, teal, blue, light } from './models.js'
import { TAU, random } from './world.js'
import { windowColor } from './lighting.js'

const timber = 0x814534,
  deck = 14

function kiosk(m, x, y, z, c) {
  m.box(cream, x, y + 1.54, z, 6.5, 3.08, 4.5)
  for (const s of [-1, 1]) {
    m.box(c, x, y + 3.6, z + s * 1.35, 7.5, 0.35, 3.25, 0, 0, s * 0.5)
    m.box(timber, x + s * 3, y + 1.5, z + 2.25, 0.3, 3, 0.3)
    m.box(windowColor, x, y + 1.8, z + s * 2.27, 4.5, 1.5, 0.1)
    m.box(c, x, y + 1, z + s * 2.45, 5.5, 0.3, 0.7)
  }
  for (const side of [-1, 1])
    m.patch(cream, 1, 1, (u, v) => [x + side * 3.24, y + 3 + 1.3 * v, z + (u - 0.5) * 4.5 * (1 - v)])
  for (let i = -4; i <= 4; i++)
    m.box(i % 2 ? cream : c, x + i * 0.7, y + 2.5, z + 2.9, 0.7, 0.23, 1.7, 0, 0, 0.31)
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
  for (let i = 0; i < 18; i++) m.box(0xcf9565, -227 - i * 0.43, 12.95 - i * 0.18, 0, 1, 2, 14)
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
          x + 1.3 + (u - 0.5) * 1.55 * (1 - v),
          h + (next - h) * u - 1.38 * v,
          z + 0.55 * v,
        ])
      }
    }
  m.finish(true).userData.site = true
}

function mount(turntable, angle, coat, mane, saddle) {
  const x = 20 * Math.sin(angle),
    z = 20 * Math.cos(angle)
  turntable.drum(gold, x, 15, z, 0.38, 0.38, 23, 7)
  const horse = model(turntable.group, x, 12, z)
  horse.group.rotation.y = angle
  horse.oval(mane, -4.8, -0.45, 0, 2.6, 0.87, 0.83, 0.46)
  horse.oval(mane, 2.16, 2.64, 0, 1.27, 3.25, 1.22, -0.52)
  horse.oval(coat, 0, 0, 0, 4.45, 2, 1.67)
  horse.oval(coat, 3.15, 2.13, 0, 1.45, 3.18, 1.3, -0.4)
  horse.oval(coat, 4.87, 4.28, 0, 2.33, 1.29, 1.18, -0.31)
  horse.oval(saddle, 6, 3.92, 0, 0.38, 1.22, 1.11, -0.31)
  horse.rounded(gold, -0.51, 0.56, 0, 3.8, 3.2, 3.55, 0.84)
  horse.rounded(saddle, -0.51, 0.95, 0, 3.55, 3.18, 3.68, 0.79)
  for (const k of [-1, 1]) {
    horse.oval(ink, 4.45, 4.64, k, 0.35, 0.35, 0.32)
    horse.oval(coat, 3.79, 5.45, 0.56 * k, 0.44, 0.98, 0.34, 0.22)
    horse.oval(gold, -0.51, 0.64, 1.84 * k, 0.72, 0.72, 0.17)
    // Stagger the hooves and bend the leading knee in a rising gallop.
    const side = k * 0.89
    const knee = [4.6, -1.34 + 0.98 * k, side]
    const front = [4.1 - k, -3.35 + 1.14 * k, side]
    const back = [-4.46 + 1.36 * k, -4.15 - 0.56 * k, side]
    horse.beam(coat, [2.31, 0, side], knee, 0.59)
    horse.beam(coat, knee, front, 0.47)
    horse.beam(coat, [-2.61, 0, side], back, 0.59)
    for (const hoof of [front, back]) horse.drum(mane, ...hoof, 0.58, 0.72, 0.98, 6)
  }
  return horse.finish(true, enamel)
}

// The fixed canopy shelters a revolving platform. Alternate mounts rise
// and fall in opposite phases, sliding along the full-height brass poles.
function carousel(root, pier) {
  promenade(pier, 80, 143, 31)
  pier.box(cream, 143, 15.4, 0, 0.45, 0.45, 60)
  // Keep the mounts near the outer edge and the eaves high so pilots
  // looking down across the plaza can see the gallop under the canopy.
  const ride = model(root, 111, deck, 0)
  ride.group.scale.setScalar(0.52)
  const turntable = model(ride.group)
  ride.drum(0x873b3a, 0, 1, 0, 24, 25, 2, 32)
  turntable.drum(gold, 0, 2.55, 0, 24, 24, 1.1, 32)
  turntable.drum(cream, 0, 3.35, 0, 23.7, 23.7, 0.5, 32)
  ride.drum(teal, 0, 14, 0, 7, 7, 25, 16)
  ride.drum(coral, 0, 27, 0, 22, 22, 3, 32)
  for (const y of [25.5, 28.5]) ride.ring(gold, 0, y, 0, 22.1, 0.61, Math.PI / 2)
  const horses = []
  const liveries = [
    [cream, ink, coral],
    [0xe77539, 0x692c36, teal],
    [0xffcc52, 0xab3426, blue],
    [0xf8ffff, blue, 0xe82b72],
  ]
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16,
      c = Math.cos(a),
      s = Math.sin(a)
    ride.oval(light, 22 * c, 27, 22 * s, 1, 1, 1)
    ride.drum(gold, 7 * s, 14.5, 7 * c, 0.56, 0.56, 22, 6)
    if (i % 2) continue
    const horse = mount(turntable, a, ...liveries[(i / 2) % liveries.length])
    horse.name = 'Horse'
    horses.push(horse)
  }
  ride.panels(96, 12, (u, v) => {
    const a = TAU * u
    const pleat = 0.5 - 0.5 * Math.cos(a * 16)
    const y = 41 - 13 * v - 2 * Math.sin(Math.PI * v) - pleat * v ** 6
    return [23 * v * Math.sin(a), y, 23 * v * Math.cos(a)]
  }, (i) => Math.floor(i / 6) % 2 ? coral : cream)
  ride.drum(gold, 0, 41, 0, 0.5, 3, 5)
  ride.drum(gold, 0, 46, 0, 0.32, 0.32, 10)
  ride.patch(teal, 5, 1, (u, v) => [11 * u, 50 - 6 * v - u, 1.2 * Math.sin(6 * u)])
  ride.finish(true, enamel)
  const fence = 16
  for (let i = 0; i < 8; i++)
    pier.box(i % 2 ? cream : coral, 98.35 - 0.38 * i, deck + 0.11 * (8 - i), 0, 0.74, 0.22 * (8 - i), 4)
  for (const side of [-1, 1]) {
    kiosk(pier, 111, deck, side * 23, side < 0 ? gold : teal)
    for (let j = 0; j < 17; j++) {
      const a = ((j + 0.5) * Math.PI) / 18
      const px = 111 + fence * Math.cos(a),
        pz = side * fence * Math.sin(a)
      pier.drum(teal, px, deck + 0.55, pz, 0.1, 0.1, 1.1, 6)
      if (j !== 16)
        pier.beam(
          cream,
          [px, deck + 1, pz],
          [111 + fence * Math.cos(a + Math.PI / 18), deck + 1, side * fence * Math.sin(a + Math.PI / 18)],
          0.07,
        )
    }
  }
  turntable.finish(true).name = 'Carousel'
  return (t) => {
    turntable.group.rotation.y = 0.28 * t
    horses.forEach((horse, i) => (horse.position.y = 12 + 2 * Math.sin(1.9 * t + i * Math.PI)))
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
  const axle = 74.6
  const m = model(root),
    wheel = model(root, 0, axle, 0),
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
      m.beam(teal, [s * 30, 16, k * 12], [0, axle, k * 9], 2.1)
      m.beam(cream, [s * 30, 16, k * 14], [0, axle, k * 11], 0.62)
      m.beam(teal, [s * 30, 16, k * 12], [s * 20, 16, -k * 12], 1.1)
    }
    wheel.ring(coral, 0, 0, s * 5, 55, 1.05)
    wheel.ring(gold, 0, 0, s * 5, 51, 0.68)
    wheel.ring(light, 0, 0, s * 5.8, 55, 0.3)
    wheel.drum(coral, 0, 0, s * 11, 8, 8, 2, 24, 0, Math.PI / 2)
    wheel.drum(gold, 0, 0, s * 12.2, 6, 6, 1, 16, 0, Math.PI / 2)
    wheel.oval(light, 0, 0, s * 13, 3, 3, 1)
    // Boarding platform clear of the moving cars.
    m.box(teal, 0, 15, s * 7.3, 30, 2, 9)
    for (let i = 0; i < 5; i++) m.box(cream, 0, 14.8 - i * 0.2, s * (12 + i), 14, 2, 1.1)
    for (const x of [-12, 12]) m.box(gold, x, 17, s * 7.3, 1, 2, 9)
  }
  m.drum(ink, 0, axle, 0, 4, 4, 23, 16, 0, Math.PI / 2)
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
      wheel.patch(i % 2 ? gold : coral, 4, 6, (u, v) => {
        const width = (1 + 0.48 * Math.sin(Math.PI * v)) * Math.sqrt(1 - v)
        return point(7 + 10 * v, s * (9.6 + Math.sin(Math.PI * u)), (u - 0.5) * 0.29 * width)
      })
    }
    // Hang the pods inside the rim. At the bottom of the wheel this
    // leaves 7.6 m between the suspension bar and the boarding deck.
    wheel.beam(ink, point(51, -5), point(51, 5), 0.6)
    const cab = model(wheel.group, ...point(51, 0)),
      color = [gold, blue, coral, teal, 0xf56b98][i % 5]
    cab.group.scale.setScalar(0.94)
    cab.drum(ink, 0, -0.65, 0, 0.55, 1.1, 1.4)
    cab.turn(color, 0, -1.15, 0, [
      [-6, 0], [-6, 2.4], [-5.7, 3.3], [-5, 3.9], [-4.2, 4.15], [-3.9, 4],
    ], 24)
    cab.turn(windowColor, 0, -1.15, 0, [[-4, 3.87], [-3, 3.95], [-2, 3.85], [-1.5, 3.68]], 24)
    cab.turn(color, 0, -1.15, 0, [
      [-1.7, 3.6], [-1.55, 4.37], [-1.22, 4.41], [-0.65, 3.8], [-0.25, 2.4], [0, 0],
    ], 24)
    for (let j = 0; j < 6; j++)
      cab.drum(cream, 3.94 * Math.cos((TAU * j) / 6), -3.9, 3.94 * Math.sin((TAU * j) / 6), 0.17, 0.17, 3, 5)
    cab.finish(true, enamel).name = 'Gondola'
    cabins.push(cab.group)
  }
  const rng = random(819)
  for (const s of [-1, 1])
    for (const k of [-1, 1]) {
      const x = s * 47,
        z = k * 20
      m.drum(ink, x, 15.49, z, 0.09, 0.09, 3)
      m.drum(cream, x, 14.76, z, 0.92, 0.92, 0.18)
      m.panels(40, 5, (u, v) => [
        x + v * 2 * Math.sin(TAU * u),
        17 - 0.72 * v * v - 0.14 * v ** 5 * Math.sin(5 * TAU * u) ** 2,
        z + v * 2 * Math.cos(TAU * u),
      ], (i) => Math.floor(i / 4) % 2 ? cream : s > 0 ? coral : teal)
    }
  for (let i = 0; i < 68; i++) {
    const x = i < 20 ? -190 + rng() * 135 : (rng() - 0.5) * 110,
      z = i < 20 ? 8 * rng() - 4 : (i % 2 ? 1 : -1) * (20 + 7 * rng())
    const angle = 0.33 + 0.34 * Math.floor((i - 52) / 2)
    const radius = i < 52 ? 0 : 17 + 1.5 * rng()
    pedestrian(
      m,
      i < 52 ? x : 111 + radius * Math.cos(angle),
      deck,
      i < 52 ? z : Math.sign(z) * radius * Math.sin(angle),
      [coral, teal, blue, gold, ink][i % 5],
      [0xf6b085, 0x965132, 0xbd7550][i % 3],
      i % 5 ? 1 : 0.74,
    )
  }
  m.finish(true)
  wheel.finish(true, enamel)
  return (t) => {
    spin(t)
    wheel.group.rotation.z = t * 0.035
    cabins.forEach((c, i) => (c.rotation.z = -t * 0.035 + 0.024 * Math.sin(t * 1.5 + i)))
  }
}
