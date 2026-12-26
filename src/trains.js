import * as T from 'three'
import { footprint } from './contactShadows.js'
import { model, enamel, ink, gold, cream, light, pedestrian } from './models.js'
import { wheelLine } from './routes.js'
import { windowColor } from './lighting.js'

const sides = [-1, 1]
const across = Math.PI / 2
const black = 0x142036,
  steel = 0x53647a,
  silver = 0xbacdd6
const jade = 0x00866c,
  pine = 0x064440,
  ruby = 0xd42132,
  wine = 0x82132b
const brass = 0xffbd37,
  glass = 0x103251
export const stackHeight = 4.7

// Horizontal sections of a carriage, from solebar to roof. Each row sets
// height, half width, nose position and the paint up to the next seam.
// The corners roll around the front so the livery follows the windscreen.
function shell(m, back, radius, rows) {
  const steps = 5
  const rings = [rows[0], ...rows, rows.at(-1)]
  m.panels(
    4 * steps,
    rings.length - 1,
    (u, v) => {
      const j = Math.round(v * (rings.length - 1))
      const [y, x, front] = rings[j]
      const i = Math.round(u * 4 * steps) % (4 * steps)
      const corner = Math.floor(i / steps)
      const a = (corner + (i % steps) / (steps - 1)) * across
      const r = Math.min(radius, x * 0.95)
      const cap = j === 0 || j === rings.length - 1
      const inset = cap ? 0 : 1
      const z = corner === 0 || corner === 3 ? front - r : back + r
      return [
        inset * ((corner < 2 ? x - r : r - x) + r * Math.sin(a)),
        y,
        (front + back) / 2 + inset * (z + r * Math.cos(a) - (front + back) / 2),
      ]
    },
    (_, j) => rings[j][3],
  )
}

function chassis(m, length, axles, drivers = false) {
  footprint(m.group, 4.4, length * 1.43)
  m.box(black, 0, 0.91, 0, drivers ? 1.26 : 1.9, 0.34, length)
  m.box(black, 0, 0.77, 0, 0.26, 0.19, length + 1.29)
  for (const end of sides) {
    m.box(steel, 0, 0.77, end * (length / 2 + 0.51), 0.45, 0.31, 0.28)
    m.box(black, 0, 0.77, end * (length / 2 + 0.62), 0.32, 0.34, 0.12)
  }
  for (const s of sides) {
    for (const z of axles) {
      const drive = drivers && Math.abs(z) < 4
      const r = drive ? driverRadius : 0.43
      m.drum(black, s * wheelLine, r, z, r, r, 0.19, drive ? 24 : 12, across)
      m.drum(silver, s * 0.88, r, z, r * 0.94, r * 0.94, 0.04, drive ? 24 : 12, across)
      m.drum(drive ? wine : ink, s * 0.91, r, z, r * 0.82, r * 0.82, 0.04, drive ? 24 : 12, across)
      if (!drive) {
        m.box(steel, s * 0.98, 0.61, z, 0.19, 0.46, 0.39)
        m.drum(black, s * 1.08, r, z, 0.15, 0.15, 0.12, 8, across)
      }
    }
    if (!drivers) {
      for (const end of sides) {
        const z = (end * (axles.at(-1) + axles[axles.length / 2])) / 2
        m.box(ink, s, 0.59, z, 0.18, 0.27, axles.at(-1) - axles[axles.length / 2] + 0.64)
      }
    }
  }
}

// A winged roundel shared by the island railways.
export function wings(m, x, y, z, color) {
  for (const s of sides) {
    for (let i = 0; i < 3; i++)
      m.box(
        color,
        x,
        y + 0.14 - i * 0.16,
        z + s * (0.94 - i * 0.15),
        0.04,
        0.105,
        1.29 - i * 0.3,
        0,
        0,
        -s * 0.11,
      )
  }
  m.drum(color, x, y, z, 0.42, 0.42, 0.06, 20, across)
  m.drum(ruby, x, y, z, 0.31, 0.31, 0.08, 20, across)
  m.box(cream, x, y, z, 0.1, 0.27, 0.27, 0, 0, Math.PI / 4)
}

