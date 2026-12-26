import { wings } from './trains.js'
import { stationClock } from './stationClock.js'
import { model, enamel, cream, ink, gold, coral, teal, pedestrian } from './models.js'
import { windowColor as glass } from './lighting.js'

const ends = [-1, 1]
const pine = 0x115256,
  copper = 0x108c85,
  tile = 0xc73d26,
  wood = 0x88432a
const stone = 0xffda9a,
  brass = 0xffad28

// Light the paving and the undersides of the canopies in the same pass as
// the building. Lamp bays repeat every eight metres along the platform.
const finish = enamel.clone()
finish.defines = { ...enamel.defines }
finish.onBeforeCompile = (shader) => {
  enamel.onBeforeCompile(shader)
  const local = 'varying vec3 platformPos;\n'
  shader.vertexShader =
    local +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nplatformPos = position;')
  shader.fragmentShader =
    local +
    shader.fragmentShader.replace(
      'vec3 ray=sunPosition-cameraPosition;',
      `
    vec3 delta = vec3(abs(platformPos.x)-5.6, platformPos.y-4., mod(platformPos.z+4.,8.)-4.);
    float pool = exp2(-dot(delta*delta, vec3(.105,.082,.15)));
    outgoingLight += lamps*pool*vec3(1.,.48,.14)*(.24+diffuseColor.rgb);
    vec3 ray=sunPosition-cameraPosition;`,
    )
}

// Follow the rail around each bend. Keep a small boarding gap at the
// train and blend the slope back into the level station forecourt.
function platform(m, route, d, side, length, back) {
  const origin = route.at(d)
  const c = Math.cos(origin.yaw),
    s = Math.sin(origin.yaw)
  function point(u, offset, h) {
    const along = (u - 0.5) * length
    const p = route.at(d + along, side * offset)
    const dx = p.x - origin.x,
      dz = p.z - origin.z
    return [dx * c - dz * s, p.y - origin.y + h, dx * s + dz * c]
  }
  const n = Math.ceil(length / 3)
  m.patch(0x876759, n, 1, (u, v) => point(u, 1.78, v ? 0.88 : -5))
  m.patch(cream, n, 1, (u, v) => point(u, v ? 2.11 : 1.78, 0.88))
  m.patch(gold, n, 1, (u, v) => point(u, v ? 2.34 : 2.11, 0.88))
  // Level the paving under the furniture while the coping follows the grade.
  m.patch(0xe6bd89, n, 1, (u, v) => (v ? [side * 5, 0.88, (u - 0.5) * length] : point(u, 2.34, 0.88)))
  m.patch(0xe6bd89, 1, 1, (u, v) => [side * (v ? back : 5), 0.88, (u - 0.5) * length])
  m.patch(0x876759, 1, 1, (u, v) => [side * back, v ? 0.88 : -5, (u - 0.5) * length])
  for (const end of [0, 1])
    m.patch(0x876759, 3, 1, (u, v) =>
      u < 0.5
        ? point(end, u ? 2.34 : 1.78, v ? 0.88 : -5)
        : [side * (u === 1 ? back : 5), v ? 0.88 : -5, (end - 0.5) * length],
    )
}

// A hipped roof with raised seams and a deep shadow under the eaves.
function hip(m, x, y, z, w, d, rise, color, ridge = d - w) {
  m.box(ink, x, y - 0.13, z, w, 0.28, d)
  m.box(cream, x, y + 0.05, z, w + 0.14, 0.2, d + 0.14)
  for (const s of ends) {
    m.patch(color, 1, 1, (u, v) => [
      x + (s * w * (1 - v)) / 2,
      y + 0.14 + rise * v,
      z + ((2 * u - 1) * (d + (ridge - d) * v)) / 2,
    ])
    m.patch(color, 1, 1, (u, v) => [
      x + ((2 * u - 1) * w * (1 - v)) / 2,
      y + 0.14 + rise * v,
      z + (s * (d + (ridge - d) * v)) / 2,
    ])
    for (const k of ends)
      m.beam(
        color,
        [x + (k * w) / 2, y + 0.15, z + (s * d) / 2],
        [x, y + rise + 0.15, z + (s * ridge) / 2],
        0.13,
      )
  }
  if (ridge) m.box(color, x, y + rise + 0.23, z, 0.48, 0.36, ridge + 0.6)
}

