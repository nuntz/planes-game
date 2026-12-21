import * as T from 'three'
import { footprint } from './contactShadows.js'
import { model, cream, ink, gold, light, coral } from './models.js'
import { height, random, turn } from './world.js'
import { ripples } from './ripples.js'
import { fishingGrounds, shipping } from './shipping.js'
import { valleys } from './watersheds.js'
import { meadows, lagoon, eyries } from './reactions.js'
import { soar } from './seabirds.js'

const chapel = [-5712, 1490],
  ruins = [-5564, 6272]
const clearings = [...meadows.map(({ x, z }) => [x, z]), chapel, ruins]
export const inClearing = (x, z, padding = 0) =>
  clearings.some(([u, v]) => (u - x) ** 2 + (v - z) ** 2 < (34 + padding) ** 2)

function sanctuary(root) {
  const m = model(root),
    slate = 0x436472
  m.box(0x84777b, 0, -3, 0, 22, 8, 31)
  m.box(cream, 0, 7, 0, 15, 13, 26)
  for (const s of [-1, 1]) {
    m.box(slate, 4.5 * s, 16, 0, 11.2, 1.2, 28, -s * 0.61)
    for (let k = -2; k <= 2; k++) {
      m.box(ink, 7.5 * s, 8, k * 5, 0.4, 5, 2.1)
      m.oval(ink, 7.5 * s, 10.5, k * 5, 0.21, 1.1, 1.05)
      m.box(gold, 7.54 * s, 8, k * 5, 0.44, 4, 1.2)
      m.box(0xe6c596, 7.7 * s, 4.5, k * 5 + 2, 1.5, 8, 1)
    }
  }
  m.box(cream, 0, 13, 10, 9, 24, 9)
  m.box(0x693934, 0, 4, 14.5, 4, 6, 0.3)
  m.oval(0x693934, 0, 7, 14.5, 2, 2, 0.18)
  m.box(ink, 0, 22, 10, 9.3, 5, 9.3)
  for (const i of [-4, 4]) for (const j of [-4, 4]) m.box(cream, i, 22, 10 + j, 1.31, 6, 1.31)
  m.drum(slate, 0, 32, 10, 0.3, 8.5, 16, 4)
  m.drum(gold, 0, 41, 10, 0.23, 0.23, 5)
  m.box(gold, 0, 42, 10, 2.6, 0.48, 0.48)
  m.oval(light, 0, 16, 14.53, 1.54, 1.54, 0.1)
  for (let i = 0; i < 4; i++) m.box(0xccb698, 0, 0.6 - i * 0.34, 16 + i, 6 + i, 0.82, 1.4)
  m.finish(true)
}

function arcade(root) {
  const m = model(root),
    stone = 0xf1ae71
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 4; i++) {
      const x = i * 8 - 16,
        z = side * 8
      const intact = side === 1 ? i < 4 : i === 0 || i === 1
      const count = intact ? 5 : 1 + (i % 3)
      m.box(0x974731, x, -2, z, 5, 7, 5)
      for (let j = 0; j < count; j++)
        m.drum(j % 2 ? stone : 0xe39160, x, 2.6 + 2.12 * j, z, 1.43, 1.56, 2.13, 8)
      if (!intact) continue
      m.box(stone, x, 12.5, z, 3.6, 1.1, 3.6)
      if (i >= (side === 1 ? 3 : 1)) continue
      for (let k = 0; k < 11; k++) {
        const a = ((k + 0.5) * Math.PI) / 11
        m.box(k % 2 ? stone : 0xd37a46, x + 4 + 4 * Math.cos(a), 13 + 4 * Math.sin(a), z, 1.62, 1.43, 2.7, a)
      }
    }
    for (let i = 0; i < 7; i++)
      m.box(stone, side * (14 - i * 2.3), 0.76, side * Math.sin(i) * 4, 2, 1.9, 2.2, i * 0.37, i)
  }
  m.finish(true)
}

