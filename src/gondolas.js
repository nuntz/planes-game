import { LOD } from 'three'
import { panorama } from './canopy.js'
import { landmarkModel as model, enamel, cream, ink, gold, coral, teal, blue, light } from './models.js'
import { TAU } from './math.js'
import { windowColor } from './lighting.js'

// Face out through either side. Everything except the waving forearm is
// batched with the cabin, including the seats and the passengers.
function passenger(m, x, y, z, side, size, coat, hat, skin, winter, wave) {
  const at = (dx, dy, dz) => [x + dx * size, y + dy * size, z + dz * side * size]
  const ball = (color, dx, dy, dz, r, h = r, d = r) =>
    m.oval(color, ...at(dx, dy, dz), size * r, size * h, size * d)
  const band = (color, dy, r, h) => m.drum(color, ...at(0, dy, 0), r * size, r * size, h * size, 10)
  m.drum(coat, ...at(0, 0.45, 0), 0.31 * size, 0.39 * size, 0.9 * size, 10)
  band(hat, 0.87, 0.32, 0.15)
  ball(skin, 0, 1.25, 0, 0.4, 0.42, 0.39)
  m.patch(ink, 6, 1, (u, v) => {
    const t = 2 * u - 1
    return at(t * 0.091, 1.09 + 0.046 * t * t + 0.027 * v, 0.378)
  })
  for (const k of [-1, 1]) {
    ball(skin, k * 0.38, 1.21, 0, 0.079, 0.105, 0.085)
    ball(ink, k * 0.145, 1.24, 0.351, 0.048, 0.066, 0.041)
    m.beam(ink, at(k * 0.2, 0.09, 0), at(k * 0.2, 0.07, 0.65), 0.15 * size)
    m.beam(ink, at(k * 0.2, 0.07, 0.65), at(k * 0.2, -0.46, 0.65), 0.14 * size)
    const high = wave && k === side
    const elbow = at(k * 0.53, high ? 1 : 0.44, 0.19)
    m.beam(coat, at(k * 0.22, 0.74, 0), elbow, 0.145 * size)
    const hand = winter ? hat : skin
    if (high) {
      const arm = model(m.group, ...elbow)
      arm.group.scale.setScalar(size)
      arm.drum(coat, 0, 0.24, 0, 0.12, 0.14, 0.54, 8)
      arm.oval(hand, 0, 0.58, 0, 0.15, 0.19, 0.14)
      arm.oval(hand, -k * 0.15, 0.53, 0, 0.064, 0.087, 0.07)
      arm.finish(true, enamel).name = 'Wave'
    } else {
      m.beam(coat, elbow, at(k * 0.49, 0.38, 0.62), 0.122 * size)
      ball(hand, k * 0.49, 0.38, 0.62, 0.145)
    }
  }
  ball(hat, 0, 1.5, 0, 0.42, 0.28, 0.42)
  if (winter) {
    band(cream, 1.46, 0.45, 0.14)
    ball(hat, 0, 1.83, 0, 0.135)
  } else ball(hat, 0, 1.48, 0.34, 0.4, 0.055, 0.32)
}

// Alternate short greetings with a quiet beat, offset around the wheel.
export function greetings(cabin) {
  const arms = cabin.getObjectsByProperty('name', 'Wave')
  return (t) => {
    arms.forEach((arm, i) => {
      const phase = t + i * 3.8
      const reach = Math.sign(arm.position.x)
      arm.rotation.z = -reach * (0.43 + 0.48 * Math.sin(phase * 6) * (0.5 + 0.5 * Math.cos(phase)))
    })
  }
}

const colors = [coral, 0x3085f4, gold, 0xec4280, teal]
export function pierCabins(parent, count) {
  const cabins = []
  for (let i = 0; i < count; i++) {
    const cabin = i < colors.length ? pierCabin(i) : cabins[i % colors.length].clone()
    parent.add(cabin)
    cabins.push(cabin)
  }
  return cabins
}

