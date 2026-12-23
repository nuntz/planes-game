import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { advance, launch } from '../src/flight.js'
import { airplane } from '../src/planes.js'
import { condensation, propWash } from '../src/aircraftWeather.js'
import { contrail } from '../src/flightEffects.js'
import { adaptiveQuality } from '../src/quality.js'
import { optics, sprayAt } from '../src/optics.js'
import { sunlight } from '../src/lighting.js'
import { regionalWeather, snowCover } from '../src/regionalWeather.js'
import { conditions, tickWeather, weatherLength, weatherStart, dayLength } from '../src/weather.js'
import { waterfalls } from '../src/waterfalls.js'
import { fields } from '../src/world.js'

test('Auto can shed and restore optics without resizing the rest of the scene', () => {
  const quality = adaptiveQuality(false)
  let clock = 0
  quality.sample(clock)
  function sample(count, delta) {
    for (let i = 0; i < count; i++) quality.sample((clock += delta))
  }
  assert.ok(quality.optics)
  sample(50, 40)
  assert.ok(quality.high && !quality.optics)
  sample(100, 20)
  assert.ok(quality.high && !quality.optics)
  sample(625, 16)
  assert.ok(quality.high && quality.optics)
  sample(100, 40)
  assert.ok(!quality.high && !quality.optics)
  assert.equal(adaptiveQuality(true).optics, false)
})

test('a wet strip dries after a front, even across a reload', () => {
  const clock = { dayTime: 0, weatherTime: weatherStart('Showers') }
  const sky = tickWeather(clock, 0.1)
  assert.equal(sky.wetness, 1)
  clock.weatherTime = 0
  tickWeather(clock, 15, sky)
  assert.equal(sky.rain, 0)
  assert.ok(sky.wetness > 0 && sky.wetness < 1)
  assert.equal(conditions(JSON.parse(JSON.stringify(clock))).wetness, sky.wetness)
  assert.equal(tickWeather(clock, 25).wetness, 0)
})

test('light shafts survive reduced motion, moving refraction and lens water do not', () => {
  const { uniforms: u, update } = optics()
  const camera = new T.PerspectiveCamera()
  camera.position.set(fields[0].x, 26, fields[0].z)
  const player = airplane(7, true)
  for (const x of [-2.24, 2.24]) {
    const motor = new T.Object3D()
    motor.position.set(x, -0.49, 0.932)
    motor.name = 'core'
    player.add(motor)
  }
  player.position.copy(camera.position)
  player.updateMatrixWorld()
  const sky = conditions({ dayTime: 440, weatherTime: 0 })
  const s = launch(-1, 7)
  const old = sunlight.solar.value.clone()
  sunlight.solar.value.set(0, 0.6, -0.8)
  const step = (options = {}, dt = 0.1) =>
    update(camera, player, s, sky, dt, { enabled: true, motion: true, snow: 0, ...options })
  try {
    step()
    assert.ok(u.heat.value.x > 0 && u.shafts.value > 0)
    assert.equal(u.exhaustCount.value, 2)
    sky.rain = 1
    step()
    assert.equal(u.droplets.value, 1)
    s.cell = 1
    step()
    assert.equal(u.droplets.value, 2)
    step({ motion: false })
    assert.equal(u.droplets.value, 0)
    s.cell = 0
    step()
    sky.rain = 0
    step({}, 1)
    assert.ok(u.droplets.value > 0 && u.droplets.value < 1)
    step({}, 2.1)
    assert.equal(u.droplets.value, 0)
    sky.rain = 1
    step({ snow: 1 })
    assert.equal(u.droplets.value, 0)
    step({ motion: false })
    assert.equal(u.droplets.value + u.heat.value.length() + u.exhaustCount.value, 0)
    assert.ok(u.shafts.value > 0)
    step({ enabled: false })
    assert.equal(u.droplets.value + u.heat.value.length() + u.exhaustCount.value + u.shafts.value, 0)
  } finally {
    sunlight.solar.value.copy(old)
  }
})