function spillway(root) {
  const m = model(root)
  // Three open sluices preserve the river profile at the outlet.
  for (const i of [-3, -1, 1, 3]) {
    m.box(0x858687, i * 9, -11, 0, 5, 28, 12)
    m.box(cream, i * 9, 3, 0, 5.6, 1, 13)
    m.box(coral, i * 9, 6, 0, 3.8, 6, 5)
    m.box(ink, i * 9, 8.6, 0, 4.5, 1, 5.8)
  }
  for (const side of [-1, 1]) {
    m.box(0xa39c90, side * 37, -6, 0, 18, 19, 11)
    m.box(cream, side * 37, 3.5, 0, 18, 1, 11)
    m.box(ink, 0, 6.7, side * 2.8, 91, 0.25, 0.25)
    for (let j = -10; j <= 10; j++) m.box(ink, j * 4.5, 6, side * 2.8, 0.25, 1.55, 0.25)
  }
  m.box(0xd8c8a6, 0, 4.6, 0, 94, 1.6, 6.5)
  m.finish(true)
}

const ease = T.MathUtils.smoothstep

function herd(root, kind) {
  const animals = []
  const sheep = kind === 'sheep',
    horse = kind === 'horse',
    camel = kind === 'camel'
  const rng = random(7896)
  for (let i = 0; i < (sheep ? 10 : 6); i++) {
    const a = i * 2.4,
      r = 5 + 1.38 * i
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r
    const body = new T.Group()
    root.add(body)
    footprint(body, 5.4, 3.25)
    const m = model(body)
    const yaw = rng() * 1.4 + (i % 4 === 0 ? Math.PI : 0)
    const coat = sheep ? cream : horse ? [0xbf6035, 0x65312e, cream][i % 3] : camel ? 0xd59148 : 0xc47439
    const head = sheep ? ink : coat
    const h = sheep ? 1.1 : camel ? 2.17 : 1.82
    m.oval(coat, 0, h, 0, 1.49, 0.86, 0.83)
    const low = i % 3 === 1
    const y = low ? 0.76 : sheep ? 1.32 : camel ? 3.96 : 2.97
    const neck = camel ? 2.26 : 1.68
    if (camel) {
      m.oval(0xba6f39, -0.3, h + 0.6, 0, 0.78, 1.04, 0.68, -0.19)
      m.beam(coat, [1, h, 0], [1.73, h - 0.23, 0], 0.4)
      m.beam(coat, [1.73, h - 0.23, 0], [neck, y, 0], 0.34)
      m.oval(0x81422b, -1.56, 1.53, 0, 0.13, 0.75, 0.13, -0.27)
    } else m.beam(coat, [1, h, 0], [neck, y, 0], 0.46)
    m.oval(head, neck + 0.27, y, 0, 0.71, 0.48, 0.48, -0.44)
    m.oval(camel ? 0x79452c : ink, neck + 0.71, y - 0.27, 0, 0.27, 0.23, 0.31)
    for (const s of [-1, 1]) {
      m.oval(head, neck, y + 0.34, s * 0.37, 0.18, sheep || camel ? 0.17 : 0.38, 0.17)
      if (kind === 'deer' && !low) {
        m.beam(0x673729, [1.7, y + 0.3, s * 0.22], [1.37, y + 1.37, s * 0.93], 0.086)
        m.beam(0x673729, [1.57, y + 0.75, s * 0.52], [1.97, y + 1.24, s * 0.57], 0.077)
      }
    }
    if (horse) {
      m.oval(ink, -1.56, 1.25, 0, 0.32, 1, 0.31, -0.32)
      m.beam(ink, [0.79, h + 0.49, 0], [1.35, y + 0.32, 0], 0.22)
    }
    m.finish(true)
    const legs = [-1, 1].map((end) => {
      const pair = model(body, end * 0.8, h)
      for (const s of [-1, 1])
        pair.beam(sheep ? ink : coat, [0, 0, s * 0.43], [end * 0.22, -h - 0.38, s * 0.46], 0.137)
      return pair.finish(true)
    })
    function place(x, z) {
      const u = root.position.x + x,
        v = root.position.z + z
      body.position.set(x, height(u, v) - root.position.y, z)
      const shadow = body.userData.footprint
      shadow.dx = (height(u + 1, v) - height(u - 1, v)) * 0.5
      shadow.dz = (height(u, v + 1) - height(u, v - 1)) * 0.5
    }
    place(x, z)
    body.rotation.y = yaw
    animals.push((now, pass) => {
      const t = now - pass?.at - (i % 4) * 0.095
      if (!(t > 0 && t < 11)) {
        if (body.rotation.y === yaw && body.position.x === x && body.position.z === z) return
        place(x, z)
        body.rotation.y = yaw
        m.group.position.y = legs[0].rotation.z = legs[1].rotation.z = 0
        return
      }
      const side = Math.sign(pass.across + x * pass.cos + z * pass.sin) || 1
      const angle = Math.atan2(pass.sin, pass.cos) + 0.38 * Math.sin(3 * i) - side * 0.32
      const dx = side * Math.cos(angle),
        dz = side * Math.sin(angle)
      // Stop inside the treeless clearing, including the outermost sheep.
      const projection = x * dx + z * dz
      const distance = Math.min(sheep ? 17 : 24, Math.sqrt(30 ** 2 - r * r + projection ** 2) - projection)
      const out = ease(t, 0, 2.5),
        back = ease(t, 5, 10.5)
      place(x + dx * distance * (out - back), z + dz * distance * (out - back))
      const heading = Math.atan2(-dz, dx)
      const running = ease(t, 0, 0.36) * (1 - ease(t, 2, 2.5))
      const walking = ease(t, 5, 5.6) * (1 - ease(t, 10, 10.5))
      const stride = running + walking * 0.42
      const phase = (t < 5 ? 9 : 5) * t + i
      const facing = yaw + turn(heading - yaw) * ease(t, 0, 0.36) + Math.PI * ease(t, 4.35, 5.2)
      body.rotation.y = facing + turn(yaw - facing) * ease(t, 10.4, 11)
      m.group.position.y = stride * (sheep ? 0.2 : 0.35) * Math.sin(phase) ** 2
      legs[0].rotation.z = stride * 0.57 * Math.sin(phase)
      legs[1].rotation.z = -legs[0].rotation.z
    })
  }
  return (now, pass) => animals.forEach((move) => move(now, pass))
}

