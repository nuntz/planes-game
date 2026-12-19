import * as T from 'three'
import test from 'node:test'
import assert from 'node:assert/strict'
import { attachGear, playerGear, trafficGear } from '../src/gear.js'
import { advance, launch, park, resetLeg } from '../src/flight.js'
import { fields } from '../src/world.js'
import { airplane, fleet } from '../src/planes.js'

const close = (value, expected, tolerance = 1e-5) =>
  assert.ok(Math.abs(value - expected) < tolerance, value + ' vs ' + expected)

test('gear deploys on either final, holds across small corrections and reverses smoothly on a go-around', () => {
  for (const sign of [-1, 1]) {
    const field = fields[0]
    const s = {
      ...launch(-1),
      x: field.x,
      z: field.z + sign * 950,
      y: 100,
      heading: sign === 1 ? 0 : Math.PI,
    }
    assert.equal(playerGear(s).travel, 0)
    s.z = field.z + sign * 900
    s.time += 1.3
    close(playerGear(s).travel, 0.5)
    const resumed = JSON.parse(JSON.stringify(s))
    close(playerGear(resumed).travel, 0.5)
    s.x += 150
    s.time += 1.3
    close(playerGear(s).travel, 1)
    s.pitch = 0.2
    s.time += 1.1
    close(playerGear(s).travel, 0.5)
    s.pitch = 0
    s.time += 1.2
    assert.equal(playerGear(s).travel, 0)
    resetLeg(s)
    assert.equal(playerGear(s).travel, 0)
  }
})

test('gear stays down on the takeoff roll and retracts after positive climb, even over the strip', () => {
  const s = park(launch(0), 0)
  assert.equal(playerGear(s).travel, 1)
  let climb
  for (let i = 0; i < 330; i++) {
    advance(s, { lift: s.takeoff || s.parked ? 1 : 0 }, 1 / 60)
    const travel = playerGear(s).travel
    if (s.y < 31) assert.equal(travel, 1)
    else {
      climb ??= s.time
      const elapsed = s.time - climb
      if (elapsed < 2.16) assert.ok(travel > 0 && travel < 1)
      if (elapsed > 2.2) assert.equal(travel, 0)
    }
  }
  assert.ok(s.time - climb > 2.2)
  assert.equal(s.gear.travel, 0)
  assert.equal(s.crashes, 0)
})

test('the flare settles first on the mains without changing the landing or clock', () => {
  const s = { ...launch(0), ...fields[0], y: 30, pitch: -0.3, speed: 36 }
  playerGear(s)
  assert.equal(advance(s, { brake: true }, 1 / 60), 'landed')
  const clock = s.time
  close(playerGear(s).altitude, 30)
  for (let i = 0; i < 30; i++) advance(s, {}, 1 / 60)
  const flare = playerGear(s)
  assert.ok(flare.pitch > 0.05 && flare.altitude > 20.6)
  for (let i = 0; i < 120; i++) advance(s, {}, 1 / 60)
  close(playerGear(s).altitude, 20.6)
  close(s.gear.pitch, 0)
  assert.equal(s.time, clock)
  assert.equal(s.y, 20.6)
})

test('a scheduled plane lowers on final, rolls and taxis with gear down and skips a missed approach', () => {
  const trip = { depart: 60, end: 230 }
  assert.equal(trafficGear(trip, 0), 1)
  assert.equal(trafficGear(trip, 61), 1)
  close(trafficGear(trip, 62.7), 0.5)
  assert.equal(trafficGear(trip, 70), 0)
  close(trafficGear(trip, 216.3), 0.5)
  assert.equal(trafficGear(trip, 220), 1)
  assert.equal(trafficGear({ ...trip, missed: true }, 228), 0)
  assert.equal(trafficGear({ ...trip, overfly: true }, 0), 0)
})

test('the doors lead the rigid legs, mains lead the nose, and the tires meet the runway at both scales', () => {
  for (const [id, scale] of [
    [0, 1],
    [0, 1.55],
    [7, 2.15],
    [10, 1.55],
  ]) {
    const p = airplane(id, true)
    p.scale.setScalar(scale)
    const animate = attachGear(p, fleet[id])
    const group = p.getObjectByName('landing gear')
    const pivots = group.children.filter((part) => part.name === 'strut')
    const [left, right, nose] = pivots
    p.position.y = 100
    animate(0.12, 0, 30)
    assert.ok(group.getObjectByName('door').rotation.z !== 0)
    close(left.rotation.z, Math.PI / 2)
    animate(0.5, 0.1, 30)
    close(left.rotation.z, -right.rotation.z)
    assert.ok(left.rotation.z > 0 && left.rotation.z < Math.abs(nose.rotation.x))
    for (const pivot of pivots) assert.deepEqual(pivot.getObjectByName('tire').scale.toArray(), [1, 1, 1])
    animate(1, 0.2, 30)
    const piston = left.children[0],
      unloaded = piston.position.y
    p.position.y = 18.68 + (scale === 1 ? 1.92 : 1.81) * scale
    p.rotation.x = 0.075
    animate(1, 0.21, 30)
    assert.ok(piston.position.y > unloaded)
    p.updateMatrixWorld()
    const bottom = (pivot) => new T.Box3().setFromObject(pivot.getObjectByName('tire'), true).min.y
    close(bottom(left), 18.68, 0.012)
    assert.ok(bottom(nose) > 18.68)
    assert.equal(nose.getObjectByName('tire').rotation.x, 0)
    p.rotation.x = 0
    animate(1, 0.22, 30)
    p.updateMatrixWorld()
    for (const pivot of pivots) {
      const tire = pivot.getObjectByName('tire')
      close(bottom(pivot), 18.68, 0.012)
      assert.notEqual(tire.rotation.x, 0)
    }
    animate(0, 3, 50)
    assert.equal(group.visible, false)
  }
})

test('fixed wheels and pontoons never gain a second set of retractable wheels', () => {
  for (const id of [1, 6, 9, 19, 45]) {
    const plane = airplane(id, true)
    assert.equal(attachGear(plane, fleet[id]), null)
    assert.equal(plane.getObjectByName('landing gear'), undefined)
  }
})
