import { vapor } from './vapor.js'
import * as T from 'three'
import { lights } from './atmosphere.js'
import { model, cream, ink, gold, coral, teal, blue, light } from './models.js'
import { TAU, random, clamp } from './world.js'

function balloons(root) {
  const fleet = []
  for (let i = 0; i < 7; i++) {
    const m = model(root, (i - 3) * 63 + 11 * Math.sin(i * 8), 0, 108 * Math.cos(i * 2.51))
    const color = [coral, blue, gold, teal, 0xf765a7, 0x934bcc, coral][i]
    const r = 8.7 + (i % 3) * 1.25
    for (let k = 0; k < 12; k++) {
      const a = (k * TAU) / 12
      const panel = new T.SphereGeometry(r, 4, 12, a, TAU / 12).scale(1, 1.15, 1)
      m.put(panel, k % 2 ? color : cream, 0, 0, 0)
    }
    m.drum(color, 0, -r * 0.99, 0, r * 0.63, 1.37, r * 0.62)
    const burner = model(m.group, 0, -r * 1.64 + 1.95, 0)
    burner.group.userData.effect = true
    burner.drum('*ff9a28', 0, 1, 0, 0.64, 0.29, 2)
    burner.drum(light, 0, 0.7, 0, 0.36, 0.28, 1.4)
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        m.beam(ink, [x * 1.25, -r * 1.2, z], [x, -r * 1.64, z * 0.71], 0.055)
        m.oval(0xe6c786, x * 0.82, -r * 1.64, z * 0.85, 0.17, 0.31, 0.17)
      }
    const y = -r * 1.64
    m.box(ink, 0, y + 1.98, 0, 2.23, 0.18, 1.83)
    for (const x of [-0.43, 0.43]) m.oval(0xe5a36b, x, y + 0.98, 0, 0.17, 0.2, 0.17)
    m.box(0xb2682b, 0, y, 0, 2.32, 1.25, 1.67)
    m.box(gold, 0, y + 0.58, 0, 2.46, 0.16, 1.8)
    fleet.push({ body: m.finish(), burner: burner.finish() })
  }
  return (t) =>
    fleet.forEach(({ body: g, burner }, i) => {
      const cycle = t * (0.19 + 0.015 * i) + i * 2.3
      burner.scale.y = 0.03 + clamp((-Math.cos(cycle + 0.52) - 0.68) * 4) * (0.95 + 0.06 * Math.sin(t * 26))
      g.position.y = 43 * Math.sin(i * 4) + 12 * Math.cos(cycle)
      g.rotation.z = 0.045 * Math.sin(t * 0.72 + i)
    })
}

function whale(root) {
  const pod = []
  for (let i = 0; i < 3; i++) {
    const w = model(root, i ? 53 : -7, 0, [0, -32, 39][i])
    w.group.scale.setScalar(i ? 0.13 : 0.26)
    const c = i ? 0x6abce5 : 0x427bdd
    w.oval(c, 0, 0, 0, 87, 37, 39)
    w.oval(cream, -10, -11, 0, 73, 30, 36)
    w.oval(c, -34, 6, 0, 61, 33, 40)
    const tail = model(w.group, 50, 3, 0)
    tail.oval(c, 20, 5, 0, 43, 16, 18, 0.29)
    for (const side of [-1, 1]) {
      tail.oval(c, 57, 22, side * 20, 14, 6, 30, 0.3, side * 0.55)
      w.oval(0x2858a4, -9, -14, 42 * side, 31, 6, 14, -0.42, side * 0.47)
      w.oval(ink, -63, 3, 34 * side, 5.8, 6, 4)
      w.oval(cream, -65, 5, 37 * side, 2, 2, 1)
      for (let k = 0; k < 4; k++)
        w.oval('*8ff7ff', 18 + 8 * k, 10 + 4 * Math.sin(k), 38 * side - k, 2.4, 2.4, 2)
    }
    const plume = vapor(24)
    w.group.add(plume)
    plume.position.set(-19, 34, 0)
    const water = new T.Color(0xc3faff)
    for (let k = 0; k < 16; k++) {
      const a = k * 2.4
      plume.setPuff(k, Math.cos(a) * k, 36 - 0.072 * k * k, Math.sin(a) * k, 5, water, 0.76)
    }
    for (let k = 0; k < 8; k++) plume.setPuff(16 + k, 0, 4 * k, 0, 4 + 0.45 * k, water, 0.85)
    pod.push({ body: w.finish(), tail: tail.finish(), plume })
  }
  return (t) =>
    pod.forEach(({ body: g, tail, plume }, i) => {
      tail.rotation.z = 0.37 * Math.cos(t * 1.36 + i)
      plume.scale.setScalar(Math.max(0.001, Math.sin((t + i) * 1.1)))
      g.position.y = 10 * Math.cos(t * 0.68 + i * 2)
      g.rotation.z = 0.13 * Math.sin(t * 0.68 + i * 2)
      g.rotation.y = 0.16 * Math.sin(t * 0.43)
    })
}

