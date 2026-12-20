import { model, ink, gold, cream, coral, light } from './models.js'
import { windowColor } from './lighting.js'

const tire = 0x20202f,
  silver = 0xbbc8cd,
  red = 0xc62428,
  green = 0x087268
const across = Math.PI / 2

// Local +Z is forward. Axle height equals the wheel radius above the rail.
function chassis(m, length, axles, driver = false) {
  m.box(tire, 0, 1.38, 0, 3.55, 0.65, length)
  m.box(ink, 0, 1, 0, 0.79, 0.5, length + 1.16)
  for (const z of axles) {
    const r = driver && Math.abs(z) < 4 ? 1.11 : 0.69
    for (const s of [-1, 1]) {
      m.drum(tire, 1.23 * s, r, z, r, r, 0.47, 10, across)
      m.drum(driver ? red : 0x647284, 1.49 * s, r, z, r * 0.73, r * 0.73, 0.09, 9, across)
    }
  }
}
function steam(m) {
  chassis(m, 15, [-6, -3.4, -1.1, 1.2, 3.5, 5.8], true)
  // Boiler, brass bands, firebox, flared chimney and bell.
  m.drum(green, 0, 3.56, 1.35, 1.64, 1.64, 11.2, 14, 0, across)
  m.drum(tire, 0, 3.56, 5.88, 1.69, 1.69, 2.55, 14, 0, across)
  for (const z of [-2.9, -0.52, 1.9, 4.58, 7.12]) m.drum(gold, 0, 3.56, z, 1.73, 1.73, 0.18, 14, 0, across)
  m.drum(tire, 0, 5.7, 5.6, 0.68, 0.55, 1.96)
  m.drum(tire, 0, 6.89, 5.6, 1.04, 0.63, 0.74)
  m.drum(gold, 0, 7.23, 5.6, 1.09, 1.09, 0.21)
  m.drum(gold, 0, 5.22, 0.65, 0.67, 0.7, 0.98)
  m.oval(gold, 0, 5.72, 0.65, 0.67, 0.35, 0.67)
  m.drum(gold, 0, 5.56, 3, 0.21, 0.53, 0.72)
  m.drum(gold, 0, 3.56, 7.27, 0.68, 0.68, 0.3, 10, 0, across)
  m.drum(light, 0, 3.56, 7.45, 0.51, 0.51, 0.14, 10, 0, across)
  m.box(red, 0, 1.74, 7.48, 4.4, 0.78, 0.58)
  m.box(green, 0, 3.88, -5.58, 4.45, 4.44, 3.86)
  m.box(windowColor, 0, 4.8, -5.58, 4.55, 1.87, 3.96)
  m.box(gold, 0, 3.65, -5.58, 4.63, 0.24, 4)
  for (const s of [-1, 1]) {
    for (const z of [-7.39, -5.58, -3.75]) m.box(green, 2.23 * s, 4.8, z, 0.25, 2, 0.25)
    m.box(red, s * 1.98, 2.26, 1.75, 0.54, 0.26, 10.8)
    m.box(silver, s * 1.61, 1.08, 0, 0.18, 0.24, 7.5)
    m.box(tire, s * 1.72, 1.33, 5, 0.9, 1.31, 1.99)
  }
  m.box(tire, 0, 6.26, -5.6, 5.1, 0.47, 4.72)
  m.box(ink, 0, 6.62, -5.6, 2.63, 0.35, 4.72)
}
function tender(m) {
  chassis(m, 9, [-3.25, -1.66, 1.66, 3.25])
  m.box(green, 0, 2.93, 0, 4.23, 2.8, 8.88)
  m.box(gold, 0, 3.7, 0, 4.31, 0.24, 8.98)
  m.box(tire, 0, 4.31, 0, 3.8, 0.46, 8.2)
  for (let j = 0; j < 11; j++) m.oval(0x343342, Math.sin(j * 4), 4.54, j * 0.66 - 3.3, 0.91, 0.51, 1.15)
}
function coach(m) {
  chassis(m, 18, [-7.05, -5.57, 5.57, 7.05])
  m.box(red, 0, 2.59, 0, 4.44, 1.81, 17.95)
  m.box(cream, 0, 4.66, 0, 4.44, 2.36, 17.95)
  m.box(gold, 0, 3.29, 0, 4.55, 0.19, 18)
  for (let i = -3; i <= 3; i++) m.box(windowColor, 0, 4.63, i * 2.18, 4.5, 1.54, 1.71)
  for (const z of [-8.35, 8.35]) m.box(red, 0, 3.67, z, 4.57, 4.12, 0.56)
  m.box(0x36445d, 0, 5.98, 0, 4.83, 0.44, 18.32)
  m.box(0x51617a, 0, 6.32, 0, 3.55, 0.32, 18.31)
  for (const z of [-5.5, 0, 5.5]) m.box(silver, 0, 6.57, z, 1.74, 0.27, 0.78)
}
function diesel(m) {
  chassis(m, 20, [-8.1, -6.4, -4.7, 4.7, 6.4, 8.1])
  m.box(0xd93e20, 0, 1.84, 0, 4.9, 0.56, 20)
  m.box(gold, 0, 3.87, -2.64, 3.66, 3.76, 14)
  m.box(0x204363, 0, 5.63, -2.64, 3.8, 0.6, 14.14)
  m.box(gold, 0, 4.3, 5.77, 4.78, 4.66, 4.92)
  m.box(windowColor, 0, 5.54, 5.77, 4.89, 1.73, 5.01)
  m.box(ink, 0, 6.7, 5.77, 5.23, 0.37, 5.29)
  m.box(gold, 0, 3.13, 8.93, 3.66, 2.5, 1.72)
  m.box(coral, 0, 2.6, 0, 4.83, 0.78, 19.6)
  m.box(gold, 0, 5.46, 8.3, 0.32, 1.95, 0.26)
  for (const z of [-7, -3.7, -0.4]) {
    m.drum(tire, 0, 5.99, z, 1.27, 1.27, 0.24)
    m.drum(ink, 0, 6.13, z, 0.88, 0.88, 0.09)
  }
  for (let j = 0; j < 10; j++) m.box(ink, 0, 4.42, -8.4 + j * 0.66, 3.79, 1.43, 0.34)
  for (const s of [-1, 1]) {
    m.box(light, s * 1.18, 3.72, 9.83, 0.73, 0.56, 0.16)
    m.box(gold, s * 2.41, 5.6, 7.93, 0.21, 2, 0.54)
    m.box(cream, s * 2.29, 3.64, -3.16, 0.16, 0.16, 12.52)
    for (let j = 0; j < 5; j++) m.box(cream, s * 2.29, 2.86, -9.32 + 3.08 * j, 0.14, 1.64, 0.14)
  }
}
function freight(m, i) {
  chassis(m, 17, [-6.61, -5, 5, 6.61])
  if (i === 2 || i === 3) {
    const metal = i === 2 ? 0xdde0d7 : 0x394559
    m.drum(metal, 0, 3.92, 0, 2.23, 2.23, 14.21, 12, 0, across)
    for (const s of [-1, 1]) {
      m.oval(metal, 0, 3.92, s * 7, 2.22, 2.22, 1.1)
      m.drum(0x973e2a, 0, 3.92, s * 4.5, 2.28, 2.28, 0.47, 12, 0, across)
    }
    m.drum(ink, 0, 6.19, 0, 0.91, 0.91, 0.63)
  } else {
    const c = i === 1 ? 0xb73924 : 0x147477
    m.box(c, 0, 3.83, 0, 4.38, 4.39, 16.1)
    for (let j = -7; j <= 7; j++) m.box(c, 0, 3.91, j * 1.06, 4.62, 4.44, 0.28)
    m.box(cream, 0, 4.28, 0, 4.68, 1.4, 3.78)
  }
}
export function train(root, steamLine) {
  const lengths = steamLine ? [15, 9, 18, 18, 18] : [20, 17, 17, 17, 17, 17]
  let distance = -lengths[0] / 2
  return lengths.map((length, i) => {
    const m = model(root)
    if (steamLine) ([steam, tender][i] || coach)(m)
    else if (!i) diesel(m)
    else freight(m, i)
    if (i === lengths.length - 1)
      for (const s of [-1, 1]) m.box('*ff2819', s * 1.63, 2.6, -length / 2, 0.36, 0.38, 0.32)
    const offset = distance + length / 2
    distance += length + 1.3
    return { body: m.finish(true), offset, axle: length / 2 - 1.7 }
  })
}

