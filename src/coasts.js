import * as T from 'three'
import { coastLayer } from './reflections.js'
import { height, random, TAU } from './world.js'
import { sceneryLayer } from './lighting.js'
import { stoneZone } from './biomes.js'
import { springBank, springX, springZ } from './cascades.js'
import { basaltFalls } from './falls.js'
import { ripples } from './ripples.js'

// Join successive polygonal cross sections. Each coast is a single static
// mesh shared by the sun, the camera and the wing collision checks.
function formation(scene, material, name, build, zone = 0) {
  const points = [],
    colors = []
  const tint = new T.Color()
  function strip(a, b, color) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length
      tint.set(Array.isArray(color) ? color[i] : color)
      points.push(...a[i], ...a[j], ...b[i], ...b[i], ...a[j], ...b[j])
      for (let k = 0; k < 6; k++) colors.push(tint.r, tint.g, tint.b)
    }
  }
  function cap(row, color) {
    tint.set(color)
    for (let i = 2; i < row.length; i++) {
      points.push(...row[0], ...row[i - 1], ...row[i])
      for (let k = 0; k < 3; k++) colors.push(tint.r, tint.g, tint.b)
    }
  }
  const surf = [],
    shrubs = []
  function crown(x, y, z, radius, color) {
    const loop = (r, h) =>
      Array.from({ length: 6 }, (_, i) => [
        x + r * Math.sin((i * TAU) / 6),
        h,
        z + r * Math.cos((i * TAU) / 6) * 0.83,
      ])
    const start = points.length / 3
    const middle = loop(radius, y + radius * 0.23)
    const top = loop(radius * 0.5, y + radius * 0.78)
    strip(loop(radius * 0.6, y - radius * 0.57), middle, 0x256747)
    strip(middle, top, color)
    cap(top, color)
    shrubs.push({ start, end: points.length / 3, x, y: y + 0.17 * radius, z })
  }
  build(strip, cap, surf, crown)
  if (surf.length) ripples(scene, surf)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.computeVertexNormals()
  // Keep the undercut cliff edges sharp while rounding the scrub above.
  const n = new T.Vector3()
  for (const { start, end, x, y, z } of shrubs) {
    for (let i = start; i < end; i++) {
      n.set(points[3 * i] - x, (points[3 * i + 1] - y) * 1.6, (points[3 * i + 2] - z) * 1.45).normalize()
      geo.attributes.normal.setXYZ(i, n.x, n.y, n.z)
    }
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('region', new T.BufferAttribute(new Uint8Array(points.length / 3).fill(zone), 1))
  geo.computeBoundingBox()
  const mesh = new T.Mesh(geo, material)
  mesh.name = name
  mesh.layers.enable(sceneryLayer)
  mesh.layers.enable(coastLayer)
  scene.add(mesh)
  return mesh
}

