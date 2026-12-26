import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { contactShadows, footprint } from '../src/contactShadows.js'
import { renderLayers } from '../src/renderLayers.js'
import { coastLayer } from '../src/reflections.js'
import { lighthouses } from '../src/airfield.js'
import { lighthouseBeam } from '../src/beacon.js'
import {
  lampIntensity,
  lightDirection,
  sceneryLayer,
  shadowPass,
  sunlight,
  updateLandingLights,
} from '../src/lighting.js'
import { conditions, daylight, dayLength, weatherStart } from '../src/weather.js'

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

test('all three lighthouses sweep the same circle at sea level once every 15 seconds', () => {
  const camera = new T.PerspectiveCamera()
  const towers = lighthouses()
  assert.equal(towers.length, 3)
  const { projector, update } = lighthouseBeam(new T.Scene(), towers)
  for (const tower of towers) {
    assert.equal(tower.geometry, towers[0].geometry)
    assert.ok(tower.scale.equals(towers[0].scale))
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
    assert.ok(sunlight.lantern.value.equals(origin))
    const hit = axis.at(sea, new T.Vector3())
    assert.ok(Math.abs(Math.hypot(hit.x - origin.x, hit.z - origin.z) - 540) < 1e-6)
    const opposite = direction(7.5)
    assert.ok(Math.hypot(first.x + opposite.x, first.z + opposite.z) < 1e-6 && opposite.y < 0)
    assert.ok(first.distanceTo(direction(15)) < 1e-6)
  }
})

test('the shared projection fades through a handover while both distant lanterns stay lit', () => {
  const towers = lighthouses()
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera()
  const { update } = lighthouseBeam(scene, towers)
  const [bay, west] = towers.map((tower) => tower.localToWorld(tower.userData.lantern.clone()))
  sunlight.lamps.value = 1
  function sample(fraction) {
    camera.position.lerpVectors(bay, west, fraction)
    update(camera, 0, { mist: 0 })
    return sunlight.beaconPower.value
  }
  const approach = sample(0.48)
  assert.ok(approach > sample(0.49) && sunlight.lantern.value.equals(bay))
  assert.ok(sample(0.5) < 1e-8)
  assert.equal(
    scene.children.filter((child) => child.visible && child.geometry.type === 'CylinderGeometry').length,
    2,
  )
  assert.ok(sample(0.51) > 0 && sunlight.lantern.value.equals(west))
})

test('the beacon fades in at dusk, loses reach in mist and turns off by day or far from the bay', () => {
  const camera = new T.PerspectiveCamera()
  const scene = new T.Scene()
  const towers = lighthouses()
  camera.position.copy(towers[0].position)
  const { update } = lighthouseBeam(scene, towers)
  function sample(hour, weather = 'Clear') {
    const sky = conditions({ dayTime: (dayLength * hour) / 24, weatherTime: weatherStart(weather) })
    sunlight.lamps.value = lampIntensity(sky)
    update(camera, 0, sky)
    return sunlight.beaconPower.value
  }
  assert.equal(sample(10), 0)
  assert.ok(scene.children.every((child) => !child.visible))
  const dusk = sample(18)
  assert.ok(dusk > 0 && dusk < sample(0))
  const clear = sunlight.beaconRange.value
  assert.ok(sample(10, 'Mist') > 0)
  assert.ok(sunlight.beaconRange.value < clear)
  camera.position.x += 3500
  assert.equal(sample(0), 0)
  assert.ok(scene.children.every((child) => !child.visible))
})

test('cloud lighting and shadows follow the visible disc at each time preset', () => {
  const solar = new T.Vector3(),
    lunar = new T.Vector3(),
    light = new T.Vector3()
  for (const hour of [6, 10, 18, 0]) {
    lightDirection(daylight((hour * dayLength) / 24), light, solar, lunar)
    const disc = hour === 0 ? lunar : solar
    assert.ok(disc.y > 0.1)
    assert.ok(Math.abs(disc.length() - 1) < 1e-6)
    // Shadow elevation is bounded at the horizon, but the azimuth should
    // stay within a degree of the sun or moon.
    const azimuth = (v) => Math.atan2(v.x, -v.z)
    assert.ok(Math.abs(azimuth(light) - azimuth(disc)) < Math.PI / 180)
  }
})