// Round-headed windows on both long walls, with an inset fanlight.
function arcade(m, x, y, z, half, r, h) {
  for (const s of ends) {
    const face = x + s * half
    function pane(color, radius, offset, base) {
      m.patch(color, 10, 1, (u, v) => [
        face + s * offset,
        v ? y + h + radius * Math.sin(u * Math.PI) : y + base,
        z + radius * Math.cos(u * Math.PI),
      ])
    }
    pane(cream, r + 0.25, 0.04, -0.22)
    pane(ink, r, 0.085, 0)
    pane(glass, r - 0.09, 0.13, 0.09)
    m.box(cream, face + s * 0.17, y + h, z, 0.13, 0.16, r * 2.1)
    m.box(cream, face + s * 0.18, y + h / 2, z, 0.13, h, 0.14)
    m.box(stone, face + s * 0.15, y - 0.14, z, 0.49, 0.26, r * 2 + 0.71)
  }
}

function lantern(m, x, z, height = 4.8) {
  m.box(ink, x, height / 2, z, 0.17, height, 0.17)
  m.box(pine, x, 1.35, z, 0.45, 1, 0.45)
  m.drum(brass, x, height - 0.5, z, 0.46, 0.28, 0.22, 6)
  m.drum(glass, x, height, z, 0.54, 0.37, 0.85, 6)
  m.drum(ink, x, height + 0.64, z, 0.11, 0.72, 0.47, 6)
}

function garden(m, x, z, flowers) {
  m.box(0xb05a3b, x, 1.19, z, 1.36, 0.68, 4.4)
  m.box(cream, x, 1.53, z, 1.52, 0.18, 4.56)
  m.box(0x347446, x, 1.77, z, 1.27, 0.47, 4.29)
  for (let j = -2; j <= 2; j++)
    m.oval(j % 2 ? flowers : gold, x + (j % 2 ? 0.24 : -0.24), 2, z + j * 0.82, 0.49, 0.39, 0.58)
}

function bench(m, side, z, at) {
  m.box(wood, side * at, 1.44, z, 0.74, 0.16, 3.7)
  m.box(wood, side * (at + 0.35), 1.94, z, 0.14, 0.63, 3.7)
  for (const s of ends) m.box(ink, side * at, 1.15, z + s * 1.26, 0.68, 0.59, 0.17)
}

function travellers(m, side) {
  pedestrian(m, side * 5.4, 0.88, 3, coral, 0x995331)
  pedestrian(m, side * 5.2, 0.88, 4, gold, 0xd68851, 0.78)
  pedestrian(m, side * 6, 0.88, -6, teal)
  for (const z of [2.1, -5.1]) {
    const x = side * 5.7
    m.box(z > 0 ? 0x94412a : 0xea8321, x, 1.23, z, 0.52, 0.72, 0.9)
    m.box(ink, x, 1.63, z, 0.14, 0.15, 0.41)
    for (const s of ends) m.box(stone, x, 1.23, z + s * 0.31, 0.56, 0.75, 0.07)
  }
}

