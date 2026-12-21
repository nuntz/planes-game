import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { livery } from './deliveries.js'
import { canopy } from './canopy.js'
import { lamp, landingLamp, turbine } from './finish.js'
import { TAU, clamp, mix } from './world.js'

// Speeds in m/s, acceleration in m/s², roll time in seconds. Climb is
// sustained vertical speed at cruise power, before banking or loading cargo.
const frames = [
  // type            cruise  max  stall  climb  accel  roll  handling
  ['Racer',              62, 112,    28,    25,    38, 0.93, 1],
  ['Biplane',            52,  83,    19,    21,    24, 0.79, 1.16],
  ['Twin Prop',          62, 102,    27,    23,    28, 1.18, 0.92],
  ['Delta',              76, 124,    37,    34,    39, 0.98, 0.89],
  ['Glider',             61,  92,    21,     0,    22, 1.36, 0.90],
  ['Aerobatic',          66, 106,    23,    31,    37, 0.65, 1.24],
  ['Floatplane',         54,  86,    22,    19,    23, 1.24, 0.89],
  ['Airliner',           70, 114,    39,    24,    21, 1.82, 0.78],
  ['Sport Jet',          74, 122,    32,    35,    42, 0.84, 1],
  ['Bush Plane',         55,  88,    17,    22,    29, 1.04, 0.99],
  ['Flying Wing',        69, 116,    30,    28,    32, 0.89, 1.08],
  ['Twin Boom',          64, 108,    26,    26,    33, 1.01, 1.03],
  ['Triwing',            53,  81,    18,    20,    25, 0.72, 1.21],
].map(([type, speed, topSpeed, stall, climb, acceleration, rollTime, handling]) => ({
  type, speed, topSpeed, stall, climb, acceleration, rollTime, handling,
}))
const names =
  'Firefly Sunbeam Bluebird Marlin Comet Bumblebee Nimbus Gull Cyclone Orion Peregrine Comet-II Starling Skipper Volt Arrow Merlin Tiger Swift Echo Ripple Kiwi Magpie Phoenix Tempest Zephyr Mako Wren Corsair Kestrel Sirocco Finch Stardust Moth Raven Nova Nomad Cloudhopper Dash Odyssey Rocket Skua Albatross Hawk Nautilus Skylark Dart Kite Blitz Alba Atlas Osprey Condor Typhoon Arrowhead Halo Zenith Goldfinch Mango Lagoon Albatross-II Rusty Nimbus-II Frostbite Yeti Aurora'.split(
    ' ',
  )
const paints = [
  '#ef3029',
  '#ffb70e',
  '#128aff',
  '#00c3a5',
  '#e33974',
  '#f88219',
  '#7346e1',
  '#f4faff',
  '#24518d',
  '#82ce28',
  '#18cdef',
  '#2b2f46',
  '#ce192b',
]
export const fleet = names.map((name, i) => {
  let frame = i % 13,
    paint =
      i >= 57
        ? ['#ff971c', '#ff5f2d', '#07d6bc', '#02b3fa', '#ba4528', '#6982ae', '#c2faff', '#f6fafd', '#bd57ed'][
            i - 57
          ]
        : paints[(i + 3 * Math.floor(i / 13)) % 13]
  return {
    name,
    frame,
    propulsion: [3, 7, 8, 10].includes(frame) ? 'jet' : frame === 4 ? 'glider' : 'prop',
    paint,
    ...frames[frame],
    id: i,
    number: String(i + 7).padStart(2, '0'),
    speed: frames[frame].speed + Math.floor(i / 13),
    boost: 5 + ((i * 7) % 5),
  }
})
export const flybyGoal = 5
export const flybyPrize = fleet.length
fleet.push({
  ...fleet[8],
  id: flybyPrize,
  name: 'Sundog',
  number: '73',
  paint: '#262452',
  speed: 81,
  handling: 1.18,
  topSpeed: 125,
  rollTime: 0.76,
  boost: 9,
})

