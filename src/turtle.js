import * as T from 'three'
import { model, ink, cream } from './models.js'
import { ripples } from './ripples.js'
import { TAU, mix } from './world.js'

// Curve the individual scutes over one continuous carapace. The dark
// backing shows between the chamfered edges, even on the hatchlings.
function shell(m, juvenile) {
  const point = (x, z, h = 0) => [
    x * 87,
    10 + 35 * Math.sqrt(Math.max(0, 1 - x * x - z * z)) + h,
    z * 66 * (1 - 0.14 * x),
  ]
  m.patch(0x114840, 32, 8, (u, v) => point(Math.cos(TAU * u) * v, Math.sin(TAU * u) * v))
  const amber = juvenile ? 0xe2a640 : 0xe6bb50
  const jade = juvenile ? 0x68ac44 : 0x168a70
  function plate(outline, color, edge) {
    const mean = (axis) => outline.reduce((sum, p) => sum + p[axis], 0) / outline.length
    const cx = mean(0),
      cz = mean(1)
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i],
        b = outline[(i + 1) % outline.length]
      const sample = (u, f, h) => point(mix(cx, mix(a[0], b[0], u), f), mix(cz, mix(a[1], b[1], u), f), h)
      m.patch(edge, 2, 1, (u, v) => sample(u, 0.96 - 0.16 * v, 1 + 2 * v))
      m.patch(color, 2, 2, (u, v) => sample(u, 0.8 - 0.8 * v, 3 + 2 * v))
    }
  }
  // Five vertebral plates interlock with a row on either side.
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.32,
      w = i === 0 ? 0.36 : Math.abs(i) === 1 ? 0.32 : 0.21
    plate(
      [
        [x - 0.16, -w * 0.53],
        [x, -w],
        [x + 0.16, -w * 0.53],
        [x + 0.16, w * 0.53],
        [x, w],
        [x - 0.16, w * 0.53],
      ],
      i % 2 ? 0x5caa42 : jade,
      amber,
    )
  }
  for (const side of [-1, 1]) {
    for (let i = -2; i < 2; i++) {
      const x = i * 0.32
      const arc = (u) => [u, side * 0.82 * Math.sqrt(1 - u * u)]
      plate(
        [
          [x, side * (Math.abs(i) === 2 ? 0.22 : 0.34)],
          [x + 0.16, side * 0.18],
          [x + 0.32, side * (i === 1 ? 0.22 : 0.34)],
          arc(x + 0.38),
          arc(x + 0.16),
          arc(x - 0.06),
        ],
        i % 2 ? jade : 0x339858,
        0x93c952,
      )
    }
  }
  for (let j = 0; j < 28; j++) {
    m.patch(j % 2 ? 0xffd16b : 0xe7a345, 2, 2, (u, v) => {
      const a = (TAU * (j + 0.035 + 0.93 * u)) / 28
      const r = 0.83 + 0.17 * v
      return point(r * Math.cos(a), r * Math.sin(a), 1.35)
    })
  }
}

// The leading edge is thick near the shoulder, tapering to a swept tip.
function flipper(m, side, rear) {
  const span = rear ? 51 : 80
  function surface(u, a) {
    const width = (rear ? 14 : 19) * Math.sqrt(1 - u * u) * (0.7 + 0.5 * Math.sin(u * Math.PI))
    return [
      (rear ? 32 : 46) * u * u - (rear ? 0 : 22) * u + width * Math.cos(a),
      2 + 6 * Math.sin(a) * (1 - u * u) - 4 * u,
      side * span * u,
    ]
  }
  for (let i = 0; i < 8; i++)
    m.patch(i < 4 ? 0x24ba92 : 0x9ee6a9, 10, 1, (u, v) => surface(u, (TAU * (i + v)) / 8))
  for (let i = 0; i < 5; i++) {
    const u = 0.36 + 0.106 * i
    const [x, y, z] = surface(u, 2.06)
    m.oval(0xc5e977, x, y, z, 3.7 - i * 0.35, 1.15, 3.8)
  }
  return m.finish()
}

