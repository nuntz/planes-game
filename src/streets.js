import { cabin, hull, lifeRing, pennant } from './boatParts.js'
import { footprint } from './contactShadows.js'
import { model, enamel, cream, ink, gold, coral, blue, teal } from './models.js'
import { streetEdge } from './routes.js'
import { funicular } from './funicular.js'
import { windowColor } from './lighting.js'
import { settlements, regionAt } from './world.js'

// Both edges share a station along the curve. Carry the gravel down into
// the cut, including on the steep inside of a switchback.
function surface(m, way, width, paint) {
  const n = way.samples.length - 1
  function strip(a, b, y, h, color) {
    m.patch(color, n, 1, (u, v) => {
      const p = way.at(u * way.length, v ? b : a)
      return [p.x, p.y + (v ? h : y), p.z]
    })
  }
  strip(-width, width, 0, 0, paint)
  for (const side of [-1, 1]) {
    const x = side * width
    strip(x, x + side * 0.71, 0, -0.12, 0xd9bc90)
    strip(x + side * 0.71, x + side * 1.18, -0.12, -3.4, 0x97755b)
  }
  return strip
}

// Strings of festival pennants and enamel bus-stop discs mark village
// centres. Keep the spans high enough for the delivery trucks.
function festival(m, way, d, paint) {
  for (const s of [-1, 1]) {
    const p = way.at(d, s * (streetEdge(way.kind) + 1.05))
    m.drum(ink, p.x, p.y + 2.75, p.z, 0.08, 0.13, 7.2, 7)
    m.oval(windowColor, p.x, p.y + 6.48, p.z, 0.31, 0.38, 0.31)
    m.drum(cream, p.x, p.y + 2.55, p.z, 0.58, 0.58, 0.16, 12, 0, Math.PI / 2)
    m.drum(paint, p.x, p.y + 2.55, p.z, 0.44, 0.44, 0.19, 12, 0, Math.PI / 2)
  }
  function tie(x, drop = 0) {
    const p = way.at(d, x)
    return [p.x, p.y + 5.66 + x * x * 0.037 - drop, p.z]
  }
  const pitch = ((streetEdge(way.kind) + 1.05) * 2) / 9
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * pitch
    m.beam(ink, tie(x - pitch / 2), tie(x + pitch / 2), 0.048)
    const color = [paint, gold, cream, coral, teal][i % 5]
    m.patch(color, 1, 1, (u, v) => tie(x + (u - 0.5) * (1 - v) * pitch * 0.86, v * 1.12))
  }
}
// A timber landing, a striped ticket canopy and a little launch moored
// alongside. Pier coordinates run out from the road towards open water.
function landing(root, { x, y, z, yaw }, paint) {
  const m = model(root, x, y, z)
  m.group.rotation.y = yaw
  const wood = 0x875037
  m.box(wood, 0, -0.75, 26, 7.5, 1.1, 56)
  for (let i = 0; i < 30; i++) m.box(i % 2 ? 0xd99455 : 0xe5a76d, 0, -0.1, 0.9 + i * 1.8, 7.7, 0.26, 1.78)
  m.box(wood, 0, -0.72, 57, 26, 1.3, 11)
  m.box(0xe7ab73, 0, -0.07, 57, 26.1, 0.24, 11)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) m.drum(wood, s * 3.6, -12, 2 + i * 9, 0.4, 0.6, 27, 7)
    for (const d of [52, 61]) {
      m.drum(wood, s * 12, -13, d, 0.64, 0.82, 30, 8)
      m.drum(cream, s * 12, 2, d, 0.71, 0.71, 0.5, 8)
    }
    for (const d of [53, 60]) m.drum(ink, s * 6, 1.69, d, 0.15, 0.15, 3.38, 6)
  }
  for (let i = -4; i <= 4; i++)
    for (const s of [-1, 1])
      m.box(i % 2 ? paint : cream, i * 1.74, 3.68, 56.5 + s * 2.46, 1.77, 0.26, 5.42, 0, 0, s * 0.32)
  m.box(wood, 0, 0.47, 59, 6, 0.94, 0.84)
  m.finish(true).userData.obstacle = 'Landing'

  // The lake and coastal landings both stand four metres above the water.
  const boat = model(m.group, 0, -4, 67)
  boat.group.name = 'Launch'
  footprint(boat.group, 28, 11, { water: true, level: y - 4 })
  const edge = hull(boat, 18, 6, 1.64, paint)
  cabin(boat, -0.7, 1.57, 9.6, 4.02, 3.32, paint, 5)
  for (const s of [-1, 1]) {
    lifeRing(boat, -3.35, 2.57, s * 2.23, 0.61)
    boat.box(ink, 0.84, 2.37, s * 2.02, 4.6, 0.41, 0.12)
    for (const u of [0.2, 0.45, 0.69]) {
      const [x, h, z] = edge(u, 1, s)
      boat.beam(ink, [x, h + 0.68, z], [x, h - 0.48, z + s * 0.17], 0.047)
      boat.oval(cream, x, h - 0.65, z + s * 0.17, 0.23, 0.58, 0.23)
    }
    boat.box(0x743d2b, -6.91, 1.84, s * 1.53, 2.1, 0.46, 0.56)
    boat.box(cream, -6.91, 2.16, s * 1.53, 2.2, 0.21, 0.63)
    boat.beam(cream, [s * 6.6, 1.96, -1.45], [s * 12, 5, -6], 0.067)
    boat.drum(ink, s * 6.6, 1.89, -1.45, 0.23, 0.18, 0.56)
  }
  // Banded funnel, skylights, horn and a forked house flag.
  boat.drum(cream, -3.2, 5.34, 0, 0.69, 0.83, 0.62)
  boat.drum(ink, -3.2, 6.16, 0, 0.48, 0.65, 1.87)
  boat.drum(gold, -3.2, 6.66, 0, 0.55, 0.58, 0.32)
  boat.drum(ink, -3.2, 7.13, 0, 0.69, 0.64, 0.22)
  boat.box(cream, 0.1, 5.19, 0, 3.36, 0.36, 1.8)
  for (const x of [-0.9, 0.1, 1.1]) boat.box(windowColor, x, 5.39, 0, 0.81, 0.07, 1.45)
  boat.drum(cream, 2.75, 6.54, 0, 0.064, 0.12, 3.1)
  boat.drum(gold, 3, 5.66, 0, 0.28, 0.11, 0.98, 10, -Math.PI / 2)
  pennant(boat, 2.75, 8.04, 2.8, paint)
  boat.finish(true, enamel)
  return (time) => {
    boat.group.position.y = -4 + 0.09 * Math.sin(time * 1.6 + x)
    boat.group.rotation.x = 0.024 * Math.cos(time * 1.22 + z)
  }
}

