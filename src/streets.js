import { model, cream, ink, gold, coral, blue, teal } from './models.js'
import { windowColor } from './lighting.js'
import { settlements, regionAt, clamp } from './world.js'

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

// Double-track cable incline. The cars share one cable: as one descends
// the other climbs. The passenger cabins stay level on their wheel frames.
function funicular(root, m, way, paint) {
  const strip = surface(m, way, 6, 0x78695e)
  const cars = []
  for (const side of [-1, 1]) {
    const center = side * 2.95
    strip(center - 0.09, center + 0.09, 0.21, 0.21, ink)
    for (const x of [center - 1.42, center + 1.42]) strip(x - 0.17, x + 0.17, 0.22, 0.22, 0xd2e6ec)
    const car = model(root)
    car.box(ink, 0, 0, 0, 4.25, 1, 5.6)
    car.box(paint, 0, 1.1, 0, 4.55, 1.6, 5.8)
    car.box(windowColor, 0, 3.04, 0, 4.46, 2.34, 5.72)
    car.box(cream, 0, 4.5, 0, 5.12, 0.66, 6.27)
    car.box(paint, 0, 4.92, 0, 4.58, 0.32, 5.74)
    for (const x of [-2.18, 2.18]) for (const z of [-2.8, 0, 2.8]) car.box(cream, x, 3.03, z, 0.32, 2.4, 0.32)
    for (const z of [-2.94, 2.94]) car.box(cream, 0, 1.48, z, 4.65, 0.36, 0.18)
    const body = car.finish(true)
    // The downhill axle is well below the cabin on the steep pitches.
    const bogies = [-2.25, 2.25].map((z) => {
      const frame = model(body, 0, 0, z)
      frame.box(ink, 0, -0.5, 0, 3.82, 1, 0.78)
      for (const x of [-1.42, 1.42]) frame.box(0xcb8244, x, -0.5, 0, 0.32, 1, 0.92)
      return frame.finish(true)
    })
    body.userData.obstacle = 'Hill railway'
    cars.push({ body, bogies })
  }
  for (let d = 1; d < way.length; d += 4) {
    const p = way.at(d)
    m.box(0x57443c, p.x, p.y, p.z, 11, 0.23, 0.94, 0, p.yaw, -p.slope)
  }
  for (const d of [0, way.length]) {
    const p = way.at(d)
    m.drum(0xe4c398, p.x, p.y - 1, p.z, 12, 13, 2.35, 14)
    if (d === way.length) {
      // The cable wraps around the diesel winch at the top platform.
      const exhaust = way.at(d, 1.52)
      const grille = way.at(d - 1.32)
      m.drum(ink, p.x, p.y + 0.54, p.z, 3, 3, 0.55, 24)
      m.box(paint, p.x, p.y + 1.96, p.z, 4.4, 2.6, 2.55, 0, p.yaw)
      m.box(cream, p.x, p.y + 3.32, p.z, 4.66, 0.2, 2.82, 0, p.yaw)
      m.drum(ink, exhaust.x, p.y + 4, exhaust.z, 0.23, 0.3, 2.4, 8)
      for (const h of [1.4, 1.9, 2.4]) m.box(ink, grille.x, p.y + h, grille.z, 3.4, 0.26, 0.16, 0, p.yaw)
    }
    for (const s of [-1, 1]) {
      const q = way.at(d, 7.6 * s)
      m.box(paint, q.x, q.y + 1.3, q.z, 3.8, 2.6, 8, 0, p.yaw)
      for (const dz of [-2.9, 2.9])
        m.box(cream, q.x + dz * Math.sin(p.yaw), q.y + 5, q.z + dz * Math.cos(p.yaw), 0.46, 5.7, 0.46)
      m.box(paint, q.x, q.y + 8.1, q.z, 5.6, 0.74, 10, 0, p.yaw)
    }
  }
  return (time) => {
    const phase = time % 96
    const u = 0.5 - 0.5 * Math.cos(Math.PI * clamp(((phase < 48 ? phase : 96 - phase) - 4) / 40))
    for (const [i, { body, bogies }] of cars.entries()) {
      const p = way.at(6 + (i ? u : 1 - u) * (way.length - 12), i ? 2.95 : -2.95)
      const lift = 1 + 2.8 * Math.tan(p.slope)
      body.position.set(p.x, p.y + lift, p.z)
      body.rotation.y = p.yaw
      for (const axle of bogies) axle.scale.y = lift - axle.position.z * Math.tan(p.slope) - 0.2
    }
  }
}

