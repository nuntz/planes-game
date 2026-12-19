import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { airplane, paintGeometry } from './planes.js'
import { sceneryLayer, sunlit, windowColor } from './lighting.js'
import { lights, pavementLights } from './atmosphere.js'
import { runwaySize, TAU, turnout } from './world.js'

const finish = sunlit(new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }), true)
const white = 0xfffae5,
  red = 0xf24631,
  trim = 0x324e6a,
  glass = windowColor,
  yellow = 0xffb721

// The pavement, paint and buildings share a single static draw per airfield.
function construction() {
  const parts = []
  function put(shape, color, x, y, z, rx, rz) {
    shape.rotateX(rx).rotateZ(rz).translate(x, y, z)
    parts.push(paintGeometry(shape, color))
  }
  function box(color, x, y, z, w, h, d, rx = 0, rz = 0, ry = 0) {
    put(new T.BoxGeometry(w, h, d).rotateY(ry), color, x, y, z, rx, rz)
  }
  function drum(color, x, y, z, top, bottom, h, rx = 0, rz = 0) {
    put(new T.CylinderGeometry(top, bottom, h, 12), color, x, y, z, rx, rz)
  }
  // Preserve ranges through the merge so runway paint stays out of the
  // collision mesh and the pilot can identify what they hit.
  const ranges = []
  function mark(label) {
    const offset = parts.reduce((sum, part) => sum + part.index.count, 0)
    if (ranges.length) ranges.at(-1)[1] = offset
    ranges.push([offset, null, label])
  }
  function build() {
    const mesh = new T.Mesh(mergeGeometries(parts), finish)
    if (ranges.length) {
      ranges.at(-1)[1] = mesh.geometry.index.count
      mesh.geometry.userData.solids = ranges
    }
    mesh.layers.enable(sceneryLayer)
    return mesh
  }
  return { box, drum, build, mark }
}