function bayHall(m) {
  const x = -13.6,
    z = -6
  m.box(0xe58c52, x, 5.93, z, 8.8, 10.3, 38)
  m.box(pine, x, 1.35, z, 9.2, 1, 38.4)
  m.box(cream, x, 5.8, z, 9.2, 0.38, 38.4)
  m.box(stone, x, 10.7, z, 9.36, 0.69, 38.7)
  for (const s of ends) {
    hip(m, x, 11.1, z + s * 12.36, 10.6, 15.28, 4.1, tile, 9.3)
    for (let j = 0; j < 4; j++) {
      const bay = z + s * (6.5 + 3.4 * j)
      arcade(m, x, 6.57, bay, 4.4, 1.08, 2.03)
      arcade(m, x, 2.15, bay, 4.4, 1.08, 1.88)
    }
    // End pavilions, chimneys and paired skylights on each slope.
    const end = z + 19 * s
    m.box(cream, x, 6, end, 9.1, 9.91, 0.53)
    for (const k of ends) {
      m.box(copper, x + k * 2, 6, end, 2.49, 7.84, 0.64)
      for (const y of [3.72, 8.18]) m.box(glass, x + k * 2, y, end, 2.1, 3.12, 0.75)
      for (const j of [9, 13]) {
        const pane = z + k * j
        m.box(ink, x + s * 2.53, 13.49, pane, 3.24, 0.27, 2.42, -s * 0.66)
        m.box(glass, x + s * 2.53, 13.63, pane, 2.96, 0.26, 2.09, -s * 0.66)
        m.box(ink, x + s * 2.53, 13.77, pane, 3.19, 0.12, 0.13, -s * 0.66)
      }
    }
    m.box(wood, x, 15.47, z + s * 16, 1.6, 4.28, 2.22)
    m.box(cream, x, 17.38, z + s * 16, 1.93, 0.53, 2.56)
    for (const k of ends) m.drum(tile, x, 18, z + s * 16 + k * 0.57, 0.41, 0.34, 0.88, 8)
  }

  // Four clock faces above the entrance, crowned with a ribbed copper cupola.
  m.box(0xc45c39, x, 11.23, z, 9.6, 20.8, 9.6)
  for (const s of ends) for (const k of ends) m.box(stone, x + 4.53 * k, 11.39, z + 4.53 * s, 0.86, 21, 0.86)
  arcade(m, x, 1.23, z, 4.8, 2.46, 4.44)
  for (const j of [-1, 0, 1]) arcade(m, x, 9.26, z + j * 2.32, 4.8, 0.77, 3.43)
  for (const y of [8.6, 14.27, 21.76]) {
    m.box(cream, x, y, z, 10.49, 0.58, 10.49)
    m.box(brass, x, y + 0.39, z, 10.01, 0.22, 10.01)
  }
  // The street arrives beside the east wing. A short flight of steps
  // brings the forecourt up to platform level under the entrance canopy.
  m.box(0xe6bd89, -21.54, -0.22, 2.14, 3.09, 2.2, 25.64)
  for (let i = 0; i < 3; i++)
    m.box(i === 1 ? stone : cream, -23.36 - 0.52 * i, -0.24 - 0.16 * i, 12.31, 0.54, 1.87, 5.18)
  m.box(pine, -20.43, 5.04, z, 4.55, 0.39, 7.94, 0.17)
  m.box(pine, -22.62, 4.72, z, 0.26, 1.15, 3.88)
  wings(m, -22.78, 4.72, z, gold)
  m.box(brass, -22.64, 4.68, z, 0.19, 0.25, 8.05)
  m.box(glass, -20.68, 4.69, z, 0.43, 0.25, 3.7)
  for (const k of ends) {
    m.box(pine, -22.06, 2.8, z + k * 3.51, 0.28, 4.04, 0.28)
    m.box(brass, -22.06, 1.38, z + k * 3.51, 0.48, 1.05, 0.48)
    m.box(wood, -18.66, 1.78, z + k * 1.19, 0.18, 1.31, 2.28)
    m.box(gold, -18.73, 2.89, z + k * 0.32, 0.14, 0.78, 0.11)
  }
  for (let j = 1; j < 6; j++) {
    const a = (Math.PI * j) / 6
    m.beam(cream, [-18.65, 5.67, z], [-18.65, 5.67 + 2.42 * Math.sin(a), z + 2.42 * Math.cos(a)], 0.075)
  }
  garden(m, -21.87, 3.37, coral)
  lantern(m, -22.29, 8.03)

  const clocks = [false, true].map((across) => stationClock(m, x, 18, z, 2.79, 4.81, across))
  m.box(pine, x, 22.47, z, 10.67, 0.53, 10.67)
  m.drum(copper, x, 23.11, z, 4.63, 5.32, 0.87, 16)
  m.drum(brass, x, 23.58, z, 4.7, 4.74, 0.25, 24)
  const dome = (u, v, lift) => {
    const a = Math.PI * u * 2,
      b = Math.PI * v * 0.42
    const r = (4.61 + lift) * Math.cos(b)
    return [x + Math.cos(a) * r, 23.68 + (5.55 + lift) * Math.sin(b), z + Math.sin(a) * r]
  }
  m.patch(copper, 32, 9, (u, v) => dome(u, v, 0))
  for (let i = 0; i < 8; i++) m.patch(brass, 1, 9, (u, v) => dome(i / 8 + (u - 0.5) * 0.009, v, 0.06))
  // A narrow lit gallery sits between the drum and the copper roof.
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * i) / 4
    m.box(pine, x + 0.97 * Math.sin(a), 29.85, z + 0.97 * Math.cos(a), 0.15, 1.35, 0.15, 0, a)
  }
  m.drum(pine, x, 29.09, z, 1.42, 1.58, 0.45)
  m.drum(glass, x, 29.85, z, 0.95, 1, 1.19)
  m.drum(copper, x, 31.38, z, 0.09, 1.68, 1.93)
  m.oval(gold, x, 32.47, z, 0.41, 0.47, 0.41)
  return (hour) => clocks.forEach((setClock) => setClock(hour))
}