export function fleetSize(save) {
  return 3 + Object.keys(save.records).length + save.visited.length + Number(save.nearMisses >= flybyGoal)
}
const white = '#fffbee',
  ink = '#172438',
  metal = '#829aad'
const mat = new T.MeshPhongMaterial({
  vertexColors: true,
  side: T.DoubleSide,
  shininess: 48,
  specular: 0x3c4149,
})
const paintCache = new Map()
export function paintGeometry(g, color) {
  const attr = g.attributes.position,
    c = new T.Color(color),
    rgb = []
  for (let i = 0; i < attr.count; i++) rgb.push(c.r, c.g, c.b)
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  return g
}
function decal(text) {
  if (paintCache.has(text)) return paintCache.get(text)
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 192
  const c = canvas.getContext('2d')
  c.textAlign = 'center'
  c.fillStyle = white
  c.font = 'italic 900 168px Arial,sans-serif'
  c.fillText(text, 128, 154)
  const map = new T.CanvasTexture(canvas)
  map.anisotropy = 8
  map.colorSpace = T.SRGBColorSpace
  const m = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  paintCache.set(text, m)
  return m
}
const cache = new Map()
// The same three blades are visible at rest, on the apron and in flight.
const blades = mergeGeometries(
  [0, 1, 2].flatMap((j) => {
    const a = (TAU * j) / 3
    return [
      paintGeometry(new T.BoxGeometry(0.18, 1.48, 0.054).translate(0, 0.74, 0).rotateZ(a), ink),
      paintGeometry(new T.BoxGeometry(0.18, 0.15, 0.054).translate(0, 1.555, 0).rotateZ(a), 0xffdc65),
    ]
  }),
)
const disk = new T.CircleGeometry(1.63, 36)
export function stationaryPropellers(plane) {
  for (const [x, z] of plane.userData.propellers) {
    const rotor = new T.Mesh(blades, mat)
    rotor.position.set(x, 0, z)
    rotor.rotation.z = 0.42
    plane.add(rotor)
  }
}

export function attachPropellers(plane) {
  const props = plane.userData.propellers
  if (!props.length) return
  const paint = new T.MeshPhongMaterial({ vertexColors: true, transparent: true, depthWrite: false })
  const blur = new T.MeshBasicMaterial({
    color: ink,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
  })
  const rotors = props.map(([x, z]) => {
    const rotor = new T.Mesh(blades, paint)
    rotor.position.set(x, 0, z)
    rotor.rotation.z = 0.42
    rotor.add(new T.Mesh(disk, blur))
    plane.add(rotor)
    return rotor
  })
  let spin,
    phase = 0.42
  function update(dt, target, near = true, replayTime) {
    spin = spin === undefined || replayTime !== undefined ? target : mix(spin, target, 1 - Math.exp(-dt * 4))
    if (spin < 0.001) spin = 0
    const speed = T.MathUtils.smoothstep(spin, 0, 0.8)
    paint.opacity = 1 - 0.75 * speed
    blur.opacity = 0.095 * speed
    for (const rotor of rotors) {
      rotor.visible = near
      rotor.children[0].visible = speed > 0
    }
    phase = (replayTime === undefined ? phase + dt * 63 * spin : 0.42 + replayTime * 63 * spin) % TAU
    update.sample(0)
  }
  // A shutter sample never advances the live rotor phase.
  update.sample = (seconds) => {
    for (const rotor of rotors) rotor.rotation.z = phase + seconds * 63 * spin
  }
  return update
}

