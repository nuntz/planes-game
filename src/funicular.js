import { model, pedestrian, cream, ink, gold, coral, teal } from './models.js'
import { stationClock } from './stationClock.js'
import { wheelLine, railHead } from './routes.js'
import { windowColor } from './lighting.js'
import { clamp } from './world.js'

const offset = 1.95,
  stop = 8,
  axle = 3.14
const steel = 0x425470,
  timber = 0x884730

// Round observation cabins can pivot through the entire climb without
// striking the next cabin. The curved windscreens wrap up onto the roof.
function cabin(parent, paint) {
  const m = model(parent)
  const radius = 1.88
  m.drum(paint, 0, 0, 0, radius, radius, 2.68, 40, Math.PI / 2)
  for (const s of [-1, 1]) {
    function band(color, x, width, bottom, top, r) {
      m.patch(color, 1, 14, (u, v) => {
        const a = bottom + (top - bottom) * v
        return [x + (u - 0.5) * width, r * Math.sin(a), s * r * Math.cos(a)]
      })
    }
    band(cream, 0, 2.7, -0.49, 0.92, 1.9)
    band(ink, 0, 2.46, -0.39, 0.83, 1.92)
    band(windowColor, 0, 2.26, -0.31, 0.77, 1.94)
    band(ink, 0, 0.09, -0.33, 0.79, 1.96)
    band(gold, 0, 2.68, -0.64, -0.57, 1.91)
    for (const x of [-0.93, 0.93]) {
      m.drum(ink, x, -1.15, s * 1.5, 0.2, 0.2, 0.16, 10, 0, Math.PI / 2)
      m.drum(windowColor, x, -1.15, s * 1.6, 0.14, 0.14, 0.08, 10, 0, Math.PI / 2)
    }

    // Cream rings frame a pair of glazed sliding doors on each side.
    const disc = (color, x, r) => m.drum(color, s * x, 0, 0, r, r, 0.05, 36, Math.PI / 2)
    disc(cream, 1.35, 1.56)
    disc(ink, 1.38, 1.42)
    disc(windowColor, 1.41, 1.31)
    m.box(paint, 1.45 * s, -1.09, 0, 0.07, 0.54, 1.68)
    m.box(cream, 1.46 * s, -0.8, 0, 0.08, 0.11, 2.08)
    m.box(ink, 1.49 * s, 0, 0, 0.06, 2.76, 0.08)
    for (const k of [-1, 1]) {
      m.box(cream, 1.45 * s, 0.09, k * 0.8, 0.08, 2.18, 0.11)
      m.box(gold, 1.51 * s, -0.54, k * 0.14, 0.06, 0.41, 0.07)
    }
    m.box(steel, 1.34 * s, -1.54, 0, 0.34, 0.1, 1.85)
  }
  m.box(cream, 0, 1.85, 0, 1.8, 0.14, 0.97)
  for (const z of [-0.27, 0, 0.27]) m.box(steel, 0, 1.94, z, 1.36, 0.05, 0.14)
  return m.finish(true)
}

function carriage(root, paint) {
  const m = model(root)
  m.box(ink, 0, -0.01, 0, 1.98, 0.14, 8.12)
  for (const s of [-1, 1]) {
    m.box(steel, s * 1.06, -0.1, 0, 0.24, 0.41, 8.55)
    m.box(gold, s * 1.19, -0.08, 0, 0.05, 0.09, 8.47)
    m.box(ink, 0, 0.01, s * 4.08, 2.36, 0.3, 0.24)
    for (const x of [-wheelLine, wheelLine]) {
      m.drum(ink, x, -0.2, s * axle, 0.36, 0.36, 0.32, 14, Math.PI / 2)
      m.drum(steel, x * 1.55, -0.2, s * axle, 0.3, 0.3, 0.1, 14, Math.PI / 2)
      m.drum(gold, x * 1.63, -0.2, s * axle, 0.16, 0.16, 0.1, 12, Math.PI / 2)
    }
    // Roller cradles carry the curved undersides of the cabins.
    for (const z of [-2.1, 2.1])
      for (const k of [-1, 1]) {
        m.drum(steel, s * 1.08, 0.21, z + k * 1.03, 0.27, 0.27, 0.32, 12, Math.PI / 2)
        m.drum(cream, s * 1.26, 0.21, z + k * 1.03, 0.12, 0.12, 0.06, 10, Math.PI / 2)
      }
  }
  const car = m.finish(true)
  car.userData.obstacle = 'Hill railway'
  const pod = cabin(car, paint)
  pod.position.set(0, 1.86, -2.1)
  const twin = pod.clone()
  twin.position.z = 2.1
  car.add(twin)
  return car
}