function buildSwimmer(juvenile) {
  const body = model(new T.Group()),
    head = model(body.group, -73, 10, 0)
  head.group.name = 'Head'
  body.oval(0x13846f, 0, 1, 0, 86, 21, 64)
  body.oval(0xf7df97, 1, 8, 0, 88, 10, 67)
  shell(body, juvenile)
  body.oval(0x27b795, 80, 5, 0, 18, 6, 6)
  head.oval(0x15987d, -5, 0, 0, 25, 15, 16)
  head.oval(0x42be8c, -27, 7, 0, 31, 22, 25)
  head.oval(0xffe6a3, -32, -1, 0, 26, 13, 22)
  head.oval(0x28534b, -43, 1, 0, 17, 3, 19)
  head.oval(0x7bce83, -39, 7, 0, 22, 9, 20)
  for (const s of [-1, 1]) {
    head.oval(ink, -58, 11, s * 5, 1.4, 1.3, 1.6)
    head.oval(0x19765f, -34, 14, s * 20, 10, 10, 6)
    head.oval(cream, -35, 14, s * 21, 8.4, 8.7, 6)
    head.oval(ink, -37, 14, s * 24, 6, 7, 4.6)
    head.oval(cream, -39, 17, s * 28, 1.9, 2, 1)
    for (let j = 0; j < 3; j++)
      head.oval(0xa4d955, -22 + j * 5, 18 - 6 * j, s * (21 - j * 0.6), 3.4, 2.5, 2.8)
    flipper(model(body.group, -49, 2, s * 36), s, false).name = 'Foreflipper'
    flipper(model(body.group, 48, 2, s * 32), s, true).name = 'Hindflipper'
  }
  head.finish(true)
  return body.finish(true)
}

export function turtle(root) {
  const family = []
  // Share the young turtles' geometry while keeping independent swimming poses.
  const young = buildSwimmer(true)
  for (let i = 0; i < 4; i++) {
    const swimmer = new T.Group()
    root.add(swimmer)
    // The lagoon's giant is a storybook landmark. Keep the whole family
    // together in a small pool, with wakes proportional to their shells.
    const size = i ? 0.025 + 0.0025 * i : 0.085
    const body = i ? young.clone() : buildSwimmer(false)
    swimmer.add(body)
    ripples(swimmer, [
      [0, 0, 143 * size, 112 * size],
      [-101 * size, 0, 45 * size, 39 * size],
    ])
    body.scale.setScalar(size)
    const fins = body.children.filter((part) => part.name.endsWith('flipper'))
    family.push({ swimmer, body, head: body.getObjectByName('Head'), fins })
  }
  return (t) =>
    family.forEach(({ swimmer, body, head, fins }, i) => {
      const a = t * 0.061 - (i ? 0.92 + 0.26 * i : 0),
        radius = 33 + (i ? (i - 2) * 10 : 0)
      const stroke = t * (i ? 1.55 : 1.02) + i * 1.7
      swimmer.position.set(-radius * Math.sin(a), 0, -radius * Math.cos(a))
      swimmer.rotation.y = a
      body.position.y = body.scale.x * 2 * Math.cos(stroke)
      body.rotation.x = 0.046 * Math.sin(stroke)
      head.rotation.z = -0.12 * Math.sin(stroke - 0.6)
      head.rotation.y = 0.16 * Math.sin(0.47 * t + i)
      fins.forEach((fin) => {
        const side = Math.sign(fin.position.z),
          rear = fin.name === 'Hindflipper' ? 1 : 0
        fin.rotation.y = side * (rear ? 0.13 : 0.42) * Math.cos(stroke + rear)
        fin.rotation.x = side * (rear ? 0.14 : 0.33) * Math.sin(stroke + rear)
      })
    })
}
