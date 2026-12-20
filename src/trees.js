import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { paintGeometry } from './planes.js'
import { sceneryLayer } from './lighting.js'
import { TAU } from './world.js'

// Reuse a few faceted silhouettes across the streamed tiles. The geometry
// carries the bark and leaf colors, while individual trees vary in tint.
const models = new Map()
function tree(kind) {
  if (models.has(kind)) return models.get(kind)
  const parts = []
  function part(g, c) {
    const shape = g.index ? g.toNonIndexed() : g
    shape.deleteAttribute('uv')
    shape.deleteAttribute('normal')
    parts.push(paintGeometry(shape, c))
  }
  function cone(bottom, top, r, c) {
    part(new T.ConeGeometry(r, top - bottom, 5, 1, true).translate(0, (bottom + top) * 0.5, 0), c)
  }
  const palm = kind === 'palm'
  const trunk = new T.CylinderGeometry(0.015, 0.029, palm ? 1.38 : 0.97, 4, 1, true)
  trunk.translate(0, palm ? 0.16 : -0.21, 0)
  if (palm) trunk.rotateZ(-0.13)
  if (kind !== 'cactus' && kind !== 'vines') part(trunk, 0x8f5638)
  if (palm) {
    for (let i = 0; i < 8; i++) {
      const angle = (i * TAU) / 8,
        top = i % 2 ? 1 : 1.16
      const root = [0, 0.82, 0],
        tip = [0.56, top - 0.34, 0],
        left = [0.23, top, -0.1],
        right = [0.23, top, 0.1]
      const leaf = new T.BufferGeometry()
      leaf.setAttribute(
        'position',
        new T.Float32BufferAttribute([...root, ...left, ...right, ...right, ...tip, ...left], 3),
      )
      leaf.rotateY(angle).translate(0.11, 0, 0)
      part(leaf, i % 2 ? 0x1b9166 : 0x8aca43)
    }
  } else if (kind === 'vines') {
    part(new T.IcosahedronGeometry(1).scale(0.55, 0.38, 0.49), 0x229451)
    part(new T.IcosahedronGeometry(1).scale(0.39, 0.24, 0.41).translate(0.1, 0.21, 0), 0x7bc536)
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3
      const strand = new T.ConeGeometry(0.13, 0.67 + i * 0.23, 4, 1, true)
      strand.rotateZ(Math.PI).translate(0.31 * Math.cos(a), -0.35 - i * 0.11, 0.31 * Math.sin(a))
      part(strand, i % 2 ? 0x387e37 : 0x498b39)
    }
  } else if (kind === 'cypress') {
    cone(0.13, 1.14, 0.138, 0x1b6651)
    cone(0.38, 1.18, 0.121, 0x38814d)
  } else if (kind === 'cactus') {
    part(new T.CylinderGeometry(0.062, 0.085, 1.42, 6).translate(0, 0.29, 0), 0x428264)
    for (const side of [-1, 1]) {
      const y = side === 1 ? 0.32 : 0.5
      part(new T.BoxGeometry(0.25, 0.12, 0.11).translate(0.13 * side, y, 0), 0x35735d)
      part(new T.CylinderGeometry(0.05, 0.064, 0.35, 5).translate(0.24 * side, y + 0.14, 0), 0x65a149)
    }
  } else if (kind === 'canopy') {
    for (const [x, y, c] of [
      [0, 0.81, 0x69bf38],
      [-0.23, 0.58, 0x169361],
      [0.22, 0.51, 0x277b48],
    ]) {
      part(new T.IcosahedronGeometry(1).scale(0.39, 0.32, 0.38).translate(x, y, 0), c)
    }
  } else {
    const [base, crown] = {
      snow: [0x366682, 0xc1ebff],
      lilac: [0x494783, 0xce86d3],
      pine: [0x0f755e, 0x26ac67],
      spruce: [0x135a59, 0x208778],
    }[kind]
    cone(0.11, 0.69, 0.31, base)
    cone(0.35, 0.88, 0.25, kind === 'snow' ? 0x5492ae : crown)
    cone(0.56, 1, 0.18, kind === 'snow' ? crown : new T.Color(crown).lerp(new T.Color(0xefff89), 0.09))
  }
  const geometry = mergeGeometries(parts)
  models.set(kind, geometry)
  return geometry
}

function species(id, y, tint) {
  if (id === 6 || (id === 7 && y > 320)) return 'snow'
  if (id === 3 || (id === 1 && y < 110) || (id === 2 && y < 60)) return 'palm'
  if (id === 0 && y < 115 && tint < 0.43) return 'canopy'
  if (id === 2) return 'canopy'
  if (id === 4) return 'cactus'
  if (id === 8) return 'lilac'
  return tint < 0.46 ? 'pine' : 'spruce'
}

export function forest(material) {
  const groups = new Map()
  return {
    plant(x, y, z, size, id, tint, kind = species(id, y, tint)) {
      if (!groups.has(kind)) groups.set(kind, [])
      // Keep the smaller species in proportion to the neighbouring homes.
      if (kind === 'cactus') size *= 0.34
      if (kind === 'palm' || kind === 'cypress') size *= 0.68
      groups.get(kind).push({ x, y, z, size, tint })
    },
    addTo(group, cleared) {
      const pose = new T.Object3D(),
        color = new T.Color()
      for (const [kind, plants] of groups) {
        const trees = plants.filter(({ x, z }) => !cleared(x, z))
        if (!trees.length) continue
        const mesh = new T.InstancedMesh(tree(kind), material, trees.length)
        mesh.layers.enable(sceneryLayer)
        trees.forEach(({ x, y, z, size, tint }, i) => {
          pose.position.set(x, y, z)
          pose.scale.set(size, size * (0.9 + 0.22 * tint), size)
          pose.rotation.y = x * 3.1
          pose.updateMatrix()
          mesh.setMatrixAt(i, pose.matrix)
          mesh.setColorAt(i, color.setRGB(0.78 + tint * 0.38, 0.83 + tint * 0.32, 1.1 - tint * 0.32))
        })
        group.add(mesh)
      }
    },
  }
}
