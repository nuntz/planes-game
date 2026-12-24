import * as T from 'three'
import test from 'node:test'
import assert from 'node:assert/strict'
import { attachGear, playerGear, trafficGear } from '../src/gear.js'
import { advance, launch, park, resetLeg, touchdownAge } from '../src/flight.js'
import { fields } from '../src/world.js'
import { airplane, attachPropellers, fleet } from '../src/planes.js'
import { airfield } from '../src/airfield.js'
import { contactShadows } from '../src/contactShadows.js'

const close = (value, expected, tolerance = 1e-5) =>
  assert.ok(Math.abs(value - expected) < tolerance, value + ' vs ' + expected)

test('all parked aircraft rest on the apron and keep the runway clear', () => {
  for (const [i, field] of fields.entries()) {
    const base = airfield(field, i)
    const parked = base.children.filter((p) => p.userData.obstacle === 'Parked plane')
    assert.equal(parked.length, 5)
    base.updateMatrixWorld()
    for (const plane of parked) {
      const box = new T.Box3().setFromObject(plane, true)
      close(box.min.y, 18.595, 0.02)
      assert.ok(box.max.x < field.x - 30)
    }
  }
})

test('a twin prop spins up, coasts to a stop and shows solid blades at rest', () => {
  const plane = airplane(2, true)
  const spin = attachPropellers(plane)
  spin(0, 0)
  const blades = plane.children.slice(1)
  assert.equal(blades.length, 2)
  spin(0.1, 1)
  for (const blade of blades) assert.ok(blade.material.opacity < 1)
  const angle = blades[0].rotation.z
  spin(0.05, 0)
  assert.notEqual(angle, blades[0].rotation.z)
  for (let j = 0; j < 150; j++) spin(1 / 60, 0)
  for (const blade of blades) {
    const stopped = blade.rotation.z
    spin(0.1, 0)
    assert.equal(blade.rotation.z, stopped)
    assert.equal(blade.material.opacity, 1)
    assert.equal(blade.children[0].visible, false)
  }
})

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
  const late = { ...trip, missed: true, missedAt: 229 }
  assert.equal(trafficGear(late, 229), 1)
  const next = { start: 230, depart: 244, end: 400, overfly: true, overflyAt: 229 }
  close(trafficGear(next, 230.1), 0.5)
  assert.equal(trafficGear(next, 232), 0)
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

test('fixed wheels never gain a second set of retractable wheels', () => {
  for (const { id } of fleet.filter(({ frame }) => [1, 9, 12].includes(frame))) {
    const plane = airplane(id, true)
    assert.equal(attachGear(plane, fleet[id]), null)
    assert.equal(plane.getObjectByName('landing gear'), undefined)
  }
})

test('gliders rest on the monowheel, tailwheel and one tip, then lift the wing before the tail', () => {
  for (const spec of fleet.filter((p) => p.propulsion === 'glider')) {
    const s = park(launch(-1, spec.id), 0)
    const plane = airplane(spec.id, true)
    const gear = attachGear(plane, spec)
    const group = plane.getObjectByName('landing gear')
    const scene = new T.Scene()
    const shadows = contactShadows(scene)
    const [batch] = scene.children
    scene.add(plane)
    const tires = group.getObjectsByProperty('name', 'tire')
    assert.equal(tires.length, 1)
    const [wheel] = tires
    const poseAt = (speed) => {
      for (let i = 0; s.speed < speed; i++) {
        assert.ok(i < 120)
        advance(s, { lift: 1 }, 1 / 60)
      }
      const pose = playerGear(s)
      plane.position.y = pose.altitude
      plane.rotation.set(pose.pitch, 0, -pose.bank, 'YXZ')
      gear(pose.travel, pose.time, s.speed)
      plane.updateMatrixWorld()
      shadows(plane.position)
      close(new T.Box3().setFromObject(wheel, true).min.y, 18.68, 0.012)
      close(wheel.getWorldPosition(new T.Vector3()).x, 0, 0.14)
      // Measure actual vertices of the fixed gear baked into the airframe.
      const points = plane.children[0].geometry.attributes.position
      const point = new T.Vector3()
      let wing = Infinity, tail = Infinity
      for (let i = 0; i < points.count; i++) {
        point.fromBufferAttribute(points, i)
        const { x, z } = point
        const y = point.applyMatrix4(plane.matrixWorld).y
        if (x > 5) wing = Math.min(wing, y)
        if (z > 3) tail = Math.min(tail, y)
      }
      return { wing, tail }
    }
    const parked = poseAt(0)
    assert.equal(batch.count, 3)
    close(parked.wing, 18.68, 0.015)
    close(parked.tail, 18.68, 0.01)
    const level = poseAt(10)
    assert.equal(batch.count, 2)
    assert.ok(level.wing > 19.4)
    close(level.tail, 18.68, 0.01)
    assert.ok(poseAt(23).tail > 19)
    assert.equal(batch.count, 1)
    assert.notEqual(wheel.rotation.x, 0)
    const height = () => wheel.getWorldPosition(new T.Vector3()).y
    const down = height()
    gear(0.6, 2, 40, false)
    const halfway = height()
    gear(0.15, 3, 40, false)
    assert.ok(height() > halfway && halfway > down)
    const [left, right] = group.getObjectsByProperty('name', 'door')
    assert.ok(left.rotation.z < 0)
    close(left.rotation.z, -right.rotation.z)
    gear(0, 4, 40, false)
    assert.ok(!group.visible)
  }
})