// Local +Z runs aft. Negative rotation around +X raises a trailing edge.
// Drive the controls from the resolved stick, independent of gusts and
// camera motion. A tapped roll stays engaged for the whole manoeuvre.
export function attachSurfaces(plane) {
  const panels = plane.children
    .filter((c) => c.userData.hinge)
    .map((mesh) => ({
      mesh,
      axis: new T.Vector3(...mesh.userData.hinge),
      side: Math.sign(mesh.position.x),
      angle: 0,
    }))
  return ({ steer = 0, lift = 0, brake = 0 } = {}, spin = 0, dt = Infinity) => {
    const roll = spin || steer
    const fast = 1 - Math.exp(-22 * dt)
    const slow = 1 - Math.exp(-5 * dt)
    for (const panel of panels) {
      const { mesh, axis, side } = panel
      let target
      switch (mesh.name) {
        case 'aileron':
          target = -side * roll * (spin ? 0.58 : 0.46)
          break
        case 'elevon':
          target = clamp(-0.44 * lift - side * roll * 0.46, -0.62, 0.62)
          break
        case 'elevator':
          target = -lift * 0.54
          break
        case 'rudder':
          target = steer * 0.42
          break
        case 'flap':
          target = brake * 0.63
          break
      }
      panel.angle = mix(panel.angle, target, mesh.name === 'flap' ? slow : fast)
      mesh.quaternion.setFromAxisAngle(axis, panel.angle)
    }
  }
}

// Taildraggers pivot about the axle ahead of the centre of gravity.
export const tailDown = 0.17
export const axleHeight = (pitch) => 1.48 * Math.cos(pitch) - 0.6 * Math.sin(pitch) + 0.39

// Share the actual finish, including prize and regional trim, with the cockpit.
export function aircraftColors(id, finish) {
  const scheme = livery(finish)
  const paint = scheme.paint ?? fleet[id].paint
  const trim = id === flybyPrize ? '#58ffb1' : id >= 57 ? '#ffda44' : paint === '#f4faff' ? '#256bc2' : white
  return { paint, trim: scheme.trim ?? trim, livery: scheme.id }
}