function gangway(m, end) {
  m.box(black, 0, 2.15, end * 9.28, 1.25, 2.14, 0.78)
  for (const z of [9.14, 9.35, 9.56]) m.box(steel, 0, 2.15, end * z, 1.36, 2.2, 0.1)
}

export const driverRadius = 0.84
const drivers = [-3.3, -1.1, 1.1, 3.3]

// The two crank pins are a quarter turn apart. Each axle carries both
// wheels. The long coupling rods translate while the main rods also pivot.
function runningGear(body) {
  const m = model(body, 0, driverRadius, drivers[0], true)
  for (const s of sides) {
    for (let i = 0; i < 6; i++) m.box(ruby, s * 0.95, 0, 0, 0.07, 1.4, 0.1, 0, 0, (i * Math.PI) / 6)
    m.drum(brass, s * 0.98, 0, 0, 0.21, 0.21, 0.09, 12, across)
    m.box(ruby, s * 0.99, s > 0 ? 0 : 0.24, s > 0 ? 0.24 : 0, 0.1, s > 0 ? 0.22 : 0.62, s > 0 ? 0.62 : 0.22)
  }
  const axle = m.finish(true, enamel)
  axle.name = 'Driving axle'
  const wheels = drivers.map((z, i) => {
    if (i === 0) return axle
    const next = axle.clone()
    next.position.z = z
    body.add(next)
    return next
  })
  const rods = sides.map((s) => {
    const link = model(body)
    link.box(silver, s * 1.1, 0, 0, 0.12, 0.14, 6.62)
    for (const z of drivers) {
      link.drum(steel, s * 1.1, 0, z, 0.17, 0.17, 0.23, 12, across)
      link.drum(brass, s * 1.23, 0, z, 0.095, 0.095, 0.1, 10, across)
    }
    const main = model(body)
    main.box(silver, s * 1.32, 0, 2.06, 0.1, 0.15, 4.12)
    main.drum(ruby, s * 1.32, 0, 0, 0.17, 0.17, 0.14, 12, across)
    return { link: link.finish(true, enamel), main: main.finish(true, enamel) }
  })
  return (distance) => {
    const angle = distance / driverRadius
    for (const wheel of wheels) wheel.rotation.x = angle
    rods.forEach(({ link, main }, i) => {
      const phase = angle + i * across
      const rise = 0.42 * Math.cos(phase)
      const stroke = 0.42 * Math.sin(phase)
      link.position.set(0, driverRadius + rise, stroke)
      main.position.set(0, driverRadius + rise, 1.1 + stroke)
      main.rotation.x = Math.asin(rise / 4.12)
    })
  }
}