function kites(root) {
  const fish = []
  for (let i = 0; i < 6; i++) {
    const m = model(root, 0, 0, -19 * i)
    m.group.scale.setScalar(0.2)
    const c = [coral, blue, gold, teal, 0xc249c8, coral][i]
    m.oval(c, 0, 0, 0, 51, 15, 15)
    m.drum(cream, -47, 0, 0, 9, 9, 6, 12, Math.PI / 2)
    const ribbons = model(m.group, 58, 0, 0)
    for (const s of [-1, 1]) {
      m.oval(cream, -31, 3, s * 12, 6, 6, 3)
      m.oval(ink, -32, 4, s * 14, 4, 4, 2)
      m.oval(c, 50, 8 * s, 0, 19, 8, 7, s * 0.58)
      for (let j = 0; j < 4; j++) m.oval(cream, -13 + j * 12, 4 * (j % 2), s * (14 - j * 0.8), 3, 7, 3)
      ribbons.patch(s > 0 ? gold : c, 12, 1, (u, v) => [
        55 * u,
        s * (11 + 8 * u + 4 * Math.sin(8 * u) + 4 * v),
        4 * Math.sin(6 * u),
      ])
      m.beam(cream, [-46, 0, s * 8], [-65, 0, 0], 0.4)
      m.patch(c, 1, 1, (u, v) => [8 + 20 * u, s * (12 + 11 * u * v), 0])
    }
    const streamer = ribbons.finish()
    const position = streamer.children[0].geometry.attributes.position
    fish.push({ body: m.finish(), position, rest: position.array.slice() })
  }
  return (t) =>
    fish.forEach(({ body: g, position, rest }, i) => {
      for (let k = 0; k < position.count; k++) {
        const u = rest[3 * k] / 55
        const a = 7 * u - t * 3.6 + i * 4
        position.setY(k, rest[3 * k + 1] + 6 * u * Math.sin(a))
        position.setZ(k, rest[3 * k + 2] + 9 * u * Math.cos(a))
      }
      position.needsUpdate = true
      g.position.x = (i - 2.5) * 28 + 4 * Math.cos(t + i)
      g.position.y = 21 * Math.sin(i * 2) + 7 * Math.sin(t * 1.5 + i)
      g.rotation.y = 0.23 * Math.sin(t * 0.85 + i)
      g.rotation.z = 0.19 * Math.sin(t * 1.5 + i * 0.8)
    })
}

function blimp(root) {
  const b = model(root)
  b.group.scale.setScalar(0.31)
  b.oval(gold, 0, 0, 0, 119, 45, 45)
  for (const x of [-35, 3, 41])
    b.drum(
      ink,
      x,
      0,
      0,
      45.5 * Math.sqrt(1 - ((x - 9) / 119) ** 2),
      45.5 * Math.sqrt(1 - ((x + 9) / 119) ** 2),
      18,
      24,
      Math.PI / 2,
    )
  for (const s of [-1, 1]) {
    b.oval(cream, -27, 33, s * 35, 33, 10, 42, 0.23, s * 0.2)
    b.oval(cream, -85, 6, 30 * s, 12, 14, 7)
    b.oval(ink, -89, 5, 34 * s, 7, 9, 6)
    b.oval(coral, -78, -9, 33 * s, 8, 4, 4)
    b.oval(ink, -78, 40, s * 13, 3, 28, 3, 0.6)
    b.oval(gold, -94, 63, s * 13, 7, 7, 7)
  }
  b.drum(ink, 117, 0, 0, 15, 0, 41, 10, Math.PI / 2)
  b.box(0x9e452c, 0, -52, 0, 60, 19, 21)
  for (let i = -2; i <= 2; i++) b.box(light, i * 10, -50, 0, 7, 7, 22)
  const props = []
  for (const s of [-1, 1]) {
    b.beam(ink, [-22, -28, s * 25], [-22, -45, s * 8], 1.4)
    b.beam(ink, [22, -28, s * 25], [22, -45, s * 8], 1.4)
    b.patch(gold, 1, 1, (u, v) => [71 + 42 * u, -2 - 4 * u, s * (17 + u * 28 * v)])
    b.beam(ink, [12, -51, s * 9], [12, -51, s * 24], 1.4)
    b.oval(coral, 12, -51, s * 23, 8, 4, 4)
    const rotor = model(b.group, 21, -51, s * 23)
    rotor.oval(ink, 0, 0, 0, 1.2, 14, 2)
    for (const k of [-1, 1]) rotor.oval(cream, 0, 12 * k, 0, 1.4, 2, 1.4)
    props.push(rotor.finish())
  }
  b.finish()
  return (t) => {
    for (const rotor of props) rotor.rotation.x = t * 21
    b.group.rotation.y = 0.052 * Math.sin(t * 0.21)
    b.group.position.y = 10 * Math.sin(t * 0.42)
  }
}