// Glazed vault along the platform. Keep the chimney and the entire train
// visible from above. The lower chord carries a row of pendant lamps.
function bayCanopy(m) {
  const arc = (u, z, r = 0) => {
    const a = Math.PI * u
    return [-6.08 + (3.52 + r) * Math.cos(a), 5 + (2.35 + r) * Math.sin(a), z]
  }
  m.patch(0x399caf, 16, 1, (u, v) => arc(u, -32 + v * 48))
  for (let j = 1; j < 8; j++) {
    const [x, y] = arc(j / 8, 0)
    m.box(j === 4 ? brass : pine, x, y, -8, 0.16, 0.18, 48.3)
  }
  for (let z = -32; z <= 16; z += 4) {
    m.patch(cream, 16, 1, (u, v) => arc(u, z + (v - 0.5) * 0.25, 0.08))
    if (z % 8) continue
    m.box(pine, -6.08, 4.99, z, 7.32, 0.27, 0.36)
    m.box(brass, -5.6, 4.55, z, 0.13, 0.78, 0.13)
    m.oval(glass, -5.6, 4, z, 0.46, 0.52, 0.46)
    for (const s of ends) {
      const x = -6.08 + s * 2.41
      if (s === 1 || z === -32 || z === 16) {
        m.box(pine, x, 2.9, z, 0.32, 4.44, 0.32)
        m.box(copper, x, 1.4, z, 0.56, 1.29, 0.56)
        m.box(brass, x, 2.05, z, 0.59, 0.17, 0.59)
        for (const k of ends)
          if (z + k * 2 > -32 && z + k * 2 < 16) m.beam(pine, [x, 3.46, z], [x, 5, z + k * 2], 0.13)
      }
      m.beam(cream, [-6.08, 5, z], [x, 6.68, z], 0.1)
    }
  }
  m.box(pine, -2.48, 5.14, -6, 0.37, 1.3, 4.28)
  wings(m, -2.26, 5.14, -6, gold)
  for (const s of ends) {
    m.box(pine, -6.08 + s * 3.52, 5, -8, 0.32, 0.55, 48.5)
    m.box(brass, -6.08 + s * 3.52, 5.27, -8, 0.37, 0.15, 48.65)
  }
}

function waterTower(m) {
  const x = -11,
    z = 28
  for (const s of ends) {
    for (const k of ends) {
      m.box(wood, x + k * 3, 5.95, z + s * 3, 0.75, 10.4, 0.75)
      m.box(stone, x + k * 3, 1.49, z + s * 3, 1.28, 1.3, 1.28)
      m.beam(wood, [x + s * 3, 2, z + k * 3], [x + s * 3, 10, z - k * 3], 0.21)
      m.beam(wood, [x + k * 3, 2, z + s * 3], [x - k * 3, 10, z + s * 3], 0.21)
    }
  }
  m.drum(pine, x, 10.8, z, 5.13, 4.95, 0.68, 24)
  m.panels(
    32,
    1,
    (u, v) => [x + 4.7 * Math.sin(u * Math.PI * 2), 11 + 6.56 * v, z + 4.7 * Math.cos(u * Math.PI * 2)],
    (i) => (i % 2 ? 0xca6933 : 0xd67940),
  )
  for (const y of [11.54, 12.5, 16, 17]) m.drum(ink, x, y, z, 4.78, 4.78, 0.24, 32)
  m.drum(cream, x, 14.28, z, 4.77, 4.77, 1.6, 32)
  m.drum(copper, x, 14.28, z, 4.8, 4.8, 1.09, 32)
  m.drum(cream, x, 17.62, z, 5.49, 5.49, 0.36, 24)
  m.drum(tile, x, 19.31, z, 0.4, 5.62, 3.12, 24)
  m.oval(brass, x, 21.06, z, 0.53, 0.58, 0.53)
  m.beam(ink, [-9, 10, z], [-3, 9, z], 0.39)
  m.beam(ink, [-3, 9, z], [-3, 7.5, z], 0.43)
  m.drum(brass, -3, 7.5, z, 0.52, 0.52, 0.32)
}

function stationModel(root, route, distance) {
  const p = route.at(distance)
  const m = model(root, p.x, p.y, p.z)
  m.group.rotation.y = p.yaw
  return m
}

export function station(root, route, distance) {
  const m = stationModel(root, route, distance)
  const steam = route.kind === 'steam'
  platform(m, route, distance, -1, steam ? 84 : 112, steam ? 20 : 18)
  let clock
  if (steam) {
    clock = bayHall(m)
    bayCanopy(m)
    waterTower(m)
    travellers(m, -1)
    for (const z of [-36, 24, 36]) lantern(m, -5.6, z)
    for (const z of [-37, -29, 18, 37]) garden(m, -12, z, coral)
    for (const z of [-20, 10]) bench(m, -1, z, 7.6)
  } else freightYard(m)
  m.finish(true, finish).userData.obstacle = steam ? 'Station' : 'Freight depot'
  return clock
}