function flamingos(root) {
  const flock = [],
    pink = 0xff5683
  for (let i = 0; i < 17; i++) {
    const home = Math.sin(i * 7) * 6 + i * 0.8
    const m = model(root, home, 0, 3 * i)
    const y = 2.22 + 0.28 * Math.sin(i)
    const legs = model(m.group, 0, y, 0)
    for (const s of [-1, 1]) legs.beam(coral, [0, 0, s * 0.2], [0.18 * s, -y - 0.4, s * 0.24], 0.082)
    m.oval(pink, 0, y, 0, 1.14, 0.67, 0.59)
    m.oval(0xffacb0, 0.1, y + 0.16, 0, 0.81, 0.42, 0.69)
    const neck = [
      [0.66, y, 0],
      [1.1, y + 0.74, 0],
      [0.63, y + 1.37, 0],
      [0.83, y + 1.96, 0],
    ]
    for (let k = 0; k < 3; k++) m.beam(pink, neck[k], neck[k + 1], 0.16)
    m.oval(pink, 0.96, y + 1.97, 0, 0.36, 0.34, 0.34)
    m.oval(ink, 1.41, y + 1.82, 0, 0.33, 0.18, 0.18, -0.55)
    const wings = [-1, 1].map((side) => {
      const wing = model(m.group, 0, y, 0.42 * side)
      wing.oval(pink, 0, 0, side * 0.84, 0.74, 0.15, 1)
      wing.oval(ink, -0.22, 0, side * 1.67, 0.48, 0.09, 0.56)
      return wing.finish(true)
    })
    flock.push({ bird: m.finish(true), legs: legs.finish(true), wings, home })
  }
  ripples(root, [
    [4, 12, 11, 19],
    [11, 34, 9, 21],
  ])
  // Lift off over the water east of the shallows, then bank back to roost.
  return (now, pass) =>
    flock.forEach(({ bird, legs, wings, home }, i) => {
      const t = now - pass?.at - (i % 5) * 0.12
      const u = t > 0 && t < 10 ? t / 10 : 0
      const lift = Math.sin(Math.PI * u)
      const side = u && (Math.sign(pass.across + home * pass.cos + 3 * i * pass.sin) || 1)
      const spread = side * (9 + i) * lift
      bird.position.set(home + (34 + (i % 4) * 6) * lift, (14 + (i % 5)) * lift, 3 * i + spread)
      bird.rotation.y = -side * Math.PI * ease(u, 0.32, 0.68) * (1 - ease(u, 0.92, 1))
      legs.rotation.z = -1.42 * ease(lift, 0, 0.43)
      const flap = u && Math.sin(t * 12) * 0.72
      wings.forEach((wing, j) => {
        wing.visible = u > 0
        wing.scale.z = Math.min(1, lift * 9)
        wing.rotation.x = j ? flap : -flap
      })
    })
}