function steam(m) {
  chassis(m, 15, [-6, ...drivers, 5.85], true)
  // Jacket, smoke box, recessed door and brass headlamp.
  m.drum(jade, 0, 2.44, 0.5, 1.09, 1.09, 9.4, 24, 0, across)
  m.drum(black, 0, 2.44, 5.89, 1.13, 1.13, 2.42, 24, 0, across)
  for (const z of [-3.4, -1.32, 0.78, 2.88, 4.63, 7.06])
    m.drum(brass, 0, 2.44, z, 1.15, 1.15, 0.135, 24, 0, across)
  m.drum(steel, 0, 2.44, 7.16, 0.96, 1.04, 0.17, 24, 0, across)
  m.drum(black, 0, 2.44, 7.26, 0.85, 0.92, 0.14, 24, 0, across)
  m.drum(brass, 0, 2.45, 7.39, 0.49, 0.51, 0.29, 20, 0, across)
  m.drum(light, 0, 2.45, 7.55, 0.365, 0.365, 0.08, 20, 0, across)
  for (let j = 0; j < 12; j++) {
    const a = (Math.PI * j) / 6
    m.drum(silver, 0.77 * Math.sin(a), 2.44 + 0.77 * Math.cos(a), 7.35, 0.046, 0.046, 0.08, 6, 0, across)
  }
  m.turn(
    black,
    0,
    0,
    5.6,
    [
      [3.4, 0.54],
      [3.66, 0.39],
      [4.04, 0.38],
      [4.53, 0.72],
      [4.68, 0.71],
      [4.68, 0],
    ],
    24,
  )
  m.drum(brass, 0, 4.61, 5.6, 0.76, 0.73, 0.18, 24)
  m.drum(black, 0, stackHeight, 5.6, 0.57, 0.57, 0.014, 24)
  for (const z of [-2.29, -0.25]) {
    m.turn(
      z < -1 ? pine : brass,
      0,
      0,
      z,
      [
        [3.35, 0.6],
        [3.63, 0.49],
        [3.93, 0.49],
        [4.08, 0.43],
        [4.16, 0.25],
        [4.18, 0],
      ],
      16,
    )
    m.drum(brass, 0, 3.67, z, 0.52, 0.52, 0.11, 16)
  }
  m.turn(
    brass,
    0,
    0,
    2.04,
    [
      [3.55, 0.37],
      [3.68, 0.37],
      [3.79, 0.23],
      [4, 0.2],
      [4.08, 0],
    ],
    16,
  )
  // Slatted pilot, cylinder covers, handrails and a sweeping running board.
  m.box(ruby, 0, 1.19, 7.32, 2.93, 0.4, 0.48)
  m.box(brass, 0, 1.39, 7.36, 2.98, 0.08, 0.48)
  for (let i = -6; i <= 6; i++) {
    const z = 8.19 - Math.abs(i) * 0.09
    m.beam(ruby, [i * 0.22, 1.06, 7.35], [i * 0.235, 0.24, z], 0.063)
  }
  for (const s of sides) {
    m.beam(wine, [0, 0.23, 8.19], [1.46 * s, 0.23, 7.63], 0.115)
    m.drum(black, s * 0.97, 1.16, 7.66, 0.2, 0.2, 0.24, 12, 0, across)
    m.drum(pine, s * 1.13, 0.88, 5.41, 0.41, 0.41, 1.72, 16, 0, across)
    m.drum(brass, s * 1.13, 0.88, 6.27, 0.39, 0.42, 0.13, 16, 0, across)
    m.box(ruby, s * 1.15, 1.7, 1.19, 0.61, 0.18, 10.48)
    m.box(brass, s * 1.46, 1.73, 1.19, 0.04, 0.055, 10.48)
    m.beam(brass, [s * 1.12, 2.83, -3.93], [s * 1.12, 2.83, 6.87], 0.046)
    for (const z of [-3.4, 0.78, 4.63, 6.8]) m.box(brass, s * 1.06, 2.83, z, 0.19, 0.12, 0.11)
  }
  m.box(pine, 0, 1.74, -5.67, 2.84, 1.52, 3.65)
  m.box(brass, 0, 2.41, -5.67, 2.94, 0.1, 3.72)
  m.box(windowColor, 0, 3.15, -5.67, 2.8, 1.35, 3.61)
  for (const s of sides) {
    for (const z of [-7.43, -5.67, -3.91]) m.box(jade, s * 1.37, 3.15, z, 0.21, 1.42, 0.18)
    wings(m, s * 1.44, 1.79, -5.67, brass)
  }
  shell(m, -7.78, 0.25, [
    [3.78, 1.56, -3.53, brass],
    [3.87, 1.61, -3.53, wine],
    [3.98, 1.61, -3.53, ruby],
    [4.17, 1.43, -3.53, ruby],
    [4.33, 0.83, -3.53, ruby],
    [4.34, 0.8, -3.53, ruby],
  ])
  m.box(wine, 0, 4.34, -5.65, 1.21, 0.13, 1.75)
  m.box(ruby, 0, 4.42, -5.65, 1.32, 0.08, 1.83)
}