export function airfield(p, i) {
  const g = new T.Group()
  g.position.set(p.x, 18.5, p.z)
  const { box, drum, build, mark } = construction()
  const bulbs = [[-65, 75.5, -320, 0xff3827]]
  const roof = [0x397caa, 0xd45242, 0x149491][i % 3]
  box(0x425268, 0, 0, 0, runwaySize.width, 0.36, runwaySize.length)
  box(0x849099, -45, -0.15, 0, 34, 0.49, 513)
  // The east turnout lets arriving traffic clear the centerline. Follow
  // the same S-bends used by the taxiing aircraft on both sides of the stand.
  box(0x657389, 52, 0, 0, 46, 0.35, 158)
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 18; j++) {
      const { x, z, slope } = turnout((j + 0.5) / 18)
      box(yellow, x, 0.33, sign * z, 0.48, 0.13, 5.3 * Math.hypot(1, slope), 0, 0, -sign * Math.atan(slope))
    }
    box(yellow, 52, 0.3, sign * 18, 14, 0.12, 0.58)
  }
  for (let j = -60; j <= 60; j += 20) bulbs.push([74, 0.6, j, 0x599aff])
  for (let s of [-1, 1]) {
    box(0x687688, 30 * s, 0, 0, 2, 0.31, 875)
    box(white, 26 * s, 0.23, 0, 0.86, 0.16, 875)
    for (let x = -24; x <= 24; x += 6) bulbs.push([x, 0.76, 435 * s, 0x32ffab])
    for (let x = -20; x <= 20; x += 5) box(white, x, 0.23, s * 410, 2.7, 0.16, 40)
    for (let z = -420; z <= 420; z += 30) {
      if (s === 1 && Math.abs(z) <= 75) continue
      bulbs.push([29.8 * s, 1.16, z, 0xffdf87])
      if (s === -1 && Math.abs(z) <= 240) bulbs.push([-39, 0.64, z, 0x47aaff])
      box(trim, 29.8 * s, 0.26, z, 0.95, 0.6, 0.94)
      box(0xffea91, 29.8 * s, 0.75, z, 1.02, 0.48, 1.02)
    }
    for (let end of [-1, 1]) {
      box(white, 15 * s, 0.23, 318 * end, 5.6, 0.16, 24)
      for (let j = 0; j < 3; j++) box(white, (13 + j * 2.8) * s, 0.23, 246 * end, 1.55, 0.16, 17)
    }
    // Runway numbers face approaching pilots at each threshold.
    for (const [digit, n] of (s === 1 ? '36' : '18').split('').entries()) {
      const cx = (digit * 11 - 5.5) * s
      const segments = { 3: 'abgcd', 6: 'afgecd', 1: 'bc', 8: 'abcdefg' }[n]
      for (const [key, x, z] of [
        ['a', 0, -8],
        ['g', 0, 0],
        ['d', 0, 8],
        ['b', 3, -4],
        ['c', 3, 4],
        ['f', -3, -4],
        ['e', -3, 4],
      ]) {
        if (segments.includes(key)) box(white, cx + x * s, 0.23, (369 + z) * s, x ? 2 : 8, 0.16, x ? 7 : 2)
      }
    }
  }
  for (let z = -350; z <= 350; z += 50) box(white, 0, 0.23, z, 1.85, 0.16, 25)
  box(yellow, -35, 0.135, 0, 0.44, 0.12, 470)
  mark('Hangar')
  for (let j = -2; j <= 2; j++) {
    const z = j * 100
    box(0xf4e8cd, -76, 8, z, 42, 16, 51)
    for (const s of [-1, 1]) {
      box(roof, -76, 18.8, z + 13 * s, 45, 1.9, 27.95, s * 0.23)
      box(trim, -76, 1.6, z + 25.42 * s, 42, 3.2, 0.42)
      box(glass, -76, 10.8, z + 25.57 * s, 38, 4.1, 0.33)
      for (let k = -2; k <= 2; k++) box(white, -76 + 7 * k, 10.8, z + 25.8 * s, 0.56, 4.32, 0.36)
      box(red, -54.8, 7, z + s * 22, 1, 14, 2)
      box(roof, -54.65, 6, z + s * 16, 1, 12, 8)
      box(trim, -53.9, 13.4, z + s * 12, 2.4, 0.6, 3.6)
      box(glass, -53.1, 12.95, z + s * 12, 0.86, 0.48, 3)
      bulbs.push([-52.6, 12.8, z + s * 12, 0xffca7a])
    }
    // Stepped gable, recessed door and clerestory above the apron.
    for (let n = 0; n < 5; n++) box(0xe8e3d4, -76, 16.5 + n, z, 42, 1.1, 44 - n * 8)
    box(0x192f48, -54.96, 6.7, z, 0.26, 13.4, 39)
    box(glass, -54.88, 15, z, 0.45, 2.5, 42)
    for (let k = -2; k <= 2; k++) box(white, -54.5, 15, z + k * 8, 0.35, 2.6, 0.74)
    box(yellow, -45, 0.135, z, 19, 0.12, 0.44)
    box(yellow, -39, 0.135, z, 0.5, 0.12, 25)
    const plane = airplane((i * 5 + j + 3) % 57, true)
    plane.userData.obstacle = 'Parked plane'
    plane.position.set(-43, 2.8, z)
    plane.rotation.y = -Math.PI / 2
    plane.scale.setScalar(1.64)
    plane.children[0].layers.enable(sceneryLayer)
    g.add(plane)
  }
  mark('Control tower')
  // Glazed control room, observation deck and radio aerial.
  box(white, -65, 24, -320, 15, 48, 15)
  box(roof, -65, 23, -312.4, 5, 46, 0.45)
  box(trim, -65, 47, -320, 28, 3, 28)
  box(glass, -65, 53, -320, 24, 10, 24)
  for (let j = -2; j <= 2; j++) {
    box(white, -65 + 6 * j, 53, -307.8, 0.55, 10, 0.46)
    box(white, -52.8, 53, -320 + 6 * j, 0.46, 10, 0.55)
  }
  box(red, -65, 59, -320, 28, 3, 28)
  drum(trim, -65, 67, -320, 0.36, 0.65, 14)
  drum(red, -65, 74, -320, 1, 1, 2)
  // Hooped fabric windsock and a striped marker board beside the threshold.
  mark('Windsock')
  const fabric = construction()
  for (let k = 0; k < 6; k++) {
    drum(k % 2 ? red : white, 43, 1.4 + k * 2.8, 285, 0.25, 0.25, 2.8)
    fabric.drum(
      k % 2 ? white : red,
      1 + k * 1.86,
      -0.35 * k,
      0,
      1.58 - 0.16 * k,
      1.74 - 0.16 * k,
      1.99,
      0,
      -1.76,
    )
  }
  box(trim, 41, 1.6, 318, 7, 3.2, 1)
  box(yellow, 41, 1.7, 318.55, 6, 2.26, 0.16)
  box(trim, 41, 1.7, 318.7, 3, 0.5, 0.16)
  const sock = fabric.build()
  sock.userData.obstacle = 'Windsock'
  sock.position.set(43, 16.7, 285)
  const spill = pavementLights(bulbs)
  g.add(build(), lights(bulbs), spill, sock)
  g.setWind = ({ speed, windX, windZ }, t) => {
    if (speed > 0.01) sock.rotation.y = Math.atan2(-windZ, windX)
    sock.rotation.z = 0.12 - 1.09 / (1 + speed * 0.8) + 0.045 * Math.sin(6 * t + i)
  }
  return g
}

export function lighthouse() {
  const { box, drum, build } = construction()
  drum(0x637689, 0, -6, 0, 21, 32, 34)
  for (let k = 0; k < 5; k++) {
    drum(k % 2 ? red : white, 0, 16 + k * 10, 0, 12 - k, 13 - k, 10)
    if (k % 2 === 0)
      for (let j = 0; j < 6; j++) {
        const angle = (j * TAU) / 6,
          r = 12.3 - k
        box(glass, Math.cos(angle) * r, 16 + k * 10, Math.sin(angle) * r, 2.2, 4, 2.2)
      }
  }
  drum(trim, 0, 62, 0, 12, 9, 3)
  // The lantern sits inside a narrow service gallery.
  drum(white, 0, 63.5, 0, 12.1, 12.1, 0.55)
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16
    box(trim, 11.45 * Math.sin(a), 65, 11.45 * Math.cos(a), 0.29, 2.8, 0.29)
    const mid = a + TAU / 32
    box(trim, 11.23 * Math.sin(mid), 66.35, 11.23 * Math.cos(mid), 4.59, 0.28, 0.29, 0, 0, mid)
  }
  drum(0xffe391, 0, 68, 0, 7.2, 7.2, 10)
  for (let k = 0; k < 8; k++)
    box(trim, 7.2 * Math.sin((k * TAU) / 8), 68, 7.2 * Math.cos((k * TAU) / 8), 0.85, 10, 0.85)
  drum(trim, 0, 72.8, 0, 9.9, 9.9, 0.7)
  drum(red, 0, 76, 0, 1.7, 10, 7)
  drum(trim, 0, 81, 0, 0.38, 0.45, 5)
  const tower = build()
  tower.position.set(317, 19, 504)
  return tower
}