function chalk(strip, cap, surf, crown) {
  const rng = random(618)
  const scrub = random(92)
  surf.push([181, -177, 109, 123], [447, -178, 143, 157])
  // Undercut chalk cliffs. The tunnel runs north/south over open water.
  let last
  for (const [x, floor, top, width] of [
    [128, -20, 22, 15],
    [149, -20, 90, 35],
    [175, -20, 139, 42],
    [188, -20, 146, 56],
    [218, -20, 142, 50],
    [234, 38, 144, 39],
    [241, 66, 143, 35],
    [259, 92, 150, 39],
    [283, 104, 156, 41],
    [321, 112, 166, 35],
    [347, 108, 178, 44],
    [371, 96, 180, 47],
    [388, 67, 177, 50],
    [411, -20, 193, 62],
    [438, -20, 205, 70],
    [464, -20, 198, 85],
    [486, -20, 164, 98],
    [535, -20, 115, 110],
    [595, -20, 70, 126],
  ]) {
    const z = -184 + 17 * Math.sin(x / 67) + 13 * rng()
    const side = (s) => {
      const edge = z + s * (width + rng() * 8)
      const seam = top - 17 - 19 * rng()
      const ledge = floor + (seam - floor) * (0.3 + 0.32 * rng())
      return [
        [x, floor, edge - s * 13],
        [x, floor + 5, edge],
        [x, ledge, edge + s * (16 * rng() - 6)],
        [x, seam - 1 - 5 * rng(), edge + s * 5],
        [x, seam, edge - s * 2],
        [x, top - 4 - 6 * rng(), edge + s * (10 * rng() - 7)],
        [x, top + 5 * rng(), edge - s * (9 + 9 * rng())],
      ]
    }
    const row = [...side(1), ...side(-1).reverse()]
    const face = [0x998b7e, 0xe2c3a2, rng() < 0.5 ? 0xffebbe : 0xf5d8b2, 0xd7af8a, 0xfff0cc, 0x73ae38]
    if (last) strip(last, row, [...face, 0x95d33d, ...face.reverse(), 0x937562])
    else cap(row, 0xdec5a1)
    // Small wind-pruned groves on the turf, clear of the opening.
    if (x > 160 && x < 520 && (x < 250 || x > 345)) {
      for (let i = 0; i < 8; i++) {
        const u = scrub()
        const y = row[6][1] * u + row[7][1] * (1 - u)
        const pz = row[6][2] * u + row[7][2] * (1 - u)
        const r = 4 + scrub() * 8
        crown(x, y, pz, r, i === 2 ? 0xffba28 : i % 2 ? 0x8ac833 : 0x429f41)
      }
    }
    last = row
  }
  cap(last, 0xcdb899)
  for (const [x, z, radius, h] of [
    [137, -84, 27, 98],
    [94, -128, 15, 39],
    [196, -62, 13, 24],
    [431, -108, 34, 95],
    [462, -85, 22, 66],
    [185, -104, 27, 61],
    [403, -92, 14, 37],
    [402, -68, 8, 18],
    [157, -43, 10, 21],
    [406, -339, 41, 127],
    [384, -401, 20, 63],
    [361, -430, 12, 26],
  ]) {
    surf.push([x, z, 2.25 * radius, 2.25 * radius])
    const ring = Array.from({ length: 8 }, (_, i) => {
      const a = (TAU * i) / 8,
        r = radius * (0.82 + 0.35 * rng())
      return [r * Math.cos(a), r * Math.sin(a)]
    })
    let prev
    for (const [y, size, color] of [
      [-14, 1.4],
      [5, 1.12, 0x766862],
      [h * 0.65, 0.88, 0xefd4b0],
      [h * 0.71, 0.85, 0xb9977b],
      [h, 0.62, 0xffefcf],
      [h + 3, 0.46, 0x84b940],
    ]) {
      const row = ring.map(([u, v]) => [x + size * u + y * 0.1, y + rng() * 3, z + v * size])
      if (prev) strip(prev, row, color)
      prev = row
    }
    cap(prev, 0x99ce49)
  }
}

