import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { height, flightSurface, nearStreet } from '../src/world.js'
import { valleys, reach, volcano } from '../src/watersheds.js'
import { fumaroles, mainVent, lavaBed } from '../src/caldera.js'
import { nearRoute } from '../src/routes.js'
import { fishingGrounds, shipping } from '../src/shipping.js'
import { cloudLayer } from '../src/clouds.js'
import { sunlight } from '../src/lighting.js'

test('each channel runs downhill between dry banks and reaches navigable sea', () => {
  for (const v of valleys) {
    let previous = Infinity
    let falls = false
    for (const p of v.sections) {
      const { x, z, y, width, d } = p
      const label = v.name + ' at ' + d + ' m'
      assert.ok(y <= previous && y >= 0, label)
      previous = y
      falls ||= p.slope > 1
      assert.equal(reach(x, z).y, y, label)
      if (d > 40) assert.ok(height(x, z) < y - 5, label)
      assert.ok(!nearStreet(x, z, width + 75) && !nearRoute(x, z, width + 75), label)
      if (y > 0)
        for (const sign of [-1, 1]) {
          const off = (width + 20) * sign
          const bank = height(x + (v.alongX ? 0 : off), z + (v.alongX ? off : 0))
          assert.ok(bank > y + Math.min(y, 4), label)
        }
    }
    assert.ok(falls, v.name)
    const sea = v.sections.at(-1)
    assert.equal(sea.y, 0)
    assert.ok(
      height(sea.x + v.sign * (v.alongX ? 100 : 0), sea.z + v.sign * (v.alongX ? 0 : 100)) < -12,
      v.name,
    )
  }
})

test('the caldera has a sunken floor and a low entrance from the south', () => {
  const { x, z, level } = volcano
  assert.ok(height(x, z) < level)
  assert.ok(height(x, z - 251) > 700)
  for (let d = 0; d < 1000; d += 5) assert.ok(height(x, z + d) < 690)
})

test('the lava lake ends inside the wall and the high rim clears the published crossing altitude', () => {
  const { x, z, level, lakeRadius } = volcano
  assert.ok(height(mainVent.x, mainVent.z) < level)
  assert.equal(flightSurface(mainVent.x, mainVent.z), level)
  for (let a = 0; a < 2 * Math.PI; a += 0.012) {
    const at = (r) => height(x + r * Math.cos(a), z + r * Math.sin(a))
    assert.ok(at(lakeRadius) > level)
    for (let r = lakeRadius; r < 360; r += 5) assert.ok(at(r) < 850)
  }
})

test('secondary vents emerge from open lava channels on the flanks', () => {
  assert.ok(fumaroles.length > 0)
  for (const { x, z } of fumaroles) {
    assert.ok(lavaBed(x - volcano.x, z - volcano.z) > 0.66)
    assert.ok(height(x, z) > 0)
    assert.ok(Math.hypot(x - volcano.x, z - volcano.z) > volcano.lakeRadius)
  }
})

test('trawler courses and dolphin pods stay in open water', () => {
  for (const [x, z] of fishingGrounds) {
    for (let angle = 0; angle < Math.PI * 2; angle += 0.02)
      for (const [u, v] of [
        [297, 191],
        [128, 128],
        [156, 156],
      ])
        assert.ok(height(x + u * Math.sin(angle), z + v * Math.cos(angle)) < -12)
  }
})

test('trawler wakes turn with the bow and stay flat through roll and replay seeks', () => {
  const boats = []
  shipping((x, y, z, radius, label, build) => {
    if (label !== 'Fishing boat') return
    const root = new T.Group()
    const update = build(root)
    const boat = boats.at(-1)
    const trail = root.children.find((o) => o.userData.effect && !o.isInstancedMesh)
    const { position } = trail.geometry.attributes
    const middle = (i) => new T.Vector3().fromBufferAttribute(position, i)
      .lerp(new T.Vector3().fromBufferAttribute(position, i + 1), 0.5)
    update(5)
    const first = position.array.slice()
    for (const t of [52, 126, 5]) {
      update(t)
      const heading = new T.Vector3(Math.cos(boat.rotation.y), 0, -Math.sin(boat.rotation.y))
      const bow = middle(0).sub(boat.position)
      assert.ok(bow.dot(heading) > 10)
      assert.ok(middle(position.count - 2).sub(boat.position).dot(heading) < -50)
      for (let i = 0; i < position.count; i++) assert.ok(Math.abs(position.getY(i) - 0.14) < 0.001)
    }
    assert.deepEqual(position.array, first)
  }, boats)
  assert.equal(boats.length, fishingGrounds.length)
})

test('the camera can enter a cloud, follow it in wind and leave it again', () => {
  const scene = new T.Scene()
  const density = cloudLayer(scene)
  const camera = new T.Vector3(-1689, 1042, -4040)
  const sky = { driftX: 0, driftZ: 0, rain: 0 }
  assert.equal(density(camera, 0, sky), 1)
  camera.x += 16120
  sky.driftX = 120
  assert.equal(density(camera, 0, sky), 1)
  camera.y = 60
  assert.equal(density(camera, 0, sky), 0)
  assert.equal(sunlight.flash.value, 0)
  sky.rain = 1
  density(camera, 4.29, sky)
  assert.ok(sunlight.flash.value > 0)
  density(camera, 5, sky)
  assert.equal(sunlight.flash.value, 0)
})