// Strings of festival pennants and enamel bus-stop discs mark village
// centres. Keep the spans high enough for the delivery trucks.
function festival(m, way, d, paint) {
  for (const s of [-1, 1]) {
    const p = way.at(d, s * 5.55)
    m.drum(ink, p.x, p.y + 3.6, p.z, 0.13, 0.24, 9, 7)
    m.oval(windowColor, p.x, p.y + 8.4, p.z, 0.52, 0.62, 0.52)
    m.drum(cream, p.x, p.y + 3.5, p.z, 0.94, 0.94, 0.28, 12, 0, Math.PI / 2)
    m.drum(paint, p.x, p.y + 3.5, p.z, 0.73, 0.73, 0.32, 12, 0, Math.PI / 2)
  }
  function tie(x, drop = 0) {
    const p = way.at(d, x)
    return [p.x, p.y + 6.87 + x * x * 0.035 - drop, p.z]
  }
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 1.23
    m.beam(ink, tie(x - 0.62), tie(x + 0.62), 0.048)
    const color = [paint, gold, cream, coral, teal][i % 5]
    m.patch(color, 1, 1, (u, v) => tie(x + (u - 0.5) * (1 - v) * 1.03, v * 1.24))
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
    for (const d of [53, 60]) m.drum(ink, s * 6, 3.2, d, 0.26, 0.26, 6.4, 6)
  }
  for (let i = -4; i <= 4; i++)
    for (const s of [-1, 1])
      m.box(i % 2 ? paint : cream, i * 1.74, 6.58, 56.5 + s * 2.46, 1.77, 0.53, 5.42, 0, 0, s * 0.32)
  m.box(wood, 0, 0.7, 59, 9, 1.4, 1.4)
  // Pointed bow, painted gunwale and cabin.
  m.oval(paint, 0, -3.9, 67, 9, 1.8, 3)
  m.oval(cream, 0, -2.72, 67, 8, 1.1, 2.65)
  m.box(windowColor, -1, -0.5, 67, 7.6, 2.6, 3.74)
  m.box(paint, -1, 1, 67, 8.45, 0.62, 4.54)
  for (let i = -4; i <= 2; i += 2) m.box(cream, i, -0.47, 67, 0.3, 2.7, 3.81)
  m.drum(ink, -2, 2.1, 67, 0.5, 0.55, 2.2, 8)
  m.finish(true).userData.obstacle = 'Landing'
}

export function streetScene(root, way) {
  const m = model(root)
  const region = regionAt(way.samples[0].x, way.samples[0].z).id
  const paint = [teal, blue, gold, coral, coral, teal, blue, coral, 0x8d58bd][region]
  let animate
  if (way.kind === 'incline') animate = funicular(root, m, way, paint)
  else {
    if (way.wharf) landing(root, way.wharf, paint)
    const track = way.kind === 'track'
    const asphalt = track ? 0xc69764 : 0x686776
    const strip = surface(m, way, 3.85, asphalt)
    if (track) for (const x of [-1.45, 1.45]) strip(x - 0.37, x + 0.37, 0.032, 0.032, 0xb28251)
    // A widened gravel bay lets a van turn at the end of a lane.
    if (way.turnaround) {
      const p = way.at(way.length)
      m.drum(0xc7a883, p.x, p.y - 1.21, p.z, 10.3, 11, 2.41, 16)
      m.drum(asphalt, p.x, p.y - 0.05, p.z, 9.42, 9.42, 0.18, 16)
    }
    if (way.crossing) {
      for (const side of [-1, 1]) {
        const p = way.at(way.length - 9, side * 5.6)
        m.drum(ink, p.x, p.y + 2.5, p.z, 0.19, 0.22, 6, 7)
        for (const s of [-1, 1]) {
          m.box(cream, p.x, p.y + 4.64, p.z, 4.14, 0.52, 0.17, s * 0.56, p.yaw)
          for (const end of [-1, 1])
            m.box(
              coral,
              p.x + end * 1.35 * Math.cos(p.yaw),
              p.y + 4.64 + end * s * 0.85,
              p.z - end * 1.35 * Math.sin(p.yaw),
              0.84,
              0.54,
              0.2,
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
          4.6,
          1.78,
          p.setback - 5,
          0,
          p.angle,
        )
      }
  }
  m.finish(true)
  return animate
}