function shadowFixture() {
  let draws = 0,
    closeDraws = 0
  const renderer = {
    capabilities: { maxTextureSize: 2048 },
    initRenderTarget() {},
    setRenderTarget() {},
    render(scene, camera) {
      if (!camera.layers.isEnabled(sceneryLayer)) return
      if (camera.right - camera.left > 1000) draws++
      else closeDraws++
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
    get closeDraws() {
      return closeDraws
    },
    render(time, free = false, ground = 0) {
      lightDirection(daylight(time, sky), sunlight.sunDir.value, solar, lunar)
      pass(position, free, time, ground)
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

test('a full shadow interval uses just the new landscape map', () => {
  const scene = shadowFixture()
  scene.render(200)
  const previous = sunlight.hillsDepth.value
  scene.render(200.2)
  assert.notEqual(sunlight.hillsDepth.value, previous)
  assert.equal(sunlight.hillsDepth.value, sunlight.nextDepth.value)
  assert.equal(sunlight.shadowBlend.value, 0)
})

test('close scenery refreshes moving casters even while the wide map is reused', () => {
  const scene = shadowFixture()
  scene.position.set(100, 815, 320)
  scene.render(346, false, 740)
  const tex = sunlight.closeDepth.value
  assert.notEqual(tex, sunlight.hillsDepth.value)
  assert.equal(tex.image.width, 2048)
  assert.equal(sunlight.closeStrength.value, 1)
  const point = new T.Vector3(100, 740, 320).applyMatrix4(sunlight.closeMatrix.value)
  assert.ok(Math.max(Math.abs(point.x), Math.abs(point.y)) <= 1 / 2048)
  assert.ok(Math.abs(point.z) < 0.76)
  scene.render(346, false, 740)
  assert.equal(scene.draws, 1)
  assert.equal(scene.closeDraws, 2)
  assert.equal(sunlight.closeDepth.value, tex)
  scene.render(346, false, 560)
  assert.ok(sunlight.closeStrength.value > 0 && sunlight.closeStrength.value < 1)
  scene.render(346, false, 450)
  assert.equal(scene.closeDraws, 3)
  assert.equal(sunlight.closeStrength.value, 0)
  assert.equal(sunlight.closeDepth.value, sunlight.hillsDepth.value)
  scene.render(346, false, 740)
  assert.equal(sunlight.closeDepth.value, tex)
})

test('the close map keeps world points on whole texel steps at a fixed light angle', () => {
  const scene = shadowFixture()
  const point = new T.Vector3(18, 7, -42)
  const sample = (x, z) => {
    scene.position.set(x, 60, z)
    scene.render(350)
    return point.clone().applyMatrix4(sunlight.closeMatrix.value).multiplyScalar(1024)
  }
  const origin = sample(0, 0)
  for (let i = 1; i <= 180; i++) {
    const delta = sample(i * 0.37, -i * 0.29).sub(origin)
    for (const step of [delta.x, delta.y]) assert.ok(Math.abs(step - Math.round(step)) < 1e-6)
  }
})

test('Light skips close draws and switching back to High restores the sampler', () => {
  const scene = shadowFixture()
  const rich = sunlight.rich.value
  try {
    for (const high of [false, true, false, true]) {
      sunlight.rich.value = high
      const previous = scene.closeDraws
      scene.render(200)
      assert.equal(scene.closeDraws - previous, Number(high))
      assert.equal(sunlight.closeDepth.value === sunlight.hillsDepth.value, !high)
    }
  } finally {
    sunlight.rich.value = rich
  }
})

test('secondary views share visible branches without reparenting or duplicating nested meshes', () => {
  const scene = new T.Scene(), parent = new T.Group()
  const hull = new T.Mesh(), child = new T.Mesh(), trees = new T.InstancedMesh(undefined, undefined, 1)
  scene.matrixWorldAutoUpdate = false
  scene.add(trees, parent, new T.Mesh())
  parent.add(hull)
  hull.add(child)
  parent.position.x = 100
  child.position.x = 2
  trees.layers.enable(sceneryLayer)
  hull.layers.enable(sceneryLayer)
  child.layers.enable(coastLayer)
  footprint(child, 2, 3)
  const { layers, footprints, updateLayers } = renderLayers()
  updateLayers(scene)
  assert.deepEqual(layers.children, [hull, trees])
  assert.deepEqual(footprints, [child])
  assert.equal(child.matrixWorld.elements[12], 102)
  assert.equal(hull.parent, parent)
  parent.visible = false
  updateLayers(scene)
  assert.deepEqual(layers.children, [trees])
  assert.equal(footprints.length, 0)
  parent.visible = true
  parent.position.x = 200
  hull.layers.disable(sceneryLayer)
  scene.remove(trees)
  updateLayers(scene)
  assert.deepEqual(layers.children, [child])
  assert.equal(child.matrixWorld.elements[12], 202)
})

test('contact shadows follow visible nearby bodies and keep rolling hulls on the water', () => {
  const scene = new T.Scene(),
    eye = new T.Vector3()
  const update = contactShadows(scene)
  const [batch] = scene.children
  const fleet = new T.Group(),
    boat = new T.Group(),
    car = new T.Group()
  scene.add(fleet, car)
  fleet.add(boat)
  fleet.position.x = 75
  boat.position.set(3, 1.2, 6)
  boat.rotation.set(0.14, 1.26, 0.07)
  footprint(boat, 6, 18, { water: true })
  car.rotation.x = -0.2
  footprint(car, 4, 7)
  scene.updateMatrixWorld()
  update(eye)
  assert.equal(batch.count, 2)
  const matrix = new T.Matrix4()
  batch.getMatrixAt(0, matrix)
  assert.equal(matrix.elements[12], 78)
  for (const i of [1, 9]) assert.equal(matrix.elements[i], 0)
  assert.ok(Math.abs(matrix.elements[13]) < 0.05)
  batch.getMatrixAt(1, matrix)
  assert.ok(matrix.elements[9] > 1)
  fleet.visible = false
  update(eye)
  assert.equal(batch.count, 1)
  car.position.x = 500
  scene.updateMatrixWorld()
  update(eye)
  assert.equal(batch.visible, false)
})