function tender(m) {
  chassis(m, 9, [-3.25, -1.66, 1.66, 3.25])
  m.box(pine, 0, 1.91, 0, 2.83, 1.82, 8.9)
  m.box(jade, 0, 1.93, 0, 2.85, 1.3, 8.93)
  for (const y of [1.23, 2.63]) m.box(brass, 0, y, 0, 2.89, 0.092, 8.98)
  for (const s of sides) {
    wings(m, s * 1.44, 1.93, 0, brass)
    m.box(pine, s * 1.28, 2.95, 0.45, 0.18, 0.39, 7.66)
  }
  m.box(black, 0, 2.87, 0.45, 2.55, 0.23, 7.64)
  for (let j = 0; j < 30; j++) {
    const x = (j % 3) - 1
    m.put(
      new T.DodecahedronGeometry(0.57),
      j % 2 ? 0x242638 : 0x343547,
      x * 0.74,
      3.08 - Math.abs(x) * 0.14,
      -2.78 + Math.floor(j / 3) * 0.72,
      j,
      j * 2,
    )
  }
  m.drum(brass, 0, 2.89, -3.87, 0.43, 0.43, 0.18)
}

function balcony(m, z, paint) {
  const end = Math.sign(z)
  m.box(paint, 0, 1.09, z - end * 0.72, 2.78, 0.18, 1.58)
  for (let j = -4; j <= 4; j++) m.box(brass, j * 0.33, 1.68, z, 0.061, 1.08, 0.065)
  m.box(brass, 0, 2.22, z, 2.75, 0.091, 0.09)
  for (const s of sides) {
    m.box(brass, s * 1.32, 2.22, z - end * 0.68, 0.09, 0.09, 1.4)
    m.box(paint, s * 1.25, 1.33, z, 0.38, 0.5, 0.27)
    if (end < 0) m.drum('*ff2414', s * 1.25, 1.39, z - 0.15, 0.14, 0.14, 0.08, 12, 0, across)
  }
}