function saucers(root) {
  const fleet = []
  for (let i = 0; i < 3; i++) {
    const u = model(root)
    u.oval(0x576187, 0, 0, 0, 50, 12, 50)
    u.ring('*63ffd3', 0, 0, 0, 49, 2.5, Math.PI / 2)
    u.oval(0x9bdaff, 0, 14, 0, 24, 22, 24)
    u.drum('*bc62ff', 0, -10, 0, 29, 24, 9)
    for (let j = 0; j < 12; j++)
      u.oval(
        j % 2 ? light : '*ff60da',
        39 * Math.sin((j * TAU) / 12),
        7,
        39 * Math.cos((j * TAU) / 12),
        4,
        3,
        4,
      )
    u.group.scale.setScalar(i ? 0.25 : 0.42)
    fleet.push(u.finish())
  }
  return (t) =>
    fleet.forEach((g, i) => {
      const a = t * 0.65 + Math.PI * i
      g.position.set(
        i ? 58 * Math.cos(a) : 0,
        8 * Math.sin(t * 1.5 + i) - (i ? 9 : 0),
        i ? 48 * Math.sin(a) : 0,
      )
      g.rotation.set(0.17 * Math.sin(a), t * (2 + i), 0.22 * Math.cos(a))
    })
}

function lanterns(root) {
  const rng = random(108)
  const waves = []
  for (let j = 0; j < 4; j++) {
    const m = model(root)
    // Light bloom keeps the lanterns visible past the size of the paper shells.
    const flames = []
    m.group.scale.setScalar(0.12)
    for (let i = 0; i < 22; i++) {
      const x = 1260 * (rng() - 0.5),
        y = 640 * (rng() - 0.5),
        z = 700 * (rng() - 0.5)
      m.drum(i % 2 ? '*ff8f3f' : '*ff4359', x, y, z, 7, 6, 19, 8)
      m.drum(light, x, y - 8, z, 6.5, 6, 6, 8)
      m.drum(gold, x, y + 10, z, 6, 7, 2, 8)
      m.drum(0xc34327, x, y - 11, z, 7, 5, 3, 8)
      m.drum(0x9b4c23, x, y + 1, z, 7.1, 7.1, 0.65, 8)
      m.beam(light, [x, y - 11, z], [x, y - 17, z], 0.55)
      flames.push([x, y - 8, z, i % 2 ? 0xffb239 : 0xff643a])
    }
    m.group.add(lights(flames))
    waves.push(m.finish())
  }
  return (t) =>
    waves.forEach((p, i) => p.position.set(4 * Math.sin(t * 0.4 + i), 5 * Math.sin(t * 0.14 + i * 1.5), 0))
}