export function streetScene(root, way) {
  const m = model(root)
  const region = regionAt(way.samples[0].x, way.samples[0].z).id
  const paint = [teal, blue, gold, coral, coral, teal, blue, coral, 0x8d58bd][region]
  let animate
  if (way.kind === 'incline') animate = funicular(root, m, way, region)
  else {
    if (way.wharf) animate = landing(root, way.wharf, paint)
    const track = way.kind === 'track'
    const asphalt = track ? 0xc69764 : 0x686776
    const strip = surface(m, way, streetEdge(way.kind), asphalt)
    if (track) for (const x of [-0.82, 0.82]) strip(x - 0.21, x + 0.21, 0.032, 0.032, 0xb28251)
    // A widened gravel bay lets a van turn at the end of a lane.
    if (way.turnaround) {
      const p = way.at(way.length)
      m.drum(0xc7a883, p.x, p.y - 1.21, p.z, 10.3, 11, 2.41, 16)
      m.drum(asphalt, p.x, p.y - 0.05, p.z, 9.42, 9.42, 0.18, 16)
    }
    if (way.crossing) {
      for (const side of [-1, 1]) {
        const p = way.at(way.length - 9, side * 3.95)
        m.drum(ink, p.x, p.y + 1.53, p.z, 0.1, 0.14, 3.8, 7)
        for (const s of [-1, 1]) {
          m.box(cream, p.x, p.y + 2.92, p.z, 2.12, 0.28, 0.1, s * 0.56, p.yaw)
          for (const end of [-1, 1])
            m.box(
              coral,
              p.x + end * 0.68 * Math.cos(p.yaw),
              p.y + 2.92 + end * s * 0.43,
              p.z - end * 0.68 * Math.sin(p.yaw),
              0.44,
              0.29,
              0.13,
              s * 0.56,
              p.yaw,
            )
        }
      }
    }
    const homes = settlements.lots.filter((p) => p.way === way)
    if (homes.length) festival(m, way, homes[Math.floor(homes.length / 2)].d + 12, paint)
    for (const p of settlements.turbines)
      if (p.way === way) {
        m.box(
          0xc69667,
          p.x + (Math.sin(p.angle) * p.setback) / 2,
          p.y - 0.91,
          p.z + (Math.cos(p.angle) * p.setback) / 2,
          3.2,
          1.78,
          p.setback - 3,
          0,
          p.angle,
        )
      }
  }
  m.finish(true)
  return animate
}
