import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { canopy, lamp, landingLamp, turbine } from './finish.js'
import { TAU, mix } from './world.js'

const frames = [
  'Racer',
  'Biplane',
  'Twin Prop',
  'Delta',
  'Glider',
  'Aerobatic',
  'Floatplane',
  'Airliner',
  'Sport Jet',
  'Bush Plane',
  'Flying Wing',
  'Twin Boom',
  'Triwing',
]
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
    type: frames[frame],
    id: i,
    number: String(i + 7).padStart(2, '0'),
    speed: [62, 52, 62, 76, 61, 66, 54, 70, 74, 55, 69, 64, 53][frame] + Math.floor(i / 13),
    handling: [1, 1.16, 0.92, 0.89, 0.9, 1.24, 0.89, 0.78, 1, 0.99, 1.08, 1.03, 1.21][frame],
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
  shininess: 36,
  specular: 0x424853,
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
  let spin
  return (dt, target, near = true) => {
    spin = spin === undefined ? target : mix(spin, target, 1 - Math.exp(-dt * 4))
    if (spin < 0.001) spin = 0
    const speed = T.MathUtils.smoothstep(spin, 0, 0.8)
    paint.opacity = 1 - 0.75 * speed
    blur.opacity = 0.095 * speed
    for (const rotor of rotors) {
      rotor.visible = near
      rotor.children[0].visible = speed > 0
      rotor.rotation.z = (rotor.rotation.z + dt * 63 * spin) % TAU
    }
  }
}

export function airplane(id = 0, simple = false) {
  const key = id + '-' + simple
  if (cache.has(key)) return cache.get(key).clone()
  const root = new T.Group(),
    parts = []
  root.userData.propellers = []
  const { frame: f, paint: p, number, propulsion } = fleet[id]
  const trim = id === flybyPrize ? '#58ffb1' : id >= 57 ? '#ffda44' : p === '#f4faff' ? '#256bc2' : white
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
  function faces(coords, c) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(coords.flat(), 3))
    g.computeVertexNormals()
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
      )
    }
  if (simple) {
    if (f === 7) oval(ink, 0, 0.47, -3.94, 0.696, 0.38, 0.708)
    else oval('#163451', 0, 0.61, -0.73 * long, 0.55, 0.59, 1.37)
  } else if (f === 7) {
    canopy(root, 0, 0.47, -3.94, 0.7, 0.41, 0.72)
  } else {
    const z = -0.73 * long
    oval(ink, 0, 0.52, z, 0.61, 0.34, 1.51)
    canopy(root, 0, 0.59, z, 0.555, 0.64, 1.37)
    for (const offset of [-0.79, 0.46]) {
      const r = Math.sqrt(1 - (offset / 1.37) ** 2)
      add(new T.TorusGeometry(0.556 * r, 0.042, 6, 28).scale(1, 1.15, 1), ink, 0, 0.59, z + offset)
    }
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
  const wingY = f === 9 ? 0.85 : -0.12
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
    const segs = simple ? [0, 0.78, 1] : [0, 0.18, 0.52, 0.69, 0.746, 0.79, 0.89, 0.96, 1]
    function section(t) {
      let x = t * len * s,
        cy = y + t * up,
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
    // Trace the flap hinges directly on the wing's tapered upper surface.
    if (!simple) {
      function patch(t0, t1, u0, u1, shade, face = 2) {
        function point(t, u) {
          const row = section(t)
          return row[face].map((v, k) => mix(v, row[face + 1][k], u) + (k === 1 ? 0.009 : 0))
        }
        const a = point(t0, u0),
          b = point(t0, u1),
          c = point(t1, u1),
          d = point(t1, u0)
        faces([a, b, c, a, c, d], shade)
      }
      patch(0.19, 0.94, 0.24, 0.31, seam)
      patch(0.19, 0.94, 0.31, 0.35, edge)
      for (const t of [0.19, 0.6, 0.935]) patch(t, t + (tail ? 0.014 : 0.007), 0.24, 0.99, seam)
      if (!tail) {
        patch(0.14, 0.94, 0.64, 0.73, edge, 0)
        for (const t of [0.23, 0.53, 0.64, 0.9]) patch(t, t + 0.027, 0.17, 0.4, metal)
      }
    }
    for (let i = 1; i < segs.length; i++) {
      let t = segs[i],
        a = section(segs[i - 1]),
        b = section(t)
      let color = i === 4 || i === 6 || (simple && i === 2) ? trim : p
      for (let j = 0; j < a.length; j++) {
        let k = (j + 1) % a.length
        faces(
          [a[j], b[j], b[k], a[j], b[k], a[k]],
          j === 5 && jet ? metal : !simple && j === 0 && color === p ? edge : color,
        )
      }
      if (t === 1) faces([b[0], b[1], b[2], b[0], b[2], b[3], b[0], b[3], b[4], b[0], b[4], b[5]], p)
    }
  }
  function fin(x, y, z, size) {
    for (const h of [0.45, 1.22]) ball(x, y + h * size, z, size * 0.48)
    const shape = new T.Shape()
    shape.moveTo(z - 1.33 * size, y)
    shape.lineTo(z - 0.18 * size, y + size * 1.62)
    shape.lineTo(z + 0.43 * size, y + size * 1.67)
    shape.lineTo(z + 0.64 * size, y + 0.23 * size)
    shape.lineTo(z + 0.44 * size, y)
    shape.closePath()
    add(
      new T.ExtrudeGeometry(shape, {
        depth: 0.115,
        bevelThickness: 0.025,
        bevelSize: 0.025,
        bevelSegments: 1,
      }),
      p,
      x + 0.058,
      0,
      0,
      0,
      -Math.PI / 2,
    )
    if (!simple) {
      box(seam, x, y + 0.69 * size, z + 0.28 * size, 0.175, 1.22 * size, 0.041 * size)
      oval(trim, x, y + 1.64 * size, z + 0.105 * size, 0.098, 0.05 * size, 0.32 * size)
    }
    box(trim, x, y + 1.18 * size, z + 0.018 * size, 0.172, 0.19 * size, 0.91 * size)
    box(trim, x, y + 1.44 * size, z + 0.068 * size, 0.172, 0.075 * size, 0.72 * size)
  }
  for (let s of [-1, 1]) {
    let delta = f === 3 || f === 10,
      sweep = f === 10 ? 2.09 : delta ? 2.65 : jet ? 2.45 : f === 4 ? 0.48 : 0.31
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
    if (f === 10 || f === 7) fin(s * (span - 0.1), 0.47, sweep - 0.34, 0.51)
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