test('a full manual rotation clears even the longest glider tail', () => {
  const spec = fleet.find((p) => p.name === 'Sirocco')
  const plane = airplane(spec.id, true)
  for (const dt of [1 / 30, 1 / 60, 1 / 120]) {
    const s = park(launch(-1, spec.id), 0)
    while (s.y < 25) {
      assert.ok(s.time < 6)
      advance(s, { manual: true, boost: true, lift: 1 }, dt)
      if (s.takeoff) continue
      const pose = playerGear(s)
      plane.position.y = pose.altitude
      plane.rotation.x = pose.pitch
      plane.updateMatrixWorld()
      assert.ok(new T.Box3().setFromObject(plane, true).min.y > 18.68)
    }
  }
})

test('the glider flares onto the main wheel and settles onto a tip as it stops', () => {
  const s = { ...launch(-1, 4), ...fields[0], heading: 0, y: 30, pitch: -0.23, speed: 38 }
  const plane = airplane(s.plane, true)
  const gear = attachGear(plane, fleet[s.plane])
  const wheel = plane.getObjectByName('tire')
  let last = playerGear(s).altitude
  let touched = false
  for (let i = 0; i < 280; i++) {
    const event = advance(s, {}, 1 / 60)
    const pose = playerGear(s)
    assert.ok(Math.abs(pose.altitude - last) < 0.3)
    last = pose.altitude
    plane.position.y = pose.altitude
    plane.rotation.set(pose.pitch, 0, -pose.bank, 'YXZ')
    gear(pose.travel, pose.time, s.speed)
    plane.updateMatrixWorld()
    if (event === 'touchdown') {
      touched = true
      close(pose.bank, 0)
      assert.ok(pose.pitch > 0.07)
    }
    if (touched) close(new T.Box3().setFromObject(wheel, true).min.y, 18.68, 0.015)
  }
  assert.ok(touched && !s.speed && s.gear.bank > 0.1)
})

test('a saved flare levels the wings and straightens before one main-wheel contact', () => {
  for (const heading of [0.22, Math.PI - 0.22]) {
    const s = { ...launch(0), ...fields[0], heading, bank: 0.33, pitch: -0.31, y: 30, speed: 39 }
    // No render before capture. Intermittent frames must not change the result.
    assert.equal(advance(s, { brake: true }, 1 / 60), 'landed')
    const entry = playerGear(s)
    close(entry.altitude, 30)
    assert.ok(entry.bank > 0.2)
    const clock = s.time
    let contact = 0
    for (let i = 0; i < 220; i++) {
      const event = advance(s, {}, 1 / 60)
      if (i === 23) {
        const saved = JSON.parse(JSON.stringify(s))
        const a = playerGear(s),
          b = playerGear(saved)
        assert.ok(a.altitude < 30 && a.altitude > 21)
        assert.ok(a.bank > 0 && a.bank < 0.22)
        close(a.altitude, b.altitude)
        close(a.pitch, b.pitch)
        close(a.heading, b.heading)
      }
      if (event !== 'touchdown') continue
      contact++
      const pose = playerGear(s)
      assert.ok(touchdownAge(s) >= 0 && touchdownAge(s) < 1 / 60)
      close(pose.heading, s.heading)
      close(pose.bank, 0)
      assert.ok(pose.pitch > 0.09 && pose.altitude < 20.74)
      assert.ok(s.speed > 33, 'braking before the wheels touched')
    }
    assert.equal(contact, 1)
    close(s.time, clock)
    close(s.speed, 0)
    assert.equal(s.landing, undefined)
  }
})