function pierCabin(i) {
  const pod = new LOD()
  pod.name = 'Gondola'
  const cab = model(pod)
  const color = colors[i]
  const accent = colors[(i + 2) % colors.length]
  cab.drum(ink, 0, 0, 0, 0.82, 0.82, 2.3, 16, 0, Math.PI / 2)
  cab.drum(gold, 0, -0.92, 0, 0.65, 1.42, 0.8)
  // Scalloped awning with alternating silk panels and a brass hem.
  cab.panels(48, 6, (u, v) => {
    const a = u * TAU
    const pleat = Math.sin(6 * a) ** 2
    const r = v * (4.42 + 0.08 * pleat)
    return [r * Math.sin(a), -1.1 - v * v * (1.14 + 0.22 * pleat), r * Math.cos(a)]
  }, (j) => Math.floor(j / 4) % 2 ? cream : color)
  cab.panels(48, 2, (u, v) => {
    const a = u * TAU
    const pleat = Math.sin(6 * a) ** 2
    const r = 4.42 + 0.08 * pleat
    return [r * Math.sin(a), -2.24 - v * 0.34 - pleat * (0.22 + 0.16 * v), r * Math.cos(a)]
  }, (j, k) => k ? gold : color)
  cab.drum(cream, 0, -2.39, 0, 4.08, 4.08, 0.1, 32)
  cab.drum(light, 0, -2.48, 0, 1.3, 1.23, 0.18, 16)

  cab.turn(color, 0, 0, 0, [
    [-7.26, 0], [-7.26, 2.3], [-7.07, 3.12], [-6.64, 3.82], [-6.18, 4.07],
    [-5.56, 4.19], [-5.44, 4.08], [-5.52, 3.88], [-6.48, 3.5], [-6.48, 0],
  ], 32)
  cab.turn(cream, 0, 0, 0, [[-6.91, 3.44], [-6.7, 3.8], [-6.6, 3.89]], 32)
  cab.turn(gold, 0, 0, 0, [[-5.68, 4.18], [-5.53, 4.26], [-5.39, 4.12], [-5.47, 3.89]], 32)
  cab.turn(cream, 0, 0, 0, [[-5.07, 3.93], [-4.97, 4.04], [-4.87, 3.93], [-4.97, 3.82], [-5.07, 3.93]], 32)
  for (let j = 0; j < 12; j++) {
    const a = j * TAU / 12
    const x = Math.sin(a), z = Math.cos(a)
    cab.oval(light, x * 4.41, -2.54, z * 4.41, 0.16, 0.16, 0.16)
    if (j % 2 === 0) {
      // Raised five-point stars on the curved tub.
      cab.patch(light, 10, 1, (u, v) => {
        const r = v * (Math.round(u * 10) % 2 ? 0.21 : 0.5)
        const angle = a + r * Math.sin(u * TAU) / 4
        const h = r * Math.cos(u * TAU)
        return [(4.14 + h * 0.28) * Math.sin(angle), -6.14 + h, (4.14 + h * 0.28) * Math.cos(angle)]
      })
    }
  }
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) {
      cab.drum(cream, k * 2.78, -3.96, s * 2.78, 0.13, 0.13, 3.39, 8)
      cab.drum(gold, k * 2.78, -4.93, s * 2.78, 0.19, 0.19, 0.57, 8)
    }
    cab.box(ink, 0, -5.98, s * 1.98, 4.12, 1.02, 1.6)
    cab.box(accent, 0, -5.32, s * 1.95, 4.12, 0.32, 1.6)
    cab.box(ink, 0, -4.96, s * 1.61, 4.12, 1.35, 0.31)
    passenger(cab, -1.03, -5.16, 2.14 * s, s, 1.2, accent, cream, 0xac593c, false, s < 0)
    passenger(cab, 1.03, -5.16, 2.14 * s, s, 1, blue, color, 0xffbb80, false, s > 0)
  }
  pod.addLevel(cab.finish(true, enamel), 0)

  // At a few pixels across keep the striped silhouette in one draw.
  const far = model(pod)
  far.panels(12, 2, (u, v) => [
    4.46 * v * Math.sin(TAU * u), -1.04 - 1.59 * v * v, 4.46 * v * Math.cos(TAU * u),
  ], (j) => j % 2 ? cream : color)
  far.turn(color, 0, 0, 0, [[-7.22, 0], [-7.22, 2.5], [-6.44, 4], [-5.4, 4.2], [-5.4, 0]], 12)
  far.drum(gold, 0, -0.7, 0, 0.53, 1.24, 1.31, 8)
  for (const s of [-1, 1]) {
    far.box(ink, s * 1.1, -4.57, 0, 1.31, 1.97, 4.85)
    for (const k of [-1, 1]) far.box(cream, s * 2.78, -4, k * 2.78, 0.29, 3.2, 0.29)
  }
  pod.addLevel(far.finish(true, enamel), 800, 0.1)
  return pod
}

const steel = 0x536d89

// Each course follows the same four corner centres. Varying just the
// radius gives the car a rolled belly and bows the panoramic glass.
function shell(m, courses) {
  m.panels(36, courses.length - 1, (u, v) => {
    const i = Math.round(36 * u)
    const corner = Math.floor(i / 9) % 4
    const a = (corner + (i % 9) / 8) * Math.PI / 2
    const [y, r] = courses[Math.round(v * (courses.length - 1))]
    return [
      (corner < 2 ? 2.55 : -2.55) + r * Math.sin(a),
      y,
      (corner === 0 || corner === 3 ? 1.27 : -1.27) + r * Math.cos(a),
    ]
  }, (_, j) => courses[j][2])
}

