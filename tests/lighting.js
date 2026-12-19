import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { lighthouse } from '../src/airfield.js'
import { lighthouseBeam } from '../src/beacon.js'
import { lampIntensity, sceneryLayer, sunlight } from '../src/lighting.js'
import { conditions, dayLength, weatherLength } from '../src/weather.js'

test('the rotating lighthouse projection clears the lantern and sweeps the water once per revolution', () => {
  const camera = new T.PerspectiveCamera()
  const tower = lighthouse()
  const { projector, update } = lighthouseBeam(new T.Scene(), tower)
  const origin = tower.position.clone().add(new T.Vector3(0, 68, 0))
  camera.position.copy(origin).add(new T.Vector3(-260, 30, 100))
  sunlight.lamps.value = 1
  const direction = (time) => {
    update(camera, time, { mist: 0 })
    return projector.getWorldDirection(new T.Vector3())
  }
  const first = direction(0)
  assert.ok(projector.layers.isEnabled(sceneryLayer))
  const axis = new T.Ray(projector.position, first)
  assert.ok(axis.distanceToPoint(origin) < 1e-6)
  assert.ok(projector.near > projector.position.distanceTo(origin) + 7.2)
  const sea = axis.distanceToPlane(new T.Plane(new T.Vector3(0, 1, 0), 0))
  assert.ok(sea > projector.near && sea < sunlight.beaconRange.value)
  const opposite = direction(7.5)
  assert.ok(first.dot(opposite) < -0.95 && opposite.y < 0)
  assert.ok(first.distanceTo(direction(15)) < 1e-6)
})

test('the beacon fades in at dusk, loses reach in mist and turns off by day or far from the bay', () => {
  const camera = new T.PerspectiveCamera()
  const scene = new T.Scene()
  const tower = lighthouse()
  camera.position.copy(tower.position)
  const { update } = lighthouseBeam(scene, tower)
  function sample(hour, weather = 0) {
    const sky = conditions({ dayTime: (dayLength * hour) / 24, weatherTime: weatherLength * weather })
    sunlight.lamps.value = lampIntensity(sky)
    update(camera, 0, sky)
    return sunlight.beaconPower.value
  }
  assert.equal(sample(10), 0)
  assert.ok(scene.children.every((child) => !child.visible))
  const dusk = sample(18)
  assert.ok(dusk > 0 && dusk < sample(0))
  const clear = sunlight.beaconRange.value
  assert.ok(sample(10, 4) > 0)
  assert.ok(sunlight.beaconRange.value < clear)
  camera.position.x += 3500
  assert.equal(sample(0), 0)
  assert.ok(scene.children.every((child) => !child.visible))
})