export function airplane(id = 0, simple = false, finish = 'factory') {
  const { paint: p, trim, livery } = aircraftColors(id, finish)
  const key = id + '-' + simple + '-' + livery
  if (cache.has(key)) return cache.get(key).clone()
  const root = new T.Group(),
    parts = []
  root.userData.id = id
  root.userData.propellers = []
  const { frame: f, number, propulsion } = fleet[id]
  root.userData.livery = livery
  root.userData.propulsion = propulsion
  const paint = new T.Color(p)
  const seam = paint.clone().lerp(new T.Color(ink), 0.72)
  const edge = paint.clone().lerp(new T.Color(white), 0.25)
  const jet = propulsion === 'jet',
    twin = [2, 7, 11].includes(f)
  const long = f === 7 ? 1.36 : f === 4 ? 1.19 : 1
  // Build a chain of overlapping collision spheres along each modeled surface.
  const hull = []
  const ball = (x, y, z, radius) => hull.push([x, y, z, radius])
  function add(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (g.index) g = g.toNonIndexed()
    g.deleteAttribute('uv')
    g.rotateX(rx)
    g.rotateY(ry)
    g.rotateZ(rz)
    g.translate(x, y, z)
    parts.push(paintGeometry(g, color))
  }
  function box(c, x, y, z, w, h, d, rz = 0) {
    add(new T.BoxGeometry(w, h, d), c, x, y, z, 0, 0, rz)
  }
  function oval(c, x, y, z, w, h, d) {
    add(new T.SphereGeometry(1, simple ? 7 : 18, simple ? 4 : 12).scale(w, h, d), c, x, y, z)
  }
  function tube(c, x, y, z, r, d, r2 = r) {
    add(new T.CylinderGeometry(r, r2, d, simple ? 8 : 18), c, x, y, z, Math.PI / 2)
  }
  const rad = f === 7 ? 0.83 : f === 4 ? 0.48 : 0.67
  const shell = [
    [-3.85, 0.06],
    [-3.5, 0.6],
    [-3.05, 0.88],
    [-2.8, 0.94],
    [-2.68, 0.95],
    [-2.28, 1],
    [-1.4, 1.05],
    [-0.15, 1.04],
    [0.63, 0.96],
    [1.6, 0.76],
    [2.6, 0.5],
    [3.5, 0.31],
    [4.12, 0.14],
    [4.25, 0.02],
  ]
  if (jet && !twin) {
    shell[0] = [-4.68, 0.015]
    shell[1] = [-3.66, 0.51]
    shell.splice(11)
  }
  if (f === 10)
    for (const point of shell) {
      point[0] *= 0.76
      point[1] *= 1.15
    }
  for (let i = 1; i < shell.length; i++) {
    const [z, r] = shell[i - 1],
      [end, next] = shell[i]
    const count = Math.ceil(((end - z) * long) / 0.58)
    for (let j = 0; j < count; j++) {
      const t = (j + 0.5) / count
      ball(0, 0, mix(z, end, t) * long, Math.max(0.31, mix(r, next, t) * rad * 1.1))
    }
  }
  if (f !== 7) ball(0, 0.67, -0.73 * long, 0.55)
  const N = simple ? 8 : 20
  const pt = ([z, r], i) => [
    Math.cos((TAU * i) / N) * rad * r,
    Math.sin((TAU * i) / N) * rad * r * 1.1,
    z * long,
  ]
  // Share the profile tangent across painted bands. The shell winds inward,
  // so use inward normals here and let DoubleSide orient them to the viewer.
  function shellNormal(j, i) {
    const [z0, r0] = shell[Math.max(0, j - 1)]
    const [z1, r1] = shell[Math.min(shell.length - 1, j + 1)]
    const theta = (TAU * i) / N
    return new T.Vector3(-Math.cos(theta), -Math.sin(theta) / 1.1, (rad * (r1 - r0)) / (long * (z1 - z0)))
      .normalize()
      .toArray()
  }
  function faces(coords, c, normals) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(coords.flat(), 3))
    if (normals) g.setAttribute('normal', new T.Float32BufferAttribute(normals.flat(), 3))
    else g.computeVertexNormals()
    add(g, c)
  }
  for (let j = 1; j < shell.length; j++)
    for (let i = 0; i < N; i++) {
      const a = shell[j - 1],
        b = shell[j],
        k = i + 1
      const light = Math.abs(Math.sin((TAU * (i + 0.5)) / N) + 0.12) < 0.19
      faces(
        [pt(a, i), pt(b, i), pt(b, k), pt(a, i), pt(b, k), pt(a, k)],
        light || j === 4 || (j === 10 && id % 3 === 2) ? trim : p,
        [
          shellNormal(j - 1, i),
          shellNormal(j, i),
          shellNormal(j, k),
          shellNormal(j - 1, i),
          shellNormal(j, k),
          shellNormal(j - 1, k),
        ],
      )
    }
  canopy(root, add, { frame: f, simple, long, rad, shell, paint: p, ink, metal })
  if (!simple && f !== 7) {
    // Dorsal trim and cooling slots aft of the canopy.
    for (let k = 0; k < 4; k++) {
      const t = 0.18 + k * 0.129
      const radius = rad * mix(0.96, 0.76, t)
      for (const side of [-1, 1]) {
        box(
          seam,
          side * radius * 0.64,
          radius * 0.852,
          (0.63 + 0.97 * t) * long,
          radius * 0.42,
          0.046,
          0.058,
          -side * 0.72,
        )
      }
    }
  }
  if (f === 7)
    for (let i = -5; i <= 5; i++)
      for (let s of [-1, 1]) box(ink, s * 0.805, 0.18, i * 0.34, 0.045, 0.19, 0.17)
  const span = [5.85, 5, 6.25, 5.3, 7.65, 5.1, 5.8, 7, 5.37, 5.7, 6.36, 6, 4.9][f]
  if (f === 1 || f === 9) {
    const y = (0.17 + 3.6 * Math.sin(tailDown) - axleHeight(tailDown)) / Math.cos(tailDown)
    box(ink, 0, y / 2, 3.6, 0.11, -y, 0.12)
    add(new T.CylinderGeometry(0.17, 0.17, 0.15, 14), ink, 0, y, 3.6, 0, 0, Math.PI / 2)
  }
  const wingY = f === 9 ? 0.85 : -0.12
  const delta = f === 3 || f === 10
  // Keep each hinged panel rigid, including its paint and end caps. Store
  // just the axis on the template so clones can have independent poses.
  function hinge(start, name, a, b, side = 1) {
    const origin = new T.Vector3(...a)
    const axis = new T.Vector3(...b).sub(origin).normalize().multiplyScalar(side)
    const geometry = mergeGeometries(parts.splice(start)).translate(-a[0], -a[1], -a[2])
    const panel = new T.Mesh(geometry, mat)
    panel.name = name
    panel.position.copy(origin)
    panel.userData.hinge = axis.toArray()
    root.add(panel)
  }
  function wing(s, y, z, len, chord, tip, sweep, up, tail = false) {
    const steps = Math.ceil(len / 0.7)
    for (let i = 1; i <= steps; i++) {
      const t = i / steps,
        width = mix(chord, tip, t)
      const rows = Math.ceil(width / 1.25)
      for (let j = 0; j < rows; j++) {
        const offset = width * ((j + 0.5) / rows - 0.5)
        ball(s * t * len, y + t * up, z + t * sweep + offset, tail ? 0.4 : 0.55)
      }
    }
    // Keep flaps clear of engines and booms. Stacked wings have linked
    // ailerons but only the main wing carries flaps.
    const split = twin ? 0.64 : 0.56
    const start = tail ? 0.17 : y !== wingY ? split : twin ? 2.86 / len : delta ? 0.29 : 0.19
    const end = 0.94
    // Drop the inboard end of shoulder-height wings into the fuselage
    // below the sill, keeping the glazing clear on both sides.
    const shoulder = !tail && y > 0.8 && y < 1
    const roots = shoulder ? [0.42 / len, 1 / len] : [0]
    const segs = simple
      ? [...roots, 0.78, 1]
      : [...roots, start, ...(start < split && !tail ? [split] : []), 0.69, 0.746, 0.79, 0.89, end, 0.96, 1]
    function section(t) {
      let x = t * len * s,
        cy = shoulder && t === roots[0] ? 0.306 : y + t * up,
        cz = z + sweep * t,
        w = mix(chord, tip, t) * (t > 0.96 ? 0.78 : 1),
        h = (tail ? 0.087 : 0.153) * (1 - 0.59 * t)
      return [
        [x, cy, cz - w * 0.51],
        [x, cy + h, cz - w * 0.36],
        [x, cy + h, cz + w * 0.14],
        [x, cy, cz + w * 0.54],
        [x, cy - h * 0.65, cz + w * 0.09],
        [x, cy - h * 0.67, cz - w * 0.38],
      ]
    }
    if (!tail && y === wingY) {
      // Follow the leading edge, outboard of the propeller discs and nacelles.
      const distance = twin ? (jet ? 3.2 : 4.18) : 2.15
      const [x, cy, cz] = section(distance / len)[0]
      if (simple) {
        root.userData.lens = [distance, cy, cz - 0.24]
        tube(metal, x, cy, cz - 0.04, 0.16, 0.36)
      } else {
        oval(seam, x, cy, cz + 0.14, 0.194, 0.153, 0.35)
        tube(metal, x, cy, cz - 0.16, 0.163, 0.12, 0.151)
        tube(ink, x, cy, cz - 0.224, 0.133, 0.026)
        landingLamp(root, x, cy, cz - 0.238)
      }
    }
    function skin(a, b, color) {
      for (let j = 0; j < a.length; j++) {
        const k = (j + 1) % a.length
        faces([a[j], b[j], b[k], a[j], b[k], a[k]], color(j))
      }
    }
    // Cut all the way through the tapered airfoil. Both halves get a
    // dark hinge face, visible from below when the control deflects.
    function cut(t) {
      const row = section(t)
      const [x, cy, z] = row[3]
      const w = z - row[0][2]
      const pivot = z - w * (tail ? 0.38 : 0.33)
      function at(point) {
        return [x, mix(cy, point[1], (z - pivot) / (z - point[2])), pivot]
      }
      const top = at(row[2]),
        bottom = at(row[4])
      return {
        fixed: [row[0], row[1], row[2], top, bottom, row[4], row[5]],
        panel: [top, row[3], bottom],
        pivot: [x, cy, pivot],
      }
    }
    function stripe(a, b, u, v, shade) {
      const height = shade === metal ? 0.014 : 0.009
      const point = (row, t) => row[0].map((n, k) => mix(n, row[1][k], t) + (k === 1 ? height : 0))
      const p = point(a, u),
        q = point(b, v)
      faces([p, point(a, v), q, p, q, point(b, u)], shade)
    }
    const band = (t) => (t === 0.746 || t === 0.89 ? trim : p)
    if (!simple) {
      if (!tail) stripe(section(shoulder ? 1 / len : 0.14), section(end), 0.64, 0.73, edge)
      const panel = (from, to, name) => {
        const first = parts.length
        let a = cut(from)
        faces(a.panel, seam)
        for (const t of segs) {
          if (t <= from || t > to) continue
          const b = cut(t)
          skin(a.panel, b.panel, (j) => (j === 2 ? seam : band(t)))
          stripe(a.panel, b.panel, 0, 0.11, seam)
          stripe(a.panel, b.panel, 0.11, 0.16, edge)
          a = b
        }
        faces(a.panel.slice().reverse(), seam)
        // Paint the panel ends and hinge straps on the moving skin.
        const gap = 0.025 / len
        for (const t of [from, to - gap]) stripe(cut(t).panel, cut(t + gap).panel, 0.16, 1, seam)
        for (const u of [0.14, 0.86]) {
          const t = mix(from, to, u)
          stripe(cut(t - gap).panel, cut(t + gap).panel, 0.02, 0.28, metal)
        }
        hinge(first, name, cut(from).pivot, a.pivot, s)
      }
      if (tail) panel(start, end, 'elevator')
      else {
        if (start < split) panel(start, split, 'flap')
        panel(split, end, delta ? 'elevon' : 'aileron')
      }
      // Close the exposed sides of the stationary root and tip sections.
      for (const t of [start, end]) faces(cut(t).panel, seam)
    }
    for (let i = 1; i < segs.length; i++) {
      const from = segs[i - 1],
        t = segs[i]
      const moving = !simple && from >= start && t <= end
      const a = moving ? cut(from).fixed : section(from)
      const b = moving ? cut(t).fixed : section(t)
      const color = simple && t === 1 ? trim : band(t)
      skin(a, b, (j) => {
        if (j === a.length - 1 && jet) return metal
        if (moving && j === 3) return seam
        return !simple && j === 0 && color === p ? edge : color
      })
      if (t === 1) faces([b[0], b[1], b[2], b[0], b[2], b[3], b[0], b[3], b[4], b[0], b[4], b[5]], p)
    }
  }
  function fin(x, y, z, size, winglet = false) {
    for (const h of [0.45, 1.22]) ball(x, y + h * size, z, size * 0.48)
    const base = [-1.33, 0],
      peak = [-0.18, 1.62],
      tip = [0.43, 1.67],
      heel = [0.64, 0.23],
      foot = [0.44, 0]
    function plate(points) {
      const shape = new T.Shape(points.map(([a, b]) => new T.Vector2(z + a * size, y + b * size)))
      add(
        new T.ExtrudeGeometry(shape, {
          depth: 0.115,
          bevelThickness: 0.025,
          bevelSize: simple ? 0.025 : 0.012,
          bevelSegments: 1,
        }),
        p,
        x + 0.058,
        0,
        0,
        0,
        -Math.PI / 2,
      )
    }
    function band(a, b, h, width) {
      box(trim, x, y + h * size, z + ((a + b) * size) / 2, 0.172, width * size, (b - a) * size)
    }
    if (!simple) oval(trim, x, y + 1.63 * size, z - 0.043 * size, 0.098, 0.047 * size, 0.125 * size)
    if (simple || winglet) {
      plate([base, peak, tip, heel, foot])
      band(-0.44, 0.47, 1.18, 0.19)
      band(-0.29, 0.43, 1.44, 0.075)
      return
    }
    // Leave clearance for the Sport Jet's elevators between the fins.
    const top = [0.07, 1.64],
      bottom = f === 8 ? [0.19, 0.54] : [0.24, 0.23]
    const corner = f === 8 ? [0.59, 0.54] : heel
    const rootEdge =
      f === 8
        ? [
            [0.34, 0.33],
            [0.34, 0],
          ]
        : [foot]
    plate([base, peak, top, bottom, corner, ...rootEdge])
    const height = (top[1] - bottom[1]) * size
    const offset = (top[0] - bottom[0]) * size
    add(
      new T.BoxGeometry(0.17, Math.hypot(height, offset), 0.032),
      seam,
      x,
      y + top[1] * size - height / 2,
      z + top[0] * size - offset / 2,
      Math.atan2(offset, height),
    )
    // Split both stripes across the rudder so the paint turns with it.
    band(-0.44, 0.1, 1.18, 0.19)
    band(-0.29, 0.075, 1.44, 0.075)
    const first = parts.length
    plate([bottom, top, tip, corner])
    oval(trim, x, y + 1.66 * size, z + 0.26 * size, 0.098, 0.047 * size, 0.18 * size)
    band(0.14, 0.47, 1.18, 0.19)
    band(0.11, 0.43, 1.44, 0.075)
    const point = ([a, b]) => [x, y + b * size, z + a * size]
    hinge(first, 'rudder', point(bottom), point(top))
  }
  for (let s of [-1, 1]) {
    const sweep = f === 10 ? 2.09 : delta ? 2.65 : jet ? 2.45 : f === 4 ? 0.48 : 0.31
    wing(
      s,
      wingY,
      -0.54,
      span,
      f === 10 ? 4.64 : delta ? 5.6 : 2.13,
      f === 4 ? 0.48 : 1.18,
      sweep,
      jet ? 0.65 : 0.32,
    )
    if (f === 1 || f === 12) {
      for (let i = 1; i <= (f === 1 ? 1 : 2); i++)
        wing(s, wingY + i * (f === 1 ? 1.55 : 0.94), -0.73, span * 1.03, 1.72, 1.48, 0.14, 0.12)
      for (let x of [1.48, 4.13])
        box(ink, x * s, f === 1 ? 0.7 : 0.87, -0.72, 0.092, f === 1 ? 1.59 : 1.93, 0.13)
    }
    if (!delta) wing(s, f === 7 ? 1.54 : 0.21, 3 * long, 2.13, 1.35, 0.69, 0.54, 0.08, true)
    if ([3, 8, 11].includes(f))
      fin(s * (f === 11 ? 2.24 : 1.28), 0.07, f === 11 ? 3.27 : f === 8 ? 3.12 : 2.1, 0.88)
    if (f === 10 || f === 7) fin(s * (span - 0.1), 0.47, sweep - 0.34, 0.51, f === 7)
    if (f === 8) tube(p, s * 1.28, 0, 1.96, 0.16, 2.64, 0.37)
    if (f === 11) tube(p, s * 2.24, 0, 1.35, 0.16, 4.52, 0.36)
    if (f === 6) {
      for (let i = -2; i <= 2; i++) ball(s * 1.28, -1.66, i - 0.36, 0.5)
      oval(trim, s * 1.28, -1.66, -0.36, 0.35, 0.34, 3.1)
      box(ink, s * 1.22, -0.87, -0.38, 0.115, 1.37, 0.18)
    }
    if (f === 9 || f === 1) {
      box(ink, s * 0.86, -0.81, -0.6, 0.117, 1.59, 0.14, s * 0.31)
      add(new T.CylinderGeometry(0.39, 0.39, 0.24, 14), ink, s * 1.06, -1.48, -0.6, 0, 0, Math.PI / 2)
    }
    if (!simple) {
      oval(
        s < 0 ? '#eb1212' : '#42ffcd',
        s * span,
        wingY + (jet ? 0.65 : 0.32),
        sweep - 0.57,
        0.067,
        0.078,
        0.188,
      )
      const nav = lamp(
        root,
        s * span,
        wingY + (jet ? 0.65 : 0.32) + 0.07,
        sweep - 0.44,
        s < 0 ? 0xff3426 : 0x22ffba,
        0.73,
      )
      nav.name = 'navigation'
      if (f === 0 || f === 5 || f === 9) {
        if (s > 0) {
          const label = new T.Mesh(new T.PlaneGeometry(1.54, 1.17), decal(number))
          label.rotation.order = 'ZXY'
          label.rotation.set(-Math.PI / 2, 0, 0.04)
          label.position.set(s * span * 0.45, wingY + 0.3, -0.59)
          root.add(label)
        } else {
          const center = -span * 0.45
          add(
            new T.CylinderGeometry(0.565, 0.565, 0.018, 36),
            trim,
            center,
            wingY + 0.288,
            -0.57,
            0,
            0,
            -0.04,
          )
          const star = new T.Shape()
          for (let j = 0; j < 10; j++) {
            const a = (j * Math.PI) / 5,
              r = j % 2 ? 0.21 : 0.503
            star[j ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r)
          }
          add(new T.ShapeGeometry(star), p, center, wingY + 0.304, -0.57, -Math.PI / 2, 0, -0.04)
        }
      }
    }
  }
  if (![3, 8, 10, 11].includes(f)) fin(0, 0.13, 3.32 * long, f === 7 ? 1.22 : 1)
  for (let x of twin ? [-2.24, 2.24] : [0]) {
    if (twin) {
      for (let i = -1; i <= 1; i++) ball(x, jet ? -0.49 : 0, i - 0.67, 0.55)
      tube(p, x, jet ? -0.49 : 0, -0.67, 0.52, 2.55, 0.49)
      tube(trim, x, jet ? -0.49 : 0, -1.84, 0.51, 0.23)
    }
    if (jet) {
      let z = twin ? 0.62 : f === 10 ? 1.99 : 2.63
      tube(ink, x, twin ? -0.49 : 0, z, 0.45, 0.42, 0.58)
      tube(metal, x, twin ? -0.49 : 0, z + 0.23, 0.41, 0.09)
      tube(ink, x, twin ? -0.49 : 0, z + 0.28, 0.34, 0.05)
      if (!simple) turbine(root, x, twin ? -0.49 : 0, z + 0.312)
    } else if (propulsion === 'prop') {
      let z = twin ? -2 : -3.53
      if (!simple && twin) {
        tube(ink, x, 0, 0.605, 0.455, 0.09)
        tube(metal, x, 0, 0.68, 0.27, 0.09)
        tube(ink, x, 0, 0.74, 0.21, 0.09)
        tube(trim, x, 0, 0.43, 0.51, 0.135)
      }
      oval(ink, x, 0, z, 0.39, 0.39, 0.46)
      root.userData.propellers.push([x, z])
    }
  }
  root.add(new T.Mesh(mergeGeometries(parts), mat))
  root.userData.span = span
  root.userData.hull = hull
  root.userData.tip = [
    wingY + (jet ? 0.65 : 0.32),
    (f === 10 ? 2.09 : f === 3 ? 2.65 : jet ? 2.45 : f === 4 ? 0.48 : 0.31) - 0.2,
  ]
  cache.set(key, root)
  return root.clone()
}
