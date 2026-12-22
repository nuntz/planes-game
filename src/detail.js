import * as T from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { turbine } from './finish.js'
import { markings } from './markings.js'
import { mix, TAU } from './math.js'

// A smooth curve through unevenly spaced rows, keyed by their first column.
export function through(rows) {
  const last = rows.length - 1
  const slope = (i, k) => {
    const a = rows[Math.max(0, i - 1)], b = rows[Math.min(last, i + 1)]
    return ((b[k] ?? 2) - (a[k] ?? 2)) / (b[0] - a[0])
  }
  return (at) => {
    let i = 1
    while (i < last && at > rows[i][0]) i++
    const a = rows[i - 1], b = rows[i]
    const h = b[0] - a[0], t = (at - a[0]) / h, u = 1 - t
    return Array.from({ length: Math.max(a.length, b.length) }, (_, k) =>
      u * u * (1 + 2 * t) * (a[k] ?? 2) + t * t * (3 - 2 * t) * (b[k] ?? 2) + t * u * h * (u * slope(i - 1, k) - t * slope(i, k)),
    )
  }
}

// Panel lines, rivets and stains multiply the paint, so all liveries share
// one sheet. The top half is the wings from above, then the body and fin
// from the side, then the nacelles.
const width = 1024, height = 2048
const groove = '#18203a78'
export class Sheet {
  constructor(span, z, wing, paint, stacked) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    this.ink = canvas.getContext('2d')
    this.ink.fillStyle = paint
    this.ink.fillRect(0, 0, width, height)
    // Parts with a colour of their own use this white strip.
    this.ink.fillStyle = 'white'
    this.ink.fillRect(0, height * 0.965, width, height)
    this.ink.fillStyle = groove
    this.map = new T.CanvasTexture(canvas)
    this.map.flipY = false
    this.map.anisotropy = 8
    this.map.colorSpace = T.SRGBColorSpace
    const [start, end] = z
    const plan = (x, z) => [Math.abs(x) / (span + 0.1), (0.5 * (z - wing)) / (stacked ? 11 : 8.4)]
    this.plan = (x, y, z) => plan(x, z)
    this.side = (x, y, z) => [(z - start + 0.2) / (end - start + 0.6), 0.5 + (0.3 * (2.3 - y)) / 3.6]
    // Fins fold down into the space above the body, clear of its markings.
    this.fin = (x, y, z) => this.side(0, 1.1 + 0.56 * (y + 0.05), z - 2.5)
    // The lower wings of a stack go between the upper wing and the tail.
    this.under = (x, y, z) => plan(x, z + 3)
    this.aft = (x, y, z) => plan(x, z + (stacked ? 3.3 : 0))
    this.pod = (x, y, z) => [(z + 2.4) / 6.5, 0.8 + (0.15 * (1 - y)) / 2.6]
    this.blank = () => [0.5, 0.985]
  }
  line([x, y], [u, v], step = 1) {
    const n = Math.max(1, Math.ceil(Math.hypot((u - x) * width, (v - y) * height) / step))
    for (let i = 0; i <= n; i++) this.dot([mix(x, u, i / n), mix(y, v, i / n)], 1.5, 1.5)
  }
  dot([u, v], w, h) {
    this.ink.fillRect(u * width - 0.75, v * height - 0.75, w, h)
  }
  // A seam with a line of rivets on either side.
  riveted(a, b) {
    this.line(a, b)
    const across = Math.abs(b[0] - a[0]) * width > Math.abs(b[1] - a[1]) * height
    for (const d of [-5, 5]) {
      const move = ([u, v]) => (across ? [u, v + d / height] : [u + d / width, v])
      this.line(move(a), move(b), 7)
    }
  }
  shape(style, points) {
    this.ink.fillStyle = style
    this.ink.beginPath()
    for (const [u, v] of points) this.ink.lineTo(u * width, v * height)
    this.ink.fill()
    this.ink.fillStyle = groove
  }
  tone(style, draw) {
    this.ink.fillStyle = style
    draw()
    this.ink.fillStyle = groove
  }
}