// Only the broken edges of the two lava beds are exposed. Fan the
// joints out into the banks and bury their feet in the actual slope.
function basalt(strip, cap, surf) {
  const rng = random(3928)
  surf.push([-6898, -323, 79, 104], [-6902, -337, 37, 36], [-6904, -309, 31, 39])
  function joint(d, side, r, rise, spur = false) {
    const x = springX + d, z = springZ + side
    const floor = height(x, z)
    const { bank, level } = springBank(x, z)
    if ((!spur && bank < r * 0.8) || floor < -rise) return
    const h = floor + rise
    const wet = bank < r + 7 || h < 9
    const rock = wet ? 0x405762 : [0x617682, 0x556b73, 0x657579, 0x596b79][Math.floor(4 * rng())]
    const moss = !spur && h > 15 && level < h && rng() < 0.54
    const tilt = rng() * 0.36 - 0.23
    const phase = rng() * 0.62
    const rim = Array.from({ length: 6 }, (_, i) => {
      const a = (i + 0.21 * rng()) * TAU / 6 + phase
      const radius = r * (0.82 + 0.32 * rng())
      const u = radius * Math.sin(a), v = radius * Math.cos(a)
      return [u, v, u * tilt + v * 0.14 + r * rng() * 0.18]
    })
    const ring = (y, scale, lean) => rim.map(([u, v, dy]) => [x + scale * u + lean, y + dy, z + scale * v])
    const foot = ring(Math.min(floor - r * 5, -10), 1.38, r * 0.4)
    const fault = ring(h - rise * 0.62 - r * 0.7, 1.06, r * 0.16)
    const shoulder = ring(h - r * 0.29, 0.95, 0)
    const crown = ring(h, 0.69 + rng() * 0.16, -r * 0.06)
    strip(foot, fault, wet ? 0x354f59 : 0x50646b)
    strip(fault, shoulder, rock)
    strip(shoulder, crown, moss ? 0x718961 : 0x77898d)
    cap(crown, moss ? 0x8ab574 : 0x85969a)
    if (floor < 3) surf.push([x, z, r * 2.1, r * 1.9])
  }
  for (const s of [-1, 1]) {
    for (const lip of [16, 120]) {
      for (let i = 0; i < 56; i++) {
        const spread = rng()
        const side = s * (24 + spread * (s < 0 ? 83 : 115)) + (lip === 120 ? 5 : 0)
        const d = lip + 13 + 55 * (rng() - 0.5) + 18 * Math.sin(side / 27)
        joint(d, side, 5 + rng() * 8, (8 + rng() * 30) * (1 - 0.62 * spread))
      }
    }
    for (let i = 0; i < 59; i++) {
      const d = rng() * 300 - 130
      const side = s * (10 + 31 * rng())
      joint(d, side, 3 + 5 * rng(), 3 + 8 * rng())
    }
  }
  // Detached blocks below the tide line mark the eroded ends of the beds.
  for (let i = 0; i < 52; i++) {
    const side = (i % 2 ? 1 : -1) * (47 + rng() * 139)
    joint(156 + rng() * 52, side, 4 + 11 * rng(), 5 + 15 * rng())
  }
  // Resistant ribs divide the flow at both lips and reappear in the surf.
  joint(16, 13, 4.7, 11, true)
  joint(21, 14, 5, 20, true)
  joint(119, -10, 5.8, 12, true)
  joint(125, -11, 5.6, 19, true)
  joint(130, -11, 6, 24, true)
  joint(171, -14, 6, 16, true)
  joint(168, 35, 9, 16, true)
}

// Isolated columns on the flanks of the northern mesa. Hard caprock
// protects a slender neck of softer sandstone above each scree fan.
function hoodoos(strip, cap) {
  const rng = random(3157)
  for (const [x, z, width, top] of [
    [-7230, 4970, 57, 358],
    [-7160, 5020, 42, 287],
    [-7310, 5004, 32, 228],
    [-7197, 5080, 26, 146],
    [-7130, 5110, 37, 201],
    [-6415, 5100, 67, 566],
    [-6361, 5166, 44, 489],
    [-6470, 5205, 32, 409],
    [-6330, 5250, 39, 354],
    [-6504, 5251, 28, 319],
  ]) {
    const ring = Array.from({ length: 10 }, (_, j) => {
      const a = (TAU * j) / 10
      const r = width * (0.77 + rng() * 0.41)
      return [r * Math.sin(a), r * Math.cos(a)]
    })
    const floor = height(x, z)
    let last
    for (const [fraction, size, tint] of [
      [0, 2.4],
      [0.28, 1.12, 0xe78043],
      [0.4, 0.77, 0xcd5030],
      [0.62, 0.69, 0xeb7738],
      [0.86, 0.46, 0xd9562d],
      [0.91, 0.75, 0x953c30],
      [0.98, 0.81, 0xc9552e],
      [1, 0.69, 0xffaa52],
    ]) {
      const row = ring.map(([dx, dz]) => {
        const px = x + dx * size,
          pz = z + dz * size
        const y = fraction
          ? floor + (top - floor) * fraction + 6 * rng()
          : Math.min(floor, height(px, pz)) - 55
        return [px, y, pz]
      })
      if (last) strip(last, row, tint)
      last = row
    }
    cap(last, 0xffb85b)
  }
}