export function automobile(root, paint, truck) {
  const m = model(root)
  const length = truck ? 11.6 : 5.8
  m.box(tire, 0, 0.71, 0, 2.54, 0.44, length)
  if (truck) {
    m.box(paint, 0, 2.36, 4.08, 3.11, 3.02, 3.45)
    m.box(0x233953, 0, 2.99, 4.11, 3.21, 1.32, 3.52)
    m.box(paint, 0, 3.93, 4.05, 3.32, 0.38, 3.71)
    m.box(ink, 0, 1.63, 5.83, 1.8, 0.68, 0.12)
    m.box(cream, 0, 2.78, -1.85, 3.32, 3.58, 7.97)
    m.box(paint, 0, 2.15, -1.85, 3.39, 0.52, 8)
    for (const s of [-1, 1]) {
      m.box(paint, 1.56 * s, 2.86, 5.59, 0.25, 1.74, 0.29)
      m.box(silver, s * 0.23, 2.79, -5.91, 0.09, 3.5, 0.08)
    }
  } else {
    m.box(paint, 0, 1.03, 0, 2.64, 0.96, 5.82)
    m.box(0x1f3f59, 0, 1.84, -0.24, 2.38, 0.98, 3.23)
    m.box(paint, 0, 2.32, -0.23, 2.41, 0.19, 2.75)
    m.box(0x1f3f59, 0, 1.82, 1.38, 2.36, 1.1, 0.48, 0, 0, -0.57)
    m.box(paint, 0, 1.88, -0.28, 2.48, 0.87, 0.19)
    m.box(silver, 0, 0.76, 2.93, 2.52, 0.25, 0.12)
  }
  for (const s of [-1, 1]) {
    const r = truck ? 0.66 : 0.48
    for (const z of truck ? [-4.47, -2.89, 4.09] : [-1.86, 1.87]) {
      const x = s * (truck ? 1.45 : 1.24)
      m.drum(tire, x, r, z, r, r, 0.39, 9, across)
      m.drum(silver, x + s * 0.21, r, z, r * 0.54, r * 0.54, 0.08, 8, across)
    }
    m.box(light, s * (truck ? 1.21 : 0.92), truck ? 1.53 : 1.19, length / 2, 0.59, 0.37, 0.25)
    m.box('*ff341b', s * 1.07, 1.21, -length / 2, 0.44, 0.37, 0.25)
  }
  return m.finish(true)
}

