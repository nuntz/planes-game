import * as T from 'three'
import { airfield } from '../src/airfield.js'
import { floatWake } from '../src/marine.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, flybyRun, launch, landingStatus, park, resetLeg } from '../src/flight.js'
import { fields, missions, height, dist, turn, bearing, runwayIndex } from '../src/world.js'
import { createTraffic, services } from '../src/traffic.js'
import { airplane, fleet } from '../src/planes.js'
import { flightDuration, harbors, flightPose, advanceSchedule, timetable } from '../src/itinerary.js'
import { conditions, weatherStart } from '../src/weather.js'

test('aircraft keep their wingspan on the apron, on scheduled flights and in every mission role', () => {
  const traffic = createTraffic(139)
  for (const kind of [1, 3]) traffic.place(launch(missions.find((m) => m.kind === kind).id))
  traffic.place(flybyRun(launch(0)))
  for (const plane of traffic.all) {
    const id = plane.userData.id
    assert.deepEqual(plane.scale, airplane(id, true).scale)
    if (fleet[id].type !== 'Airliner') assert.deepEqual(plane.scale.toArray(), [1, 1, 1])
  }

  const field = airfield(fields[0], 0)
  field.updateMatrixWorld()
  const parked = field.children.filter((o) => o.userData.obstacle === 'Parked plane')
  assert.equal(parked.length, 5)
  for (const plane of parked) {
    const box = new T.Box3().setFromObject(plane, true)
    const span = box.max.z - box.min.z
    // This field parks light aircraft, including the long-winged Comet.
    assert.ok(span >= 9 && span <= 18.5)
    assert.ok(Math.abs(box.min.y - 18.595) < 0.02)
  }
})

test('scheduled pilots aim into a crosswind aloft and straighten on the runway', () => {
  const traffic = createTraffic(139)
  const s = launch(-1)
  const plane = traffic.planes[0]
  const sky = conditions({ dayTime: 400, weatherTime: weatherStart('Squall') })
  traffic.place(s, sky)
  assert.equal(plane.userData.phase, 'takeoff')
  assert.equal(plane.rotation.y, 0)
  s.time = 15
  traffic.place(s)
  const position = plane.position.clone(),
    yaw = plane.rotation.y
  traffic.place(s, sky)
  assert.ok((plane.rotation.y - yaw) * sky.windX > 0)
  assert.deepEqual(plane.position, position)
  const bank = plane.rotation.z
  traffic.place(s, sky)
  assert.equal(plane.rotation.z, bank)
})

test('all 144 island routes clear terrain, follow the nose and meet both surfaces smoothly', () => {
  for (const water of [false, true]) {
    const ports = water ? harbors : fields
    for (let from = 0; from < 9; from++)
      for (let to = 0; to < 9; to++)
        if (from !== to) {
          const cruise = water ? 56 : 78
          const end = flightDuration(water, from, to, cruise)
          const f = { from, to, cruise, depart: 0, end, altitude: 510, start: -57 }
          const point = (t) => flightPose({}, f, water, t)
          let before = point(0)
          const label = from + ' → ' + to + (water ? ' water' : ' runway')
          assert.ok(
            Math.abs(before.x - ports[from].x) < 0.001 && Math.abs(before.z - ports[from].z + 244) < 0.001,
            label,
          )
          const target = point(end)
          assert.ok(
            Math.abs(target.x - ports[to].x) < 0.001 && Math.abs(target.z - ports[to].z - 244) < 0.001,
            label,
          )
          const steps = Math.ceil(end * 5)
          for (let k = 1; k <= steps; k++) {
            const t = (end * k) / steps,
              p = point(t)
            const range = dist(p, before)
            assert.ok(range > 6 && range < 17, label + ' continuous position at ' + t + ' d=' + range)
            const edge = Math.min(t, end - t)
            const ground = height(p.x, p.z)
            assert.ok(p.y >= ground + (edge < 7 ? 2 : 35), label + ' terrain at ' + t)
            if (water && edge < 8) assert.ok(ground < -12, label)
            assert.ok(Math.abs(turn(bearing(before, p) - p.heading)) < 0.025, label + ' heading at ' + t)
            const slope = Math.atan2(p.y - before.y, Math.hypot(p.x - before.x, p.z - before.z))
            if (edge > 5) assert.ok(Math.abs(slope - p.pitch) < 0.05, label + ' slope at ' + t)
            assert.ok(Math.abs(p.pitch) < 0.32 && Math.abs(p.bank) < 1.03, label)
            assert.ok(
              Math.abs(p.pitch - before.pitch) < 0.09 && Math.abs(p.bank - before.bank) < 0.25,
              label + ' attitude ' + t,
            )
            before = p
          }
        }
  }
})