function freightYard(m) {
  const steel = 0x344766,
    paint = 0xff9813
  m.box(0xb8512c, -12, 5.85, -27, 11, 10.1, 40)
  m.box(stone, -12, 1.36, -27, 11.28, 1, 40.24)
  m.box(steel, -12, 10.94, -27, 13, 0.51, 40.48)
  // North lights along the ridges of the sawtooth roof.
  for (let j = -42; j <= -12; j += 10) {
    for (const s of ends) {
      m.patch(tile, 1, 1, (u, v) => [-12 + s * 5.48, 11 + 4 * u * v, j - 5 + u * 10])
      m.box(cream, -12 + s * 5.53, 6.06, j - 4.91, 0.41, 9.74, 0.51)
      m.box(steel, -12 + s * 5.52, 5.19, j, 0.38, 8.71, 7.82)
      m.box(glass, -12 + s * 5.62, 9.51, j, 0.48, 1.23, 7.45)
      m.box(0x65768b, -12 + s * 5.74, 4.67, j, 0.18, 7.28, 7.26)
      for (let i = 0; i < 5; i++) m.box(0xaebbbd, -12 + s * 5.86, 2.55 + i * 1.07, j, 0.2, 0.16, 7.24)
    }
    m.box(steel, -12, 13.27, j, 12.43, 0.46, 10.86, 0, 0, -Math.atan(0.4))
    m.box(glass, -12, 13.13, j + 4.98, 10.95, 3.93, 0.23)
    for (let i = -2; i <= 2; i++) m.box(cream, -12 + 2.65 * i, 13.14, j + 4.98, 0.21, 4.09, 0.38)
    m.box(paint, -12, 15.27, j + 5, 12.68, 0.47, 0.6)
    m.box(steel, -4.89, 8.44, j, 3.37, 0.34, 9.96, 0.12)
    m.box(glass, -4.31, 8.34, j, 0.38, 0.27, 4.11)
    for (const s of ends) m.beam(paint, [-6.5, 6.47, j + s * 4.32], [-3.63, 8.52, j + s * 4.32], 0.16)
  }

  // A rail-mounted portal crane straddles the stacks. Keep the approach
  // to the yard clear for the road which meets the platform at z = 0.
  for (const x of [-16.6, -4]) {
    m.box(steel, x, 1, 27, 0.36, 0.24, 48)
    for (const s of ends) {
      const z = 27 + s * 12
      m.box(ink, x, 1.64, z, 1.78, 1.17, 4.7)
      m.box(paint, x, 9.67, z, 1.23, 15.3, 1.47)
      m.box(cream, x, 4.1, z, 1.34, 0.76, 1.57)
      m.beam(paint, [x, 11, z], [x, 16.8, z - s * 5], 0.43)
    }
    for (const y of [16.8, 20]) m.box(paint, x, y, 27, 1.21, 0.78, 32.8)
    for (let i = 0; i < 12; i++) {
      const z = 11 + (i * 8) / 3
      m.beam(brass, [x, i % 2 ? 20 : 16.8, z], [x, i % 2 ? 16.8 : 20, z + 8 / 3], 0.24)
    }
    for (const z of [11, 43]) m.oval('*ff4727', x, 20.62, z, 0.31, 0.33, 0.31)
  }
  for (const z of [15, 39]) {
    m.box(paint, -10.3, 17.4, z, 13.6, 1.64, 1.46)
    m.box(glass, -10.3, 16.51, z, 6.6, 0.26, 0.65)
  }
  m.box(steel, -10.3, 19.42, 27, 12.7, 1.83, 4.17)
  m.box(steel, -5.38, 18, 27, 2.17, 1.64, 3.25)
  m.box(paint, -5.38, 15.17, 27, 3.7, 4.76, 4.14)
  m.box(glass, -5.38, 15.23, 27, 3.78, 2.46, 4.27)
  m.box(cream, -5.38, 16.53, 27, 4.14, 0.35, 4.61)
  for (const s of ends) for (const k of ends) m.box(ink, -9 + k, 14.54, 27 + s * 1.86, 0.12, 8, 0.12)
  m.box(paint, -9, 10.46, 27, 2.38, 0.76, 10.33)
  function container(x, y, z, color) {
    m.box(color, x, y, z, 2.44, 2.59, 12.2)
    for (const s of ends) wings(m, x + s * 1.31, y, z, cream)
    for (let j = -6; j <= 6; j++) m.box(color, x, y, z + j, 2.57, 2.68, 0.18)
    for (const s of ends) {
      m.box(steel, x, y, z + s * 6, 2.49, 2.62, 0.31)
      for (const k of ends) m.box(cream, x + k * 0.67, y, z + s * 6.2, 0.11, 2.43, 0.11)
    }
  }
  container(-13, 2.18, 12, pine)
  container(-13, 4.87, 12, paint)
  container(-9, 2.18, 12, coral)
  container(-13, 2.18, 34, 0xcf3426)
  container(-9, 2.18, 43, 0x0e7883)
  container(-9, 8.75, 27, 0x1976ad)
  for (const z of [-51, 0, 51]) lantern(m, -5.6, z, 6)
}