// The Firefly's twisted blades, tapering towards a rounded tip.
export function twistedBlades(paintGeometry, ink, count = 3, end = 0xffdc65) {
  return mergeGeometries(
    Array.from({ length: count }, (_, j) => {
      const g = new T.BoxGeometry(1, 1.63, 1, 4, 24).translate(0, 0.815, 0)
      const { position } = paintGeometry(g, ink).attributes
      const tip = new T.Color(end)
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i), y = position.getY(i), t = y / 1.63
        const w = (0.14 + t * (0.37 - 0.32 * t)) * Math.sqrt(1 - Math.max(0, t * 8 - 7) ** 2)
        const z = position.getZ(i) * (0.09 - 0.07 * t) * (1.05 - 4 * x * x)
        const a = 1.02 - 0.72 * t
        position.setXYZ(i, w * x * Math.cos(a) - z * Math.sin(a), y, w * x * Math.sin(a) + z * Math.cos(a))
        if (t > 0.91) tip.toArray(g.attributes.color.array, i * 3)
      }
      return toCreasedNormals(g.rotateZ((TAU * j) / count), 0.7)
    }),
  )
}

export const wood = '#8b5a34'
export const tire = (frame) => (frame === 9 ? 0.62 : 0.48)
const steel = '#5d6068', soot = '#33373f', rust = '#7d5a45'