test('each airframe cycles through taxi, flight, touchdown and another island without wrapping', () => {
  const slots = timetable(services, 139)
  const phases = slots.map(() => new Set()),
    ports = slots.map(() => new Set()),
    positions = []
  for (let k = 0; k <= 3000; k++) {
    const t = k / 2
    advanceSchedule(services, slots, t)
    for (let i = 0; i < slots.length; i++) {
      const f = slots[i],
        spec = services[i]
      const p = flightPose({}, f, spec.water, t)
      phases[i].add(p.phase)
      ports[i].add(f.from)
      assert.notEqual(f.from, f.to)
      if (k) assert.ok(dist(p, positions[i]) < 44)
      if (p.phase === 'parked') {
        const port = (spec.water ? harbors : fields)[f.from]
        assert.equal(p.y, spec.water ? 1.85 : 18.68 + 1.81)
        assert.ok(p.speed < 0.01 && Math.abs(p.x - port.x - 52) < 0.001 && Math.abs(p.z - port.z) < 0.001)
      }
      for (let j = 0; j < i; j++) {
        if (spec.water === services[j].water && slots[j].to === f.to)
          assert.ok(Math.abs(slots[j].end - f.end) >= 94.99)
        if (Math.abs(p.x - positions[j].x) < 32) assert.ok(dist(p, positions[j]) > 32)
      }
      positions[i] = p
    }
  }
  for (let i = 0; i < slots.length; i++) {
    for (const phase of ['parked', 'taxi', 'takeoff', 'climb', 'cruise', 'approach', 'rollout'])
      assert.ok(phases[i].has(phase), i + ' ' + phase)
    assert.ok(ports[i].size >= 3)
  }
})

test('random schedules survive save, resume and a change in player position', () => {
  const s = launch(-1),
    traffic = createTraffic(917)
  s.time = 561
  traffic.place(s)
  const saved = JSON.parse(JSON.stringify(s)),
    reload = createTraffic(4)
  assert.notDeepEqual(saved.itineraries, timetable(services, 4))
  for (const t of [561, 562, 706, 1120]) {
    s.time = saved.time = t
    saved.x = 7300
    s.y = saved.y = 1300
    traffic.place(s)
    reload.place(saved)
    traffic.planes.forEach((p, i) => assert.ok(dist(p.position, reload.planes[i].position) < 0.001))
  }
})

test('starting on the runway keeps departures on the apron until the pilot leaves', () => {
  const traffic = createTraffic(139)
  for (const offset of [344, 440, -440]) {
    const s = park(launch(-1), 0)
    s.z = fields[0].z + offset
    const plane = traffic.planes[0]
    for (s.time = 0; s.time <= 45; s.time += 0.25) {
      traffic.place(s)
      assert.equal(plane.userData.phase, 'parked')
      assert.equal(runwayIndex(plane.position), -1)
    }
    const waiting = plane.position.clone()
    s.y = 120
    traffic.place(s)
    assert.ok(plane.position.distanceTo(waiting) < 0.01)
    s.time += 18
    traffic.place(s)
    assert.equal(plane.userData.phase, 'takeoff')
  }
})

test('a departure already taxiing stops short of the runway and resumes from the same spot after reload', () => {
  const s = park(launch(-1), 3)
  s.itineraries = timetable(services, 139)
  const f = s.itineraries[3]
  f.start = -40
  f.end += 17 - f.depart
  f.depart = 17
  const traffic = createTraffic(139)
  s.y = 120
  traffic.place(s)
  const plane = traffic.planes[3]
  assert.equal(plane.userData.phase, 'taxi')
  assert.equal(runwayIndex(plane.position), -1)
  const before = plane.position.clone()
  s.y = 20.6
  traffic.place(s)
  for (s.time = 0; s.time < 40; s.time += 0.25) {
    traffic.place(s)
    assert.ok(plane.position.distanceTo(before) < 0.01)
    assert.equal(plane.userData.speed, 0)
  }
  const saved = JSON.parse(JSON.stringify(s))
  const reload = createTraffic(4)
  reload.place(saved)
  saved.y = 100
  reload.place(saved)
  assert.ok(reload.planes[3].position.distanceTo(before) < 0.01)
  saved.time += 12
  reload.place(saved)
  assert.equal(reload.planes[3].userData.phase, 'takeoff')
})

test('an arrival goes around smoothly if the runway becomes occupied on short final', () => {
  const traffic = createTraffic(139)
  const s = launch(-1)
  s.itineraries = timetable(services, 139)
  const { end, to } = s.itineraries[0]
  s.time = end - 7
  traffic.place(s)
  const plane = traffic.planes[0]
  assert.equal(plane.userData.phase, 'approach')
  let last = plane.position.clone()
  Object.assign(s, fields[to], { y: 20.6, parked: true })
  for (let step = 0; step <= 300; step++) {
    s.time = end - 7 + step / 10
    traffic.place(s)
    assert.equal(plane.userData.phase, 'go-around')
    assert.ok(plane.position.distanceTo(last) < (step ? 6 : 0.001))
    if (s.time >= end) assert.ok(plane.position.y > 70)
    last.copy(plane.position)
  }
})

