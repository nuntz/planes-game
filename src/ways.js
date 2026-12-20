import { windowColor } from './lighting.js'
import * as T from 'three'
import { model, cream, ink, gold } from './models.js'
import { height, nearStreet } from './world.js'

// Offset every edge, rail and parapet from the same centerline used by
// the wheels. The full route is baked into a single vertex-colored mesh.
export function rightOfWay(root, route) {
  const { kind, length, at, bridges } = route
  const road = kind === 'road',
    stone = kind === 'steam'
  const width = road ? 6.1 : 3.7
  const m = model(root)
  const terminal = road && !route.closed && !route.join
  const split = route.branch?.join
  function junction(d) {
    if (route.join) return Math.min(d, length - d) < 62
    return split && (Math.abs(d - split.from - 28) < 35 || Math.abs(d - split.to + 28) < 35)
  }
  function point(d, x, h) {
    const p = at(d, x)
    return [p.x, p.y + h + (route.join ? 0.068 : 0), p.z]
  }
  function strip(color, x, y, tx, ty, a = 0, b = length) {
    m.patch(color, Math.ceil((b - a) / 4), 1, (u, v) => point(a + u * (b - a), v ? tx : x, v ? ty : y))
  }
  // Batch the short repeat marks without thousands of individual objects.
  function marks(color, width, y, pitch, size) {
    const pos = []
    const n = Math.round(length / pitch)
    for (let j = 0; j < n; j++) {
      const d = (j * length) / n
      if ((terminal && Math.min(d, length - d) < 18) || (route.join && junction(d))) continue
      const a = point(d, -width, y),
        b = point(d + size, -width, y)
      const c = point(d + size, width, y),
        e = point(d, width, y)
      pos.push(...a, ...b, ...c, ...a, ...c, ...e)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.computeVertexNormals()
    m.put(g, color, 0, 0, 0)
  }
  if (terminal)
    for (const d of [0, length]) {
      const p = at(d)
      m.drum(0xb9ab90, p.x, p.y - 1, p.z, 14, 14.6, 2.14, 24)
      m.drum(0x555766, p.x, p.y + 0.08, p.z, 13.1, 13.1, 0.1, 24)
      m.drum(cream, p.x, p.y + 0.3, p.z, 4.14, 4.25, 0.52, 16)
      m.drum(0x7db443, p.x, p.y + 0.57, p.z, 3.9, 3.9, 0.11, 16)
      m.drum(ink, p.x, p.y + 3, p.z, 0.13, 0.26, 5, 7)
      m.drum(windowColor, p.x, p.y + 5.88, p.z, 0.78, 0.56, 1.23, 7)
      m.drum(ink, p.x, p.y + 6.75, p.z, 0.21, 1.04, 0.57, 7)
    }
  const top = road ? 0 : -0.34
  strip(road ? 0x555766 : 0x968578, -width, top, width, top)
  strip(0x5c5050, -width, -2, width, -2)
  if (road) marks(0xffda77, 0.155, 0.045, 14, 6)
  else marks(0x503a35, 2.18, -0.24, 1.48, 0.66)
  for (const s of [-1, 1]) {
    const edge = s * width
    strip(road ? 0xae9580 : 0x79635a, edge, top, edge, -2)
    if (road) {
      // Leave the mouth of a fork free of paint and roadside posts.
      const trim = terminal ? 12 : route.join && s < 0 ? 61 : 0
      const ranges =
        split && s > 0
          ? [
              [0, split.from],
              [split.from + 61, split.to - 61],
              [split.to, length],
            ]
          : [[trim, length - trim]]
      for (const [a, b] of ranges) {
        strip(0xc3b197, s * 5.35, 0.018, edge, 0.018, a, b)
        strip(cream, s * 4.94, 0.04, s * 5.16, 0.04, a, b)
      }
      for (let d = 0; d < length; d += 48) {
        if (junction(d) || (terminal && Math.min(d, length - d) < 25)) continue
        const p = at(d, s * 5.74)
        if (nearStreet(p.x, p.z, 6)) continue
        m.box(cream, p.x, p.y + 0.69, p.z, 0.32, 1.4, 0.37, 0, p.yaw)
        m.box(ink, p.x, p.y + 1.11, p.z, 0.35, 0.31, 0.4, 0, p.yaw)
      }
    } else {
      strip(0x453633, s * 1.06, -0.32, s * 1.06, 0)
      strip(0x453633, s * 1.36, -0.32, s * 1.36, 0)
      strip(0xc6c6bf, s * 1.06, 0, s * 1.36, 0)
    }
  }
  for (const [a, b] of bridges) {
    const count = Math.round((b - a) / (stone ? 36 : 42))
    const span = (b - a) / count
    for (const s of [-1, 1]) {
      const edge = width * s
      strip(stone ? 0xf5ce95 : road ? 0xe0dbbd : 0xd3522f, edge * 1.02, -0.36, edge * 1.02, -1.86, a, b)
      strip(cream, edge * 0.94, 0.07, edge * 1.03, 0.07, a, b)
      strip(stone ? 0xd69261 : ink, edge, 0.06, edge, road ? 1 : 0.56, a, b)
    }
    for (let i = 0; i <= count; i++) {
      const d = a + i * span,
        p = at(d)
      // Extend piers below both banks, including on sloping terrain.
      const deep = Math.max(
        5,
        ...[-width, 0, width].map((x) => {
          const q = at(d, x)
          return p.y - height(q.x, q.z) + 11
        }),
      )
      if (stone) {
        const stonework = 0xbd7653
        m.box(stonework, p.x, p.y - deep / 2 - 1, p.z, 8, deep, 4.8, 0, p.yaw)
        m.box(0xeeb37c, p.x, p.y - 17, p.z, 9, 1.5, 6, 0, p.yaw)
        if (i === count) continue
        // Rounded soffit and a contrasting ring of dressed stone.
        const arch = (u, x, offset = 0) => {
          const angle = Math.PI * u
          return point(
            d + span / 2 - (span / 2 - 2.25 + offset) * Math.cos(angle),
            x,
            -17 + (12 + offset) * Math.sin(angle),
          )
        }
        m.patch(0x91503e, 14, 1, (u, v) => arch(u, (2 * v - 1) * width))
        for (const s of [-1, 1]) {
          const x = s * width
          m.patch(stonework, 14, 1, (u, v) => {
            const edge = arch(u, x)
            return v ? point(d + span / 2 - (span / 2 - 2.25) * Math.cos(Math.PI * u), x, -1.8) : edge
          })
          m.patch(0xffd99b, 14, 1, (u, v) => arch(u, x * 1.03, v * 1.36))
        }
      } else {
        const steel = road ? 0x89939b : 0x713d33
        m.box(0xac9684, p.x, p.y - deep / 2 - 1, p.z, width * 1.28, deep, 4.5, 0, p.yaw)
        m.box(steel, p.x, p.y - 3.3, p.z, width * 2, 3, 6, 0, p.yaw)
        if (i === count) continue
        for (const s of [-1, 1]) {
          const x = s * (width - 0.48)
          if (road) strip(steel, x, -1.7, x, -3.8, d, d + span)
          else {
            // A deep Warren truss sits below the freight line.
            strip(steel, x, -10, x, -11.3, d, d + span)
            for (let j = 0; j < 6; j++) {
              m.beam(
                0xc95129,
                point(d + (j * span) / 6, x, j % 2 ? -10.6 : -1.7),
                point(d + ((j + 1) * span) / 6, x, j % 2 ? -1.7 : -10.6),
                0.54,
              )
            }
          }
        }
      }
    }
  }
  if (!road && route.closed) {
    // A pair of semaphore signals on the approach to the longest spans.
    for (const d of stone ? [115, 618] : [141, 2204]) {
      const p = at(d, 5.45)
      m.drum(ink, p.x, p.y + 2.6, p.z, 0.2, 0.33, 10, 7)
      m.box(cream, p.x, p.y + 6.4, p.z, 0.58, 1, 0.58)
      m.box(0xe4392e, p.x, p.y + 7.5, p.z, 4, 0.75, 0.36, -0.52, p.yaw)
      m.oval(gold, p.x, p.y + 7.5, p.z, 0.5, 0.5, 0.5)
    }
  }
  if (route.service)
    for (const d of [1, length - 1]) {
      const p = at(d)
      m.box(ink, p.x, p.y + 0.7, p.z, 3.44, 1.46, 1.44, 0, p.yaw)
      m.box(0xff482f, p.x, p.y + 1.62, p.z, 4.63, 0.82, 0.75, 0, p.yaw)
    }
  return m.finish(true)
}

// Both stops sit on the inside of a nearly straight section of track.
export function station(root, route, distance) {
  const p = route.at(distance)
  const m = model(root, p.x, p.y, p.z)
  m.group.rotation.y = p.yaw
  const steam = route.kind === 'steam'
  const roof = 0xc93921,
    wood = 0x80442e
  m.box(0x8d6c5d, -11, -2, 0, 14, 6, steam ? 82 : 108)
  m.box(0xe0bd8d, -11, 1, 0, 14.2, 0.55, steam ? 82 : 108)
  m.box(cream, -4.46, 1.3, 0, 0.62, 0.1, steam ? 82 : 108)
  if (steam) {
    m.box(cream, -13, 5.2, -6, 8, 8, 25)
    m.box(0x267477, -13, 2.44, -6, 8.2, 2.4, 25.2)
    for (const z of [-15, -11, -1, 3]) {
      m.box(wood, -8.93, 5.12, z, 0.35, 3.9, 2.63)
      m.box(windowColor, -8.68, 5.12, z, 0.28, 3.44, 2.21)
    }
    m.box(wood, -8.9, 4.1, -6, 0.4, 5.68, 4.1)
    for (const s of [-1, 1]) {
      m.box(roof, -13 + s * 2.63, 10.24, -6, 6.1, 0.84, 28, -s * 0.46)
      m.patch(cream, 1, 1, (u, v) => [-13 + 8 * (u - 0.5) * (1 - v), 9.1 + v * 2.1, -6 + 12.5 * s])
    }
    m.box(wood, -15, 11.53, 2, 1.81, 6, 2.13)
    m.box(cream, -15, 14.48, 2, 2.14, 0.62, 2.46)
    m.box(0x17646b, -7.2, 7.65, -6, 5.71, 0.39, 38, -0.12)
    for (let z = -24; z <= 12; z += 6) m.box(wood, -5.47, 4.36, z, 0.36, 6.4, 0.36)
    // Raised tank, iron hoops and a spout over the end of the platform.
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) m.box(wood, -11 + side * 2.94, 6.15, 28 + end * 2.94, 0.71, 10, 0.71)
      m.beam(wood, [-8, 2, 28 + side * 3], [-8, 11, 28 - side * 3], 0.32)
    }
    m.drum(0xbc6838, -11, 14.16, 28, 4.77, 4.77, 7)
    for (const y of [11.6, 14.1, 16.6]) m.drum(ink, -11, y, 28, 4.89, 4.89, 0.38)
    m.drum(roof, -11, 19.06, 28, 0, 5.72, 3.18)
    m.beam(ink, [-9, 11, 28], [-3, 10, 28], 0.45)
    m.beam(ink, [-3, 10, 28], [-3, 8.5, 28], 0.46)
  } else {
    m.box(0xb75b33, -12, 6, -27, 11, 9.8, 39)
    m.box(ink, -12, 11.24, -27, 15.5, 0.85, 42)
    for (let j = -41; j < -10; j += 10) {
      m.box(0x586679, -6.31, 4.73, j, 0.52, 7, 7.45)
      m.box(windowColor, -6.31, 9.51, j, 0.48, 1.23, 7.45)
      for (let i = 0; i < 5; i++) m.box(0xaebbbd, -6, 2.55 + i * 1.07, j, 0.26, 0.19, 7.43)
    }
    for (let i = 0; i < 5; i++) {
      const x = i % 2 ? -9 : -14,
        y = i === 4 ? 7.81 : 3.46,
        z = i % 4 > 1 ? 31 : 12
      const c = [0x137b77, 0xdf5623, 0xd69825, 0xbc3722, 0xdb8026][i]
      m.box(c, x, y, z, 4.36, 4.32, 16.3)
      for (let j = -7; j <= 7; j++) m.box(c, x, y, z + j, 4.52, 4.44, 0.26)
    }
  }
  m.finish(true).userData.obstacle = steam ? 'Station' : 'Freight depot'
}