function rainbow(root) {
  const positions = [],
    colors = [],
    indices = []
  // Reversed, dimmer secondary bow. Feather the ends into the rain.
  const palette = [0xfb545e, 0xff9639, 0xffe963, 0x5ae193, 0x51dafa, 0x6875ed, 0xb765d7]
  for (const secondary of [false, true]) {
    const first = positions.length / 3
    const bands = secondary ? [...palette].reverse() : palette
    for (let i = 0; i <= 64; i++) {
      const a = (Math.PI * i) / 64
      for (let j = 0; j <= 8; j++) {
        const r = (secondary ? 274 : 211) - 4 * j
        positions.push(r * Math.cos(a), r * Math.sin(a) - 96, 0)
        const color = new T.Color(bands[clamp(j - 1, 0, 6)])
        const opacity = (secondary ? 0.36 : 0.75) * clamp(3 * Math.sin(a)) * (j === 0 || j === 8 ? 0 : 1)
        colors.push(color.r, color.g, color.b, opacity)
        if (i && j) {
          const k = first + i * 9 + j
          indices.push(k - 10, k - 9, k, k, k - 1, k - 10)
        }
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  g.setIndex(indices)
  root.add(
    new T.Mesh(
      g,
      new T.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    ),
  )
}

function manta(root) {
  const school = []
  for (let i = 0; i < 3; i++) {
    const m = model(root, (i - 1) * 36, 0, i === 1 ? 0 : -25)
    m.group.scale.setScalar(i === 1 ? 0.17 : 0.115)
    m.oval(0x4545a9, 0, 0, 0, 37, 12, 61)
    m.oval(0x7eedff, 0, -5, 3, 36, 11, 61)
    m.beam(0x4046bc, [0, 0, -36], [0, 9, -151], 3)
    const wings = []
    for (const s of [-1, 1]) {
      m.oval(cream, s * 19, 7, 42, 7, 7, 7)
      m.oval(ink, s * 19, 7, 46, 5, 5, 6)
      m.oval(0x666ace, s * 24, -3, 47, 6, 6, 29)
      const wing = model(m.group, s * 17, 0, 0)
      wing.oval(0x5959ce, s * 35, 0, 0, 56, 7, 33, 0, s * 0.36)
      wing.oval(0x73faff, s * 35, -3, 3, 55, 6, 33, 0, s * 0.36)
      for (let k = 1; k <= 5; k++) wing.oval('*57fbff', s * (13 * k), 6, 20 - 4 * k, 4, 3, 5)
      wings.push(wing.finish())
    }
    school.push({ body: m.finish(), wings })
  }
  return (t) =>
    school.forEach(({ body, wings }, i) => {
      // Pitch into each rise to show the pale underside even on a head-on pass.
      const stroke = t * 1.1 + i
      body.position.y = Math.sin(stroke) * 5.5
      body.rotation.x = -0.24 * Math.cos(stroke)
      body.rotation.z = Math.cos(t * 0.7 + i) * 0.23
      wings[0].rotation.z = 0.56 * Math.cos(stroke)
      wings[1].rotation.z = -wings[0].rotation.z
    })
}

function fireworks(root) {
  const bursts = [],
    rng = random(132)
  for (let j = 0; j < 5; j++) {
    const m = model(root)
    for (let i = 0; i < 46; i++) {
      const a = i * 2.4,
        y = 2 * rng() - 1,
        r = Math.sqrt(1 - y * y)
      const d = [Math.cos(a) * r, y, Math.sin(a) * r]
      m.beam(
        [light, '*ff528c', '*75ffef', '*9d83ff', '*ffac39'][j],
        d.map((x) => x * 47),
        d.map((x) => x * 69),
        1.4,
      )
      m.oval('*fffbe1', ...d.map((x) => x * 71), 2.6, 2.6, 2.6)
    }
    const rocket = model(root)
    rocket.drum(light, 0, -11, 0, 1.6, 0.15, 22, 6)
    for (let k = 0; k < 6; k++) rocket.oval('*ffc765', rng() * 3, -20 - 4 * k, rng() * 3, 0.8, 1.5, 0.8)
    const burst = m.finish()
    const sparks = burst.children[0].material.clone()
    sparks.transparent = true
    sparks.depthWrite = false
    burst.children[0].material = sparks
    bursts.push({ burst, rocket: rocket.finish(), sparks })
  }
  const up = new T.Vector3(0, 1, 0),
    tangent = new T.Vector3()
  return (t, event) =>
    bursts.forEach(({ burst: p, rocket, sparks }, i) => {
      const f = (t * 0.33 + i * 0.2) % 1
      const x = (i - 2) * 88,
        y = 51 * Math.sin(i * 2),
        z = 75 * Math.cos(i * 2)
      rocket.visible = f < 0.24
      // Fan out from a single launch point beside the houses. The postcard
      // and older flights don't have a surveyed launch elevation.
      const rise = event?.base === undefined ? 205 : event.y - event.base
      const u = clamp(f / 0.24)
      rocket.position.set(x * u, y - (rise + y) * (1 - u) ** 2, z * u)
      tangent.set(x, 2 * (rise + y) * (1 - u), z).normalize()
      rocket.quaternion.setFromUnitVectors(up, tangent)
      rocket.scale.y = clamp((rocket.position.y + rise) / 42)
      const age = clamp((f - 0.24) / 0.76)
      p.position.set(x, y - 74 * age ** 2, z)
      p.visible = age > 0
      p.scale.setScalar(0.001 + 1 - (1 - age) ** 4)
      p.scale.y *= 1 - 0.36 * age
      sparks.opacity = clamp((1 - age) * 2.4)
    })
}
export const visitorArt = { balloons, whale, kites, blimp, saucers, lanterns, rainbow, manta, fireworks }
