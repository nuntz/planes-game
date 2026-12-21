import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { fleet } from '../src/planes.js'
import { cockpit } from '../src/cockpit.js'
import { panelDesign } from '../src/panels.js'
import { pilotView } from '../src/camera.js'

test('every plane keeps a distinct panel even under the same fleet paint', () => {
  const seen = new Set()
  for (const { id, name, number, paint } of fleet) {
    const factory = panelDesign(id)
    assert.equal(factory.name, name)
    assert.equal(factory.number, number)
    assert.equal(factory.paint, paint)
    const d = panelDesign(id, 'lagoon')
    assert.equal(d.paint, '#00a89e')
    assert.equal(d.trim, '#ffdf63')
    assert.deepEqual(d.gauges, factory.gauges)
    const key = JSON.stringify([d.profile, d.surface, d.metal, d.gauges])
    assert.ok(!seen.has(key), name)
    seen.add(key)

    const has = (kind) => d.gauges.some((g) => g.kind === kind)
    if (!has('flight')) {
      for (const kind of ['speed', 'altitude', 'attitude']) assert.ok(has(kind), name)
      assert.ok(has('heading') || has('compass'), name)
    }
    // Leave room for both 15 mm bezels between adjacent glasses.
    for (const [i, a] of d.gauges.entries()) {
      for (const b of d.gauges.slice(i + 1)) {
        const dx = Math.abs(a.x - b.x) - (a.w + b.w) / 2
        const dy = Math.abs(a.y - b.y) - (a.h + b.h) / 2
        assert.ok(Math.max(dx, dy) >= 30, name)
      }
    }
  }
})

test('seat tracks the airframe, instruments track the pose and swaps release the old panel', (t) => {
  const labels = []
  const gradient = () => ({ addColorStop() {} })
  const context = {
    fillText: (value) => labels.push(value),
    measureText: () => ({ width: 90 }),
    createLinearGradient: gradient,
    createRadialGradient: gradient,
  }
  for (const key of [
    'arc',
    'beginPath',
    'clip',
    'ellipse',
    'fill',
    'fillRect',
    'lineTo',
    'moveTo',
    'rect',
    'restore',
    'rotate',
    'roundRect',
    'save',
    'scale',
    'stroke',
    'translate',
  ])
    context[key] = () => {}
  globalThis.document = { createElement: () => ({ getContext: () => context }) }
  t.after(() => delete globalThis.document)
  const camera = new T.PerspectiveCamera(72, 1.6, 0.16, 11500)
  const cabin = cockpit(new T.Scene())
  const s = { plane: 1, speed: 62, x: 0, z: 0 }
  const plane = new T.Group()
  plane.userData = { id: 1, livery: 'factory' }
  plane.position.y = 329
  plane.rotation.set(0.2, Math.PI / 2, -0.6, 'YXZ')
  const draw = (yaw = 0) => {
    labels.length = 0
    pilotView(camera, plane, yaw, 0)
    cabin.update(true, camera, plane, s)
    camera.updateMatrixWorld()
    cabin.updateMatrixWorld()
  }
  draw()
  for (const label of ['SUNBEAM', '08', 223, 329, '270°']) assert.ok(labels.includes(label), label)
  draw(1.1)
  assert.ok(cabin.quaternion.equals(plane.quaternion))
  assert.deepEqual(cabin.position, camera.position)
  assert.equal(labels.length, 0)
  s.speed = 50
  draw()
  assert.ok(labels.includes(180))
  const disposed = []
  for (const part of cabin.children) part.material.map?.addEventListener('dispose', () => disposed.push(part))
  plane.userData.livery = 'midnight'
  draw()
  assert.equal(disposed.length, 2)
  s.plane = plane.userData.id = 7
  camera.aspect = 390 / 844
  camera.updateProjectionMatrix()
  draw()
  assert.ok(labels.includes('GULL'))
  const screens = cabin.children.find((part) => part.material.isMeshBasicMaterial && part.material.map)
  const positions = screens.geometry.attributes.position
  for (let i = 0; i < positions.count; i++) {
    const v = new T.Vector3()
      .fromBufferAttribute(positions, i)
      .applyMatrix4(screens.matrixWorld)
      .project(camera)
    assert.ok(Math.abs(v.x) < 1 && Math.abs(v.y) < 1)
  }
  cabin.update(false)
  assert.equal(cabin.visible, false)
})
