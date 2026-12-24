import * as T from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { livery } from './deliveries.js'
import { airframes, outlines } from './airframes.js'
import { gliderLayout, tailDrop, tailRadius } from './glider.js'
import { canopy, roofline } from './canopy.js'
import { build } from './builds.js'
import { Sheet, dress, rig, through, tire, twistedBlades, wood } from './detail.js'
import { bands, markings, tails } from './markings.js'
import { lamp, landingLamp } from './finish.js'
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
  'Firefly Sunbeam Bluebird Marlin Comet Bumblebee Nimbus Gull Cyclone Orion Peregrine Nightjar Starling Skipper Volt Arrow Merlin Tiger Swift Echo Ripple Kiwi Magpie Phoenix Tempest Zephyr Mako Wren Corsair Kestrel Sirocco Finch Stardust Moth Raven Nova Nomad Cloudhopper Dash Odyssey Rocket Skua Albatross Hawk Nautilus Skylark Dart Kite Blitz Alba Atlas Osprey Condor Typhoon Arrowhead Halo Zenith Goldfinch Mango Lagoon Barracuda Rusty Stratus Frostbite Yeti Aurora'.split(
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
// Exceptions that keep similar colours apart within a type.
const repaints = { Kiwi: '#82ce28', Finch: '#7346e1', Skua: '#00c3a5', Dart: '#ffb70e', Blitz: '#f4faff' }
export const fleet = names.map((name, i) => {
  let frame = i % 13,
    paint =
      repaints[name] ??
      (i >= 57
        ? ['#ff971c', '#ff5f2d', '#07d6bc', '#02b3fa', '#ba4528', '#6982ae', '#c2faff', '#f6fafd', '#bd57ed'][i - 57]
        : paints[(i + 3 * Math.floor(i / 13)) % 13])
  return {
    name,
    frame,
    glider: frame === 4 ? gliderLayout(name) : undefined,
    // Airliners share the fleet's modelling units. Give their cabins and
    // wings regional jet dimensions in the world, including in traffic.
    modelScale: frame === 7 ? 2.5 : 1,
    propulsion: [3, 7, 8, 10].includes(frame) ? 'jet' : frame === 4 ? 'glider' : 'prop',
    paint,
    ...frames[frame],
    id: i,
    number: String(i + 7).padStart(2, '0'),
    speed: frames[frame].speed + Math.floor(i / 13),
    boost: 5 + ((i * 7) % 5),
  }
})
// The wheels of these types never retract.
export const fixedGear = ({ frame }) => frame === 1 || frame === 9 || frame === 12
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

export function unlocked(id, save) {
  if (id === flybyPrize) return save.nearMisses >= flybyGoal
  return id < 3 || (id >= 57 ? save.visited.includes(id - 57) : !!save.records[id - 3])
}

// Bluebird and Comet are the starter twin and the first Tour glider.
export const poweredPlane = id => fleet[id].glider ? 2 : id
export function thermalPlane(id, save) {
  if (fleet[id].glider && unlocked(id, save)) return id
  return fleet.find(p => p.glider && unlocked(p.id, save))?.id ?? 4
}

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
export function paintGeometry(g, color) {
  const attr = g.attributes.position,
    c = new T.Color(color),
    rgb = []
  for (let i = 0; i < attr.count; i++) rgb.push(c.r, c.g, c.b)
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  return g
}
// Each half of the texture covers a square inboard of the first tip
// stripe. Centre the emblems in that space to clear the landing lights.
const emblemSize = 1.5
function wingPaint(coords, uv, number, paint, trim, seams, material) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const c = canvas.getContext('2d')
  c.fillStyle = paint
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.fillStyle = trim
  c.beginPath()
  c.arc(128, 128, 59, 0, TAU)
  c.fill()
  c.fillStyle = paint
  c.beginPath()
  for (let j = 0; j < 10; j++) {
    const a = (j * Math.PI) / 5,
      r = j % 2 ? 22 : 52
    c.lineTo(128 + Math.sin(a) * r, 128 - Math.cos(a) * r)
  }
  c.fill()

  c.fillStyle = '#18203a66'
  for (const [u, v] of seams) c.fillRect(u * 512, 256 - v * 256, 3, 1.5)

  // Fit the visible ink, including the overhang of italic digits, even
  // when the platform substitutes a different bold face.
  c.fillStyle = trim
  c.font = 'italic 900 128px Arial,sans-serif'
  const m = c.measureText(number)
  const width = m.actualBoundingBoxLeft + m.actualBoundingBoxRight
  const height = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent
  const scale = Math.min(192 / width, 104 / height)
  c.translate(384, 128)
  c.scale(scale, scale)
  c.fillText(number, m.actualBoundingBoxLeft - width / 2, m.actualBoundingBoxAscent - height / 2)

  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  material = material.clone()
  material.vertexColors = false
  material.map = new T.CanvasTexture(canvas)
  material.map.anisotropy = 8
  material.map.colorSpace = T.SRGBColorSpace
  const mesh = new T.Mesh(toCreasedNormals(g, 0.55), material)
  mesh.name = 'wingPaint'
  return mesh
}
const cache = new Map()

