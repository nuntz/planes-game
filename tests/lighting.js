import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { lighthouse } from '../src/airfield.js'
import { lighthouseBeam } from '../src/beacon.js'
import {
  lampIntensity,
  lightDirection,
  sceneryLayer,
  shadowPass,
  sunlight,
  updateLandingLights,
} from '../src/lighting.js'
import { conditions, daylight, dayLength, weatherLength } from '../src/weather.js'

test('landing lights follow the wings while only the glare changes with camera angle', () => {
  const camera = new T.PerspectiveCamera()
  const plane = new T.Group()
  plane.landingLights = [-2, 2].map((x) => {
    const lens = new T.Mesh(undefined, new T.MeshPhongMaterial())
    lens.add(new T.Sprite())
    lens.position.set(x, 0, -1.5)
    plane.add(lens)
    return lens
  })
  plane.position.set(-440, 45, 910)
  plane.rotation.set(-0.08, 1.3, 0.2, 'YXZ')
  plane.updateMatrixWorld()
  sunlight.lamps.value = 1
  for (const z of [-18, 18]) {
    camera.position.set(0, 4, z).applyMatrix4(plane.matrixWorld)
    updateLandingLights(plane, camera, 45)
    assert.equal(sunlight.landingPower.value, 1)
    for (const [i, lens] of plane.landingLights.entries()) {
      assert.deepEqual(
        sunlight.landingOrigins.value[i],
        lens.position.clone().applyMatrix4(plane.matrixWorld),
      )
      assert.ok(lens.material.emissiveIntensity > 0)
      assert.equal(lens.children[0].visible, z < 0)
    }
  }
  for (const [altitude, lamps, visible] of [
    [150, 1, true],
    [45, 0, true],
    [45, 1, false],
  ]) {
    plane.visible = visible
    sunlight.lamps.value = lamps
    updateLandingLights(plane, camera, altitude)
    assert.equal(sunlight.landingPower.value, 0)
    assert.ok(plane.landingLights.every((lens) => lens.material.emissiveIntensity === 0))
  }
})

test('the rotating lighthouse projection clears the lantern and sweeps the water once per revolution', () => {
  const camera = new T.PerspectiveCamera()
  const tower = lighthouse()
  const { projector, update } = lighthouseBeam(new T.Scene(), tower)
  const origin = tower.localToWorld(new T.Vector3(0, 68, 0))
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
  assert.ok(projector.near > projector.position.distanceTo(origin) + 7.2 * tower.scale.x)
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

function shadowFixture() {
  let draws = 0
  const renderer = {
    capabilities: { maxTextureSize: 2048 },
    initRenderTarget() {},
    setRenderTarget() {},
    render(scene, camera) {
      if (camera.layers.isEnabled(sceneryLayer)) draws++
    },
  }
  const pass = shadowPass(renderer, new T.Scene(), new T.PerspectiveCamera())
  const position = new T.Vector3()
  const solar = new T.Vector3(),
    lunar = new T.Vector3()
  const sky = {}
  sunlight.beaconPower.value = 0
  return {
    position,
    get draws() {
      return draws
    },
    render(time, free = false) {
      lightDirection(daylight(time, sky), sunlight.sunDir.value, solar, lunar)
      pass(position, free, time)
    },
  }
}

test('scenery shadows track the sky between draws through the whole day and midnight', () => {
  const scene = shadowFixture()
  const before = new T.Vector3(),
    after = new T.Vector3(),
    last = new T.Vector3()
  // The depth row points opposite the light in an orthographic projection.
  function readLight({ value }, v) {
    const m = value.elements
    return v.set(m[2], m[6], m[10]).normalize().negate()
  }
  const frames = dayLength * 60
  for (let i = 0; i <= frames; i++) {
    scene.position.x += 1.5
    const previousDraws = scene.draws
    scene.render((i / 60) % dayLength)
    assert.ok(scene.draws - previousDraws <= 1)
    const blend = sunlight.shadowBlend.value
    assert.ok(blend >= 0 && blend <= 1)
    readLight(sunlight.hillsMatrix, before)
    readLight(sunlight.nextMatrix, after)
    assert.ok(before.distanceTo(after) < 0.002)
    before.lerp(after, blend).normalize()
    assert.ok(before.distanceTo(sunlight.sunDir.value) < 0.00015)
    if (i) assert.ok(before.distanceTo(last) > 1e-9)
    last.copy(before)
  }
  assert.ok(scene.draws < frames / 4)
})

test('stationary time reuses both maps and abrupt scene or clock changes discard the old view', () => {
  const scene = shadowFixture()
  scene.render(200)
  scene.render(200.02)
  const blend = sunlight.shadowBlend.value
  assert.ok(blend > 0 && blend < 1)
  assert.notEqual(sunlight.hillsDepth.value, sunlight.nextDepth.value)
  scene.render(200.02)
  assert.equal(scene.draws, 2)
  assert.equal(sunlight.shadowBlend.value, blend)
  for (const [time, free] of [
    [0, false],
    [0.02, true],
    [0.04, true],
  ]) {
    if (time === 0.04) scene.position.z += 6000
    const draws = scene.draws
    scene.render(time, free)
    assert.equal(scene.draws, draws + 1)
    assert.equal(sunlight.hillsDepth.value, sunlight.nextDepth.value)
    assert.ok(sunlight.hillsMatrix.value.equals(sunlight.nextMatrix.value))
  }
})
