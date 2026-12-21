import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { landmarkModel } from '../src/models.js'
import { landmarksArt } from '../src/landmarks.js'
import { daylight, dayLength } from '../src/weather.js'

test('the launch bridges retract before ignition and reset for a new approach', () => {
  const root = new T.Group()
  const update = landmarksArt.rocket(root)
  const rocket = root.getObjectByName('Rocket')
  const bridges = root.children.filter((part) => part.name === 'Access bridge')
  assert.equal(bridges.length, 2)
  const clearance = (arm) => new T.Box3().setFromObject(arm).max.x
  update(5)
  for (const arm of bridges) assert.ok(clearance(arm) > -18)
  update(9.6)
  assert.equal(rocket.getObjectByName('Exhaust').visible, false)
  for (const arm of bridges) assert.ok(clearance(arm) < -35)
  update(12)
  assert.ok(rocket.position.y > 0)
  assert.equal(rocket.getObjectByName('Exhaust').visible, true)
  update(60)
  assert.equal(rocket.visible, false)
  update(0)
  assert.ok(rocket.visible && rocket.position.y === 0)
  for (const arm of bridges) assert.ok(clearance(arm) > -18)
})

test('carousel horses alternate without hitting the platform or canopy', () => {
  const root = new T.Group()
  const update = landmarksArt.pier(root)
  const carousel = root.getObjectByName('Carousel')
  const horses = carousel.children.filter((part) => part.name === 'Horse')
  assert.equal(horses.length, 8)
  const rest = horses[0].position.y
  const down = new T.Vector3(0, -1, 0),
    up = new T.Vector3(0, 1, 0)
  const ray = new T.Raycaster()
  const platform = carousel.children.filter((part) => part.isMesh)
  const canopy = carousel.parent.children.filter((part) => part.isMesh)
  for (let i = 0; i < 32; i++) {
    update(i * 0.15)
    root.updateMatrixWorld()
    for (const horse of horses) {
      // Sample the actual ride surfaces just beside the brass pole.
      const centre = horse.localToWorld(new T.Vector3(1, 0, 0))
      ray.set(centre, down)
      const floor = ray.intersectObjects(platform)[0].point.y
      ray.set(centre, up)
      const ceiling = ray.intersectObjects(canopy)[0].point.y
      const bounds = new T.Box3().setFromObject(horse, true)
      assert.ok(bounds.min.y > floor && bounds.max.y < ceiling)
      const height = bounds.max.y - bounds.min.y
      assert.ok(height > 4 && height < 7)
    }
  }
  assert.ok((horses[0].position.y - rest) * (horses[1].position.y - rest) < 0)
})

test('waving adults stand out on the ice on both sides of each entrance', () => {
  const root = new T.Group()
  landmarksArt.ice(root)
  const banks = new Set()
  for (const bird of root.getObjectsByProperty('name', 'Penguin')) {
    const bounds = new T.Box3().setFromObject(bird, true)
    const height = bounds.max.y - bounds.min.y
    assert.ok(height >= 3.5 && height <= 5)
    const { x, z } = bird.position
    // Keep the birds on the flat snow out in front of the ice wall.
    assert.ok(Math.abs(z) > 65 && Math.hypot(Math.abs(x) - 140, Math.abs(z) - 69) < 40)
    banks.add([Math.sign(x), Math.sign(z)].join(','))
  }
  assert.equal(banks.size, 4)
})

test('Highwind clock follows the selected time even when the flight is paused', () => {
  const root = new T.Group()
  const update = landmarksArt.castle(root)
  const tip = (name) =>
    new T.Vector3(0, 1, 0).applyQuaternion(root.getObjectByName(name + ' hand').quaternion)
  update(5, daylight((dayLength * 3.5) / 24))
  assert.ok(tip('Minute').y < -0.99 && tip('Hour').x > 0.96)
  update(5, daylight(0))
  assert.ok(tip('Minute').y > 0.99 && tip('Hour').y > 0.99)
})

test('painted panels keep crisp colours and smooth normals around a closed surface', () => {
  const m = landmarkModel(new T.Group())
  m.panels(24, 2, (u, v) => [Math.cos(2 * Math.PI * u), v, Math.sin(2 * Math.PI * u)],
    (i) => i < 12 ? 0xff0000 : 0x0000ff)
  const { geometry } = m.finish().children[0]
  const { position, normal, color } = geometry.attributes
  const joins = new Map()
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(position.getZ(i)) > 1e-6) continue
    const key = [position.getX(i), position.getY(i)].join()
    if (!joins.has(key)) joins.set(key, [])
    joins.get(key).push(i)
  }
  assert.equal(joins.size, 6)
  const at = (attr, i) => new T.Vector3().fromBufferAttribute(attr, i)
  for (const pair of joins.values()) {
    assert.equal(pair.length, 2)
    const [a, b] = pair
    assert.deepEqual(at(normal, a), at(normal, b))
    assert.ok(Math.abs(normal.getX(a)) > 0.99)
    assert.deepEqual(at(color, a).add(at(color, b)).toArray(), [1, 0, 1])
  }
})

test('the pier gondolas stay upright and clear the boarding deck through a revolution', () => {
  const root = new T.Group()
  const update = landmarksArt.pier(root)
  const cars = root.getObjectsByProperty('name', 'Gondola')
  assert.equal(cars.length, 20)
  const point = new T.Vector3()
  const up = new T.Vector3(0, 1, 0)
  for (let i = 0; i < 120; i++) {
    update((2 * Math.PI * i) / (120 * 0.035))
    root.updateMatrixWorld()
    for (const car of cars) {
      assert.ok(point.copy(up).transformDirection(car.matrixWorld).dot(up) > 0.999)
      const body = car.children[0]
      if (point.setFromMatrixPosition(body.matrixWorld).y > 26) continue
      const { position } = body.geometry.attributes
      for (let k = 0; k < position.count; k++) {
        point.fromBufferAttribute(position, k).applyMatrix4(body.matrixWorld)
        // The corner posts rise another two metres above the platform.
        const x = Math.abs(point.x)
        const post = x > 11.5 && x < 12.5 && Math.abs(point.z) > 2.8
        assert.ok(point.y > (post ? 18 : 16))
      }
    }
  }
})