for (const id of [0, 7]) test(fleet[id].name + ' raises the nose wheel before unloading both main struts', () => {
  const s = park(launch(0, id), 0)
  const plane = airplane(id, true)
  const gear = attachGear(plane, fleet[id])
  const tires = plane.getObjectsByProperty('name', 'tire')
  const bottom = (i) => new T.Box3().setFromObject(tires[i], true).min.y
  const step = (n) => {
    for (let i = 0; i < n; i++) advance(s, { lift: 1 }, 1 / 60)
    const pose = playerGear(s)
    plane.rotation.x = pose.pitch
    plane.position.y = pose.altitude
    gear(pose.travel, pose.time, s.speed)
    plane.updateMatrixWorld()
  }
  step(0)
  for (const i of [0, 1, 2]) close(bottom(i), 18.68, 0.012)
  step(78)
  assert.ok(plane.rotation.x > 0.09)
  close(s.pitch, 0)
  close(bottom(0), 18.68, 0.012)
  close(bottom(1), 18.68, 0.012)
  assert.ok(bottom(2) > 18.94)
  step(30)
  assert.ok(s.pitch > 0 && plane.rotation.x > s.pitch)
  for (const i of [0, 1, 2]) assert.ok(bottom(i) > 19)
})

test('airliner clearance blends into the approach and follows the wheels through touchdown', () => {
  const s = { ...launch(-1, 7), ...fields[0], y: 30, pitch: -0.25, speed: 44, heading: 0 }
  const plane = airplane(7, true)
  const gear = attachGear(plane, fleet[7])
  let last = playerGear(s).altitude
  assert.equal(advance(s, { brake: true }, 1 / 60), 'landed')
  for (let i = 0; i < 160; i++) {
    const pose = playerGear(s)
    assert.ok(Math.abs(pose.altitude - last) < 0.3)
    last = pose.altitude
    plane.position.y = last
    plane.rotation.x = pose.pitch
    gear(pose.travel, pose.time, s.speed)
    plane.updateMatrixWorld()
    const tires = plane.getObjectsByProperty('name', 'tire')
    for (const tire of tires) {
      const y = new T.Box3().setFromObject(tire, true).min.y
      assert.ok(y >= 18.65)
      if (i === 159) close(y, 18.68, 0.02)
    }
    advance(s, {}, 1 / 60)
  }
})

test('fixed-wheel planes raise their tails before liftoff and floatplanes rise onto the step', () => {
  for (const id of [1, 9, 6]) {
    const s = park(launch(0, id), 0)
    const water = id === 6
    if (water) Object.assign(s, { x: 3150, z: -3000, y: 1.85, afloat: true })
    const initial = playerGear(s).pitch
    const plane = airplane(id, true)
    let last = s.gear.altitude
    for (let i = 0; s.parked || s.takeoff; i++) {
      assert.ok(i < 420)
      advance(s, { lift: 1 }, 1 / 60)
      const pose = playerGear(s)
      assert.ok(Math.abs(pose.altitude - last) < 0.27)
      last = pose.altitude
      if (s.speed > 21 && s.speed < 22) {
        if (water) {
          assert.ok(pose.pitch > 0.07 && pose.altitude > 1.93)
        } else {
          assert.ok(initial > 0.15 && pose.pitch < 0.03)
          plane.position.y = pose.altitude
          plane.rotation.x = pose.pitch
          close(new T.Box3().setFromObject(plane, true).min.y, 18.68, 0.016)
        }
      }
    }
    close(s.gear.altitude, s.y)
    close(s.gear.pitch, s.pitch)
  }
})

