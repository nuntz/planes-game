import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cloudShapes, extent, origin } from '../src/cloudShapes.js'
import { cloudLayer } from '../src/clouds.js'
import { sunlight } from '../src/lighting.js'

test('every cloud has a dense core and a clear border on all six faces of its texture cell', () => {
  const { sample, texture } = cloudShapes()
  assert.ok(texture.image.data.byteLength <= 3 * 1024 * 1024)
  for (let id = 0; id < 8; id++) {
    const offset = origin(id)
    assert.ok(sample(offset, 48, 12, 32) > 3)
    for (const axis of ['x', 'y', 'z']) {
      const p = new T.Vector3(48, 12, 32)
      for (const edge of [0.5, extent[axis] - 0.5]) {
        p[axis] = edge
        assert.equal(sample(offset, p.x, p.y, p.z), -8)
      }
    }
  }
  assert.ok(sample(origin(0), 48, 45, 32) < 0)
  assert.ok(sample(origin(7), 48, 45, 32) > 0)
})

test('a shower lowers the cloud base smoothly and follows the wind across both world seams', () => {
  const cover = cloudLayer(new T.Scene())
  const point = new T.Vector3(-1689, 890, -4040)
  const sky = { driftX: 0, driftZ: 0, rain: 0 }
  let last = cover(point, 0, sky)
  assert.equal(last, 0)
  for (let i = 1; i <= 80; i++) {
    sky.rain = i / 80
    const value = cover(point, i, sky)
    assert.ok(Math.abs(value - last) < 0.06)
    last = value
  }
  assert.ok(last > 0.9)
  sky.driftX = 213
  sky.driftZ = -565
  point.x += sky.driftX - 16000
  point.z += sky.driftZ + 16000
  assert.ok(Math.abs(cover(point, 81, sky) - last) < 1e-6)
  point.y = 70
  assert.equal(cover(point, 82, sky), 0)
})

test('cloud shadows occupy both altitude bands and cover the Alpine approach bank', () => {
  cloudLayer(new T.Scene())
  const { data, width } = sunlight.cloudMask.value.image
  const at = (n) => (Math.floor((n * width) / 16000) + width) % width
  assert.ok(data[2 * (at(-1689) + width * at(-4117))] > 180)
  for (const band of [0, 1]) {
    assert.ok(data.some((v, i) => i % 2 === band && v === 0))
    assert.ok(data.some((v, i) => i % 2 === band && v > 200))
  }
})
