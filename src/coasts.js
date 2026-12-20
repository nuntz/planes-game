import * as T from 'three'
import { height, random, TAU } from './world.js'
import { sceneryLayer } from './lighting.js'

// Join successive polygonal cross sections. Each coast is a single static
// mesh shared by the sun, the camera and the wing collision checks.
function formation(scene, material, name, build) {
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
  build(strip, cap)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeBoundingBox()
  const mesh = new T.Mesh(geo, material)
  mesh.name = name
  mesh.layers.enable(sceneryLayer)
  scene.add(mesh)
  return mesh
}

function chalk(strip, cap) {
  const rng = random(618)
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

function basalt(strip, cap) {
  const rng = random(3928)
  const rock = [0x49536a, 0x394059, 0x59617b, 0x384756]
  // A hexagonal joint pattern, broken into staircases along the inlet.
  for (let j = 0; j < 28; j++) {
    const z = -635 + j * 22.5
    const edge = -6870 - j * 5 + 46 * Math.sin(j / 4)
    for (let i = 0; i < 15; i++) {
      const x = -7150 + (i + (j % 2) / 2) * 15 * Math.sqrt(3)
      const d = edge - x
      if (d < -65 - 39 * rng()) continue
      const taper = Math.min(1, (28 - j) / 6, (j + 1) / 6)
      const h = Math.max(
        4,
        16 * Math.round((taper * (d * 0.65 + 56 + 28 * Math.cos(j / 3) + 34 * rng())) / 16),
      )
      if (height(x, z) > h + 18) continue
      const hex = (r, y) =>
        Array.from({ length: 6 }, (_, k) => {
          const a = (TAU * k) / 6
          return [x + r * Math.sin(a), y, z + r * Math.cos(a)]
        })
      const shoulder = hex(14.9, h - 2)
      const top = hex(13.4, h)
      strip(hex(15, -14), shoulder, rock[Math.floor(rng() * rock.length)])
      strip(shoulder, top, 0x748491)
      cap(top, h > 108 && rng() < 0.68 ? 0x87b458 : 0x85939b)
    }
  }
}

function packIce(strip, cap) {
  const rng = random(873)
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
    formation(scene, material, 'Chalk arch', chalk),
    formation(scene, material, 'Basalt columns', basalt),
    formation(scene, material, 'Pack ice', packIce),
  ]
  const point = new T.Vector3()
  return (s, visit) => {
    point.copy(s)
    for (const mesh of meshes)
      if (mesh.geometry.boundingBox.distanceToPoint(point) < 40) visit(mesh, mesh.name)
  }
}