// Fit a chord through both wheel contacts. Local +Z points uphill and
// local +Y is normal to the rails. Counter-rotate the cabins about X.
function place(car, way, d, lane) {
  let a = way.at(d - axle, lane),
    b = way.at(d + axle, lane)
  // At the transitions, a fixed distance along the centreline can
  // undershoot the wheelbase. Correct the span on this lane once.
  const half = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 2
  if (Math.abs(half - axle) > 0.005) {
    const span = (axle * axle) / half
    a = way.at(d - span, lane)
    b = way.at(d + span, lane)
  }
  const dx = b.x - a.x,
    dz = b.z - a.z
  const pitch = Math.atan2(b.y - a.y, Math.hypot(dx, dz))
  car.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  car.rotation.set(-pitch, Math.atan2(dx, dz), 0, 'YXZ')
  car.translateY(0.78)
  for (const child of car.children) if (child.isGroup) child.rotation.x = pitch
}

// A glazed lantern breaks the ridge of each shelter. Its profile echoes
// the landmark at the head of the line, visible even on a steep overflight.
function roofLantern(m, x, ridge, region, roof, paint) {
  const y = ridge + 0.78
  if (region === 4) {
    // Paired vents in the launch range's chequered paint.
    for (const z of [-2.3, 2.3]) {
      m.drum(ink, x, ridge, z, 0.94, 1.17, 0.78, 12)
      m.drum(windowColor, x, y, z, 0.8, 0.8, 0.92, 12)
      m.panels(12, 2, (u, v) => [x + Math.cos(u * 2 * Math.PI), y + 0.41 + v * 0.7,
        z + Math.sin(u * 2 * Math.PI)], (i, j) => (i + j) % 2 ? cream : paint)
      m.drum(paint, x, y + 1.73, z, 0.14, 1.03, 1.26, 12)
      m.oval('*ff4433', x, y + 2.38, z, 0.14, 0.16, 0.14)
    }
    return
  }
  m.box(cream, x, ridge, 0, 1.96, 1.24, 2.25)
  m.box(windowColor, x, y + 0.36, 0, 1.76, 1.26, 2.02)
  for (const s of [-1, 1])
    for (const k of [-1, 1]) m.box(paint, x + s * 0.86, y + 0.34, k, 0.18, 1.44, 0.18)
  if (region === 7) {
    m.box(timber, x, y + 1, 0, 2.42, 0.32, 2.58)
    for (const s of [-1, 1]) {
      m.box(paint, x + s * 0.66, y + 1.82, 0, 2.25, 0.28, 2.94, -s * 0.86)
      m.box(0xf3fcff, x + s * 0.66, y + 2.06, 0, 2.23, 0.15, 3, -s * 0.86)
    }
    m.box(timber, x, y + 2.06, 0, 0.23, 2.15, 0.23)
  } else {
    m.box(gold, x, y + 0.89, 0, 2.47, 0.22, 2.47)
    m.turn(roof, x, y, 0, [[1, 0], [1, 2.04], [1.36, 1.09], [2.46, 0.25]], 8)
    m.oval(gold, x, y + 2.52, 0, 0.29, 0.37, 0.29)
  }
}