// Everything apart from the flying surfaces: body, engines, gear and trim.
export function dress(kit, spec, { root, frame, jet, paint: p, trim, ink, metal, sheet }) {
  const { add, box, oval, tube, brace, skin, faces, within } = kit
  const { finish, engine, duct, pod, scale } = spec

  let slant = 0
  function hoop([z, w, top, keel, n = 2, k = n, x = 0], side = 1, y = 0, scale = 1) {
    return Array.from({ length: 48 }, (_, i) => {
      const a = (TAU * i) / 48, c = Math.cos(a), s = Math.sin(a)
      const e = 2 / (s > 0 ? n : k)
      const bend = (v) => Math.sign(v) * Math.abs(v) ** e
      const across = w * scale * bend(c)
      return [
        side * (x + across),
        y + (top + keel + (top - keel) * scale * bend(s)) / 2,
        z + slant * across,
      ]
    })
  }
  // Skin a set of stations. A paint function sees the height round the
  // section, from keel (-1) to spine (1), and the distance along the body.
  function loft(rows, color, side, y, open = false) {
    const at = through(rows.map((row) => (row.length > 6 ? row : row.length > 5 ? [...row, 0] : [row[0], row[1], row[2], row[3], row[4] ?? 2, row[4] ?? 2, 0])))
    let last
    for (let i = 1; i < rows.length; i++) {
      const [from] = rows[i - 1], [to] = rows[i]
      const n = Math.max(3, Math.ceil((to - from) / 0.09))
      for (let j = i > 1 ? 1 : 0; j <= n; j++) {
        const z = mix(from, to, j / n)
        const next = hoop(at(z), side, y)
        if (last) skin(last.ring, next, (k) => color(Math.sin((TAU * (k + 0.5)) / 48), (last.z + z) / 2, k))
        last = { ring: next, z }
      }
    }
    if (!open) cap(last.ring, color(0, last.z, 0))
    return at
  }
  const cap = (ring, color) => faces(ring.slice(2).flatMap((point, i) => [ring[0], ring[i + 1], point]), color)
  // A bright lip around a deep, dark intake.
  function mouth(row, side) {
    const [z, ...rest] = row
    const lip = hoop([z - 0.05, ...rest], side, 0, 1.03), throat = hoop([z - 0.03, ...rest], side, 0, 0.84), back = hoop([z + 0.3, ...rest], side, 0, 0.7)
    skin(hoop([z + 0.05, ...rest], side, 0, 1.03), lip, () => metal)
    skin(lip, throat, () => metal)
    skin(throat, back, () => soot)
    cap(back, ink)
  }
  // Revolve [radius, distance forward] around the thrust line.
  function revolve(color, points, x, y, z) {
    add(new T.LatheGeometry(points.map((point) => new T.Vector2(...point)), 40), color, x, y, z, -Math.PI / 2)
  }
  const spun = revolve
  function spinner(x, z, size = 1, h = 0) {
    const shape = [[0.38, 0], [0.385, 0.08], [0.34, 0.26], [0.25, 0.44], [0.13, 0.58], [0.05, 0.63], [0, 0.64]]
    spun(ink, shape.map(([r, y]) => [r * size, y * size]), x, h, z)
  }
  function stubs(x, half, y, z, count) {
    for (const side of [-1, 1])
      for (let i = 0; i < count; i++) {
        const at = z + i * 0.2
        brace(steel, [x + side * (half - 0.08), y, at], [x + side * (half + 0.14), y - 0.03, at + 0.17], 0.078)
      }
  }
  function nozzle(x, y, z, r) {
    loft(
      [[z, r, r, -r], [z + 0.16, r * 1.02, r * 1.02, -r * 1.02], [z + 0.52, r * 0.8, r * 0.8, -r * 0.8]],
      (_, at, k) => (at < z + 0.09 ? metal : k % 4 ? steel : soot), 1, y, true,
    )
    spun(soot, [[r * 0.8, -0.52], [r * 0.74, -0.52], [r * 0.6, -0.2], [0, -0.2]], x, y, z)
    turbine(root, x, y, z + 0.36)
  }
  function wheel(x, y, z, r, half) {
    const tire = [[0.56, 1], [0.8, 1], [0.94, 0.78], [1, 0.4], [1, -0.4], [0.94, -0.78], [0.8, -1], [0.56, -1]]
    const lathe = (points, color) =>
      add(new T.LatheGeometry(points.map(([a, b]) => new T.Vector2(a * r, b * half)), 28), color, x, y, z, 0, 0, Math.PI / 2)
    lathe(tire, ink)
    lathe([[0, 1.04], [0.2, 1], [0.58, 0.72], [0.58, -0.72], [0.2, -1], [0, -1.04]], finish === 'fabric' ? p : metal)
  }

  // Separate finned barrels with bright heads and pushrods, well spaced so
  // the engine cannot be taken for a fan.
  function cylinders(reach, count) {
    for (let i = 0; i < count; i++) {
      const a = (TAU * i) / count, x = Math.sin(a), y = Math.cos(a)
      const at = (r, z = -3.1, t = 0) => [x * r + y * t, y * r - x * t, z]
      brace(soot, at(0.15), at(reach - 0.05), 0.08)
      for (let k = 0; k < 4; k++) brace(steel, at(reach - 0.3 + k * 0.055), at(reach - 0.272 + k * 0.055), 0.118)
      brace(metal, at(reach - 0.075), at(reach), 0.1)
      for (const t of [-0.045, 0.045]) brace(metal, at(0.17, -3.23, t * 0.6), at(reach - 0.03, -3.21, t), 0.012)
    }
  }
  // A closed cowl of about 1917. Two cooling holes and a cutaway chin
  // show the rotary engine, which spins behind the wooden propeller.
  function rotaryCowl(R) {
    spun(p, [[R * 0.93, -0.06], [R, 0.02], [R * 1.01, 0.3], [R, 0.5], [R * 0.965, 0.6], [R * 0.9, 0.655], [R * 0.84, 0.67]], 0, 0, -2.72)
    spun(soot, [[R * 0.97, 0.5], [R * 0.95, 0.08], [0, 0.08]], 0, 0, -2.72)
    const face = new T.Shape().absarc(0, 0, R * 0.84, 0, TAU)
    for (const side of [-1, 1]) face.holes.push(new T.Path().absarc(side * 0.3, 0.2, 0.135, 0, TAU))
    face.holes.push(new T.Path().absarc(0, 0, 0.13, 0, TAU))
    face.holes.push(new T.Path().absarc(0, 0, R * 0.78, -2.62, -0.52).absarc(0, 0, 0.24, -0.52, -2.62, true))
    add(new T.ShapeGeometry(face, 20).rotateY(Math.PI), p, 0, 0, -3.39)
    cylinders(R * 0.9, 9)
    spun(metal, [[0.12, 0], [0.12, 0.42], [0.17, 0.43], [0.17, 0.47], [0, 0.47]], 0, 0, -3.05)
    for (let i = 0; i < 6; i++) oval(steel, 0.12 * Math.sin((TAU * i) / 6), 0.12 * Math.cos((TAU * i) / 6), -3.53, 0.022, 0.022, 0.02)
  }

  // A smooth cowl with a rounded lip around the cylinders.
  function cowl(R) {
    spun(p, [[R * 0.93, -0.42], [R, -0.2], [R * 1.02, 0.1], [R, 0.4], [R * 0.96, 0.54]], 0, 0, -2.62)
    spun(trim, [[R * 0.96, 0.54], [R * 0.91, 0.64], [R * 0.83, 0.71], [R * 0.75, 0.71], [R * 0.71, 0.65]], 0, 0, -2.62)
    spun(soot, [[R * 0.71, 0.65], [R * 0.73, 0.28], [0, 0.28]], 0, 0, -2.62)
    cylinders(R * 0.72, 9)
    spun(steel, [[0.22, 0], [0.21, 0.14], [0.14, 0.26], [0.09, 0.3], [0.09, 0.44], [0, 0.46]], 0, 0, -3.1)
    brace(steel, [0.3, -0.62, -2.4], [0.36, -0.76, -1.95], 0.06)
  }

  // Air-cooled cylinders stand proud of the nose or nacelle, with no cowl.
  function bareRadial(x0 = 0, z0 = -2.98, k = 1, y0 = 0) {
    const { cylinders } = spec, z = 0
    const place = ([x, y, z]) => [x0 + x * k, y0 + y * k, z0 + z * k]
    const spun = (color, points, x, y, z) => revolve(color, points.map(([r, h]) => [r * k, h * k]), ...place([x, y, z]))
    const brace = (color, a, b, r) => kit.brace(color, place(a), place(b), r * k)
    spun(steel, [[0.42, -0.36], [0.4, -0.28], [0.3, -0.2], [0.3, 0.14], [0.25, 0.22], [0.14, 0.32], [0.11, 0.5], [0, 0.5]], 0, 0, z)
    for (let i = 0; i < cylinders; i++) {
      const a = (TAU * i) / cylinders, x = Math.sin(a), y = Math.cos(a)
      const at = (r, d = 0, t = 0) => [x * r + y * t, y * r - x * t, z + d]
      brace(soot, at(0.27), at(0.8), 0.1)
      for (let k = 0; k < 8; k++) brace(steel, at(0.37 + k * 0.05), at(0.392 + k * 0.05), 0.15 - (k < 3 ? 0.012 : 0))
      brace(metal, at(0.77), at(0.85), 0.125)
      for (const t of [-0.065, 0.065]) {
        brace(metal, at(0.24, -0.15, t * 0.7), at(0.84, -0.13, t), 0.016)
        oval(ink, ...place(at(0.86, -0.06, t)), 0.045 * k, 0.045 * k, 0.09 * k)
      }
      // Each cylinder feeds the exhaust ring behind it.
      brace(rust, at(0.76, 0.1), at(0.6, 0.27), 0.04)
    }
    add(new T.TorusGeometry(0.6 * k, 0.055 * k, 10, 48), rust, ...place([0, 0, 0.28]))
    if (finish === 'fabric') brace(rust, [0.36, -0.5, 0.28], [0.5, -0.74, 0.93], 0.065)
    // Along the belly, close to the skin.
    else brace(rust, [0.32, -0.53, 0.28], [0.36, -0.64, 1.05], 0.065)
    spun(metal, [[0.13, 0], [0.13, 0.04], [0.06, 0.06], [0.05, 0.13], [0, 0.13]], 0, 0, z - 0.5)
  }

  function turbofan(x, y) {
    // A wide, high-bypass fan under the wing, a slimmer one by the tail.
    const { z } = pod, k = z ? 1 : (spec.fan ?? 1.3), long = 1.08 * Math.min(1, k / 1.3 + (z ? 1 : 0.04)), spun = (color, points, ...at) => revolve(color, points.map(([r, h]) => [r * k, h * long]), at[0], at[1], at[2] + z)
    const shape = [[0.44, 1.02], [0.455, 1.24], [0.49, 1.31], [0.54, 1.29]]
    spun(metal, shape, x, y, -0.67)
    within(sheet.pod, () => {
      spun(trim, [[0.54, 1.29], [0.585, 1.17], [0.61, 1]], x, y, -0.67)
      spun(p, [[0.61, 1], [0.625, 0.7], [0.62, 0.3], [0.57, -0.3], [0.48, -0.92]], x, y, -0.67)
    })
    spun(soot, [[0.48, -0.92], [0.45, -0.92], [0.42, -0.6]], x, y, -0.67)
    spun(steel, [[0.42, -0.4], [0.4, -0.9], [0.33, -1.42], [0.3, -1.42], [0.29, -1.3], [0, -1.3]], x, y, -0.67)
    spun(soot, [[0.44, 1.02], [0.44, 0.95], [0, 0.95]], x, y, -0.67)
    for (let i = 0; i < 20; i++) {
      const a = (TAU * i) / 20
      box(metal, x - 0.27 * k * Math.sin(a), y + 0.27 * k * Math.cos(a), z - 0.67 - 0.99 * long, 0.045 * k, 0.33 * k, 0.012, a + 0.2)
    }
    spun(ink, [[0.13, 0], [0.11, 0.09], [0.05, 0.17], [0, 0.19]], x, y, -0.67 - 0.97 * long)
    turbine(root, x, y, z - 0.67 + 1.25 * long)
    if (z) return box(p, x - Math.sign(x) * 0.78, y - 0.05, z - 0.6, 0.6, 0.11, 1.2)
    // A slim pylon reaches forward from the wing.
    const at = (z, h) => [-1, 1].map((k) => [x + k * 0.05, y + h, z])
    const [a, b] = at(-0.67 - 0.44 * long, 0.58 * k), [c, d] = at(0.35, 0.46 * k), [e, f] = at(-0.95, 0.14 - y), [g, h] = at(0.45, 0.1 - y)
    faces([a, c, g, a, g, e, b, d, h, b, h, f, a, b, f, a, f, e, e, f, h, e, h, g], p)
  }

  const twin = frame === 2 || frame === 11, fabric = finish === 'fabric'
  within(sheet.side, () => {
    const { plain, radome } = spec
    const radial = ['bare', 'rotary', 'cowl'].includes(engine)
    const ring = radial ? 9 : spec.ring, glare = engine === 'bare' ? 0 : spec.glare
    loft(spec.rows, (up, z) => {
      if (z < radome || (engine === 'bare' && !fabric && !twin && z < -2.69)) return '#39424f'
      if (glare && up > 0.8 && z > glare[0] && z < glare[1]) return ink
      return (!plain && Math.abs(up + 0.12) < 0.13) || Math.abs(z - ring) < 0.06 ? trim : p
    })
  })
  const nose = spec.rows[0]
  if (engine === 'rotary') rotaryCowl(0.72)
  else if (engine === 'cowl') cowl(0.75)
  else if (twin) {
    if (engine === 'bare') for (const side of [-1, 1]) bareRadial(side * pod.x, -1.49 - spec.fore, 0.7, pod.y)
  } else if (engine === 'bare') bareRadial()
  else if (engine) spinner(0, -3.42)

  if (engine === 'inline' && fabric) {
    stubs(0, 0.5, 0.26, -2.95, 4)
    // A flat radiator below the nose.
    box(ink, 0, -0.62, -2.72, 0.5, 0.24, 0.16)
    box(metal, 0, -0.62, -2.82, 0.56, 0.3, 0.05)
  }
  if (engine === 'inline' && frame === 0) {
    oval(p, 0, -0.56, -2.86, 0.23, 0.2, 0.62)
    tube(ink, 0, -0.6, -3.24, 0.13, 0.22)
    oval(p, 0, -0.7, 0.72, 0.34, 0.24, 1.08)
    add(new T.BoxGeometry(0.44, 0.17, 0.12), ink, 0, -0.8, -0.02)
    stubs(0, 0.57, 0.21, -2.62, 6)
  }
  if (engine === 'inline' && [5, 6, 9].includes(frame)) {
    // Cooling inlets on both sides of the spinner and a pair of exhausts.
    for (const side of [-1, 1]) {
      oval(soot, side * 0.37, 0.12, -3.31, 0.13, 0.1, 0.08)
      brace(steel, [side * 0.28, -0.62, -2.6], [side * 0.34, -0.86, -2.25], 0.06)
    }
    oval(p, 0, -0.6, -2.85, 0.22, 0.17, 0.5)
    tube(ink, 0, -0.62, -3.2, 0.12, 0.18)
  }
  if ([0, 2, 6, 9, 11].includes(frame) && spec.cockpit !== 'open') {
    // The cabins carry their aerial on the roof, behind the wing spar.
    const roof = spec.cockpit === 'cabin' || spec.cockpit === 'glass'
    const y = roof ? (twin ? 1.1 : 1.4) : 0.6, z = roof ? 0.1 : (frame ? 0.86 : 1.5) + (spec.cockpit === 'long' ? 0.75 : 0)
    brace(ink, [0, y, z], [0, y + 0.55, z + 0.12], 0.018)
  }

  if (frame === 2 || frame === 11)
    for (const side of [-1, 1]) {
      const x = side * pod.x, { y } = pod, slim = frame === 2 ? 0.07 : 0
      within(sheet.pod, () => {
        const rows = duct.map(([z, w, top, keel]) => [z, w, top, keel, 2, 2, pod.x])
        loft(rows, (up, z) => (engine === 'bare' && z < -1.78 ? '#39424f' : Math.abs(z + 1.5) < 0.07 ? trim : engine !== 'bare' && up > 0.86 && z > -1.4 && z < -0.9 ? ink : p), side, y)
      })
      if (engine === 'bare') continue
      spinner(x, -1.9, 0.94 - slim, y)
      oval(p, x, y - 0.52 + slim, -1.42, 0.2, 0.17, 0.42)
      tube(ink, x, y - 0.55 + slim, -1.72, 0.12, 0.16)
      stubs(x, 0.53 - slim, y + 0.16, -1.32, 4)
    }

  if (spec.intake)
    for (const side of [-1, 1]) {
      // Ducts in the wing roots are swept along with the leading edge.
      slant = spec.sweep
      within(slant ? sheet.blank : sheet.pod, () => loft(duct, () => p, side))
      mouth(duct[0], side)
      slant = 0
      if (spec.intake !== 'round') continue
      const [z, w, top, keel, , , x] = duct[0]
      spun(metal, [[w * 0.62, -0.3], [w * 0.5, -0.05], [w * 0.24, 0.2], [0, 0.36]], side * (x - w * 0.12), (top + keel) / 2, z)
    }
  if (jet && frame !== 7) {
    nozzle(0, 0, spec.rows.at(-1)[0], spec.rows.at(-1)[1])
    if (frame !== 10) brace(metal, [0, nose[2] - 0.015, nose[0] - 0.42], [0, nose[2] - 0.015, nose[0] + 0.1], 0.013)
  }
  if (frame === 7) {
    for (const side of [-1, 1]) turbofan(side * pod.x, pod.y)
    // The wing box runs below the cabin.
    within(sheet.side, () => oval(p, 0, -0.72, 0.1, 0.62, 0.32, 2.3))
    for (const y of [-0.98, 0.95]) oval('#eb3a2b', 0, y > 0 ? 0.93 : -1.05, 0.2, 0.05, 0.05, 0.1)
  }

  if (frame === 6)
    for (const side of [-1, 1]) {
      const rows = duct.map(([z, w, top, keel, n, k]) => [z, w, top, keel, n, k, 1.28])
      loft(rows, (up) => (up < -0.05 ? trim : p), side, -1.6)
      box(metal, side * 1.28, -1.54, 3.46, 0.03, 0.32, 0.17)
      for (const z of [-2.7, 2.5]) oval(metal, side * 1.28, -1.34, z, 0.035, 0.06, 0.07)
      for (const z of [-1.42, 0.85]) {
        brace(metal, [side * 0.43, -0.6, z * 0.68], [side * 1.28, -1.36, z], 0.055)
        if (side > 0) brace(metal, [-1.28, -1.42, z], [1.28, -1.42, z], 0.042)
      }
      brace(metal, [side * 0.43, -0.6, 0.58], [side * 1.28, -1.36, -1.42], 0.02)
    }
  if (frame === 1 || frame === 9 || frame === 12)
    for (const side of [-1, 1]) {
      // Balloon tires for the bush plane. Every axle rides at a height
      // that keeps the tread on the ground.
      const x = side * (frame === 9 ? 1.16 : 1.06), r = tire(frame), y = r - 1.87
      for (const z of [-1.24, 0.31]) brace(frame === 1 ? ink : fabric ? wood : metal, [side * 0.42, -0.6, z], [x - side * 0.12, y, -0.6], 0.075)
      brace(metal, [x - side * 0.25, y, -0.6], [x, y, -0.6], 0.07)
      wheel(x, y, -0.6, r, frame === 9 ? 0.29 : 0.17)
      // The triplane hides its axle inside a small fourth wing.
      if (side < 0) continue
      if (frame === 12) add(new T.CylinderGeometry(1, 1, 1.76, 24).rotateZ(Math.PI / 2).scale(1, 0.055, 0.3), p, 0, y + 0.02, -0.55)
      else brace(metal, [-0.94, y, -0.6], [0.94, y, -0.6], 0.035)
    }

  const { side } = sheet
  const s = (z, y) => side(0, y, z), art = (z, y) => s(spec.stretch(z), y)
  if (spec.body === 'pods') markings(sheet, '', 'pod', (z, y) => sheet.pod(0, y, z))
  else markings(sheet, spec.body, 'body', art, trim, p)
  const seam = finish === 'composite' ? (a, b) => sheet.line(a, b) : (a, b) => sheet.riveted(a, b)
  for (const z of spec.hoops) seam(s(z, -1), s(z, frame === 7 ? 1 : 0.8))
  for (const [z, y, end, h] of spec.lines) {
    if (finish !== 'fabric') seam(s(z, y), s(end, h))
    // Fabric is stretched over stringers.
    else sheet.tone('#18203a38', () => { for (const d of [0, 0.012]) sheet.line(s(z, y + d), s(end, h + d)) })
  }
  const frameLine = (z, y, w, h) => {
    const a = s(z, y), b = s(z + w, y), c = s(z + w, y - h), d = s(z, y - h)
    for (const [from, to] of [[a, b], [b, c], [c, d], [d, a]]) sheet.line(from, to)
  }
  if (finish === 'metal') {
    frameLine(frame === 11 ? 0.2 : 0.95, 0.28, 0.42, 0.34)
    if (!twin && engine === 'inline') for (let i = 0; i < 6; i++) sheet.dot(s(i * 0.09 - 2.6, -0.2), 3, 24)
  }
  if (finish === 'jet') {
    frameLine(-3, 0.02, 0.5, 0.26)
    frameLine(1.05, 0.14, 0.4, 0.3)
  }
  if (finish === 'airliner') {
    for (const z of [-3.15, 3.0]) frameLine(z * scale, 0.48, 0.42, 0.98)
    frameLine(-1.4, -0.36, 0.7, 0.4)
    frameLine(1.6, -0.36, 0.7, 0.4)
  }
  const stain = (at, z, y, tall, strength) => {
    for (let i = 0; i < 80; i++)
      sheet.tone(`rgba(20,16,18,${strength * Math.min(1, i / 24) * (1 - i / 80) ** 1.4})`, () =>
        sheet.dot(at(0, y, z + i / 30), 5, tall + i * 0.09),
      )
  }
  if (frame === 0 && engine === 'inline') stain(side, -2.4, 0.24, 11, 0.42)
  if (fabric || engine === 'bare') stain(side, -2.3, -0.48, 22, 0.35)
  if (engine === 'inline' && [5, 6, 9].includes(frame)) stain(side, -2.3, -0.55, 18, 0.3)
  if (frame === 2 || frame === 11) stain(sheet.pod, -1.2, 0.2, 13, 0.4)
  if (frame === 2 || frame === 11 || frame === 7) {
    for (const z of [-1.05, -0.45, 0.25]) sheet.riveted(sheet.pod(0, 0.7, z), sheet.pod(0, -1, z))
  }
  if (frame === 3 || frame === 8) for (const z of [-0.9, 0, 0.9, 1.8]) sheet.riveted(sheet.pod(0, 0.45, z), sheet.pod(0, -0.5, z))
}

// Interplane struts and bracing wires.
export function rig(brace, lower, upper, inner = 0.27, outer = 0.8, strut = wood) {
  for (const t of inner < 0.2 ? [outer] : [inner, outer]) {
    const [x, y, z, w] = lower(t), [u, v, q, k] = upper(t)
    for (const dir of [-0.24, 0.2]) brace(strut, [x, y, z + dir * w], [u, v, q + dir * k], 0.064)
    brace(strut, [x, y, z - 0.24 * w], [u, v, q + 0.2 * k], 0.045)
  }
  for (const [a, b] of [[inner, outer], [outer, inner]])
    for (const dir of [-0.12, 0]) {
      const [x, y, z] = lower(a), [u, v, q] = upper(b)
      brace('#a9b7c2', [x, y, z + dir], [u, v, q + dir], 0.015)
    }
}
