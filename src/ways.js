import { windowColor } from './lighting.js'
import * as T from 'three'
import { model, cream, ink, gold } from './models.js'
import { laneWidth, railGauge, railHead, roadEdge } from './routes.js'
import { turnApproach } from './services.js'
import { height, nearStreet } from './world.js'

// Offset every edge, rail and parapet from the same centerline used by
// the wheels. The full route is baked into a single vertex-colored mesh.
export function rightOfWay(root, route) {
  const { kind, length, at, bridges } = route
  const road = kind === 'road',
    stone = kind === 'steam'
  const width = road ? roadEdge : 2.75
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
  const top = road ? 0 : -0.26
  strip(road ? 0x555766 : 0x968578, -width, top, width, top)
  strip(0x5c5050, -width, -2, width, -2)
  if (road) marks(0xffda77, 0.09, 0.045, 11, 4)
  else marks(0x503a35, 1.35, -0.16, 0.82, 0.3)
  for (const s of [-1, 1]) {
    const edge = s * width
    strip(road ? 0xae9580 : 0x79635a, edge, top, edge, -2)
    if (road) {
      // Leave the mouth of a fork free of paint and roadside posts.
      if (terminal) {
        // Paved flares connect both lanes to the wider turning circle.
        for (const start of [true, false])
          m.patch(0x555766, 6, 1, (u, v) => {
            const d = u * turnApproach
            const outer = width + 5.6 * (1 - u * u * (3 - 2 * u))
            return point(start ? d : length - d, s * (v ? width : outer), 0.01)
          })
      }
      const trim = terminal ? turnApproach : route.join && s < 0 ? 61 : 0
      const ranges =
        split && s > 0
          ? [
              [0, split.from],
              [split.from + 61, split.to - 61],
              [split.to, length],
            ]
          : [[trim, length - trim]]
      for (const [a, b] of ranges) {
        strip(0xc3b197, s * (laneWidth + 0.2), 0.018, edge, 0.018, a, b)
        strip(cream, s * (laneWidth - 0.08), 0.04, s * (laneWidth + 0.08), 0.04, a, b)
      }
      for (let d = 0; d < length; d += 48) {
        if (junction(d) || (terminal && Math.min(d, length - d) < 25)) continue
        const p = at(d, s * (width - 0.29))
        if (nearStreet(p.x, p.z, 6)) continue
        m.box(cream, p.x, p.y + 0.5, p.z, 0.16, 1, 0.19, 0, p.yaw)
        m.box(ink, p.x, p.y + 0.82, p.z, 0.18, 0.21, 0.2, 0, p.yaw)
      }
    } else {
      const inner = (s * railGauge) / 2,
        outer = inner + s * railHead
      strip(0x453633, inner, top, inner, 0)
      strip(0x453633, outer, top, outer, 0)
      strip(0xc6c6bf, inner, 0, outer, 0)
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
        m.box(stonework, p.x, p.y - deep / 2 - 1, p.z, width * 2.1, deep, 4.8, 0, p.yaw)
        m.box(0xeeb37c, p.x, p.y - 17, p.z, width * 2.4, 1.5, 6, 0, p.yaw)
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
      m.box(ink, p.x, p.y + 0.46, p.z, 2.2, 0.95, 1.16, 0, p.yaw)
      m.box(0xff482f, p.x, p.y + 1.02, p.z, 2.9, 0.48, 0.5, 0, p.yaw)
    }
  return m.finish(true)
}
