import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cloudShapes, extent, origin } from '../src/cloudShapes.js'
import { cloudLayer } from '../src/clouds.js'
import { cloudPass } from '../src/cloudMaterial.js'
import { coastLayer } from '../src/reflections.js'
import { sunlight } from '../src/lighting.js'

test('cloud depth omits low scenery only when all sampled rays point above the horizon', () => {
  const camera = new T.PerspectiveCamera(56, 16 / 9, 0.32, 11500)
  camera.position.y = 300
  camera.rotation.z = 0.5
  camera.updateMatrixWorld()
  const clouds = new T.InstancedMesh(undefined, new T.ShaderMaterial(), 1)
  clouds.material.uniforms = { terrain: {}, clearRadius: {}, imageSize: { value: new T.Vector2() } }
  const render = cloudPass(new T.Scene(), clouds)
  const world = new T.Scene()
  const low = new T.Mesh(new T.BoxGeometry(5, 5, 5))
  const peak = new T.Mesh(new T.BoxGeometry(5, 750, 5))
  for (const part of [low, peak]) {
    part.layers.enable(coastLayer)
    part.position.z = -1200
    world.add(part)
  }
  world.updateMatrixWorld()
  let drawn
  const renderer = {
    sortObjects: true,
    getDrawingBufferSize: size => size.set(1920, 1080),
    setRenderTarget() {},
    getClearAlpha: () => 1,
    setClearAlpha() {},
    render(scene) {
      if (scene.overrideMaterial) drawn = scene.children.slice()
    },
  }
  const rich = sunlight.rich.value, night = sunlight.night.value
  function draw(height, darkness = 0) {
    sunlight.night.value = darkness
    clouds.setMatrixAt(0, new T.Matrix4().makeTranslation(0, height, -1500))
    render(renderer, camera, 15, world)
    assert.ok(renderer.sortObjects && camera.layers.mask === 1 && !world.overrideMaterial)
    return drawn
  }
  try {
    sunlight.rich.value = true
    assert.deepEqual(draw(800), [peak])
    assert.deepEqual(draw(250), [low, peak])
    assert.deepEqual(draw(340), [low, peak])
    assert.deepEqual(draw(800, 1), [low, peak])
    assert.deepEqual(draw(800), [peak])
  } finally {
    sunlight.rich.value = rich
    sunlight.night.value = night
  }
})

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