function coach(m, observation) {
  const back = observation ? -7.44 : -9
  const center = (9 + back) / 2
  const length = 9 - back
  chassis(m, 18, [-7.05, -5.57, 5.57, 7.05])
  m.box(ink, 0, 0.77, 0, 2.26, 0.62, 7.8)
  m.box(wine, 0, 1.55, center, 2.91, 1.1, length)
  m.box(ruby, 0, 1.62, center, 2.94, 0.75, length)
  m.box(cream, 0, 2.95, center, 2.91, 1.62, length)
  for (const y of [1.2, 2.12, 3.68]) m.box(brass, 0, y, center, 2.99, 0.09, length)
  const count = observation ? 6 : 7
  for (let i = 0; i < count; i++) {
    const z = 6.51 - 2.17 * i
    m.box(wine, 0, 2.96, z, 2.95, 1.24, 1.89)
    m.box(windowColor, 0, 2.96, z, 2.97, 1.08, 1.73)
    m.box(brass, 0, 3.28, z, 3, 0.056, 1.79)
  }
  for (const z of [back + 0.74, 8.26]) {
    m.box(wine, 0, 2.39, z, 2.99, 2.68, 1.17)
    m.box(ruby, 0, 2.4, z, 3.01, 2.51, 0.97)
    m.box(windowColor, 0, 2.96, z, 3.04, 0.97, 0.73)
    m.box(steel, 0, 0.92, z, 3.09, 0.11, 1.23)
  }
  for (const s of sides) wings(m, s * 1.49, 1.66, center, brass)
  gangway(m, 1)
  if (observation) {
    balcony(m, -8.89, ruby)
    pedestrian(m, -0.77, 1.18, -8.36, gold, 0xbd7447, 0.87)
    pedestrian(m, 0.67, 1.18, -8.42, jade, 0xf3ba87, 0.81)
    m.box(windowColor, 0, 2.94, back, 2.57, 1.21, 0.09)
    for (const s of sides) m.box(brass, s * 0.43, 2.94, back, 0.09, 1.27, 0.13)
  } else gangway(m, -1)
  // Clerestory, raised vents and a rolled roof edge seen from above.
  shell(m, back - 0.15, 0.25, [
    [3.73, 1.57, 9.13, wine],
    [3.83, 1.58, 9.13, ink],
    [4.02, 1.49, 9.13, ink],
    [4.16, 1.16, 9.13, ink],
    [4.18, 1.09, 9.13, ink],
  ])
  if (observation) {
    // Curved glazing between the brass ribs of the observation dome.
    const arch = (u, z) => [1.17 * Math.sin(u), 4.03 + 0.61 * Math.cos(u), center + z]
    m.patch(windowColor, 12, 1, (u, v) => arch((u - 0.5) * 2.84, (v - 0.5) * 13.02))
    for (let i = -3.5; i <= 3.5; i++) {
      const rib = new T.TorusGeometry(1.17, 0.067, 6, 16, Math.PI).scale(1, 0.53, 1)
      m.put(rib, brass, 0, 4.03, center + i * 1.86)
      if (Math.abs(i) === 3.5) m.oval(ink, 0, 4.03, center + i * 1.86, 1.16, 0.61, 0.38)
    }
    return
  }
  m.box(glass, 0, 4.22, center, 1.58, 0.27, length - 2.7)
  m.box(brass, 0, 4.35, center, 1.8, 0.075, length - 2.49)
  m.box(0x396078, 0, 4.45, center, 1.78, 0.15, length - 2.43)
  for (const z of [-5.3, 0, 5.3]) {
    m.drum(ink, 0, 4.58, center + z, 0.27, 0.27, 0.16)
    m.drum(silver, 0, 4.68, center + z, 0.31, 0.38, 0.08)
  }
}

function radiator(m, y, z, r) {
  m.drum(steel, 0, y, z, r, r, 0.16, 24)
  m.drum(black, 0, y + 0.09, z, r * 0.88, r * 0.88, 0.05, 24)
  for (let i = 0; i < 5; i++) m.box(steel, 0, y + 0.12, z, r * 1.72, 0.04, r * 0.16, 0, (i * Math.PI) / 5)
  m.drum(silver, 0, y + 0.16, z, r * 0.23, r * 0.23, 0.12)
}