// Regional halts have a short covered platform. The nearest one to the
// road also has a pedestrian connection to its turning circle.
export function localStop(root, route, d) {
  const { color, side, road } = route.service
  const p = route.at(d)
  const m = model(root, p.x, p.y, p.z)
  m.group.rotation.y = p.yaw
  const x = side * 10
  m.box(0x876759, x, -2, 0, 10.4, 6, 64)
  m.box(0xf0d59e, x, 1, 0, 10.6, 0.65, 64)
  m.box(gold, side * 5.55, 1.34, 0, 0.66, 0.12, 63.7)
  m.box(color, x, 7.42, 0, 11.6, 0.58, 36)
  m.box(cream, x, 7, 0, 11.2, 0.44, 35.5)
  for (let z = -16; z <= 16; z += 8) {
    m.box(ink, x, 4.07, z, 0.49, 5.74, 0.55)
    m.box(windowColor, x, 6.52, z, 8, 0.38, 0.67)
  }
  for (const s of [-1, 1]) {
    m.box(color, side * 11, 2.02, 12 * s, 2, 1.35, 5)
    m.box(ink, x, 3.6, 25 * s, 0.28, 5.5, 0.28)
    m.box(color, x, 5.5, 25 * s, 0.54, 2.05, 6.5)
    m.box(cream, x, 5.5, 25 * s, 0.6, 0.41, 4.57)
  }
  m.finish(true).userData.obstacle = 'Station'
  const plaza = road.at(0)
  if (Math.hypot(plaza.x - p.x, plaza.z - p.z) > 65) return
  const a = route.at(d, side * 15)
  const yaw = Math.atan2(plaza.x - a.x, plaza.z - a.z)
  const length = Math.hypot(plaza.x - a.x, plaza.z - a.z) - 12
  const walk = model(root, a.x, p.y, a.z)
  walk.group.rotation.y = yaw
  const slope = Math.atan2(p.y + 1.15 - plaza.y, length)
  walk.box(0xc5986c, 0, -3, length / 2, 6.4, 7.6, length + 2, 0, 0, slope)
  for (const s of [-1, 1]) {
    walk.box(cream, s * 3, 1.44, length / 2, 0.42, 1.61, length, 0, 0, slope)
  }
  walk.finish(true).userData.obstacle = 'Footbridge'
}