// Each detailed aircraft carries several megabytes of paint. Keep the most
// recent few, so that browsing the hangar does not fill up the memory. One that
// is still on show uploads its paint again when it is next drawn.
const recent = new Map()
function keep(key, plane) {
  recent.delete(key)
  recent.set(key, plane)
  if (recent.size <= 4) return
  const [oldest, unused] = recent.entries().next().value
  recent.delete(oldest)
  cache.delete(oldest)
  disposeAirplane(unused)
}
export function disposeAirplane(plane) {
  // Lamp lenses, sprite quads and exhaust plumes are shared across the fleet.
  for (const part of plane.children) {
    if (!part.isMesh || part.name === 'landing') continue
    part.geometry.dispose()
    if (part.name === 'skin' || part.name === 'wingPaint') part.material.map?.dispose()
  }
}
function finished(parts) {
  return toCreasedNormals(mergeGeometries(parts), 0.55)
}
// The same blades are visible at rest, on the apron and in flight.
const twisted = twistedBlades(paintGeometry, ink)
const wooden = twistedBlades(paintGeometry, wood, 2, 0xd9a441)
const disk = new T.CircleGeometry(1.63, 36)
function propeller(plane, material, x, y, z) {
  const rotor = new T.Mesh(plane.userData.wooden ? wooden : twisted, material)
  rotor.position.set(x, y, z)
  // Shorter blades clear the cabin between the two nacelles.
  if (x) rotor.scale.setScalar(0.88)
  rotor.rotation.z = 0.42
  plane.add(rotor)
  return rotor
}
export function stationaryPropellers(plane) {
  for (const at of plane.userData.propellers) propeller(plane, mat, ...at)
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
  const rotors = props.map((at) => {
    const rotor = propeller(plane, paint, ...at)
    rotor.add(new T.Mesh(disk, blur))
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
  const scheme = finish === 'silver'
    ? { id: 'silver', paint: '#cdd9e5', trim: '#59748c' }
    : livery(finish)
  const paint = scheme.paint ?? fleet[id].paint
  const trim = id === flybyPrize ? '#58ffb1' : id >= 57 ? '#ffda44' : paint === '#f4faff' ? '#256bc2' : white
  return { paint, trim: scheme.trim ?? trim, livery: scheme.id }
}

export function airplane(id = 0, simple = false, finish = 'factory') {
  const colors = aircraftColors(id, finish)
  const key = id + '-' + simple + '-' + colors.livery
  if (!cache.has(key)) cache.set(key, buildAirplane(id, simple, colors))
  const plane = cache.get(key)
  if (!simple) keep(key, plane)
  return plane.clone()
}

export function buildAirplane(id, simple, { paint: p, trim, livery }) {
  const root = new T.Group(),
    parts = []
  root.userData.id = id
  root.userData.propellers = []
  const { frame: f, name, number, propulsion, glider } = fleet[id]
  root.scale.setScalar(fleet[id].modelScale)
  root.userData.livery = livery
  root.userData.propulsion = propulsion
  const paint = new T.Color(p)
  const seam = paint.clone().lerp(new T.Color(ink), 0.72)
  const jet = propulsion === 'jet'
  const [span, chord, tip, sweep, rise, outline, tailStyle, length] = airframes[name]
  const long = f === 7 || f === 4 ? length : 1
  // Traffic uses a simplified mesh with the same collision hull, span and lights.
  const spec = build(name, f), { engine, cockpit, pod, twin } = spec
  const stacked = f === 1 || f === 12
  let sheet, aged
  if (!simple) {
    const { rows } = spec
    sheet = new Sheet(span * (f === 12 ? 1.08 : 1.04), [rows[0][0], rows.at(-1)[0]], [3, 10].includes(f) ? -4.1 : Math.min(-2.6, -0.6 - chord * 0.51), p, stacked)
    aged = mat.clone()
    aged.shininess = 70
    aged.map = sheet.map
  }
  let unwrap = sheet?.blank
  function within(projection, draw) {
    const last = unwrap
    unwrap = projection
    const result = draw()
    unwrap = last
    return result
  }
  // Radial engines have a blunt nose. Turbofans can hang under the wing or
  // sit beside the tail.
  const radial = !twin && ['bare', 'rotary', 'cowl'].includes(engine)
  const under = twin && !spec.rear
  root.userData.wooden = spec.wooden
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
    if (!simple) {
      // Painted skin takes both its colour and its markings from the sheet.
      const painted = color === p && unwrap !== sheet.blank
      const project = painted ? unwrap : sheet.blank
      if (painted) color = 'white'
      const { array } = g.attributes.position, uv = []
      for (let i = 0; i < array.length; i += 3) uv.push(...project(array[i], array[i + 1], array[i + 2]))
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    }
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
  const rad = [0.63, 0.67, 0.73, 0.61, 0.46, 0.65, 0.71, 0.83, 0.62, 0.72, 0.75, 0.73, 0.65][f]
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
    shell.splice(11)
    shell[0] = [-4.68 * length, 0.012]
    shell[1] = [mix(shell[0][0], -3.05, 0.62), 0.51]
    if (f === 10) {
      shell[0][0] -= 0.22
      for (const point of shell.slice(2)) point[0] *= 0.76
    }
  } else if (f === 7) {
    // Constant cabin section, with a long taper behind the pressure bulkhead.
    for (const point of shell.slice(5, 10)) point[1] = 1
    shell[10][1] = 0.74
    shell[0] = [-3.92, 0.01]
    shell[1] = [-3.5, 0.64]
    shell.splice(1, 0, [-3.84, 0.32])
  } else if (f === 4) {
    shell.splice(9, 4, [1.6, 0.55], [2.18, 0.32], [3.48, 0.22], [4, 0.14])
  } else {
    if (!twin && rad > 0.68) shell[1][1] = 0.48
    if (radial) shell.splice(0, 5, [-3.39, 1], [-3.33, 1.1], [-3.2, 1.13], [-2.73, 1.13], [-2.62, 1.05])
    if (f === 11) shell.splice(9, 5, [1.28, 0.72], [1.81, 0.32], [1.92, 0.02])
    if (f === 2) {
      shell[0] = [-3.74 * length, 0.01]
      shell[1] = [mix(shell[0][0], -3.05, 0.43), 0.66]
    }
    if (f !== 11) for (const point of shell.slice(9)) point[0] *= length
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
  const N = 8
  const pt = ([z, r], i) => [
    Math.cos((TAU * i) / N) * rad * r,
    Math.sin((TAU * i) / N) * rad * r * 1.1 * (f === 10 ? 0.68 : 1),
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
  function skin(a, b, color) {
    for (let j = 0; j < a.length; j++) {
      const k = (j + 1) % a.length
      const shade = color(j)
      if (shade != null) faces([a[j], b[j], b[k], a[j], b[k], a[k]], shade)
    }
  }
  // A band of trim around the nose.
  const nosing = !radial && spec.ring ? 4 : -1
  if (!simple) dress({ add, box, oval, tube, brace, skin, faces, within }, spec, { root, frame: f, jet, paint: p, trim, ink, metal, sheet })
  for (let j = 1; simple && j < shell.length; j++)
    for (let i = 0; i < N; i++) {
      const a = shell[j - 1],
        b = shell[j],
        k = i + 1
      faces(
        [pt(a, i), pt(b, i), pt(b, k), pt(a, i), pt(b, k), pt(a, k)],
        j === nosing ? trim : p,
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
  // The cabin of a floatplane or bush plane carries the wing on its roof.
  const cabin = cockpit === 'cabin' || cockpit === 'glass'
  const utility = cabin && (f === 6 || f === 9)
  const surface = (cabin || !simple) && through(spec.rows)
  canopy(root, add, { style: cockpit, scale: spec.scale, surface, frame: f, simple, long, rad, shell, paint: p, ink, metal, ball })
  if (simple && radial) {
    add(new T.CircleGeometry(rad * 1.01, N).scale(1, 1.1, 1), p, 0, 0, -3.39)
    if (engine === 'cowl') add(new T.CircleGeometry(0.5, 8), ink, 0, 0, -3.4)
    else if (engine === 'rotary') add(new T.CircleGeometry(0.5, 8, 3.6, 2.2), ink, 0, 0, -3.4)
    else for (let i = 0; i < 7; i++) brace(ink, [0, 0, -3.3], [0.9 * Math.sin((i * TAU) / 7), 0.9 * Math.cos((i * TAU) / 7), -3.3], 0.13)
    tube(metal, 0, 0, -3.39, 0.37, 0.12)
  }
  if (f === 7) {
    const seats = Math.floor(4 * long)
    for (let i = -seats; i <= seats; i++)
      for (let s of [-1, 1]) oval(ink, s * (simple ? 0.804 : 0.808), 0.21, i * 0.34, simple ? 0.033 : 0.022, 0.15, 0.105)
  }
  const fixed = fixedGear({ frame: f })
  if (glider) {
    const { tailZ, skid: [x, y, z] } = glider
    // Blend the fixed tailwheel into the keel with a pair of swept cheeks.
    oval(p, 0, -0.06, tailZ - 0.14, 0.099, 0.084, 0.43)
    for (const s of [-1, 1]) {
      add(new T.SphereGeometry(1, 12, 8).scale(0.035, 0.064, 0.19), p, s * 0.057, -0.111, tailZ - 0.089, 0.45)
      // Replaceable dark shoes under the painted wingtip fairings.
      oval(p, s * x, y + 0.096, z, 0.054, 0.077, 0.201)
      oval(ink, s * x, y + 0.03, z, 0.047, 0.03, 0.144)
    }
    const profile = [[0.052, -0.045], [0.095, -0.045], [tailRadius, -0.022], [tailRadius, 0.022], [0.095, 0.045], [0.052, 0.045]]
    add(new T.LatheGeometry(profile.map(([r, w]) => new T.Vector2(r, w)), 20), ink, 0, -tailDrop, tailZ, 0, 0, Math.PI / 2)
    add(new T.CylinderGeometry(0.054, 0.054, 0.101, 16), metal, 0, -tailDrop, tailZ, 0, 0, Math.PI / 2)
    add(new T.CylinderGeometry(0.024, 0.024, 0.18, 12), trim, 0, -tailDrop, tailZ, 0, 0, Math.PI / 2)
  }
  if (fixed) {
    const y = (0.17 + 3.6 * Math.sin(tailDown) - axleHeight(tailDown)) / Math.cos(tailDown)
    if (simple) box(ink, 0, y / 2, 3.6, 0.11, -y, 0.12)
    else if (f === 12) brace(wood, [0, -0.1, 3.05], [0, y - 0.11, 3.68], 0.05)
    else brace(metal, [0, 0, 3.2], [0, y + 0.1, 3.6], 0.045)
    if (simple || f !== 12) add(new T.CylinderGeometry(0.17, 0.17, 0.15, 14), ink, 0, y, 3.6, 0, 0, Math.PI / 2)
  }
  const wingY = utility ? roofline + 0.05 : f === 5 ? 0 : -0.12
  const delta = f === 3 || f === 10
  // Keep each hinged panel rigid, including its paint and end caps. Store
  // just the axis on the template so clones can have independent poses.
  function hinge(start, name, a, b, side = 1) {
    const origin = new T.Vector3(...a)
    const axis = new T.Vector3(...b).sub(origin).normalize().multiplyScalar(side)
    const pieces = parts.splice(start)
    const geometry = finished(pieces).translate(-a[0], -a[1], -a[2])
    const panel = new T.Mesh(geometry, aged)
    panel.name = name
    panel.position.copy(origin)
    panel.userData.hinge = axis.toArray()
    root.add(panel)
  }
  const paintedTop = [],
    paintUV = [],
    seams = []
  const wing = (...args) => {
    const [, y, , , , , , , tail] = args
    const lower = stacked && y < 1.4
    return within(tail ? sheet?.aft : lower ? sheet?.under : sheet?.plan, () => lifting(...args))
  }
  function lifting(s, y, z, len, chord, tip, sweep, up, tail = false) {
    const main = !tail && y === wingY
    const shape = tail ? (tailStyle === 'round' || (!jet && tailStyle !== 'square') ? 'round' : 'clip') : outline
    const [bend, arch, bulge, rake, curl, cap] = outlines[shape]
    const split = twin ? Math.max(0.64, under && main ? (pod.x + 0.74) / len : 0) : 0.56
    // Gull wings bend in a smooth arc between the flap and the aileron, or
    // right at the engine where an inverted one carries a nacelle.
    const elbow = shape === 'inverted' && under ? pod.x / len : split
    const soft = tail || !['gull', 'inverted'].includes(shape) ? 0 : f === 4 ? 0.17 : 0.1
    const gap = elbow === split ? soft : 0
    // Split the sport jet stabilizer around the nozzle and clear the
    // rudders on the twin boom. Start both elevators outside their mounts.
    const inset = tail && f === 8 ? 1.21 / len : 0
    // Keep the first flap clear of engines and the first elevator clear
    // of its fin. Additional stacked wings only carry ailerons.
    let start = split
    if (tail) start = inset ? 0.61 : 0.17
    else if (main) start = under ? (pod.x + 0.62) / len : delta ? 0.29 : 0.19
    const end = tail && f === 11 ? 0.8 : 0.89
    const marked = !simple && main && [0, 5, 9].includes(f)
    const stripeStart = 0.69
    const paintStart = stripeStart - emblemSize / len
    const segs = [inset, split, end, 0.96, 1]
    if (soft) for (let i = 0; i <= (simple ? 4 : 12); i++) segs.push(elbow - soft + (i * soft) / (simple ? 2 : 6))
    // The bold parts of each paint scheme are still visible on the traffic.
    const bold = tail ? [] : bands[spec.wing] ?? []
    if (simple) {
      segs.push(...bold)
      if (main && delta) segs.push(start)
    }
    if (!simple) {
      if (start !== split) segs.push(start)
      if (marked) segs.push(paintStart)
      if (end < 0.89) segs.push(0.89)
      segs.push(stripeStart, 0.746, 0.79, 0.989)
      for (const x of [0, 0.08, 0.18, 0.3, 0.42, 0.57]) segs.push((rad - 0.06 + x) / len)
      for (let t = 0.15; t < 0.9; t += 0.07) segs.push(t)
      segs.push(0.925, 0.975, 0.995)
    }
    if (!simple) segs.splice(0, segs.length, ...new Set(segs.filter((t) => t >= inset && (!delta || t * len > 0.5)).concat(main && delta ? 0.5 / len : [])))
    segs.sort((a, b) => a - b)
    // Interpolate two straight hinge runs. Turn up, round off or sweep
    // the last eleven percent independently, outside the aileron.
    function station(t) {
      const into = 1 / elbow, out = -1 / (1 - elbow), u0 = t - elbow + soft
      const knee = tail ? 0
        : u0 > 0 && u0 < 2 * soft ? 1 - into * soft + into * u0 + ((out - into) * u0 * u0) / (4 * soft)
          : Math.min(t * into, (t - 1) * out)
      const curve = shape === 'ellipse' ? 4 * t * (1 - t) : knee
      const u = Math.max(0, (t - end) / (1 - end))
      const rounding = 1 - Math.sqrt(Math.max(0, 1 - u * u))
      const x = t * len * s
      const cy = y + t * up + arch * knee + curl * u * u
      // Offset the curved chord to keep the hinge 67% aft, in a straight line.
      const cz = z + sweep * t + bend * knee + rake * u * u - 0.1935 * bulge * (curve - knee)
      const w = (mix(chord, tip, t) + bulge * curve) * mix(1, cap, rounding)
      return [x, cy, cz, w]
    }
    const steps = Math.ceil((1 - inset) * len / 0.7)
    for (let i = 1; i <= steps; i++) {
      const [x, cy, cz, width] = station(mix(inset, 1, i / steps))
      const rows = Math.ceil(width / 1.25)
      for (let j = 0; j < rows; j++) {
        ball(x, cy, cz + width * ((j + 0.5) / rows - 0.5), tail ? 0.4 : 0.55)
      }
    }
    function section(t) {
      const [x, cy, cz, w] = station(t)
      const fillet = main && delta ? (f === 10 ? 0.52 : 0.26) * Math.max(0, 1 - t / start) : 0
      const h = Math.min((tail ? 0.087 : f === 4 ? 0.12 : 0.153) * (1 - 0.59 * t) + fillet, 0.15 * w)
      if (!simple) {
        // A cambered airfoil, faired into the side of the fuselage.
        const root = main && !delta && !utility ? ({ 4: 0.07, 7: 0.06, 1: 0.05, 12: 0.03 }[f] ?? 0.3) * clamp(1 - (t * len - rad + 0.07) / 0.5) ** 2 : 0
        const rear = tail ? 0.12 : 0.18
        return [
          [-0.51, 0], [-0.503, 0.22], [-0.482, 0.44], [-0.44, 0.67], [-0.37, 0.89], [-0.27, 1.05],
          [-0.15, 1.1], [0, 1], [rear, 0.72], [0.54, 0],
          [rear, -0.46], [0, -0.62], [-0.2, -0.7], [-0.36, -0.63], [-0.45, -0.44], [-0.496, -0.2],
        ].map(([a, b]) => [x, cy + b * (h + (b > 0 ? root : 0)), cz + a * w])
      }
      return [
        [x, cy, cz - w * 0.51],
        [x, cy + h, cz - w * (tail ? 0.36 : 0.34)],
        [x, cy + h, cz + w * (tail ? 0.14 : 0.18)],
        [x, cy, cz + w * 0.54],
        [x, cy - h * 0.65, cz + w * 0.09],
        [x, cy - h * 0.67, cz - w * 0.38],
      ]
    }
    const te = simple ? 3 : 9
    function seal(a) {
      faces(a.slice(2).flatMap((point, i) => [a[0], a[i + 1], point]), p)
    }
    const print = ([x, , z], row) => {
      const inset = (stripeStart * len - Math.abs(x)) / emblemSize
      const middle = mix(row[0][2], row[te - 1][2], 0.43 / 0.69)
      return [s < 0 ? inset / 2 : 1 - inset / 2, 0.5 + (middle - z) / emblemSize]
    }
    if (!simple && s > 0) {
      const { finish } = spec
      const spot = (t, c) => {
        const [x, , z, w] = station(t)
        return unwrap(x, 0, z + c * w)
      }
      if (tail) markings(sheet, tails[spec.wing], 'wing', spot, trim, p)
      else if (main || unwrap === sheet.plan) markings(sheet, spec.wing, 'wing', spot, trim, p, delta ? 0.12 : main ? (rad + 0.5) / len : 0)
      if (unwrap === sheet.plan) markings(sheet, spec.wing, 'flat', (x, z) => sheet.plan(x, 0, z), trim, p, [station(0.68)[0], station(0.68)[2]])
      const along = (c, from, to, draw) => {
        for (let t = from; t < to - 0.01; t += 0.04) draw(spot(t, c), spot(Math.min(to, t + 0.04), c))
      }
      const rivet = (a, b) => sheet.riveted(a, b), line = (a, b, step) => sheet.line(a, b, step)
      if (finish === 'fabric') {
        // Ribs show through the doped fabric, behind a plywood leading edge.
        sheet.tone('#18203a30', () => {
          for (let t = 0.14; t < 0.97; t += 0.24 / len) for (const d of [0, 0.004]) line(spot(t + d, -0.33), spot(t + d, 0.53))
        })
        along(-0.33, 0.1, 0.97, line)
      } else if (finish !== 'composite') {
        for (const c of tail ? [-0.2] : delta ? [-0.36, -0.2, 0] : [-0.3, -0.02]) along(c, 0.1, 0.96, rivet)
        for (const t of tail ? [0.35, 0.6] : delta ? [0.22, 0.4, 0.55, 0.8] : [0.24, 0.33, 0.42, 0.79, 0.89])
          rivet(spot(t, -0.49), spot(t, 0.18))
      }
    }
    if (inset) seal(section(inset))
    if (main) {
      const [tx, ty, tz, w] = station(1)
      root.userData.gearY = station(1.74 / len)[1]
      root.userData.tip = [ty, tz + w * 0.5]
      if (f === 10 || f === 7) {
        const at = spec.fins ?? 0.96
        const [x, y, z, width] = station(at)
        fin(x, y - 0.04, z + (at < 0.5 ? width * 0.3 : 0.17), f === 7 ? 0.43 : at < 0.9 ? 0.82 : 0.63, f === 7)
      }
      if (simple && f === 7) {
        const [x, cy, cz] = under ? station(pod.x / len) : [s * 0.6, pod.y, pod.z - 0.6]
        brace(metal, [s * pod.x, pod.y + 0.09, pod.z - 0.61], [x, cy - 0.06, cz], 0.15)
      }
      if (f === 3) {
        const [x, y, z, width] = station(1.28 / len)
        fin(x, y - 0.05, z + width * 0.38, 0.91)
      }
      if (!simple) {
        oval(s < 0 ? '#eb1212' : '#42ffcd', tx, ty, tz, 0.067, 0.078, Math.min(0.188, w * 0.54))
        const nav = lamp(root, tx, ty + 0.07, tz, s < 0 ? 0xff3426 : 0x22ffba, 0.73)
        nav.name = 'navigation'
      }
      // Follow the leading edge, outboard of the propeller discs and nacelles.
      const distance = under ? (jet ? 3.7 : pod.x + 1.62) : 2.15
      // Gliders have none on the wing. Theirs shines from under the nose.
      const [x, cy, cz] = f === 4 ? [s * 0.13, through(spec.rows)(-3.3)[3] - 0.02, -3.3] : section(distance / len)[0]
      if (simple) root.userData.lens = [Math.abs(x), cy, cz + 0.015]
      else {
        // Flush lamps, set into the leading edge or a fairing along the belly.
        if (f === 4) tube(p, x, cy, cz + 0.38, 0.03, 0.74, 0.126)
        else tube(p, x, cy, cz + 0.06, 0.126, 0.09)
        landingLamp(root, x, cy, cz + 0.015)
      }
    }
    function paintTop(a, b) {
      // Use the actual skin triangles and follow the chord midpoint as
      // the wing sweeps back. Both markings read upright from behind.
      for (let i = 0; i < te - 1; i++)
        for (const [row, k] of [[a, i], [b, i], [b, i + 1], [a, i], [b, i + 1], [a, i + 1]]) {
          paintedTop.push(...row[k])
          paintUV.push(...print(row[k], row))
        }
      for (let i = 0; i < 60; i++)
        for (const c of [0.21, 0.49]) {
          const at = (row) => print([row[0][0], 0, mix(row[0][2], row[te - 1][2], c / 0.69)], row)
          seams.push(at(a).map((n, k) => mix(n, at(b)[k], i / 60)))
        }
    }
    // Cut all the way through the tapered airfoil. Both halves get a
    // dark hinge face, visible from below when the control deflects.
    function cut(t) {
      const row = section(t)
      const [x, cy, z] = row[te]
      const w = z - row[0][2]
      const pivot = z - w * (tail ? 0.38 : 0.33)
      function at(point) {
        return [x, mix(cy, point[1], (z - pivot) / (z - point[2])), pivot]
      }
      const top = at(row[te - 1]),
        bottom = at(row[te + 1])
      return {
        fixed: [...row.slice(0, te), top, bottom, ...row.slice(te + 1)],
        panel: [top, row[te], bottom],
        pivot: [x, cy, pivot],
      }
    }
    function stripe(a, b, u, v, shade) {
      const point = (row, t) => row[0].map((n, k) => mix(n, row[1][k], t))
      const p = point(a, u),
        q = point(b, v)
      faces([p, point(a, v), q, p, q, point(b, u)], shade)
    }
    if (!simple) {
      const panel = (from, to, name) => {
        const first = parts.length
        let a = cut(from)
        faces(a.panel, seam)
        // Subdivide the top skin at the end gaps and hinge straps so
        // the paint cannot lift off when the controls turn edge-on.
        const gap = 0.025 / len
        const straps = [0.14, 0.86].map((u) => mix(from, to, u))
        const cuts = [
          ...segs.filter((t) => t > from && t <= to),
          from + gap, to - gap,
          ...straps.flatMap((t) => [t - gap, t + gap]),
        ].sort((a, b) => a - b)
        let left = from
        for (const t of cuts) {
          const b = cut(t)
          const mid = (left + t) / 2
          const strap = straps.some((u) => Math.abs(mid - u) < gap)
          const color = mid < from + gap || mid > to - gap ? seam : p
          skin(a.panel, b.panel, (j) => [null, p, seam][j])
          const u = strap ? 0.02 : 0.055
          const v = strap ? 0.17 : 0.16
          stripe(a.panel, b.panel, 0, u, seam)
          stripe(a.panel, b.panel, u, v, strap ? metal : color)
          stripe(a.panel, b.panel, v, 1, color)
          a = b
          left = t
        }
        faces(a.panel.slice().reverse(), seam)
        hinge(first, name, cut(from).pivot, a.pivot, s)
      }
      if (tail) panel(start, end, 'elevator')
      else {
        if (start < split) panel(start, split - gap, 'flap')
        panel(split + gap, end, delta ? 'elevon' : 'aileron')
      }
      // Close the exposed sides of the stationary root and tip sections.
      for (const t of gap ? [start, split - gap, split + gap, end] : [start, end]) faces(cut(t).panel, seam)
    }
    for (let i = 1; i < segs.length; i++) {
      const from = segs[i - 1],
        t = segs[i]
      const moving = !simple && from >= start && t <= end && (t <= split - gap + 1e-9 || from >= split + gap - 1e-9)
      const a = moving ? cut(from).fixed : section(from)
      const b = moving ? cut(t).fixed : section(t)
      const middle = (from + t) / 2
      const color = simple && bold.some((v, i) => i % 2 && middle > bold[i - 1] && middle < v) ? trim : p
      const emblem = marked && from >= paintStart && t <= stripeStart
      if (emblem) paintTop(a, b)
      skin(a, b, (j) => {
        if (emblem && j < te - 1) return
        if (moving && j === te) return seam
        return color
      })
      if (t === 1) seal(b)
    }
    return station
  }

  // Sweep the entire profile, including its hinge. Outboard fins also
  // cant away from the fuselage, leaving room for the exhaust.
  const round = tailStyle === 'round', swept = tailStyle === 'swept'
  const square = tailStyle === 'square'
  const rake = { round: -0.06, square: -0.12, sprint: 0, raked: 0.34, shark: 0.21, swept: 0.22 }[tailStyle]
  function fin(x, y, z, size, winglet = false) {
    const cant = Math.sign(x) * (f === 11 ? 0.06 : winglet ? 0.48 : 0.27 + rake * 0.35)
    const point = ([a, b]) => [x + cant * b * size, y + b * size, z + (a + rake * b) * size]
    for (const h of [0.45, 1.22]) ball(...point([0, h]), size * 0.48)
    let front = [[-1.33, 0], [-0.18, 1.64]]
    if (winglet || f === 10) front = [[-0.91, 0], [-0.18, 1.64]]
    else if (round) front = [[-1.17, 0], [-0.92, 0.46], [-0.74, 1.16], [-0.61, 1.41], [-0.39, 1.58], [-0.16, 1.64]]
    else if (square) front = [[-1.18, 0], [-0.63, 0.52], [-0.5, 1.64]]
    else if (swept) front = [[-1.3, 0], [-0.8, 0.5], [-0.5, 1.2], [-0.4, 1.42], [-0.24, 1.58], [-0.04, 1.64]]
    else if (tailStyle === 'shark') front = [[-1.92, 0], [-0.99, 0.45], [-0.55, 0.91], [-0.12, 1.64]]
    const rear = round
      ? [[0.3, 1.61], [0.54, 1.5], [0.72, 1.28], [0.8, 0.87], [0.76, 0.44]]
      : swept ? [[0.26, 1.61], [0.42, 1.52], [0.52, 1.36]]
        : [[square ? 0.65 : 0.43, 1.64]]
    const top = [0.07, 1.64]
    const bottom = f === 8 ? [0.19, 0.54] : [0.24, 0.23]
    const corner = [0.64, bottom[1]]
    const foot = f === 8 ? [0.34, 0] : [0.44, 0]
    if (!simple) return within(winglet || f === 10 ? sheet.blank : sheet.fin, () => tapered(x, point, { front, rear, top, bottom, corner, winglet, size }))
    // Traffic has a plain extruded fin, in the trim colour on the boldest schemes.
    const coat = spec.fin === 'solid' ? trim : p
    const profile = [...front, top, ...rear, corner, foot].map(([a, b]) => new T.Vector2(z + (a + rake * b) * size, y + b * size))
    const plate = new T.ExtrudeGeometry(new T.Shape(profile), { depth: 0.115, bevelThickness: 0.025, bevelSize: 0.012, bevelSegments: 1 })
    plate.translate(0, 0, -0.0575).rotateY(-Math.PI / 2)
    plate.applyMatrix4(new T.Matrix4().makeShear(0, 0, cant, 0, 0, 0).setPosition(x - cant * y, 0, 0))
    add(plate, coat)
  }
  // A thin fin with a rounded leading edge. On the centreline, blend it
  // into the spine.
  function tapered(x, point, { front, rear, top, bottom, corner, winglet, size }) {
    const edge = (list) => (b) => {
      const i = Math.max(1, list.findIndex(([, h]) => h >= b))
      const [a, h] = list[i - 1], [c, k] = list[i]
      return mix(a, c, clamp((b - h) / (k - h)))
    }
    const nose = edge(front), tail = edge([[corner[0], 0], corner, ...rear.slice().reverse(), top].filter(([, b], i, all) => !i || b > all[i - 1][1]))
    const post = (b) => mix(bottom[0], top[0], (b - bottom[1]) / (top[1] - bottom[1]))
    const fillet = x || round || square ? 0 : 2
    function row(b, part) {
      const u = round || swept ? 0 : clamp((b - 1.5) / 0.14)
      const half = 0.066 * Math.min(1, size) * Math.sqrt(1 - clamp((b - 1.54) / 0.1) ** 2)
      const start = Math.min(nose(b) - fillet * clamp(1 - b / 0.95) ** 2 + 0.38 * u * u, post(b) - 0.02)
      const end = Math.max(post(b) + 0.02, tail(b) - 0.12 * u * u)
      const le = [[start, 0], [start + 0.014, 0.4], [start + 0.05, 0.75], [start + 0.12, 1]].map(([a, w]) => [Math.min(a, post(b)), w])
      const te = [[Math.max(post(b), end - 0.15), 1], [end, 0.12]]
      const outline = part === 'whole' ? [...le, ...te] : part === 'rudder' ? [[post(b), 1], ...te] : [...le, [post(b), 1]]
      return [...outline, ...outline.slice().reverse()].map(([a, w], i) => {
        const [px, py, pz] = point([a, b])
        return [px + (i < outline.length ? w : -w) * half, py, pz]
      })
    }
    function sheets(from, part) {
      const rows = [from, 0.35, 0.5, 0.7, 0.87, 0.95, 1.085, 1.18, 1.275, 1.34, 1.4025, 1.4775, 1.5, 1.54, 1.58, 1.61, 1.63, 1.64]
        .filter((b, i) => !i || b > from)
      rows.slice(1).forEach((b, i) =>
        skin(row(rows[i], part), row(b, part), () => (unwrap === sheet.blank && (winglet || b > 1.085) ? trim : p)),
      )
    }
    if (winglet) return sheets(0, 'whole')
    sheets(0, 'fin')
    const a = point(bottom), b = point([post(1.6), 1.6])
    brace(seam, a, b, 0.055 * Math.min(1, size))
    const first = parts.length
    sheets(bottom[1], 'rudder')
    hinge(first, 'rudder', a, b)
    if (x > 0 || f === 10) return
    const mark = (a, b) => sheet.fin(...point([a, b]))
    markings(sheet, spec.fin, 'fin', mark, trim, p)
    if (spec.finish === 'composite') return
    sheet.riveted(mark(-0.5, 0.45), mark(-0.12, 1.55))
  }
  function brace(color, from, to, radius = 0.05, broad = 1) {
    const a = new T.Vector3(...from), b = new T.Vector3(...to)
    const axis = b.clone().sub(a)
    const g = new T.CylinderGeometry(radius, radius, axis.length(), broad > 1 ? 14 : 6).scale(1, 1, broad)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize()))
    add(g, color, ...a.lerp(b, 0.5).toArray())
  }
  const tailZ = f === 8 ? 3.12 : 3.32 * length
  const finSize = f === 5 ? 1.16 : f === 6 ? 1.14 : f === 7 ? 1.23 : f === 4 ? 0.88 : round ? 0.93 : square ? 1.06 : 1
  // Engines under the wing go with a low tail.
  const highTail = spec.high || spec.rear || (f === 4 && !round)
  for (const s of [-1, 1]) {
    const main = wing(s, wingY, -0.54, span, chord, tip, sweep, rise)
    if (stacked) {
      let lower = main
      // A staggered middle wing clears the open cockpit. Cabin biplanes
      // carry the upper wing further aft, on the roof.
      const lead = cabin ? -0.29 : f === 1 ? 0.42 : Math.max(0.36, chord * 0.486 - 0.44)
      for (let i = 1; i <= (f === 1 ? 1 : 2); i++) {
        const shift = i === 1 ? lead : lead + (name === 'Osprey' ? -0.25 : 0.36 - (lead - 0.36) * 1.5)
        const upper = wing(
          s, wingY + i * (f === 1 ? 1.66 : 0.96), -0.54 - shift,
          span * (1 + (square ? -0.04 : 0.04) * i), chord * 0.9, tip, sweep, rise * 0.68,
        )
        if (simple)
          for (const t of [0.27, 0.8]) {
            const [x, y, z] = lower(t), [u, v, w] = upper(t)
            for (const dir of [-1, 1]) brace(ink, [x, y, z], [u, v, w + dir * 0.4])
          }
        else if (f === 1) {
          // One or two bays of outer struts, and an N of cabane struts that
          // carries the middle of the wing over the fuselage.
          if (cabin) {
            // One broad strut on each side and a pair of wires.
            const [x, y, z, w] = lower(0.72), [u, v, q, k] = upper(0.72)
            brace(p, [x, y, z - 0.1 * w], [u, v, q - 0.1 * k], 0.05, 3.4)
            for (const [a, b] of [[lower(0.17), upper(0.7)], [upper(0.12), lower(0.7)]]) brace(metal, a.slice(0, 3), b.slice(0, 3), 0.014)
          } else rig(brace, lower, upper, square ? 0.4 : 0.13, square ? 0.82 : 0.76, engine === 'inline' ? metal : wood)
          const at = -0.54 - shift
          const [a, b, c, d] = [[0.44, 0.58, at - 0.54], [0.5, 1.54, at - 0.46], [0.46, 0.62, at + 0.24], [0.5, 1.54, at + 0.38]].map(([x, y, z]) => [s * x, y, z])
          for (const [from, to] of cabin ? [] : [[a, b], [c, d], [c, b]]) brace(wood, from, to, 0.064)
        } else rig(brace, lower, upper)
        // Centre struts hold the top wing clear of the pilot's view.
        if (!simple && i === 2) for (const z of [-0.33, 0.33]) brace(wood, [s * 0.4, 0.62, z - 0.54 - shift], [s * 0.56, 1.8, z - 0.56 - shift], 0.055)
        lower = upper
      }
    }
    if (!delta) {
      const low = f === 7 && !highTail
      const width = low ? 3.15 : f === 5 ? 2.95 : f === 11 ? pod.x + 0.3 : f === 1 ? 2.78 : f === 7 || f === 8 ? 2.54 : f === 4 ? 1.72 : 2.12
      const y = highTail ? finSize * 1.48 : f === 11 ? 0.08 : low ? 0.4 : 0.21
      const z = tailZ + (highTail ? rake * y - 0.21 : f === 8 ? -0.63 : -0.32)
      wing(s, y, z, width, f === 4 ? 0.87 : 1.41,
        round || square ? 0.97 : swept ? 0.74 : 0.55, f === 11 ? 0.11 : 0.47 + rake * 1.5, f === 8 ? -0.26 : low ? 0.32 : 0.09, true)
    }
    if (id === flybyPrize || name === 'Kestrel') {
      // Small fixed foreplanes ahead of the intake shoulders.
      const a = [s * 0.32, 0.16, -3.08], b = [s * 0.32, 0.16, -1.87]
      const c = [s * 1.89, 0.38, -2.01], d = [s * 1.89, 0.38, -1.69]
      const ridge = [s * 0.32, 0.31, -2.56]
      faces([a, c, ridge, ridge, c, d, ridge, d, b, b, d, c, b, c, a], p)
      brace(trim, a, c, 0.034)
      ball(s * 1.49, 0.31, -2.02, 0.42)
    }
    if (f === 8 || f === 11) {
      const x = s * (f === 11 ? pod.x : 1.28)
      fin(x, 0.03, tailZ, 0.91)
      const start = f === 8 ? -1.41 : -0.91
      const end = tailZ + 0.29
      if (simple) tube(p, x, 0, (start + end) / 2, 0.15, end - start, 0.39)
      for (let z = 0.8; z < tailZ; z += 0.7) ball(x, 0, z, 0.31)
      if (simple && f === 8) {
        oval(p, s * 0.89, 0, -0.16, 0.51, 0.26, 1.12)
        tube(metal, x, 0, start, 0.4, 0.12)
        tube(ink, x, 0, start - 0.063, 0.34, 0.02)
      }
    }
    if (utility) {
      // Lift struts, from the foot of the cabin to the wing spars. Glazed
      // cabins have a V of thin ones, the others one broad fairing.
      const [x, y, z, w] = main(0.45), v = cockpit === 'glass'
      for (const c of v ? [-0.26, 0.16] : [-0.1, -0.06, -0.02])
        brace(v ? metal : p, [s * 0.6, -0.42, v ? -0.62 : -0.24 + c * w], [x, y - 0.05, z + c * w], v ? 0.05 : 0.062)
    }
    if (f === 6) {
      const x = s * 1.28
      // Real floats reach out under the propeller.
      const [z, half] = [-0.5, 3.95]
      for (let i = -2; i <= 2; i++) ball(x, -1.66, (i * (half + 0.4)) / 3.5 + z, 0.5)
      if (simple) oval(trim, x, -1.66, z, 0.39, 0.34, half)
      if (simple) oval(p, x, -1.54, z, 0.38, 0.28, half - 0.03)
      for (const z of simple ? [-1.42, 0.85] : []) {
        brace(ink, [s * 0.43, -0.38, z * 0.68], [x, -1.45, z], 0.075)
        brace(metal, [0, -1.48, z], [x, -1.48, z])
      }
    }
    if (simple && fixed) {
      const x = s * 1.06
      for (const z of [-1.24, 0.31]) brace(ink, [s * 0.46, -0.45, z], [x, -1.48, -0.6], 0.074)
      const width = f === 9 ? 0.555 : 0.33, size = tire(f) / 0.39
      for (const [r, d, color] of [[0.39, width, ink], [0.23, width + 0.02, metal], [0.15, width + 0.04, p]])
        add(new T.CylinderGeometry(r * size, r * size, d, 16), color, x, 0.39 * size - 1.87, -0.6, 0, 0, Math.PI / 2)
    }
  }
  if (paintedTop.length) root.add(wingPaint(paintedTop, paintUV, number, p, trim, seams, aged))
  if (![3, 8, 10, 11].includes(f)) fin(0, 0.05, tailZ, finSize)
  for (const x of twin ? [-pod.x, pod.x] : [0]) {
    const { y } = pod
    if (twin) {
      for (let i = -1; i <= 1; i++) ball(x, y, i - 0.67 - spec.fore / 2 + pod.z, jet ? 0.72 : 0.55)
      if (simple) {
        tube(p, x, y, pod.z - 0.67 - spec.fore / 2, 0.49, 2.55 + spec.fore, 0.58)
        tube(trim, x, y, pod.z - 1.84 - spec.fore, 0.58, 0.23, 0.55)
        tube(ink, x, y, pod.z - 1.961 - spec.fore, 0.477, 0.02)
        if (jet) oval(metal, x, y, pod.z - 1.97, 0.135, 0.135, 0.17)
      }
    }
    if (jet && simple) {
      const z = twin ? pod.z + 0.62 : f === 10 ? 1.99 : 2.63
      tube(ink, x, twin ? y : 0, z, 0.45, 0.42, 0.58)
      tube(metal, x, twin ? y : 0, z + 0.23, 0.41, 0.09)
      tube(ink, x, twin ? y : 0, z + 0.28, 0.34, 0.05)
    } else if (propulsion === 'prop') {
      const z = twin ? -2 - spec.fore : -3.53
      if (simple && !radial) oval(ink, x, twin ? y : 0, z, 0.39, 0.39, 0.46)
      root.userData.propellers.push([x, twin ? y : 0, z])
    }
  }
  const shellMesh = simple ? new T.Mesh(mergeGeometries(parts), mat) : new T.Mesh(finished(parts), aged)
  shellMesh.name = 'skin'
  if (simple) shellMesh.userData.photoPlane = id
  root.add(shellMesh)
  root.userData.span = span
  root.userData.hull = hull
  return root
}