// Short diesel multiple unit with a driver's cab at each end. The roof
// radiator and exhaust sit above the engine compartment of each motor car.
export function localTrain(root, color) {
  return [-1, 0, 1].map((end) => {
    const m = model(root)
    chassis(m, 18, [-7.05, -5.57, 5.57, 7.05])
    m.box(color, 0, 2.57, 0, 4.46, 1.92, 18)
    m.box(cream, 0, 4.58, 0, 4.4, 2.24, 17.96)
    m.box(ink, 0, 5.86, 0, 4.65, 0.47, 18.18)
    for (let i = -3; i <= 3; i++) {
      if (i === end * 3 && end) continue
      if (Math.abs(i) === 2) {
        m.box(color, 0, 3.6, i * 2.35, 4.58, 3.97, 1.9)
        m.box(windowColor, 0, 4.45, i * 2.35, 4.66, 1.52, 1.38)
      } else m.box(windowColor, 0, 4.56, i * 2.35, 4.52, 1.6, 2.09)
    }
    if (end) {
      m.box(color, 0, 3.88, end * 7.85, 4.53, 3.63, 2.57)
      m.box(0x163858, 0, 4.6, end * 7.87, 4.59, 1.77, 2.65)
      m.box(cream, 0, 3.37, end * 9.17, 4.44, 0.58, 0.25)
      m.box(ink, 0, 4.64, end * 9.22, 0.2, 1.81, 0.2)
      for (const s of [-1, 1]) m.box(light, s * 1.56, 2.66, end * 9.17, 0.68, 0.43, 0.19)
      m.drum(tire, 0, 6.21, end * 4.3, 1.34, 1.34, 0.3)
      m.drum(silver, 0, 6.37, end * 4.3, 0.85, 0.85, 0.13)
      m.drum(tire, 1.1, 6.43, end * 2.44, 0.28, 0.32, 0.85)
    }
    m.box(silver, 0, 6.23, -end * 3.2, 3.12, 0.37, 5.5)
    for (let j = -2; j <= 2; j++) m.box(ink, 0, 6.46, -end * 3.2 + j, 2.61, 0.16, 0.38)
    return { body: m.finish(true), offset: -19.3 * end, axle: 6.3 }
  })
}