function diesel(m) {
  chassis(m, 20, [-8.1, -6.4, -4.7, 4.7, 6.4, 8.1])
  m.box(steel, 0, 0.78, 0, 2.53, 0.81, 6.9)
  m.box(ink, 0, 1.12, 0, 3.03, 0.26, 20)
  m.box(ruby, 0, 1.31, 0, 3.08, 0.13, 20.08)
  m.box(gold, 0, 2.47, -3.01, 2.22, 2.44, 12.65)
  m.box(ink, 0, 3.67, -3.05, 2.35, 0.36, 12.85)
  for (const z of [-7.86, -5.29, -2.72]) radiator(m, 3.9, z, 0.98)
  for (const z of [-0.36, 1.08]) {
    m.box(steel, 0, 3.92, z, 1.29, 0.29, 0.75)
    m.box(black, 0, 4.08, z, 1.09, 0.05, 0.56)
  }
  for (const s of sides) {
    m.box(ink, s * 1.12, 2.88, -5.84, 0.07, 1.12, 6.49)
    for (let j = 0; j < 14; j++) m.box(steel, s * 1.17, 2.87, -8.71 + j * 0.44, 0.08, 1.02, 0.17)
    wings(m, s * 1.13, 2.77, 0.33, ink)
    m.box(cream, s * 1.48, 2.36, -3.23, 0.07, 0.07, 12.84)
    for (let j = 0; j < 7; j++) m.box(cream, s * 1.48, 1.86, -9.6 + j * 2.12, 0.07, 1.05, 0.07)
  }
  shell(m, 2.86, 0.65, [
    [1.33, 1.43, 9.88, ink],
    [1.65, 1.54, 10.04, ruby],
    [1.92, 1.54, 10.04, cream],
    [2.11, 1.54, 10.04, gold],
    [2.62, 1.54, 9.97, gold],
    [2.91, 1.54, 9.62, gold],
    [3.08, 1.54, 8.81, glass],
    [4.01, 1.5, 8.12, ink],
    [4.11, 1.53, 8.18, ink],
    [4.28, 1.36, 7.95, ink],
    [4.41, 0.93, 7.84, ink],
  ])
  m.beam(gold, [0, 3.07, 8.84], [0, 4.03, 8.13], 0.071)
  for (const s of sides) {
    m.box(gold, s * 1.51, 3.56, 4.04, 0.13, 1.04, 2.21)
    m.box(gold, s * 1.51, 3.56, 6.37, 0.14, 1.06, 0.16)
    m.box(gold, s * 1.49, 3.56, 7.52, 0.14, 1.21, 0.17, 0, 0, -0.56)
    for (let j = 0; j < 3; j++) m.box(ink, s * 1.56, 2.55 + j * 0.19, 4.38, 0.05, 0.12, 1.7 - 0.27 * j)
    m.drum(ink, s * 0.65, 2.47, 10, 0.29, 0.29, 0.18, 16, 0, across)
    m.drum(light, s * 0.65, 2.47, 10.1, 0.21, 0.21, 0.08, 16, 0, across)
    m.box(ink, s * 0.63, 0.75, 9.95, 1.33, 0.79, 0.32, 0, s * 0.18)
    for (let j = 0; j < 3; j++)
      m.box(gold, s * (0.28 + j * 0.36), 0.75, 10.18 - j * 0.066, 0.16, 0.77, 0.05, -s * 0.31, s * 0.18)
  }
}

function boxcar(m) {
  const blue = 0x008e9a
  m.box(blue, 0, 2.59, 0, 2.85, 3.12, 16.39)
  for (let j = -7; j <= 7; j++) {
    if (Math.abs(j) >= 3) m.box(pine, 0, 2.59, j * 1.08, 3, 3.09, 0.13)
    m.box(steel, 0, 4.21, j * 1.08, 2.88, 0.09, 0.12)
  }
  m.box(silver, 0, 4.11, 0, 3.07, 0.13, 16.54)
  m.box(pine, 0, 2.51, 0, 3, 2.95, 4.52)
  m.box(blue, 0, 2.51, 0, 3.06, 2.73, 4.28)
  for (const s of sides) wings(m, s * 1.55, 2.51, 0, cream)
}

function tanker(m, dark) {
  const paint = dark ? ink : cream
  const stripe = dark ? gold : ruby
  m.drum(paint, 0, 2.54, 0, 1.46, 1.46, 14.22, 24, 0, across)
  for (const s of sides) {
    m.oval(paint, 0, 2.54, s * 7.08, 1.46, 1.46, 1.09)
    m.drum(stripe, 0, 2.54, s * 4.51, 1.49, 1.49, 0.68, 24, 0, across)
    m.box(steel, 0, 1.16, s * 4.51, 2.77, 0.42, 0.89)
    m.box(stripe, s * 1.48, 2.64, 2.23, 0.07, 0.67, 0.67, 0, 0, Math.PI / 4)
    for (const z of [-0.47, 0.47]) m.box(steel, s * 1.53, 2.71, z, 0.08, 2.84, 0.075)
    for (let j = 0; j < 8; j++) m.box(steel, s * 1.53, 1.46 + j * 0.36, 0, 0.08, 0.059, 0.94)
  }
  m.box(steel, 0, 4.04, 0, 3.16, 0.12, 1.64)
  m.drum(black, 0, 4.24, 0, 0.58, 0.58, 0.4, 16)
  m.drum(stripe, 0, 4.46, 0, 0.63, 0.63, 0.1, 16)
}