test('adding power before touchdown blends the flare into a climb without a height jump', () => {
  for (const delay of [0, 12, 28]) {
    const s = { ...launch(0), ...fields[0], y: 23, pitch: -0.3, heading: 0 }
    const dt = 1 / 60
    assert.equal(advance(s, {}, dt), 'landed')
    let last = playerGear(s).altitude
    for (let i = 0; i < 135; i++) {
      const event = advance(s, { lift: i >= delay ? 1 : 0 }, dt)
      assert.notEqual(event, 'touchdown')
      const pose = playerGear(s)
      assert.ok(Math.abs(pose.altitude - last) < 0.29)
      last = pose.altitude
      if (!s.parked && !s.takeoff) break
    }
    assert.ok(s.y >= 34)
  }
})

test('each float carries a main wheel and a smaller folding nose caster', () => {
  for (const spec of fleet.filter(({ frame }) => frame === 6)) {
    const plane = airplane(spec.id, true)
    const animate = attachGear(plane, spec)
    const group = plane.getObjectByName('landing gear')
    const pose = playerGear(park(launch(-1, spec.id), 0))
    plane.position.y = pose.altitude
    animate(pose.travel, 0, 0)
    plane.rotation.y = 0.02
    animate(1, 0.1, 11)
    plane.updateMatrixWorld()
    const tires = group.getObjectsByProperty('name', 'tire')
    assert.equal(tires.length, 4)
    for (const x of [-1.28, 1.28]) {
      const [main, nose] = tires.filter((t) => t.parent.position.x === x)
      const box = (t) => new T.Box3().setFromObject(t, true)
      close(box(main).min.y, 18.68, 0.01)
      close(box(nose).min.y, 18.68, 0.01)
      assert.ok(box(nose).max.y < box(main).max.y)
      assert.ok(Math.abs(main.parent.position.z) < 0.5 && nose.parent.position.z < -3)
      assert.ok(nose.parent.rotation.y > 0 && !main.parent.rotation.y)
      assert.ok(main.rotation.x && nose.rotation.x)
    }
    animate(0.5, 0.2, 40, false)
    assert.ok(group.getObjectByName('caster').rotation.x < -0.5)
    animate(0, 2, 40, false)
    assert.ok(!group.visible)
  }
})

test('assisted crab, scrub and takeoff stay on the strip in either direction', () => {
  const dt = 1 / 60
  for (const sign of [-1, 1]) for (const wetness of [0, 1]) {
    function approach(windX, room = 740) {
      const sky = { windX, windZ: 0, speed: Math.abs(windX), wetness }
      const heading = sign === 1 ? 0 : Math.PI
      const z = fields[0].z + sign * (room - 440)
      const s = { ...launch(-1), ...fields[0], heading, z, y: room < 200 ? 24 : 48, speed: 43, pitch: -0.25 }
      const events = []
      for (let i = 0; i < 600; i++) {
        const event = advance(s, { brake: 1, lift: -0.45 }, dt, undefined, sky)
        if (event) events.push(event)
        const pose = playerGear(s)
        close(pose.course, heading)
        if (windX && !s.landing) assert.ok(Math.sin(pose.heading) * windX < 0)
        if (event === 'landed' && windX) {
          assert.ok(Math.sin(pose.heading) * windX < 0)
          close(s.landing.heading, heading) // Payout uses the unassisted alignment.
        }
        if (event === 'touchdown') close(Math.sin(pose.heading), 0, 0.02)
        if (windX && Math.abs(touchdownAge(s) - 0.1) < 0.01) assert.ok(Math.abs(pose.bank) > 0.02)
        if (s.parked && !s.speed) break
      }
      assert.deepEqual(events, ['landed', 'touchdown'])
      assert.ok(s.parked && !s.speed && !s.crashes)
      const travel = (z - s.z) * sign
      assert.ok(travel <= room - 5)
      if (room > 200 && windX) {
        const centre = s.x
        for (let i = 0; i < 60; i++) advance(s, { lift: 1 }, dt, undefined, sky)
        assert.ok(s.takeoff && Math.sin(playerGear(s).heading) * windX < 0)
        close(s.x, centre)
      }
      return travel
    }
    const calm = approach(0)
    for (const wind of [-12, -6, 6, 12]) {
      assert.ok(approach(wind) > calm + 3)
      approach(wind, 88)
    }
  }
})
