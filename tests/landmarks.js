import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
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
  for (let i = 0; i < 32; i++) {
    update(i * 0.15)
    root.updateMatrixWorld()
    for (const horse of horses) {
      const bounds = new T.Box3().setFromObject(horse)
      assert.ok(bounds.min.y > 14 + 3.6 * 0.28 && bounds.max.y < 14 + 22.5 * 0.28)
    }
  }
  assert.ok((horses[0].position.y - 10.5) * (horses[1].position.y - 10.5) < 0)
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
