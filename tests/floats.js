import assert from 'node:assert/strict'
import test from 'node:test'
import { advance, launch, landingStatus, park, startDelivery, toggleWheels } from '../src/flight.js'
import { playerGear } from '../src/gear.js'
import { contracts } from '../src/deliveries.js'
import { fields, flightSurface, height, waterLevel } from '../src/world.js'
import { valleys, volcano } from '../src/watersheds.js'

const dt = 1 / 60
function approach(x, z, heading, altitude = 14) {
  return { ...launch(-1, 6), x, z, heading, y: flightSurface(x, z) + altitude, pitch: -0.19, speed: 31 }
}
function stop(s) {
  assert.equal(landingStatus(s), 'water')
  for (let i = 0; i < 340; i++) {
    advance(s, { lift: -1, brake: true }, dt)
    if (s.afloat) assert.equal(s.y, waterLevel(s.x, s.z) + 1.85)
  }
  assert.ok(s.afloat && s.parked && !s.speed && !s.crashes)
  toggleWheels(s)
  assert.equal(playerGear(s).travel, 0)
}

test('all river systems, the alpine lake, oasis and shallow lagoon support landing, reload and departure', () => {
  const sites = valleys.map((v) => {
    const { x, z } = v.sections[30]
    return [x, z, v.alongX ? v.sign * Math.PI / 2 : 0]
  })
  sites.push([-1530, -5810, Math.PI / 2], [4540, 190, 0], [40, 6000, 0])
  assert.ok(height(40, 6000) > -12)
  for (const [x, z, heading] of sites) {
    const s = approach(x, z, heading)
    stop(s)
    const saved = JSON.parse(JSON.stringify(s))
    for (let i = 0; i < 215 && saved.afloat; i++) advance(saved, { lift: 1 }, dt)
    assert.ok(!saved.takeoff && !saved.afloat && !saved.crashes && saved.y >= s.y + 5)
    assert.equal(saved.gear.travel, 0)
  }
})

test('a sloping reach carries the floats through rollout and the pilot can turn at rest', () => {
  const s = approach(-6570, 4730, Math.PI / 2, 3)
  const initial = waterLevel(s.x, s.z)
  stop(s)
  assert.ok(s.waterLevel < initial - 1)
  const { x, z, heading } = s
  for (let i = 0; i < 60; i++) advance(s, { steer: 1 }, dt)
  assert.ok(s.heading > heading + 0.8)
  assert.equal(s.x, x)
  assert.equal(s.z, z)
})

test('waterfall lips, dry land and the lava lake do not support floats', () => {
  assert.equal(waterLevel(volcano.x, volcano.z), undefined)
  assert.equal(waterLevel(-1350, -5610), undefined)
  const lip = valleys[0].sections[770]
  assert.equal(landingStatus(approach(lip.x, lip.z, Math.PI / 2)), 'shore')
  const lava = approach(volcano.x, volcano.z, 0, 6)
  assert.equal(advance(lava, {}, dt), undefined)
  lava.y = volcano.level + 1.9
  assert.equal(advance(lava, {}, dt), 'crash')
})

test('a wheels-down or partially retracted water strike flips once, with the usual recovery', () => {
  for (const partial of [false, true]) {
    const s = { ...launch(0, 6), progress: 1, manual: true }
    toggleWheels(s)
    for (let i = 0; i < 160; i++) advance(s, {}, dt)
    assert.equal(s.gear.travel, 1)
    if (partial) {
      toggleWheels(s)
      for (let i = 0; i < 66; i++) advance(s, {}, dt)
      assert.ok(Math.abs(s.gear.travel - 0.5) < 0.001)
    }
    const { x, z, y, heading } = approach(-1350, -5810, 0, 5)
    Object.assign(s, { x, z, y, heading, speed: 32, pitch: -0.2 })
    assert.equal(landingStatus(s), 'wheelsUp')
    const traffic = { check() {}, reset() {} }
    for (let i = 0; i < 60 && !s.crashes; i++) advance(s, { brake: true, lift: -1 }, dt, traffic)
    assert.equal(traffic.impact.flipLevel, 388)
    assert.equal(s.crashes, 1)
    assert.equal(s.penalty, 4)
    assert.equal(s.progress, 1)
    assert.ok(!s.parked && !s.afloat)
    assert.equal(playerGear(s).travel, 0)
  }
})