test('low passes disturb open water, and only nearby moving aircraft catch spray', () => {
  const scene = new T.Scene()
  const wash = propWash(scene)
  const plane = airplane(0, true)
  const s = launch(-1)
  plane.position.set(0, 7, 450)
  wash(plane, s, true)
  assert.ok(sunlight.wash.value.z > 0 && scene.children[0].visible)
  assert.ok(sprayAt(plane.position, 62) > 0)
  assert.equal(sprayAt(plane.position, 0), 0)
  plane.position.y = 24
  wash(plane, s, true)
  assert.equal(sunlight.wash.value.z, 0)
  assert.equal(sprayAt(plane.position, 62), 0)
  for (const pool of waterfalls) assert.equal(sprayAt(pool, 61), 1)
})

test('jet condensation pulses once per full boost and expands in humid air', () => {
  const draw = condensation()
  const plane = airplane(3, true)
  const s = { ...launch(-1, 3), y: 720, speed: 104 }
  advance(s, { boost: 0.8 }, 0.02)
  assert.equal(s.condensedAt, undefined)
  advance(s, { boost: 1 }, 0.02)
  const start = s.condensedAt
  assert.ok(Number.isFinite(start))
  for (let i = 0; i < 10; i++) advance(s, { boost: 1 }, 0.02)
  draw(plane, s, { rain: 0, mist: 0 }, true)
  const cone = plane.children.at(-1)
  assert.ok(cone.visible)
  const radius = cone.scale.x
  draw(plane, s, { rain: 0.6, mist: 1 }, true)
  assert.ok(cone.scale.x > radius)
  for (let i = 0; i < 40; i++) advance(s, { boost: 1 }, 0.02)
  assert.equal(s.condensedAt, start)
  draw(plane, s, { rain: 0, mist: 0 }, true)
  assert.equal(cone.visible, false)
})

test('high contrails drift with accumulated wind and reset at cuts and low altitude', () => {
  const scene = new T.Scene()
  const draw = contrail(scene)
  const plane = new T.Group()
  const sky = { driftX: 0, driftZ: 0 }
  const step = () => {
    plane.updateMatrixWorld()
    draw(plane, sky)
  }
  plane.position.y = 810
  step()
  const mesh = scene.children[0]
  const path = mesh.geometry.attributes.position
  assert.ok(path.getZ(32) > 1000)
  sky.driftX = 10
  step()
  assert.ok(path.getX(32) > 9)
  plane.position.x = 800
  step()
  assert.equal(path.getX(32), 800)
  plane.position.y = 150
  step()
  assert.equal(mesh.visible, false)
})

test('local weather follows polar boundaries, alpine elevation, wind and dusk', () => {
  assert.equal(snowCover({ x: -6000, y: 30, z: -6000 }), 1)
  assert.equal(snowCover({ x: 0, y: 30, z: -6000 }), 0)
  assert.equal(snowCover({ x: 0, y: 610, z: -6000 }), 1)
  const scene = new T.Scene()
  const update = regionalWeather(scene)
  const [flakes, gusts, flies] = scene.children
  const camera = new T.PerspectiveCamera()
  camera.position.set(4510, 38, 112)
  update(camera, conditions({ dayTime: dayLength * 0.75, weatherTime: 0 }), true)
  assert.ok(!flakes.visible && !gusts.visible && flies.visible && flies.geometry.drawRange.count > 0)
  update(camera, conditions({ dayTime: 400, weatherTime: weatherLength }), true)
  assert.ok(!flies.visible && gusts.visible && gusts.geometry.drawRange.count > 0)
  camera.position.set(-1350, 730, -5320)
  update(camera, conditions({ dayTime: 400, weatherTime: weatherStart('Showers') }), true)
  assert.ok(flakes.visible && gusts.visible && gusts.geometry.drawRange.count > 0)
})
