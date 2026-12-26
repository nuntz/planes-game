import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { forest } from '../src/trees.js'
import {
  forestRange,
  groundShade,
  needsDetail,
  shadeOrigin,
  shadeUnderPlants,
  streamStep,
  trimForest,
} from '../src/vegetation.js'

test('trees are loaded before their first visible frame, including at tile corners', () => {
  const size = 1500
  const reach = forestRange + streamStep
  // A plant can be scattered 12 m beyond either edge of its source tile.
  for (let angle = 0; angle <= Math.PI / 2; angle += 0.05) {
    const x = -size - 12 - Math.cos(angle) * reach
    const z = size + 12 + Math.sin(angle) * reach
    assert.ok(needsDetail(x, z, -1, 0, size, false))
  }
  // Reversing near the boundary keeps the already loaded tile.
  assert.equal(needsDetail(0, -2750, 0, 0, size, false), false)
  assert.equal(needsDetail(0, -2750, 0, 0, size, true), true)
  assert.equal(needsDetail(0, -3000, 0, 0, size, true), false)
})

test('rain limits detail until the clear shot, including the streaming margin', () => {
  const range = 1400
  assert.ok(needsDetail(0, -range - streamStep, 0, 0, 1500, false, range))
  assert.equal(needsDetail(0, -1800, 0, 0, 1500, true, range), false)
  assert.ok(needsDetail(0, -1800, 0, 0, 1500, false))
})

test('approaching and leaving a forest preserves the same trees, tints and collision transforms', () => {
  const group = new T.Group()
  const plants = forest(new T.MeshLambertMaterial())
  const limit = forestRange + streamStep
  for (const [i, x] of [limit + 1, limit, limit - 350, limit + 390].entries())
    plants.plant(x, 100, 0, 12 + i, 0, i / 4, 'pine')
  plants.plant(limit, 100, 0, 34, 0, 1, 'pine')
  plants.addTo(group, () => false)
  const [mesh] = group.children
  const snapshot = () =>
    Array.from({ length: mesh.instanceMatrix.count }, (_, i) => {
      const matrix = new T.Matrix4()
      const color = new T.Color()
      mesh.getMatrixAt(i, matrix)
      mesh.getColorAt(i, color)
      return { matrix, color, x: matrix.elements[12] }
    }).sort((a, b) => a.x - b.x || a.color.r - b.color.r)
  const trees = snapshot()
  for (const x of [-500, 0, 100, 500, 1000, 0, -500]) {
    trimForest(mesh, x, 0)
    assert.deepEqual(snapshot(), trees)
    for (let i = 0; i < trees.length; i++) {
      const distance = mesh.instanceMatrix.array[i * 16 + 12] - x
      const height = mesh.instanceMatrix.array[i * 16 + 5]
      const tint = (mesh.instanceColor.array[i * 3] - 0.78) / 0.38
      const fadeEnd = 1990 + 390 * T.MathUtils.smoothstep(height, 5, 33) + 170 * tint
      if (i < mesh.count) {
        assert.ok(distance <= limit)
        assert.ok(distance <= fadeEnd + streamStep + 1.001)
      } else {
        // Even at the next streaming boundary the tree must be fully faded.
        assert.ok(distance - streamStep >= fadeEnd - 0.001)
      }
    }
    for (const tree of trees) assert.ok(mesh.boundingSphere.containsPoint(new T.Vector3(tree.x, 100, 0)))
  }
})

test('tree and rock shade stays on the same ground when the stream centre moves', () => {
  const tile = new T.Group()
  tile.userData.stones = [71, 9, 12]
  const trees = forest(new T.MeshLambertMaterial())
  trees.plant(-19, 50, -5, 22, 0, 0.5)
  trees.plant(21, 50, -5, 22, 0, 0.5)
  trees.addTo(tile, (x) => x > 0)
  const { data, width } = groundShade.value.image
  function sample(x, z) {
    const u = Math.floor((x - shadeOrigin.value.x) / 2)
    const v = Math.floor((z - shadeOrigin.value.y) / 2)
    return data[u + v * width]
  }
  function values() {
    return [sample(-19, -5), sample(-13, -5), sample(21, -5), sample(71, 9)]
  }
  shadeUnderPlants(0, 0, [tile])
  const first = values()
  assert.deepEqual([first[0], first[2], first[3]], [255, 0, 255])
  assert.ok(first[1] > 0 && first[1] < 255)
  shadeUnderPlants(-110.3, 37.8, [tile])
  assert.deepEqual(values(), first)
  shadeUnderPlants(0, 0, [])
  assert.deepEqual(values(), [0, 0, 0, 0])
})

test('evergreen stands share a single low-poly mesh with a continuous wrap around each tier', () => {
  const group = new T.Group()
  const trees = forest(new T.MeshLambertMaterial())
  for (let i = 0; i < 100; i++) trees.plant(i * 20, 50, 0, 20, 0, i / 100, 'pine')
  trees.addTo(group, () => false)
  assert.equal(group.children.length, 1)
  const [mesh] = group.children
  assert.equal(mesh.count, 100)
  const {
    index,
    attributes: { lobe },
  } = mesh.geometry
  assert.equal(index.count / 3, 23)
  let span = 0
  for (let i = 0; i < index.count; i += 3) {
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
    const rim = corners.filter((k) => lobe.getY(k) === 2)
    if (!rim.length) continue
    assert.equal(rim.length, 2)
    const width = Math.abs(lobe.getX(rim[0]) - lobe.getX(rim[1]))
    assert.ok(width > 0 && width < 0.25)
    span += width
  }
  assert.equal(span, 3)
})