function raptors(root, condor) {
  const birds = []
  for (let i = 0; i < 3; i++) {
    const m = model(root),
      plumage = condor ? 0x252339 : 0x663325
    m.oval(plumage, 0, 0, 0, 0.53, 0.46, 1.46)
    m.oval(condor ? 0xef7451 : cream, 0, 0.15, 1.23, 0.44, 0.43, 0.58)
    m.oval(gold, 0, 0.1, 1.74, 0.19, 0.19, 0.39)
    m.box(condor ? plumage : cream, 0, 0, -1.44, 1.19, 0.16, 1.21)
    for (const s of [-1, 1]) {
      m.oval(plumage, s * 1.93, 0.19, 0, 2.14, 0.19, 0.91, s * 0.1)
      if (condor) m.oval(cream, s * 2.35, 0.22, 0.42, 1.51, 0.21, 0.39, s * 0.1)
      for (let j = 0; j < 6; j++)
        m.oval(
          ink,
          s * (3.45 + j * 0.08),
          0.42,
          0.49 - j * 0.29,
          1.11,
          0.125,
          0.21,
          s * 0.1,
          s * (j - 1) * 0.12,
        )
    }
    const orbit = { start: i * 2, rx: 137, rz: 94, rate: 0.21, rise: 19 * i, wave: 21, facing: 1, bank: 0.39 }
    const bird = m.finish()
    if (condor) {
      bird.scale.set(1.46, 1.12, 1.21)
      orbit.rate = 0.15
      orbit.bank = 0.24
    }
    birds.push({ bird, orbit })
  }
  return (t, pass) => birds.forEach(({ bird, orbit }, i) => soar(bird, orbit, i, t, pass))
}