test('waiting on the runway advances traffic, triggers a go-around and preserves the mission clock', () => {
  const traffic = createTraffic(139),
    s = { ...park(launch(0), 0), id: 0 }
  traffic.place(s)
  const i = s.itineraries.findIndex((f, j) => f.to === 0 && !services[j].water)
  assert.ok(i >= 0)
  const end = s.itineraries[i].end
  s.parkedTime = end - 30
  traffic.place(s)
  for (let j = 0; j < 50 * 10; j++) {
    advance(s, {}, 0.1, traffic)
    traffic.place(s)
    const p = traffic.planes[i]
    if (Math.abs(s.parkedTime - end) < 5) {
      assert.equal(p.userData.phase, 'go-around')
      assert.ok(p.position.y > 90)
    }
  }
  assert.equal(s.time, 0)
  assert.ok(s.parked)
})

test('floatplanes can stop on open water and take off on their original heading', () => {
  for (const plane of [6, 19, 32, 45, 58])
    for (const heading of [0.45, -1.8, Math.PI]) {
      const s = { ...launch(0, plane), x: 3150, y: 27, z: -3000, heading, progress: 1 }
      for (let i = 0; i < 540; i++) advance(s, { brake: true, lift: -1 }, 1 / 60)
      assert.ok(s.parked && s.afloat && !s.speed)
      const dock = { ...s }
      for (let i = 0; i < 400; i++) advance(s, { lift: 1 }, 1 / 60)
      assert.ok(s.y > 45 && !s.parked && !s.afloat && !s.takeoff)
      assert.ok(Math.abs(turn(bearing(dock, s) - heading)) < 0.001)
      assert.equal(s.crashes, 0)
      assert.equal(s.progress, 1)
      resetLeg(dock)
      assert.ok(!dock.parked && !dock.afloat)
    }
})
test('open water rejects land planes, excessive speed, bank and short shore approaches', () => {
  for (const changes of [{ plane: 0 }, { speed: 73 }, { bank: 0.7 }, { spin: 1 }]) {
    const s = { ...launch(-1, 6), x: 3150, y: 6, z: -3000, heading: 0, pitch: -0.1, speed: 32, ...changes }
    assert.equal(advance(s, {}, 1 / 60), undefined)
    s.y = 1.5
    assert.equal(advance(s, {}, 1 / 60), 'crash')
  }
  const s = { ...launch(-1, 6), x: 0, y: 14, z: 0, heading: -Math.PI / 2, speed: 31 }
  // Allow a short stop, then reject the same approach one stopping distance from land.
  s.x = -200
  assert.equal(landingStatus(s), 'water')
  s.x = -235
  assert.equal(landingStatus(s), 'shore')
})

test('departures hold on the apron while a pilot is in the way and rejoin without jumping', () => {
  const traffic = createTraffic(139),
    s = park(launch(0), 0)
  traffic.place(s)
  const i = services.findIndex((p) => p.water),
    harbor = harbors[0]
  Object.assign(s, harbor, { y: 1.85, afloat: true })
  const p = traffic.planes[i]
  const depart = s.itineraries[i].depart
  for (let t = 0; t < depart + 5; t += 0.25) {
    s.parkedTime = t
    traffic.place(s)
  }
  assert.equal(p.userData.phase, 'parked')
  const before = p.position.clone()
  s.x += 130
  traffic.place(s)
  assert.ok(p.position.distanceTo(before) < 0.01)
  s.parkedTime += 18
  traffic.place(s)
  assert.equal(p.userData.phase, 'takeoff')
})

test('go-arounds keep the original ridge clearance through the whole transition', () => {
  for (const water of [true, false])
    for (let from = 0; from < 9; from++) {
      const to = (from + 1) % 9
      const end = flightDuration(water, from, to, 65)
      const f = { from, to, depart: 0, cruise: 65, end, missed: true, overfly: true, altitude: 550 }
      for (const start of [0, end - 30]) {
        let prev = flightPose({}, f, water, start)
        for (let i = 1; i <= 300; i++) {
          const p = flightPose({}, f, water, start + i / 10)
          assert.ok(dist(p, prev) < 7.1)
          assert.ok(p.y > height(p.x, p.z) + 45)
          prev = p
        }
      }
    }
})

test('float wakes stay on the water surface, fade after takeoff and restart on a new flight', () => {
  const scene = new T.Scene(),
    plane = new T.Group(),
    wash = floatWake(scene)
  for (const [t, level] of [[55, 0], [0, 388]]) {
    plane.position.set(0, level + 1.85, 0)
    wash(plane, 28, t, level)
    plane.position.z = -2.8
    wash(plane, 28, t + 0.1, level)
    assert.equal(scene.children.length, 2)
    for (const trail of scene.children) {
      assert.ok(trail.visible)
      assert.ok(Math.abs(trail.geometry.attributes.position.getY(0) - level - 0.16) < 0.001)
    }
    plane.position.y = level + 30
    wash(plane, 45, t + 0.2, level)
    assert.ok(scene.children.every((m) => m.visible))
    wash(plane, 45, t + 3, level)
    assert.ok(scene.children.every((m) => !m.visible))
  }
})