// The two platforms leave the cars visible from overhead. Stairs face the
// access road at the foot of the line and the landmark at the top.
function station(root, way, end, paint, region) {
  const top = end > 0
  const p = way.at(top ? way.length - stop : stop)
  const m = model(root, p.x, p.y, p.z)
  m.group.rotation.y = p.yaw
  const alpine = region === 7
  const roof = alpine ? 0x344c88 : region === 2 ? 0x0b8580 : 0xb4422b
  const stone = alpine ? 0x93959e : 0xbe8c63
  const trim = alpine ? timber : ink
  const pitch = alpine ? 0.56 : 0.32
  m.box(stone, 0, -1.95, end * 2.6, 16.4, 3.4, 16.6)
  m.box(0xe7c595, 0, -0.17, end * 2.6, 16.6, 0.25, 16.7)
  for (const s of [-1, 1]) {
    const x = 5.6 * s
    m.box(stone, x, 0.39, 0, 4.2, 0.93, 10)
    m.box(cream, x, 0.95, 0, 4.2, 0.26, 10)
    m.box(gold, 3.84 * s, 1.095, 0, 0.23, 0.04, 10)
    for (let i = 1; i <= 5; i++)
      m.box(i % 2 ? cream : 0xe0b78e, x, -0.04 + i * 0.093, end * (7.2 - i * 0.4), 3.6, i * 0.186, 0.4)

    // Timber knee braces, light boxes and a small bench under each gable.
    for (const z of [-4.5, 0, 4.5]) {
      for (const side of [-1, 1]) {
        const post = x + side * 1.64
        m.box(trim, post, 2.86, z, 0.2, 3.65, 0.22)
        m.box(paint, post, 1.45, z, 0.32, 0.83, 0.34)
        m.box(trim, post - side * 0.37, 4.13, z, 0.15, 1.21, 0.17, side * 0.78)
      }
      m.box(trim, x, 4.56, z, 4.51, 0.23, 0.26)
      m.box(windowColor, x, 4.34, z, 1.4, 0.19, 0.27)
    }
    for (const side of [-1, 1]) {
      const rx = x + side * 1.19
      const length = 2.44 / Math.cos(pitch)
      const y = 4.63 + 1.19 * Math.tan(pitch)
      m.box(roof, rx, y, 0, length, 0.28, 10.5, -side * pitch)
      if (alpine) m.box(0xf3fcff, rx, y + 0.19, 0, length, 0.16, 10.6, -side * pitch)
      for (const z of [-5.28, 5.28]) m.box(cream, rx, y, z, length, 0.26, 0.15, -side * pitch)
      m.box(cream, 7.21 * s, 1.96, side * 2.3, 0.13, 0.13, 4.43)
      m.box(trim, 7.21 * s, 1.53, side * 2.3, 0.11, 0.09, 4.43)
    }
    const ridge = 4.83 + 2.38 * Math.tan(pitch)
    m.box(paint, x, ridge, 0, 0.3, 0.29, 10.84)
    roofLantern(m, x, ridge, region, roof, paint)
    for (const k of [-1, 1]) {
      m.box(trim, x, 4.59, k * 5.16, 4.77, 0.19, 0.23)
      m.box(paint, x, 4.6 + (ridge - 4.6) / 2, k * 5.16, 0.2, ridge - 4.6, 0.2)
      if (k === end) continue
      m.box(cream, x, 4.28, k * 5.14, 0.16, 0.57, 0.16)
      m.drum(windowColor, x, 3.93, k * 5.14, 0.31, 0.23, 0.48, 8)
      m.drum(trim, x, 4.22, k * 5.14, 0.13, 0.4, 0.23, 8)
    }
    m.box(timber, s * 6.57, 1.63, -end * 2.24, 0.74, 0.18, 3.1)
    m.box(timber, s * 6.91, 1.99, -end * 2.24, 0.14, 0.77, 3.1)
    for (const z of [-1, 1]) m.box(ink, s * 6.57, 1.34, -end * 2.24 + z, 0.43, 0.54, 0.26)
    pedestrian(
      m,
      x - 0.5 * s,
      1.08,
      end * (s > 0 ? 2.9 : -1.5),
      s > 0 ? teal : paint,
      s > 0 ? 0xb76543 : 0xf0ac70,
    )
    if (s === end) pedestrian(m, x, 1.08, end * 1.36, coral, 0x9b512e, 0.8)

    // Enamel direction boards point to the line from the street.
    m.box(ink, x, 3.78, 4.53 * end, 2.34, 0.83, 0.15)
    for (const k of [-1, 1]) m.box(gold, x + k * 0.29, 3.79, 4.63 * end, 0.78, 0.16, 0.08, -k * 0.56)
    if (!top) {
      m.box(ink, s * offset, 0.44, -7, 2.62, 0.81, 0.51)
      m.box(coral, s * offset, 0.87, -7, 2.72, 0.25, 0.6)
      for (const k of [-1, 1]) m.box(cream, s * offset + k * 0.74, 0.9, -7, 0.37, 0.27, 0.62)
    }
  }
  // Double-faced station clock above the tracks.
  m.box(trim, 0, 5.12, end * 4.5, 8.14, 0.54, 0.38)
  m.box(paint, 0, 5.44, end * 4.5, 8.38, 0.15, 0.46)
  for (const s of [-1, 1])
    for (let j = 0; j < 3; j++)
      m.box(j ? cream : gold, s * (2.2 - 0.24 * j), 5.89 - j * 0.19, end * 4.5, 2.74 - j * 0.5, 0.17, 0.29)
  const setClock = stationClock(m, 0, 5.22, end * 4.5, 1, 0.23)

  if (top) {
    // The haul rope returns around the bullwheel below the diesel house.
    m.drum(ink, 0, 0.31, stop, offset, offset, 0.49, 28)
    m.drum(gold, 0, 0.59, stop, offset, offset, 0.14, 28)
    m.box(paint, 0, 1.85, stop, 3.36, 2.47, 2.81)
    m.box(cream, 0, 3.1, stop, 3.68, 0.26, 3.12)
    m.box(roof, 0, 3.34, stop, 3.81, 0.27, 3.23)
    for (const side of [-1, 1]) {
      m.box(windowColor, side * 1.69, 2.15, stop, 0.09, 1.08, 2.18)
      for (const z of [-0.37, 0.37]) m.box(cream, side * 1.75, 2.15, stop + z, 0.08, 1.21, 0.11)
      for (let i = 0; i < 5; i++) m.box(ink, 0, 1.14 + i * 0.36, stop + side * 1.43, 2.68, 0.19, 0.1)
    }
    m.drum(ink, -1, 3.99, stop + 0.72, 0.22, 0.28, 1.4, 10)
    m.drum(steel, -1, 4.62, stop + 0.72, 0.34, 0.34, 0.17, 10)
  }
  m.finish(true)
  return setClock
}