// The short wings of a puffin beat continuously. Macaws glide between
// strokes, with a long, tapered tail trailing behind the scarlet body.
function flock(root, macaw) {
  const m = model(root)
  const plumage = macaw ? 0xf33123 : 0x18243c
  m.oval(plumage, 0, 0, 0, 0.54, 0.55, 1.14)
  m.oval(plumage, 0, 0.32, 0.87, 0.5, 0.56, 0.6)
  if (macaw) {
    m.oval(0x165bdb, 0, 0, -1.69, 0.34, 0.09, 1.57)
    m.oval(plumage, 0, 0.07, -1.36, 0.38, 0.09, 1.16)
    m.oval(cream, 0, 0.41, 1.38, 0.31, 0.31, 0.36)
    m.oval(ink, 0, 0.18, 1.54, 0.21, 0.27, 0.18)
  } else {
    m.oval(cream, 0, -0.21, 0.14, 0.5, 0.42, 0.94)
    m.oval(gold, 0, 0.31, 1.32, 0.31, 0.42, 0.35)
    m.oval(0xff551b, 0, 0.28, 1.53, 0.27, 0.31, 0.38)
  }
  for (const s of [-1, 1]) {
    m.oval(cream, s * 0.36, 0.34, 1, 0.17, macaw ? 0.23 : 0.37, 0.36)
    m.oval(ink, s * 0.51, 0.45, 1.05, 0.08, 0.09, 0.09)
    if (!macaw) m.oval(0xff751b, s * 0.22, -0.22, -1.07, 0.18, 0.08, 0.32)
    const wing = model(m.group, s * 0.36, 0.14, 0)
    wing.oval(plumage, s * 0.69, 0, 0, 0.93, 0.14, 0.65)
    if (macaw) wing.oval(gold, s * 1.38, 0, -0.1, 0.62, 0.13, 0.59)
    for (let j = 0; j < 4; j++)
      wing.oval(
        macaw ? 0x1364e8 : plumage,
        s * (macaw ? 2.06 : 1.37),
        0,
        -j * 0.24,
        macaw ? 1.12 : 0.72,
        0.09,
        0.2,
        0,
        s * (0.15 + j * 0.1),
      )
    wing.finish()
  }
  const leader = m.finish()
  const birds = Array.from({ length: 8 }, (_, i) => {
    const bird = i ? leader.clone() : leader
    if (i) root.add(bird)
    const radius = 66 + (i % 3) * 12
    const orbit = {
      start: -i * 0.19,
      rx: radius,
      rz: radius * 0.81,
      rate: macaw ? 0.23 : 0.31,
      rise: i * 2,
      wave: macaw ? 11 : 4,
      facing: 1,
      bank: macaw ? 0.26 : 0.42,
    }
    return { bird, orbit }
  })
  return (t, pass) =>
    birds.forEach(({ bird, orbit }, i) => {
      soar(bird, orbit, i, t, pass)
      const beat = macaw ? ease(Math.sin(t * 1.5 + i * 0.4), -0.7, 0.2) : 1
      const flap = 0.12 + beat * 0.69 * Math.sin(t * (macaw ? 13 : 24) + i * 2.4)
      bird.children[0].rotation.z = -flap
      bird.children[1].rotation.z = flap
    })
}

// A calf swims just inside the adults' turn south of Penguin Passage.
function orcas(root) {
  root.name = 'Orcas'
  const black = 0x111c32
  const m = model(root)
  m.oval(black, 0, 0, 0, 1.63, 1.65, 5.85)
  m.oval(cream, 0, -0.72, 0.8, 1.4, 1.14, 4.64)
  m.oval(black, 0, 0.13, 3.15, 1.38, 1.35, 2.96)
  m.patch(black, 1, 6, (u, v) => [0, 1.28 + v * 3.28, 1.12 - v * 1.68 - u * 2.73 * (1 - v) ** 2])
  for (const s of [-1, 1]) {
    m.oval(cream, s * 1.31, 0.53, 3.29, 0.21, 0.39, 1.03, 0, -s * 0.13)
    m.oval(black, s * 1.87, -0.58, 1.04, 1.66, 0.27, 0.84, -s * 0.24, s * 0.59)
  }
  const tail = model(m.group, 0, 0, -3.7)
  tail.oval(black, 0, 0, -1.36, 0.62, 0.71, 2.58)
  for (const s of [-1, 1]) tail.oval(black, s * 1.07, 0, -3.62, 1.48, 0.15, 0.62, 0, s * 0.41)
  tail.finish()
  const adult = m.finish()
  const pod = [adult, adult.clone(), adult.clone()].map((body, i) => {
    const wake = new T.Group()
    if (i) root.add(body)
    root.add(wake)
    ripples(wake, [
      [0, 0, 7, 12],
      [0, -9, 9, 9],
    ])
    body.scale.setScalar([1, 0.62, 0.89][i])
    return { body, wake, radius: [98, 83, 113][i] }
  })
  return (t) =>
    pod.forEach(({ body, wake, radius: r }, i) => {
      const a = t * 0.085 - i * 0.24
      const phase = t * 0.87 - i * 1.63
      const y = -1.9 + 2.78 * Math.sin(phase)
      body.position.set(r * Math.sin(a), y, r * Math.cos(a))
      body.rotation.set(-Math.atan2(2.78 * 0.87 * Math.cos(phase), r * 0.085), a + Math.PI / 2, 0, 'YXZ')
      body.children[0].rotation.x = 0.31 * Math.sin(phase * 2)
      wake.position.set(body.position.x, 0, body.position.z)
      wake.rotation.y = body.rotation.y
      wake.scale.setScalar(body.scale.x * ease(y, -4.6, -0.6))
    })
}