// Three regional lines share a boarding gauge, but use local materials
// and a different roof profile. Leave a clear path through the middle to
// the turning circle. The ticket office sits on one side of that path.
function cape(m, z, color, main) {
  const x = -11.4
  m.box(stone, x, 4.25, z, 6.36, 6.8, 14.5)
  m.box(color, x, 1.55, z, 6.53, 1.42, 14.8)
  for (const k of [-2, -1, 0, 1, 2]) arcade(m, x, 2.53, z + 2.75 * k, 3.18, 0.86, 3.21)
  hip(m, x, 7.71, z, 7.46, 16, 2.6, tile)
  // Lavender-striped canvas awnings hang between the cast-iron columns.
  for (const s of ends) {
    const a = s * 10
    for (let i = 0; i < 16; i++) {
      const c = i % 2 ? color : cream
      m.box(c, -5.86, 5.08, a + i - 7.5, 5.9, 0.19, 1, 0.21)
      m.box(c, -3.02, 5.45, a + i - 7.5, 0.15, 0.57, 1)
    }
    const tree = 22 * s
    m.drum(tile, x, 1.49, tree, 1.21, 0.88, 1.22)
    m.drum(stone, x, 2.07, tree, 1.27, 1.27, 0.24)
    m.drum(wood, x, 2.57, tree, 0.22, 0.32, 1.16, 6)
    m.turn(
      0x1f7847,
      x,
      0,
      tree,
      [
        [2.87, 0],
        [3.22, 1.22],
        [5.7, 1.37],
        [8, 1],
        [10.63, 0],
      ],
      9,
    )
  }
  // Bell lantern at the station by the lavender fields.
  if (main) {
    m.box(0xf5ae60, x, 10.2, z, 4.52, 5.18, 4.52)
    m.box(cream, x, 12.92, z, 5.34, 0.57, 5.34)
    for (const s of ends)
      for (const k of ends) m.box(cream, x + 1.91 * s, 14.64, z + k * 1.91, 0.56, 3.09, 0.56)
    m.drum(brass, x, 14.91, z, 0.63, 1.18, 2.06)
    m.drum(gold, x, 13.88, z, 1.17, 1.39, 0.27)
    hip(m, x, 16.29, z, 5.63, 5.63, 2.36, tile)
    m.oval(gold, x, 18.94, z, 0.4, 0.55, 0.4)
    arcade(m, x, 10.18, z, 2.26, 0.69, 1.27)
  }
  m.box(color, -6, 5.14, 0, 6, 0.31, 4.1, 0.21)
  hip(m, -11.2, 5.3, -z, 6.8, 16, 2.08, tile)
  for (const k of ends)
    for (const post of [-13.48, -8.69]) m.box(stone, post, 3.06, -z + k * 6, 0.59, 4.48, 0.59)
  for (const s of ends) {
    m.box(cream, x, 4.13, z + s * 7.25, 3.5, 6.56, 0.15)
    m.box(wood, x, 3.26, z + s * 7.32, 2.91, 4.74, 0.19)
    for (const k of ends) m.box(glass, x + k * 0.69, 4.24, z + s * 7.4, 1.13, 2.31, 0.17)
  }
}