function skiRack(m) {
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * 0.35
    const color = i < 2 ? teal : gold
    const h = i < 2 ? -11.07 : -11.41
    m.box(color, 3.93, (h - 14.38) / 2, z, 0.1, h + 14.38, 0.28)
    m.box(cream, 3.99, h - 0.46, z, 0.02, 0.2, 0.28, 0, 0, 0.4)
    m.box(ink, 4.04, -13.02, z, 0.18, 0.36, 0.21)
    m.patch(color, 8, 6, (u, v) => {
      const taper = Math.sqrt(1 - v ** 5)
      return [
        3.93 + 0.27 * v * v + 0.05 * Math.cos(TAU * u) * taper,
        h + 0.48 * v,
        z + 0.14 * Math.sin(TAU * u) * taper,
      ]
    })
  }
  m.rounded(ink, 3.96, -14.38, 0, 0.65, 0.58, 1.73, 0.1)
  m.box(steel, 4.29, -14.19, 0, 0.06, 0.11, 1.71)
  m.box(steel, 4.1, -12.51, 0, 0.09, 0.12, 1.64)
  for (const k of [-1, 1]) m.box(steel, 3.87, -12.51, k * 0.78, 0.52, 0.12, 0.08)
}

function cabin(m, paint, side) {
  shell(m, [
    [-14.98, 0.48, ink], [-14.79, 0.86, paint], [-14.54, 1.07, paint],
    [-13.82, 1.14, cream], [-13.68, 1.15, gold], [-13.58, 1.15, ink], [-13.46, 1.15],
  ])
  m.rounded(ink, 0, -14.84, 0, 6.12, 0.32, 3.55, 0.16)
  shell(m, [
    [-11.04, 0.96, ink], [-10.92, 0.94, paint], [-10.85, 1.21, paint],
    [-10.68, 1.2, cream], [-10.48, 1.02, cream], [-10.34, 0.6],
  ])
  m.rounded(cream, 0, -10.58, 0, 6.44, 0.57, 3.91, 0.28)
  m.rounded(windowColor, 0, -10.86, 0, 5.56, 0.18, 3.02, 0.08)
  const pane = model(m.group)
  shell(pane, [
    [-13.46, 1.15, ink], [-12.98, 1.21, ink], [-12.42, 1.22, ink], [-11.83, 1.16, ink],
    [-11.43, 1.08, ink], [-11.04, 0.96],
  ])
  pane.finish(false, panorama)
  for (const s of [-1, 1]) {
    // Sliding doors with recessed pulls and a folding step below.
    m.box(steel, 0, -14.81, s * 2.42, 2.23, 0.15, 0.54)
    m.box(gold, 0, -14.8, s * 2.7, 2.21, 0.11, 0.04)
    m.box(paint, 0, -14.16, s * 2.39, 1.98, 1.14, 0.21)
    for (const x of [-1, 0, 1]) {
      m.box(ink, x, -14.13, s * 2.47, 0.07, 1.23, 0.1)
      m.beam(ink, [x, -13.59, s * 2.45], [x, -12.28, s * 2.52], 0.078)
      m.beam(ink, [x, -12.28, s * 2.52], [x, -10.87, s * 2.25], 0.078)
    }
    for (const k of [-1, 1]) {
      m.box(cream, k * 0.5, -13.72, s * 2.5, 0.88, 0.14, 0.04)
      m.box(gold, k * 0.14, -14.04, s * 2.53, 0.09, 0.43, 0.1)
      // White summits on both flanks, repeated on the uphill nose.
      const x = k * 1.92
      m.patch(cream, 1, 1, (u, v) => [
        x + (u - 0.5) * 1.31 * (1 - v), -14.51 + v * 0.57, s * (2.374 + v * 0.052),
      ])
      m.drum(gold, x + 0.39, -14.06, s * 2.43, 0.135, 0.135, 0.06, 14, 0, Math.PI / 2)
      m.beam(ink, [k * 2.63, -13.5, s * 2.41], [k * 2.63, -12.33, s * 2.49], 0.1)
      m.beam(ink, [k * 2.63, -12.33, s * 2.49], [k * 2.63, -10.93, s * 2.21], 0.1)
      m.drum(ink, k * 3.69, -14.17, s * 1.04, 0.26, 0.26, 0.14, 16, Math.PI / 2)
      m.drum(light, k * 3.77, -14.17, s * 1.04, 0.18, 0.18, 0.06, 16, Math.PI / 2)
      // Leave an aisle between the two pairs of back-to-back seats.
      m.box(ink, k * 1.96, -14.09, s * 1.12, 1.84, 0.47, 1.31)
      m.box(steel, k * 1.96, -13.38, s * 0.37, 1.84, 1.47, 0.22)
      const adult = k * side > 0
      passenger(m, k * 1.86, -13.86, 1.13 * s, s, adult ? 1.26 : 1.11,
        adult ? gold : teal, adult ? coral : gold, adult ? 0xba714d : 0xffbf83, true, s === k)
    }
    m.box(ink, s * 3.48, -14.69, 0, 0.42, 0.19, 2.98)
    m.box(steel, 0, -10.26, s * 1.38, 5.69, 0.24, 0.25)
  }
  skiRack(m)
  // Fleet numbers on the roof face pilots following the descent.
  m.drum(paint, 0, -10.26, 0, 1.02, 1.02, 0.12, 32)
  m.drum(ink, 0, -10.2, 0, 0.88, 0.88, 0.04, 32)
  if (side > 0) {
    m.box(cream, 0, -10.16, 0.06, 1.16, 0.04, 0.23)
    m.box(cream, 0.47, -10.16, -0.13, 0.23, 0.04, 0.32)
    m.box(cream, -0.51, -10.16, 0.06, 0.2, 0.04, 0.68)
  } else {
    for (const x of [-0.5, 0, 0.5]) m.box(cream, x, -10.16, 0, 0.22, 0.04, 0.89)
    for (const k of [-1, 1]) m.box(cream, k * 0.25, -10.16, k * 0.34, 0.34, 0.04, 0.21)
  }
  m.drum(cream, -3.71, -14.16, 0, 0.35, 0.35, 0.09, 24, Math.PI / 2)
  m.drum(ink, -3.77, -14.16, 0, 0.29, 0.29, 0.05, 24, Math.PI / 2)
  m.patch(cream, 1, 1, (u, v) => [-3.81, -14.27 + v * 0.29, (u - 0.5) * 0.42 * (1 - v)])
  for (const s of [-1, 1]) {
    m.rounded(steel, s * 1.89, -10.21, 0, 1.38, 0.34, 1.64, 0.15)
    for (let i = -2; i <= 2; i++) m.box(ink, s * 1.89 + i * 0.21, -10.03, 0, 0.12, 0.04, 1.28)
  }
}