function timber(m) {
  m.box(0x934325, 0, 1.12, 0, 2.99, 0.22, 16.94)
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 3 - row; i++) {
      const x = (i - 1 + row * 0.5) * 0.93
      const y = 1.69 + row * 0.8
      const z = 7.7 + 0.38 * Math.sin(i + row * 4)
      m.drum(i % 2 ? 0x904426 : 0xaa5a2a, x, y, 0, 0.46, 0.46, z * 2, 12, 0, across)
      for (const s of sides) m.drum(0xffc77e, x, y, s * z, 0.39, 0.39, 0.06, 12, 0, across)
    }
  }
  for (const z of [-6.2, -2.1, 2.1, 6.2])
    for (const s of sides) {
      m.box(ink, s * 1.44, 2.03, z, 0.15, 2.09, 0.19)
      m.beam(ink, [s * 1.44, 2.36, z], [0, 3.94, z], 0.1)
    }
}

function caboose(m) {
  balcony(m, -8.41, ruby)
  balcony(m, 8.41, ruby)
  m.box(ruby, 0, 2.31, 0, 2.87, 2.66, 14.11)
  m.box(gold, 0, 2.02, 0, 2.94, 0.19, 14.24)
  for (const z of [-5.51, -3.64, 0.34, 2.28, 5.38]) {
    m.box(cream, 0, 2.81, z, 2.95, 1.12, 1.38)
    m.box(windowColor, 0, 2.81, z, 3, 0.96, 1.22)
  }
  for (const s of sides) {
    m.box(wine, 0, 2.24, s * 7.09, 1.12, 2.28, 0.12)
    m.box(windowColor, 0, 2.71, s * 7.16, 0.82, 0.91, 0.08)
    m.box(gold, s * 1.46, 1.43, 0, 0.05, 0.09, 14.02)
  }
  m.box(wine, 0, 3.63, 0, 3.12, 0.21, 14.51)
  m.box(ruby, 0, 3.76, 0, 3.03, 0.12, 14.45)
  m.box(ruby, 0, 4.11, -1.87, 2.59, 0.93, 3.52)
  m.box(windowColor, 0, 4.15, -1.87, 2.64, 0.57, 3.58)
  for (const s of sides)
    for (const z of [-3.6, -1.87, -0.14]) m.box(ruby, s * 1.29, 4.15, z, 0.18, 0.71, 0.15)
  m.box(gold, 0, 4.56, -1.87, 2.94, 0.09, 3.89)
  m.box(ink, 0, 4.68, -1.87, 3.01, 0.15, 3.97)
  m.drum(black, 0.59, 4.15, 5.3, 0.19, 0.19, 0.74)
  m.drum(steel, 0.59, 4.54, 5.3, 0.3, 0.3, 0.14)
}

const freight = [boxcar, (m) => tanker(m, false), (m) => tanker(m, true), timber, caboose]

export function train(root, steamLine) {
  const lengths = steamLine ? [15, 9, 18, 18, 18] : [20, 17, 17, 17, 17, 17]
  let distance = -lengths[0] / 2
  return lengths.map((length, i) => {
    const m = model(root, 0, 0, 0, true)
    if (steamLine) {
      if (i === 0) steam(m)
      else if (i === 1) tender(m)
      else coach(m, i === lengths.length - 1)
    } else if (i === 0) diesel(m)
    else {
      chassis(m, length, [-6.61, -5, 5, 6.61])
      freight[i - 1](m)
    }
    const offset = distance + length / 2
    distance += length + 1.3
    const body = m.finish(true, enamel)
    const drive = steamLine && i === 0 ? runningGear(body) : undefined
    drive?.(0)
    return { body, offset, axle: length / 2 - 1.7, drive }
  })
}