function packIce(strip, cap, surf) {
  const rng = random(873)
  const shards = random(1827)
  function floe(x, z, w, d, h) {
    const outline = Array.from({ length: 8 }, (_, i) => {
      const a = (TAU * (i + rng() * 0.43)) / 8,
        r = 0.78 + rng() * 0.24
      return [Math.sin(a) * w * r, Math.cos(a) * d * r, rng()]
    })
    let last
    for (const [y, size, color] of [
      [-14, 1.08],
      [h * 0.23, 1, 0x2388b9],
      [h * 0.61, 0.94, 0x53cedd],
      [h * 0.86, 0.94, 0x9ae8fe],
      [h, 0.88, 0xe0faff],
    ]) {
      const row = outline.map(([u, v, k]) => [x + u * size, y + h * (k - 0.5) * 0.18, z + v * size])
      if (last) strip(last, row, color)
      last = row
    }
    cap(last, 0xfaffff)
    surf.push([x, z, 1.65 * w, 1.65 * d])
    if (h < 48) return
    // Broken seracs tilt out from the packed shelf behind the blue face.
    for (let i = 0; i < 10; i++) {
      const cx = x + (shards() - 0.5) * w * 1.6,
        cz = z + (shards() - 0.4) * d
      const peak = h * (0.86 + shards() * 0.49)
      const width = 10 + 18 * shards()
      const lean = 19 * (shards() - 0.5)
      const base = [],
        crest = [],
        snow = []
      for (let j = 0; j < 5; j++) {
        const dx = Math.sin((TAU * j) / 5) * width,
          dz = Math.cos((TAU * j) / 5) * width
        const y = peak + dx * 0.35 + dz * 0.18
        base.push([cx + dx, -7, cz + dz])
        crest.push([cx + dx * 0.65 + lean, y - 6, cz + dz * 0.7])
        snow.push([cx + dx * 0.49 + lean, y, cz + dz * 0.58])
      }
      strip(base, crest, [0x5eb9df, 0xb1ecff, 0x73cde4, 0xacdeff, 0xd1faff])
      strip(crest, snow, 0xdaefff)
      cap(snow, 0xf5ffff)
    }
  }
  // A calving front with a trail of smaller fragments down the sound.
  for (let i = 0; i < 8; i++) {
    const x = -7530 + i * 106,
      z = -6190 + 48 * Math.cos(i)
    floe(x, z, 74 + 25 * rng(), 113 + 84 * rng(), 50 + 86 * rng())
    for (let j = 1; j <= 6; j++) {
      if (rng() < 0.2) continue
      const size = (56 + 95 * rng()) / (j + 0.65)
      floe(
        x + 98 * rng(),
        z + 118 + j * 82 + rng() * 77,
        size,
        size * (0.46 + rng()),
        size * (0.12 + rng() * 0.49),
      )
    }
  }
}

export function coasts(scene, material) {
  const meshes = [
    formation(scene, material, 'Chalk arch', chalk, 9),
    formation(scene, material, 'Sandstone spires', hoodoos, 4),
    formation(scene, material, 'Basalt columns', basalt, stoneZone),
    formation(scene, material, 'Pack ice', packIce),
    basaltFalls(scene),
  ]
  for (const mesh of meshes) mesh.updateWorldMatrix(true, false)
  const bounds = meshes.map((mesh) => new T.Box3().setFromObject(mesh))
  const point = new T.Vector3()
  return (s, visit) => {
    point.copy(s)
    for (let i = 0; i < meshes.length; i++)
      if (bounds[i].distanceToPoint(point) < 40) visit(meshes[i], meshes[i].name)
  }
}