test('Manual requires full extension for a runway and leaves retraction to the pilot', () => {
  const s = { ...launch(-1, 6), ...fields[0], heading: 0, pitch: 0, speed: 32, y: 70, manual: true }
  assert.equal(landingStatus(s), 'wheelsDown')
  toggleWheels(s)
  for (let i = 0; i < 78; i++) advance(s, { brake: true }, dt)
  const saved = JSON.parse(JSON.stringify(s))
  assert.ok(Math.abs(playerGear(saved).travel - 0.5) < 0.001)
  const unsafe = { ...s, y: 20.6, pitch: -0.05 }
  assert.equal(advance(unsafe, { brake: true }, dt), 'crash')
  for (let i = 0; i < 80; i++) advance(saved, { brake: true }, dt)
  assert.equal(landingStatus(saved), 'flare')
  Object.assign(saved, { y: 20.6, pitch: -0.03 })
  assert.equal(advance(saved, { brake: true }, dt), 'landed')
  toggleWheels(saved)
  assert.ok(saved.gear.down && !saved.afloat)
  for (let i = 0; i < 300; i++) advance(saved, { boost: true, lift: 0.6 }, dt)
  assert.ok(!saved.takeoff && saved.gear.down && saved.gear.travel === 1)
  toggleWheels(saved)
  for (let i = 0; i < 135; i++) advance(saved, {}, dt)
  assert.equal(saved.gear.travel, 0)
})

test('default floatplane gear handles both ends of every runway and retracts after takeoff', () => {
  for (const [index, field] of fields.entries()) for (const sign of [-1, 1]) {
    const plane = [6, 19, 32, 45, 58][index % 5]
    const s = { ...launch(-1, plane), ...field, z: field.z + sign * 385, y: 61, heading: sign === 1 ? 0 : Math.PI }
    assert.equal(landingStatus(s), 'clear')
    for (let i = 0; i < 300; i++) advance(s, { lift: -1, brake: true }, dt)
    assert.ok(s.parked && !s.afloat && !s.crashes && s.gear.travel === 1)
    for (let i = 0; i < 320; i++) advance(s, { lift: 1 }, dt)
    assert.ok(!s.takeoff && !s.gear.down && s.gear.travel === 0 && !s.crashes)
  }
})

test('an assisted coastal final lowers wheels over water, then retracts if the pilot lands short on water', () => {
  const field = fields[1]
  const s = approach(field.x, field.z - 950, Math.PI, 75)
  s.pitch = 0
  for (let i = 0; i < 120; i++) advance(s, { brake: true }, dt)
  assert.equal(waterLevel(s.x, s.z), 0)
  assert.ok(s.gear.down && s.gear.travel > 0 && s.gear.travel < 1)
  const saved = JSON.parse(JSON.stringify(s))
  for (let i = 0; i < 120; i++) advance(saved, { brake: true }, dt)
  assert.equal(saved.gear.travel, 1)
  assert.equal(landingStatus(saved), undefined)
  toggleWheels(saved)
  assert.equal(saved.gear.down, true)
  for (let i = 0; i < 450; i++) advance(saved, { brake: true, lift: -1 }, dt)
  assert.ok(saved.afloat && saved.parked && !saved.crashes && !saved.gear.travel)
})

test('switching to Assisted corrects the wheel selection on short final for either surface', () => {
  const water = approach(-1350, -5810, 0, 5)
  water.gear = { ...playerGear(park(launch(-1, 6), 0)) }
  water.manual = true
  assert.equal(landingStatus(water), 'wheelsUp')
  advance(water, { manual: false, brake: true }, dt)
  assert.equal(water.gear.travel, 0)
  stop(water)

  const runway = { ...launch(-1, 6), ...fields[0], manual: true, y: 29, speed: 36, heading: 0 }
  assert.equal(playerGear(runway).travel, 0)
  assert.equal(advance(runway, { manual: false, brake: true, lift: -1 }, dt), 'landed')
  assert.equal(runway.gear.travel, 1)
})

test('the amphibious gear leaves enough payload for every cargo except Heavy', () => {
  const account = { completed: 0 }
  for (const job of contracts(0, account)) {
    const start = (id) => startDelivery(launch(-1, id), account, 0, job.to, job)
    assert.ok(start(0))
    assert.equal(!!start(6), job.cargo !== 'Heavy')
  }
})