function keys(m, z, color, main) {
  // Streamlined ticket office and a striped harbour light.
  const x = 11.42
  m.box(cream, x, 3.8, z, 6.4, 6, 13.5)
  m.box(glass, x, 4.04, z, 6.59, 2.59, 13.67)
  for (let j = -3; j <= 3; j++) m.box(color, x, 4, z + j * 2, 6.74, 2.72, 0.14)
  m.box(brass, x, 2.59, z, 6.79, 0.28, 13.99)
  m.box(color, x, 6.81, z, 7.2, 0.61, 14.5)
  const lamp = z * 1.26
  const h = main ? 15 : 11
  m.drum(cream, x, (h + 6) / 2, lamp, 1.84, 2.84, h - 6, 20)
  for (const y of [h - 1, h - 3.7]) {
    const r = 1.87 + (h - y) / (h - 6)
    m.drum(coral, x, y, lamp, r - 0.4 / (h - 6), r + 0.4 / (h - 6), 0.8, 20)
  }
  m.drum(color, x, h, lamp, 2.63, 2.35, 0.64, 20)
  m.drum(glass, x, h + 1.23, lamp, 1.47, 1.47, 1.85, 16)
  m.drum(coral, x, h + 2.87, lamp, 0.22, 2.18, 1.56, 16)
  m.oval(gold, x, h + 3.76, lamp, 0.32, 0.4, 0.32)
  for (let j = 0; j < 8; j++) {
    const a = (Math.PI * j) / 4
    m.box(ink, x + 1.47 * Math.cos(a), h + 1.23, lamp + 1.47 * Math.sin(a), 0.13, 1.89, 0.13)
  }
  for (const y of [1.69, 5.82]) m.box(color, x, y, z, 6.79, 0.16, 13.99)
  // Twin sailcloth spans curve up at their tips. Rig each to its mast.
  for (const s of ends) {
    const sail = (u, v) => [
      3 + u * 6.65,
      5.09 + 3.6 * (v - 0.36) ** 2 + (1.1 + 2.5 * v) * (1 - u) ** 2,
      s * v * 20,
    ]
    m.panels(8, 16, sail, (i, j) => (i === 0 || j === 15 || j === 0 ? color : i === 1 ? teal : cream))
    m.patch(color, 16, 1, (u, v) => {
      const [x, y, z] = sail(0, u)
      return [x, y - v * 0.38, z]
    })
    m.drum(ink, 7.85, 6.4, s * 16, 0.105, 0.22, 11.36, 7)
    for (const u of [0, 1]) m.beam(ink, [7.85, 12, s * 16], sail(u, 1), 0.068)
    m.patch(coral, 1, 1, (u, v) => [7.85, 11.93 - 1.55 * (1 - u) * v - u * 0.58, s * (16 + u * 3.15)])
  }
}

function mist(m, z, color, main) {
  // A red timber signal box above the slate roofs. Large wraparound
  // windows overlook the line from both directions.
  const x = -11.46,
    roof = 0x304666
  const high = main ? 11.6 : 9.45
  m.box(color, x, high / 2, z, 6, high, 10.3)
  m.box(cream, x, high - 3.55, z, 6.7, 0.42, 11.1)
  m.box(glass, x, high - 1.79, z, 6.16, 2.78, 10.47)
  for (let i = -3; i <= 3; i++) m.box(cream, x, high - 1.84, z + i * 1.73, 6.36, 3.36, 0.18)
  for (let i = -1; i <= 1; i++) m.box(cream, x + i * 1.7, high - 1.84, z, 0.18, 3.36, 10.71)
  for (const s of ends) {
    m.box(ink, x, 3.28, z + s * 2.84, 6.15, 3.55, 2.6)
    m.box(glass, x, 3.3, z + s * 2.84, 6.26, 3.13, 2.26)
    m.box(cream, x, 3.3, z + s * 2.84, 6.4, 3.26, 0.14)
    m.box(stone, x, high - 3.49, z + s * 5.34, 6.3, 0.6, 0.52)
  }
  hip(m, x, high, z, 7.63, 12.1, 3.17, roof)
  m.box(wood, x, high + 3.05, z + 3, 1.31, 3.86, 1.49)
  m.box(cream, x, high + 4.83, z + 3, 1.62, 0.41, 1.78)
  m.box(wood, x, 2.89, z, 6.28, 4.04, 1.96)
  m.box(glass, x, 3.67, z, 6.47, 1.74, 1.34)
  for (const y of [1.18, 5.2]) m.box(cream, x, y, z, 6.52, 0.29, 10.55)
  for (const j of [-18, -6, 6, 18]) {
    m.box(wood, -3.45, 2.8, j, 0.26, 3.96, 0.26)
    m.box(cream, -3.45, 1.47, j, 0.46, 1.26, 0.46)
  }
  // Three gables face the track, with deep red bargeboards.
  for (const centre of [-12, 0, 12]) {
    const rise = centre === 0 ? 3.34 : 2.4
    for (const k of ends) {
      const pitch = k * Math.atan2(rise, 6)
      const length = Math.hypot(rise, 6)
      const y = 4.79 + rise / 2
      m.box(roof, -6, y, centre + k * 3, 6.4, 0.32, length, 0, 0, pitch)
      m.box(color, -2.76, y, centre + k * 3, 0.26, 0.57, length, 0, 0, pitch)
      m.box(cream, -2.58, y + 0.16, centre + k * 3, 0.14, 0.18, length, 0, 0, pitch)
      m.beam(cream, [-3.45, 4.8, centre], [-3.45, 4.8 + rise / 2, centre + k * 3], 0.12)
    }
    m.box(color, -6, 4.81 + rise, centre, 6.73, 0.41, 0.48)
    m.box(wood, -3.45, 4.76, centre, 0.32, 0.34, 12)
    m.box(cream, -3.45, 4.83 + rise / 2, centre, 0.26, rise, 0.26)
  }
}