// A carriage follows the pitch of the rope. Its cross pin carries the
// independently suspended cabin and the fork that spreads onto the roof.
export function alpineCar(parent, side) {
  const root = model(parent).group
  root.userData.site = true
  const paint = side > 0 ? 0xf32f3b : 0x0875ed
  const truck = model(root)
  for (const s of [-1, 1]) {
    truck.box(steel, 0, 0.1, s * 0.51, 4.26, 0.36, 0.14)
    for (const k of [-1, 1])
      truck.beam(ink, [0, -0.18, s * 0.53], [k * 1.76, 0.6, s * 0.53], 0.14)
    for (const x of [-1.62, -0.54, 0.54, 1.62]) {
      truck.drum(ink, x, 0.56, s * 0.24, 0.5, 0.5, 0.25, 16, 0, Math.PI / 2)
      truck.drum(steel, x, 0.56, s * 0.38, 0.36, 0.36, 0.08, 16, 0, Math.PI / 2)
      truck.drum(gold, x, 0.56, s * 0.43, 0.18, 0.18, 0.08, 12, 0, Math.PI / 2)
    }
  }
  truck.drum(ink, 0, 0, 0, 0.49, 0.49, 1.88, 16, 0, Math.PI / 2)
  truck.finish(true, enamel).name = 'Cable carriage'
  const car = model(root)
  cabin(car, paint, side)
  const wave = greetings(car.group)
  for (const s of [-1, 1]) {
    car.drum(gold, 0, 0, s * 0.95, 0.31, 0.31, 0.19, 12, 0, Math.PI / 2)
    car.beam(ink, [0, 0, s * 0.77], [0, -6.1, s * 0.77], 0.22)
    car.box(paint, 0, -6.22, s * 0.77, 0.72, 1.01, 0.52)
    car.drum(gold, 0, -6.22, s * 1.05, 0.2, 0.2, 0.11, 12, 0, Math.PI / 2)
    for (const k of [-1, 1]) {
      car.beam(steel, [0, -6.32, s * 0.77], [k * 2.47, -10.18, s * 1.38], 0.17)
      car.box(ink, k * 2.47, -10.11, s * 1.38, 0.65, 0.44, 0.46)
    }
  }
  car.finish(true, enamel).name = 'Alpine gondola'
  return (point, pitch, u, t) => {
    wave(t + side)
    root.position.set(...point)
    truck.group.rotation.z = pitch
    const travel = Math.sin(Math.PI * u)
    car.group.rotation.x = travel * 0.026 * Math.sin(0.94 * t + side)
    car.group.rotation.z = travel * (0.023 * (2 * u - 1) + 0.009 * Math.sin(1.2 * t))
  }
}
