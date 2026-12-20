import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { forest } from '../src/trees.js'
import { forestRange, needsDetail, streamStep, trimForest } from '../src/vegetation.js'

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

test('approaching and leaving a forest preserves the same trees, tints and collision transforms', () => {
  const group = new T.Group()
  const plants = forest(new T.MeshLambertMaterial())
  const limit = forestRange + streamStep
  for (const [i, x] of [limit + 1, limit, limit - 350, limit + 390].entries())
    plants.plant(x, 100, 0, 12 + i, 0, i / 4, 'pine')
  plants.addTo(group, () => false)
  const [mesh] = group.children
  const snapshot = () =>
    Array.from({ length: mesh.instanceMatrix.count }, (_, i) => {
      const matrix = new T.Matrix4()
      const color = new T.Color()
      mesh.getMatrixAt(i, matrix)
      mesh.getColorAt(i, color)
      return { matrix, color, x: matrix.elements[12] }
    }).sort((a, b) => a.x - b.x)
  const trees = snapshot()
  for (const x of [-500, 0, 100, 500, 0, -500]) {
    trimForest(mesh, x, 0)
    assert.deepEqual(snapshot(), trees)
    assert.equal(mesh.count, trees.filter((tree) => tree.x - x <= limit).length)
    for (let i = 0; i < mesh.count; i++) assert.ok(mesh.instanceMatrix.array[i * 16 + 12] - x <= limit)
    for (const tree of trees) assert.ok(mesh.boundingSphere.containsPoint(new T.Vector3(tree.x, 100, 0)))
  }
})