function dolphins(root) {
  const pod = []
  for (let i = 0; i < 5; i++) {
    const m = model(root)
    const blue = 0x3887b3
    m.oval(blue, 0, 0, 0, 0.59, 0.67, 2.56)
    m.oval(cream, 0, -0.26, 0.25, 0.49, 0.48, 2)
    m.oval(blue, 0, 0, 2.28, 0.23, 0.23, 0.84)
    m.oval(blue, 0, 0.59, -0.32, 0.1, 0.61, 0.31)
    for (const s of [-1, 1]) {
      m.oval(blue, s * 0.63, 0, -2.24, 0.87, 0.16, 0.33, 0, s * 0.36)
      m.oval(blue, s * 0.64, -0.16, 0.4, 0.83, 0.12, 0.25, s * -0.32, s * 0.47)
    }
    const wake = new T.Group()
    root.add(wake)
    ripples(wake, [[0, 0, 3, 6]])
    pod.push([m.finish(), wake])
  }
  return (t) =>
    pod.forEach(([body, wake], i) => {
      const a = t * 0.073 - i * 0.073,
        r = 128 + i * 7
      const f = ((t + i * 0.32) % 2.8) - 1.4
      const y = 3.6 - 4.9 * f * f
      body.position.set(r * Math.sin(a), y, r * Math.cos(a))
      body.rotation.set(Math.atan2(9.8 * f, r * 0.073), a + Math.PI / 2, 0, 'YXZ')
      wake.position.set(body.position.x, 0, body.position.z)
      wake.rotation.y = body.rotation.y
      wake.scale.setScalar(0.56 + 0.71 * Math.exp(-y * y * 0.26))
    })
}

export function islandLife(scene, boats) {
  const sites = []
  function site(x, y, z, radius, label, build, habitat) {
    const root = new T.Group()
    root.position.set(x, y ?? height(x, z), z)
    scene.add(root)
    const pose = build(root)
    sites.push({ root, pose, label, radius, habitat })
  }
  shipping(site, boats)
  site(chapel[0], null, chapel[1], 70, 'Hill chapel', sanctuary)
  site(ruins[0], null, ruins[1], 56, 'Ruins', arcade)
  const lip = valleys.find((v) => v.name === 'Mirror Tarn').sections.find((p) => p.d === 318)
  site(lip.x, lip.y, lip.z, 80, 'Dam', spillway)
  for (const p of meadows) site(p.x, p.y, p.z, 40, null, (root) => herd(root, p.kind), p)
  site(lagoon.x, lagoon.y, lagoon.z, 60, null, flamingos, lagoon)
  for (const p of eyries) {
    const build =
      p.kind === 'condor' || p.kind === 'eagle'
        ? (root) => raptors(root, p.kind === 'condor')
        : (root) => flock(root, p.kind === 'macaw')
    site(p.x, p.y, p.z, 220, null, build, p)
  }
  site(-6380, 0, -4650, 150, null, orcas)
  for (const [x, z] of fishingGrounds) site(x, 0, z, 200, null, dolphins)
  return {
    update(camera, time, passes) {
      for (const { root, pose, label, habitat } of sites) {
        root.visible = root.position.distanceToSquared(camera) < (label ? 3100 : 1350) ** 2
        if (root.visible) pose?.(time, passes?.get(habitat))
      }
    },
    solids(s, visit) {
      for (const { root, pose, label, radius } of sites) {
        if (!label || root.position.distanceToSquared(s) > radius ** 2) continue
        root.visible = true
        pose?.(s.time + (s.parkedTime || 0))
        visit(root, label)
      }
    },
  }
}