// Both motor cars use the same forward-facing shell. Reverse the rear
// meshes in local space, leaving the bogie frame aligned with the route.
export function localTrain(root, color) {
  // As on the loop lines the first car leads at increasing route distance.
  return [1, 0, -1].map((end) => {
    const m = model(root, 0, 0, 0, true)
    chassis(m, 18, [-7.05, -5.57, 5.57, 7.05])
    m.box(ink, 0, 0.81, 0, 2.42, 0.71, 8.2)
    const nose = (z) => (end ? z : 9)
    shell(m, -9, end ? 0.91 : 0.31, [
      [0.74, 1.17, nose(8.42), ink],
      [1, 1.41, nose(9.12), color],
      [1.32, 1.51, nose(9.39), color],
      [1.61, 1.51, nose(9.45), gold],
      [1.76, 1.51, nose(9.45), cream],
      [2.22, 1.51, nose(9.23), cream],
      [2.39, 1.51, nose(8.97), glass],
      [3.42, 1.51, nose(7.38), color],
      [3.55, 1.5, nose(7.16), color],
      [3.74, 1.44, nose(6.87), cream],
      [3.96, 1.16, nose(6.46), cream],
      [4.04, 0.75, nose(6.23), cream],
    ])
    for (let i = -4; i <= (end ? 2 : 4); i++) {
      const z = i * 1.78
      if (i === -3 || i === 2) {
        m.box(color, 0, 2.24, z, 3.07, 2.6, 1.46)
        m.box(windowColor, 0, 2.86, z, 3.1, 0.94, 1.17)
        m.box(ink, 0, 2.25, z, 3.12, 2.54, 0.064)
        m.box(silver, 0, 1.01, z, 3.14, 0.12, 1.53)
      } else m.box(windowColor, 0, 2.89, z, 3.05, 0.85, 1.56)
    }
    for (const s of sides) {
      for (let j = 0; j < 3; j++) m.box(color, s * 1.52, 1.99, 0.45 * j - 1.39, 0.04, 0.46, 0.24, 0, 0, -0.65)
    }
    gangway(m, -1)
    if (end) {
      for (const s of sides) {
        m.box(color, s * 1.52, 2.9, 5.09, 0.11, 1.29, 0.21, 0, 0, -0.55)
        m.box(ink, s * 0.77, 2.01, 9.3, 0.73, 0.31, 0.18, 0, s * 0.21, -0.39)
        m.box('*ffffff', s * 0.77, 2.01, 9.39, 0.58, 0.16, 0.08, 0, s * 0.21, -0.39)
      }
      m.box(color, 0, 4.04, -2.29, 1.73, 0.12, 10.3)
      for (const z of [-5.56, -3.4]) radiator(m, 4.16, z, 0.76)
      for (let j = 0; j < 6; j++) m.box(ink, 0, 4.13, -1.66 + j * 0.42, 1.43, 0.08, 0.21)
    } else {
      gangway(m, 1)
      for (let j = -3; j <= 3; j++) {
        m.box(color, 0, 4.04, j * 1.79, 2.15, 0.13, 1.65)
        m.box(windowColor, 0, 4.12, j * 1.79, 1.95, 0.08, 1.47)
      }
    }
    const body = m.finish(true, enamel)
    if (end < 0) for (const mesh of body.children) mesh.rotation.y = Math.PI
    let drive
    if (end) {
      const lamps = body.children.find((mesh) => mesh.material.isMeshBasicMaterial)
      lamps.name = 'Cab lamps'
      lamps.material = lamps.material.clone()
      drive = (_, sign) => lamps.material.color.setHex(sign === end ? 0xfff4bc : 0xff1c0a)
      drive(0, 1)
    }
    return { body, offset: -19.3 * end, axle: 6.3, drive }
  })
}