export function localStop(root, route, d) {
  const { color, side, road, style } = route.service
  const p = route.at(d)
  const m = stationModel(root, route, d)
  platform(m, route, d, side, 64, 15)
  const plaza = road.at(0)
  const main = Math.hypot(plaza.x - p.x, plaza.z - p.z) <= 65
  const z = d < route.length / 2 ? -10 : 10
  const building = { cape, keys, mist }[style]
  building(m, z, color, main)
  // The ties under the gables and the sloping awnings sit lower than
  // the tensile fabric. Meet the underside without piercing the roof.
  const tie = style === 'keys' ? 4.91 : 4.53
  for (let j = -16; j <= 16; j += 8) {
    const post = style === 'keys' ? 5.1 + 3.6 * (Math.abs(j) / 20 - 0.36) ** 2 : 4.78
    m.box(ink, side * 8, post / 2, j, 0.29, post, 0.31)
    m.box(color, side * 8, 1.42, j, 0.57, 1.28, 0.59)
    m.box(cream, side * 8, 2.08, j, 0.59, 0.19, 0.61)
    m.box(ink, side * 5.7, tie, j, 5.09, 0.23, 0.29)
    if (style === 'cape') m.box(color, -3.38, 5.04, j, 0.19, 1.03, 0.19)
    m.box(glass, side * 5.6, tie - 0.24, j, 2.46, 0.27, 0.33)
    m.beam(ink, [side * 8, 3, j], [side * 5.65, tie, j], 0.12)
  }
  for (const s of ends) {
    lantern(m, side * 5.6, s * 24)
    garden(m, side * 9, s * 27, style === 'cape' ? 0xad54fd : coral)
    bench(m, side, s * 12, 6.94)
    // Enamel boards repeat the three bars painted on the diesel cars.
    m.box(ink, side * 7.9, 2.33, 21 * s, 0.21, 3.17, 0.21)
    m.box(color, side * 7.9, 3.78, 21 * s, 0.32, 1.43, 4.25)
    for (const k of [-1, 0, 1])
      m.box(k ? cream : gold, side * 7.9, 3.78, 21 * s + 0.78 * k, 0.38, 1, 0.44, 0, 0, 0.44)
  }
  travellers(m, side)
  m.finish(true, finish).userData.obstacle = 'Station'
  if (!main) return
  const a = route.at(d, side * 15)
  const yaw = Math.atan2(plaza.x - a.x, plaza.z - a.z)
  const length = Math.hypot(plaza.x - a.x, plaza.z - a.z) - 12
  const walk = model(root, a.x, p.y, a.z)
  walk.group.rotation.y = yaw
  const drop = p.y + 0.75 - plaza.y
  const slope = Math.atan2(drop, length)
  const mid = 0.88 - drop / 2
  walk.box(0xc5986c, 0, mid - 3.76, length / 2, 3.75, 7.52, length + 1, 0, 0, slope)
  const bays = Math.ceil(length / 3)
  for (const s of ends) {
    walk.box(color, s * 1.8, mid + 1.13, length / 2, 0.24, 0.19, length, 0, 0, slope)
    walk.box(cream, s * 1.8, mid + 0.47, length / 2, 0.16, 0.16, length, 0, 0, slope)
    for (let i = 0; i <= bays; i++) {
      const y = 0.88 - (drop * i) / bays
      walk.box(cream, s * 1.8, y + 0.58, (length * i) / bays, 0.25, 1.25, 0.25)
      if (i % 3 === 0) walk.box(glass, s * 1.8, y + 1.36, (length * i) / bays, 0.36, 0.36, 0.36)
    }
  }
  walk.finish(true).userData.obstacle = 'Footbridge'
}