// The same offsets along the track normal work on the platforms and on
// the 64-degree pitch above the canyon. Vertical offsets would bury the
// rails in the sleepers on the steepest sections.
function track(m, way, paint) {
  function strip(x, y, x2, y2, color) {
    m.patch(color, way.samples.length - 1, 1, (u, v) => {
      const p = way.at(Math.max(1, u * way.length), v ? x2 : x)
      const h = v ? y2 : y
      const back = h * Math.sin(p.slope)
      return [p.x - back * Math.sin(p.yaw), p.y + h * Math.cos(p.slope), p.z - back * Math.cos(p.yaw)]
    })
  }
  strip(-3.7, 0, 3.7, 0, 0x756964)
  for (const s of [-1, 1]) {
    const center = s * offset
    strip(center - 0.07, 0.24, center + 0.07, 0.24, ink)
    for (const x of [center - wheelLine, center + wheelLine]) {
      const l = x - railHead / 2,
        r = x + railHead / 2
      strip(l, 0.22, r, 0.22, 0xd2e6ec)
      strip(l, 0.055, l, 0.22, steel)
      strip(r, 0.22, r, 0.055, steel)
    }
    strip(s * 3.68, 0, s * 3.68, 0.19, 0x967c69)
    strip(s * 3.68, 0.19, s * 4.1, 0.19, 0xe4bf94)
    strip(s * 4.1, 0.19, s * 4.6, -3.5, 0x94725e)
  }
  for (let i = 0, d = 1; d < way.length; i++, d += 1.4) {
    const p = way.at(d)
    m.box(i % 3 ? 0x664337 : 0x785041, p.x, p.y, p.z, 6.95, 0.21, 0.44, 0, p.yaw, -p.slope)
    // Cable guides and bright surveying marks on the retaining curbs.
    if (i % 10 || d < 15 || d > way.length - 15) continue
    for (const side of [-1, 1]) {
      const q = way.at(d, side * offset)
      m.box(steel, q.x, q.y, q.z, 0.65, 0.41, 0.42, 0, q.yaw, -q.slope)
      const e = way.at(d, side * 3.89)
      m.box(paint, e.x, e.y, e.z, 0.45, 0.49, 1.65, 0, e.yaw, -e.slope)
    }
  }
}

export function funicular(root, m, way, region) {
  const paint = region === 2 ? gold : region === 4 ? 0xf45930 : 0xe72b3b
  const clocks = [-1, 1].map((end) => station(root, way, end, paint, region))
  const car = carriage(root, paint)
  const counterweight = car.clone()
  root.add(counterweight)
  track(m, way, paint)

  return (time, sky) => {
    if (sky?.hour != null) for (const setClock of clocks) setClock(sky.hour)
    const phase = time % 96
    const u = 0.5 - 0.5 * Math.cos(Math.PI * clamp(((phase < 48 ? phase : 96 - phase) - 4) / 40))
    // A single haul rope keeps the distances travelled exactly complementary.
    const d = stop + u * (way.length - 2 * stop)
    place(car, way, way.length - d, -offset)
    place(counterweight, way, d, offset)
  }
}
