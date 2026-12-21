import * as T from 'three'
import { coastLayer } from './reflections.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { paintGeometry } from './planes.js'
import { sceneryLayer, sunlit } from './lighting.js'

const surface = sunlit(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), true)
const glow = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })

// Combine rigid parts into one draw per finish. Moving assemblies use
// separate pivots, so a wheel can turn while its gondolas stay upright.
export function model(parent, x = 0, y = 0, z = 0) {
  const group = new T.Group()
  group.position.set(x, y, z)
  parent.add(group)
  const lit = [],
    bright = []
  function put(g, c, x, y, z, rz = 0, ry = 0, rx = 0) {
    g.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x, y, z)
    if (g.index) g = g.toNonIndexed()
    g.deleteAttribute('uv')
    const emissive = typeof c === 'string' && c[0] === '*'
    const parts = emissive ? bright : lit
    parts.push(paintGeometry(g, emissive ? '#' + c.slice(1) : c))
  }
  function box(c, x, y, z, w, h, d, rz, ry, rx) {
    put(new T.BoxGeometry(w, h, d), c, x, y, z, rz, ry, rx)
  }
  function oval(c, x, y, z, w, h, d, rz, ry) {
    put(new T.SphereGeometry(1, w < 6 ? 7 : 16, w < 6 ? 5 : 10).scale(w, h, d), c, x, y, z, rz, ry)
  }
  function drum(c, x, y, z, top, bottom, h, n = 12, rz = 0, rx = 0) {
    put(new T.CylinderGeometry(top, bottom, h, n), c, x, y, z, rz, 0, rx)
  }
  function ring(c, x, y, z, r, w, rx = 0, arc = Math.PI * 2) {
    put(new T.TorusGeometry(r, w, 6, 48, arc), c, x, y, z, 0, 0, rx)
  }
  function beam(c, from, to, r) {
    const a = new T.Vector3(...from),
      delta = new T.Vector3(...to).sub(a)
    const center = a.addScaledVector(delta, 0.5)
    const shape = new T.CylinderGeometry(r, r, delta.length(), 7)
    shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize()))
    put(shape, c, center.x, center.y, center.z)
  }
  function patch(color, columns, rows, sample) {
    put(patchGeometry(columns, rows, sample), color, 0, 0, 0)
  }
  function finish(castsShadow = false, material = surface) {
    for (const [parts, mat] of [
      [lit, material],
      [bright, glow],
    ]) {
      if (!parts.length) continue
      const mesh = new T.Mesh(mergeGeometries(parts), mat)
      if (castsShadow) {
        mesh.layers.enable(sceneryLayer)
        mesh.layers.enable(coastLayer)
      }
      group.add(mesh)
      parts.length = 0
    }
    return group
  }
  return { group, box, drum, ring, oval, beam, patch, finish, put }
}

export const cream = 0xfff1cd,
  ink = 0x213553,
  gold = 0xffba25,
  coral = 0xf04443,
  teal = 0x12bab7,
  blue = 0x326dda
export const light = '*fff3a1'

// Broad shoulders and caps keep the crowds legible from the air.
export function pedestrian(m, x, y, z, shirt, skin = 0xe3a475, size = 1) {
  size *= 1.14
  for (const side of [-1, 1]) {
    m.box(ink, x + side * 0.12 * size, y + 0.4 * size, z, 0.17 * size, 0.8 * size, 0.23 * size)
    m.box(shirt, x + side * 0.33 * size, y + size, z, 0.17 * size, 0.59 * size, 0.2 * size, side * 0.1)
  }
  m.drum(shirt, x, y + 1.06 * size, z, 0.34 * size, 0.24 * size, 0.69 * size, 6)
  m.oval(skin, x, y + 1.55 * size, z, 0.22 * size, 0.21 * size, 0.22 * size)
  m.drum(ink, x, y + 1.68 * size, z, 0.18 * size, 0.24 * size, 0.17 * size, 6)
  m.drum(shirt, x, y + 1.72 * size, z + 0.07 * size, 0.25 * size, 0.26 * size, 0.09 * size, 7)
}

// A sampled surface for cut stone, planked hulls and curved cloth.
export function patchGeometry(columns, rows, sample) {
  const points = [],
    indices = []
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= columns; i++) {
      const k = points.length / 3
      points.push(...sample(i / columns, j / rows))
      if (i && j) indices.push(k - columns - 2, k - columns - 1, k, k, k - 1, k - columns - 2)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

export function roundedRock() {
  const g = new T.DodecahedronGeometry(1)
  g.setAttribute('normal', g.attributes.position.clone())
  return g
}
