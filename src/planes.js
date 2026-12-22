import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { livery } from './deliveries.js'
import { airframes, outlines } from './airframes.js'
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
function wingPaint(coords, uv, number, paint, trim) {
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
  const material = mat.clone()
  material.vertexColors = false
  material.map = new T.CanvasTexture(canvas)
  material.map.anisotropy = 8
  material.map.colorSpace = T.SRGBColorSpace
  const mesh = new T.Mesh(g, material)
  mesh.name = 'wingPaint'
  return mesh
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
function propeller(plane, material, x, z) {
  const rotor = new T.Mesh(blades, material)
  rotor.position.set(x, 0, z)
  // Shorter blades clear the cabin between the two nacelles.
  if (x) rotor.scale.setScalar(0.88)
  rotor.rotation.z = 0.42
  plane.add(rotor)
  return rotor
}
export function stationaryPropellers(plane) {
  for (const [x, z] of plane.userData.propellers) propeller(plane, mat, x, z)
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
    const rotor = propeller(plane, paint, x, z)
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
  const { frame: f, name, number, propulsion } = fleet[id]
  root.userData.livery = livery
  root.userData.propulsion = propulsion
  const paint = new T.Color(p)
  const seam = paint.clone().lerp(new T.Color(ink), 0.72)
  const edge = paint.clone().lerp(new T.Color(white), 0.25)
  const jet = propulsion === 'jet',
    twin = [2, 7, 11].includes(f)
  const [span, chord, tip, sweep, rise, outline, tailStyle, length] = airframes[name]
  const long = f === 7 || f === 4 ? length : 1
  const stacked = f === 1 || f === 12
  const radial = stacked || (f === 9 && tailStyle === 'round') || name === 'Bumblebee'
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
        light || j === (f === 7 ? 5 : 4) || (j === 10 && id % 3 === 2 && f !== 7) ? trim : p,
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
  canopy(root, add, { frame: f, simple, long, rad, shell, paint: p, ink, metal, ball })
  if (radial) {
    add(new T.CircleGeometry(rad * 1.01, N).scale(1, 1.1, 1), ink, 0, 0, -3.39)
    tube(metal, 0, 0, -3.39, 0.37, 0.12)
    for (let i = 0; !simple && i < 12; i++) {
      const a = i * TAU / 12
      box(metal, -0.47 * Math.sin(a), 0.47 * Math.cos(a), -3.407, 0.063, 0.21, 0.024, a)
    }
  }
  if (!simple && f !== 7) {
    // Dorsal trim and cooling slots aft of the canopy.
    for (let k = 0; k < 4; k++) {
      const t = 0.18 + k * 0.129
      const radius = rad * mix(shell[8][1], shell[9][1], t)
      for (const side of [-1, 1]) {
        box(
          seam,
          side * radius * 0.64,
          radius * 0.852,
          mix(shell[8][0], shell[9][0], t) * long,
          radius * 0.42,
          0.046,
          0.058,
          -side * 0.72,
        )
      }
    }
  }
  if (f === 7) {
    const seats = Math.floor(4 * long)
    for (let i = -seats; i <= seats; i++)
      for (let s of [-1, 1]) oval(ink, s * 0.804, 0.15, i * 0.34, 0.033, 0.115, 0.087)
  }
  if (f === 1 || f === 9) {
    const y = (0.17 + 3.6 * Math.sin(tailDown) - axleHeight(tailDown)) / Math.cos(tailDown)
    box(ink, 0, y / 2, 3.6, 0.11, -y, 0.12)
    add(new T.CylinderGeometry(0.17, 0.17, 0.15, 14), ink, 0, y, 3.6, 0, 0, Math.PI / 2)
  }
  const wingY = f === 9 || f === 6 ? 0.85 : -0.12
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
  const paintedTop = [],
    paintUV = []
  function wing(s, y, z, len, chord, tip, sweep, up, tail = false) {
    const main = !tail && y === wingY
    const shape = tail ? (tailStyle === 'round' ? 'round' : 'clip') : outline
    const [bend, arch, bulge, rake, curl, cap] = outlines[shape]
    const split = twin ? 0.64 : 0.56
    const shoulder = main && wingY > 0
    // Split the sport jet stabilizer around the nozzle and clear the
    // rudders on the twin boom. Start both elevators outside their mounts.
    const inset = tail && f === 8 ? 1.21 / len : 0
    const roots = shoulder ? [0.43 / len, 1 / len] : [inset]
    // Keep the first flap clear of engines and the first elevator clear
    // of its fin. Additional stacked wings only carry ailerons.
    let start = split
    if (tail) start = inset ? 0.61 : 0.17
    else if (main) start = twin ? 2.86 / len : delta ? 0.29 : 0.19
    const end = tail && f === 11 ? 0.8 : 0.89
    const marked = !simple && main && [0, 5, 9].includes(f)
    const stripeStart = 0.69
    const paintStart = stripeStart - emblemSize / len
    const segs = [...roots, split, end, 0.96, 1]
    if (simple && main && delta) segs.push(start)
    if (!simple) {
      if (start !== split) segs.push(start)
      if (marked) segs.push(paintStart)
      if (end < 0.89) segs.push(0.89)
      segs.push(stripeStart, 0.746, 0.79, 0.989)
    }
    segs.sort((a, b) => a - b)
    // Interpolate two straight hinge runs. Turn up, round off or sweep
    // the last eleven percent independently, outside the aileron.
    function station(t) {
      const knee = tail ? 0 : Math.min(t / split, (1 - t) / (1 - split))
      const curve = shape === 'ellipse' ? 4 * t * (1 - t) : knee
      const u = Math.max(0, (t - end) / (1 - end))
      const rounding = 1 - Math.sqrt(Math.max(0, 1 - u * u))
      const x = t * len * s
      let cy = y + t * up + arch * knee + curl * u * u
      if (shoulder && t < roots[1]) {
        const height = y + roots[1] * (up + arch / split)
        cy = mix(0.306, height, (t - roots[0]) / (roots[1] - roots[0]))
      }
      // Offset the curved chord to keep the hinge 67% aft, in a straight line.
      const cz = z + sweep * t + bend * knee + rake * u * u - 0.1935 * bulge * (curve - knee)
      const w = (mix(chord, tip, t) + bulge * curve) * mix(1, cap, rounding)
      return [x, cy, cz, w]
    }
    const steps = Math.ceil((1 - roots[0]) * len / 0.7)
    for (let i = 1; i <= steps; i++) {
      const [x, cy, cz, width] = station(mix(roots[0], 1, i / steps))
      const rows = Math.ceil(width / 1.25)
      for (let j = 0; j < rows; j++) {
        ball(x, cy, cz + width * ((j + 0.5) / rows - 0.5), tail ? 0.4 : 0.55)
      }
    }
    function section(t) {
      const [x, cy, cz, w] = station(t)
      const fillet = main && delta ? (f === 10 ? 0.52 : 0.26) * Math.max(0, 1 - t / start) : 0
      const h = Math.min((tail ? 0.087 : 0.153) * (1 - 0.59 * t) + fillet, 0.15 * w)
      return [
        [x, cy, cz - w * 0.51],
        [x, cy + h, cz - w * (tail ? 0.36 : 0.34)],
        [x, cy + h, cz + w * (tail ? 0.14 : 0.18)],
        [x, cy, cz + w * 0.54],
        [x, cy - h * 0.65, cz + w * 0.09],
        [x, cy - h * 0.67, cz - w * 0.38],
      ]
    }
    function seal(a) {
      faces([a[0], a[1], a[2], a[0], a[2], a[3], a[0], a[3], a[4], a[0], a[4], a[5]], p)
    }
    if (inset) seal(section(inset))
    if (main) {
      const [tx, ty, tz, w] = station(1)
      root.userData.gearY = station(1.74 / len)[1]
      root.userData.tip = [ty, tz + w * 0.5]
      if (f === 10 || f === 7) {
        const [x, y, z] = station(0.96)
        fin(x, y - 0.04, z + 0.17, f === 7 ? 0.43 : 0.63, f === 7)
      }
      if (f === 7) {
        const [x, cy, cz] = station(2.24 / len)
        brace(metal, [x, -0.4, -0.61], [x, cy - 0.06, cz], 0.15)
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
    function paintTop(a, b) {
      // Use the actual skin triangles and follow the chord midpoint as
      // the wing sweeps back. Both markings read upright from behind.
      for (const [row, i] of [[a, 1], [b, 1], [b, 2], [a, 1], [b, 2], [a, 2]]) {
        const [x, y, z] = row[i]
        const inset = (stripeStart * len - Math.abs(x)) / emblemSize
        const middle = (row[1][2] + row[2][2]) / 2
        paintedTop.push(x, y, z)
        paintUV.push(s < 0 ? inset / 2 : 1 - inset / 2, 0.5 + (middle - z) / emblemSize)
      }
    }
    function skin(a, b, color) {
      for (let j = 0; j < a.length; j++) {
        const k = (j + 1) % a.length
        const shade = color(j)
        if (shade != null) faces([a[j], b[j], b[k], a[j], b[k], a[k]], shade)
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
      const point = (row, t) => row[0].map((n, k) => mix(n, row[1][k], t))
      const p = point(a, u),
        q = point(b, v)
      faces([p, point(a, v), q, p, q, point(b, u)], shade)
    }
    const band = (t) => ((t > stripeStart && t <= 0.746) || (t > 0.79 && t <= 0.89) ? trim : p)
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
          const color = mid < from + gap || mid > to - gap ? seam : band(t)
          skin(a.panel, b.panel, (j) => [null, band(t), seam][j])
          const u = strap ? 0.02 : 0.11
          const v = strap ? 0.28 : 0.16
          stripe(a.panel, b.panel, 0, u, seam)
          stripe(a.panel, b.panel, u, v, strap ? metal : edge)
          stripe(a.panel, b.panel, v, 1, color)
          a = b
          left = t
        }
        faces(a.panel.slice().reverse(), seam)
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
      const color = simple ? (t === end ? trim : p) : band(t)
      const emblem = marked && from >= paintStart && t <= stripeStart
      const highlight = !simple && !tail && color === trim
      if (emblem) paintTop(a, b)
      if (highlight) {
        stripe(a, b, 0, 0.64, trim)
        stripe(a, b, 0.64, 0.73, edge)
        stripe(a, b, 0.73, 1, trim)
      }
      skin(a, b, (j) => {
        if ((j === 1 && emblem) || (j === 0 && highlight)) return
        if (j === a.length - 1 && jet) return metal
        if (moving && j === 3) return seam
        return !simple && j === 0 && color === p ? edge : color
      })
      if (t === 1) seal(b)
    }
    return station
  }

  // Sweep the entire profile, including its hinge. Outboard fins also
  // cant away from the fuselage, leaving room for the exhaust.
  const round = tailStyle === 'round'
  const square = tailStyle === 'square'
  const rake = { round: -0.06, square: -0.12, sprint: 0, raked: 0.34, shark: 0.21 }[tailStyle]
  function fin(x, y, z, size, winglet = false) {
    const cant = Math.sign(x) * (f === 11 ? 0.06 : winglet ? 0.48 : 0.27 + rake * 0.35)
    const point = ([a, b]) => [x + cant * b * size, y + b * size, z + (a + rake * b) * size]
    for (const h of [0.45, 1.22]) ball(...point([0, h]), size * 0.48)
    let front = [[-1.33, 0], [-0.18, 1.64]]
    if (winglet || f === 10) front = [[-0.91, 0], [-0.18, 1.64]]
    else if (round) front = [[-1.17, 0], [-0.92, 0.46], [-0.74, 1.16], [-0.61, 1.41], [-0.39, 1.58], [-0.16, 1.64]]
    else if (square) front = [[-1.18, 0], [-0.63, 0.52], [-0.5, 1.64]]
    else if (tailStyle === 'shark') front = [[-1.92, 0], [-0.99, 0.45], [-0.55, 0.91], [-0.12, 1.64]]
    const rear = round
      ? [[0.3, 1.61], [0.54, 1.5], [0.72, 1.28], [0.8, 0.87], [0.76, 0.44]]
      : [[square ? 0.65 : 0.43, 1.64]]
    const top = [0.07, 1.64]
    const bottom = f === 8 ? [0.19, 0.54] : [0.24, 0.23]
    const corner = [0.64, bottom[1]]
    const foot = f === 8 ? [0.34, 0] : [0.44, 0]
    const shear = new T.Matrix4().makeShear(0, 0, cant, 0, 0, 0).setPosition(-cant * y, 0, 0)
    function plate(points) {
      const startPart = parts.length
      const profile = points.map(([a, b]) => new T.Vector2(z + (a + rake * b) * size, y + b * size))
      const depth = 0.115, bevelThickness = 0.025
      const rim = new T.ExtrudeGeometry(new T.Shape(profile), {
        depth, bevelThickness, bevelSize: 0.012, bevelSegments: 1,
      })
      const { start, count } = rim.groups[1]
      rim.setIndex(Array.from({ length: count }, (_, i) => start + i))
      add(rim, p, x + depth / 2, 0, 0, 0, -Math.PI / 2)
      // Clip the stripes to the curved outline on each side of the hinge.
      const half = depth / 2 + bevelThickness
      function cover(polygon, color) {
        const triangles = T.ShapeUtils.triangulateShape(polygon, []).flat()
        for (const side of [x + half, x - half]) {
          faces(triangles.map((i) => [side, polygon[i].y, polygon[i].x]), color)
        }
      }
      let rest = profile
      for (const h of simple ? [] : [1.085, 1.275, 1.4025, 1.4775]) {
        const line = y + h * size, low = [], high = []
        let a = rest.at(-1)
        for (const b of rest) {
          if ((a.y < line) !== (b.y < line)) {
            const v = a.clone().lerp(b, (line - a.y) / (b.y - a.y))
            low.push(v)
            high.push(v)
          }
          if (b.y < line) low.push(b)
          else high.push(b)
          a = b
        }
        cover(low, h === 1.275 || h === 1.4775 ? trim : p)
        rest = high
      }
      cover(rest, p)
      for (let i = startPart; i < parts.length; i++) parts[i].applyMatrix4(shear)
    }
    if (simple || winglet) {
      plate([...front, top, ...rear, corner, foot])
      return
    }
    plate([...front, top, bottom, corner, foot])
    const a = point(bottom), b = point(top)
    brace(seam, a, b, 0.086)
    const first = parts.length
    plate([bottom, top, ...rear, corner])
    hinge(first, 'rudder', a, b)
  }
  function brace(color, from, to, radius = 0.05) {
    const a = new T.Vector3(...from), b = new T.Vector3(...to)
    const axis = b.clone().sub(a)
    const g = new T.CylinderGeometry(radius, radius, axis.length(), 6)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize()))
    add(g, color, ...a.lerp(b, 0.5).toArray())
  }
  const tailZ = f === 8 ? 3.12 : 3.32 * length
  const finSize = f === 7 ? 1.23 : f === 4 ? 0.88 : round ? 0.93 : square ? 1.06 : 1
  const highTail = (f === 7 || f === 4 || name === 'Nova' || name === 'Skylark') && !round
  for (const s of [-1, 1]) {
    const main = wing(s, wingY, -0.54, span, chord, tip, sweep, rise)
    if (stacked) {
      let lower = main
      for (let i = 1; i <= (f === 1 ? 1 : 2); i++) {
        const stagger = name === 'Wren' || name === 'Osprey' ? -0.29 : 0.25
        const upper = wing(
          s, wingY + i * (f === 1 ? 1.66 : 0.96), -0.54 - i * stagger,
          span * (1 + (square ? -0.04 : 0.04) * i), chord * 0.9, tip, sweep, rise * 0.68,
        )
        for (const t of [0.27, 0.8]) {
          const [x, y, z] = lower(t)
          const [u, v, w] = upper(t)
          for (const dir of [-1, 1]) brace(ink, [x, y, z], [u, v, w + dir * 0.4])
        }
        lower = upper
      }
    }
    if (!delta) {
      const wide = f === 7 || f === 11 || f === 5 || f === 8
      const y = highTail ? finSize * 1.48 : f === 11 ? 0.08 : 0.21
      const z = tailZ + (highTail ? rake * y - 0.21 : f === 8 ? -0.63 : -0.32)
      wing(s, y, z, wide ? 2.54 : f === 4 ? 1.72 : 2.12, f === 4 ? 0.87 : 1.41,
        round || square ? 0.97 : 0.55, f === 11 ? 0.11 : 0.47 + rake * 1.5, f === 8 ? -0.26 : 0.09, true)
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
      const x = s * (f === 11 ? 2.24 : 1.28)
      fin(x, 0.03, tailZ, 0.91)
      const start = f === 8 ? -1.41 : -0.91
      const end = tailZ + 0.29
      tube(p, x, 0, (start + end) / 2, 0.15, end - start, 0.39)
      for (let z = 0.8; z < tailZ; z += 0.7) ball(x, 0, z, 0.31)
      if (f === 8) {
        oval(p, s * 0.89, 0, -0.16, 0.51, 0.26, 1.12)
        tube(metal, x, 0, start, 0.4, 0.12)
        tube(ink, x, 0, start - 0.063, 0.34, 0.02)
      }
    }
    if (f === 6 || f === 9) brace(metal, [s * 0.48, -0.45, 0], main(0.59).slice(0, 3), 0.065)
    if (f === 6) {
      const x = s * 1.28
      for (let i = -2; i <= 2; i++) ball(x, -1.66, i - 0.36, 0.5)
      oval(trim, x, -1.66, -0.36, 0.39, 0.34, 3.1)
      oval(p, x, -1.54, -0.36, 0.38, 0.28, 3.07)
      for (const z of [-1.42, 0.85]) {
        brace(ink, [s * 0.43, -0.38, z * 0.68], [x, -1.45, z], 0.075)
        brace(metal, [0, -1.48, z], [x, -1.48, z])
      }
    }
    if (f === 9 || f === 1) {
      const x = s * 1.06
      for (const z of [-1.24, 0.31]) brace(ink, [s * 0.46, -0.45, z], [x, -1.48, -0.6], 0.074)
      const width = f === 9 ? 0.37 : 0.22
      for (const [r, d, color] of [[0.39, width, ink], [0.23, width + 0.02, metal], [0.15, width + 0.04, p]])
        add(new T.CylinderGeometry(r, r, d, 16), color, x, -1.48, -0.6, 0, 0, Math.PI / 2)
    }
  }
  if (paintedTop.length) root.add(wingPaint(paintedTop, paintUV, number, p, trim))
  if (![3, 8, 10, 11].includes(f)) fin(0, 0.05, tailZ, finSize)
  for (let x of twin ? [-2.24, 2.24] : [0]) {
    if (twin) {
      for (let i = -1; i <= 1; i++) ball(x, jet ? -0.49 : 0, i - 0.67, 0.55)
      const y = jet ? -0.49 : 0
      tube(p, x, y, -0.67, 0.49, 2.55, 0.58)
      tube(trim, x, y, -1.84, 0.58, 0.23, 0.55)
      tube(ink, x, y, -1.961, 0.477, 0.02)
      if (jet) {
        oval(metal, x, y, -1.97, 0.135, 0.135, 0.17)
        for (let i = 0; !simple && i < 14; i++) {
          const a = i * TAU / 14
          box(metal, x - 0.28 * Math.sin(a), y + 0.28 * Math.cos(a), -1.973, 0.034, 0.34, 0.012, a + 0.24)
        }
      }
    }
    if (jet) {
      const z = twin ? 0.62 : f === 10 ? 1.99 : 2.63
      tube(ink, x, twin ? -0.49 : 0, z, 0.45, 0.42, 0.58)
      tube(metal, x, twin ? -0.49 : 0, z + 0.23, 0.41, 0.09)
      tube(ink, x, twin ? -0.49 : 0, z + 0.28, 0.34, 0.05)
      if (!simple) turbine(root, x, twin ? -0.49 : 0, z + 0.312)
    } else if (propulsion === 'prop') {
      const z = twin ? -2 : -3.53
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
  cache.set(key, root)
  return root.clone()
}
