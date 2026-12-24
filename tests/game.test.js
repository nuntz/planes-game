import { pinnedSky } from '../src/weather.js'
import './career.js'
import './effects.js'
import './platform.js'
import './release.js'
import './domain.js'
import './tour.js'
import './story.js'
import './navigation.js'
import './display.js'
import './i18n.js'
import './deliveries.js'
import './contracts.js'
import './school.js'
import './lighting.js'
import './style.js'
import './vegetation.js'
import './tileQueue.js'
import './watersheds.js'
import './clouds.js'
import './soundscape.js'
import './reactions.js'
import './flightEffects.js'
import './controls.js'
import './dynamics.js'
import './soaring.js'
import './thermal.js'
import './pause.js'
import './input.js'
import './racing.js'
import { airMotion } from '../src/dynamics.js'
import { goldSplit, ringCourse } from '../src/racing.js'
import './studio.js'
import './cockpit.js'
import './gear.js'
import './clearance.js'
import './floats.js'
import './surfaces.js'
import './itineraries.js'
import './obstacles.js'
import './transport.js'
import './settlements.js'
import './landmarks.js'
import * as T from 'three'
import { landmarksArt } from '../src/landmarks.js'
import { sailingRoutes, regatta } from '../src/marine.js'
import {
  discoveryPosition,
  encounterVisibility,
  pose,
  explore,
  landmarks,
  visitors,
  postcards,
  guide,
} from '../src/explore.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  advance,
  launch,
  freeFlight,
  resetLeg,
  flyby,
  flybyRun,
  target,
  pacePlane,
  topSpeed,
  score,
  runway,
} from '../src/flight.js'
import { courseFor, missions, fields, flightSurface, dist, regions, TAU, bearing, turn, clamp, regionAt, height, settlements } from '../src/world.js'
import { createTraffic, Encounters } from '../src/traffic.js'
import { fleet, airplane, fleetSize, flybyGoal, flybyPrize } from '../src/planes.js'
import { unlocked } from '../src/menus.js'
import { conditions, tickWeather, weatherLength, forecast, dayLength, weatherStart, migrateSky } from '../src/weather.js'
import { control } from './pilot.js'
import { flybyScore, resolveFlyby } from '../src/flyby.js'
import { flightKeys } from '../src/keyboard.js'
import { lakeLevel } from '../src/relief.js'
import { basaltFalls } from '../src/falls.js'

test('the oasis is enclosed and the reef has two dry cays separated by a channel', () => {
  assert.ok(height(4540, 70) < -40)
  for (let i = 0; i < 48; i++) {
    const a = (TAU * i) / 48
    assert.ok(height(4540 + 206 * Math.cos(a), 70 + 330 * Math.sin(a)) > 0)
  }
  assert.ok(height(-190, 5500) > 5)
  assert.ok(height(55, 5505) > 5)
  assert.ok(height(-15, 5500) < 0)
})

test('the two basalt falls accelerate down to the sea between the columns', () => {
  const mesh = basaltFalls(new T.Scene())
  const { position, flow } = mesh.geometry.attributes
  let time = -1,
    y = Infinity,
    x = -Infinity,
    drops = 0,
    lip
  for (let i = 0; i < position.count; i++) {
    if (flow.getX(i) !== 0) continue
    const p = mesh.localToWorld(new T.Vector3().fromBufferAttribute(position, i))
    const t = flow.getY(i)
    assert.ok(t >= time && p.y <= y && p.x >= x)
    if (flow.getZ(i) > 0) {
      if (!lip) {
        drops++
        lip = { time, y }
      }
      assert.ok(Math.abs(lip.y - p.y - 4.905 * (t - lip.time) ** 2) < 0.001)
    } else lip = undefined
    time = t
    y = p.y
    x = p.x
  }
  assert.equal(drops, 2)
  assert.ok(y <= 0)
})

test('the atoll reef is submerged around a deep hole and the alpine lake has a level surface', () => {
  for (let i = 0; i < 32; i++) {
    const dx = Math.cos((TAU * i) / 32),
      dz = Math.sin((TAU * i) / 32)
    assert.ok(height(-94 + 125 * dx, 5840 + 125 * dz) < -70)
    const reef = height(-94 + 275 * dx, 5840 + 275 * dz)
    assert.ok(reef > -16 && reef < 0)
    assert.equal(height(-1350 + 200 * dx, -5810 + 90 * dz), lakeLevel)
    assert.ok(height(-1350 + 406 * dx, -5810 + 195 * dz) > lakeLevel)
  }
})

test('a low passage separates the two central limestone towers', () => {
  assert.ok(height(6100, 5290) > 300)
  assert.ok(height(6580, 5290) > 390)
  for (let z = 5230; z <= 5310; z += 5) assert.ok(height(6290, z) < 0)
})

function fly(s, digital = false, clock) {
  const sky = {}
  const keys = digital && flightKeys()
  function setKey(code, down) {
    if (down) keys.press(code)
    else keys.release(code)
  }
  let passed = 0,
    complete = false
  while (!s.done && s.time < 440) {
    // Read the next marker ten times a second, with the same movement inputs as the game.
    const input = control(s)
    if (keys) {
      setKey('KeyD', input.steer > 0.095)
      setKey('KeyA', input.steer < -0.095)
      setKey('KeyW', input.lift > 0.09)
      setKey('KeyS', input.lift < -0.09)
    }
    for (let j = 0; j < 6; j++) {
      if (keys) Object.assign(input, keys.step(1 / 60))
      const event = advance(s, input, 1 / 60, undefined, clock && tickWeather(clock, 1 / 60, sky, pinnedSky(s, clock)))
      if (event === 'pass') passed++
      if (event === 'complete') complete = true
      assert.ok(s.speed <= fleet[s.plane].topSpeed)
    }
  }
  let m = missions[s.id],
    label = m.name + ' / ' + fleet[s.plane].name + ' gate ' + s.progress
  assert.ok(complete, label)
  assert.equal(s.crashes, 0, label)
  assert.equal(s.progress, m.goal, label)
  if (m.kind !== 3) {
    const passes = m.sites || m.corridor || m.flyby || m.figures ? 0 : m.event === 'eruption' ? m.goal - 2 : m.event ? (m.at ?? m.route.length) - 1 : m.goal - 1
    assert.equal(passed, passes, label)
  }
  return s.time
}

function minimumFlightTime(courses) {
  // Project each leg onto its intended direction. At a shared gate the
  // same offset shortens one leg and lengthens the next, so subtract only
  // the change in direction times the permitted offset. Use horizontal
  // distances alone on open courses where altitude is the pilot’s choice.
  const horizontal = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
  let min = 0
  for (const m of courses) {
    if (m.kind === 3) {
      min += m.goal
      continue
    }
    if (m.corridor) {
      // A clean pass comes within two widths of each vertex (a progress
      // step spans at most two widths, and lateral error at most one).
      // Use the strongest triangle-inequality bound over all subsequences.
      const points = [m.start, ...m.route], lower = [0]
      for (const [i, p] of m.route.entries())
        lower.push(Math.max(...lower.map((d, j) => d + horizontal(points[j], p) -
          m.corridor * ((j ? 2 : 0) + (i === m.route.length - 1 ? 1 : 2)))))
      min += lower.at(-1) / topSpeed
      continue
    }
    if (m.sites) {
      const slack = m.boats ? 188 + 88 : m.radius
      const legs = (a, sites) => {
        if (!sites.length) return m.event === 'final' ? Math.max(0, horizontal(a, fields[m.region.id]) - slack - 442) : 0
        return Math.min(...(m.anyOrder ? sites : sites.slice(0, 1)).map(b =>
          horizontal(a, b) - slack * (a === m.start ? 1 : 2) + legs(b, sites.filter(p => p !== b))))
      }
      min += legs(m.start, m.route) / topSpeed
      continue
    }
    if (m.figures) {
      // Only the mirror routine has a mandatory demonstration.
      if (m.judged) continue
      min += m.figures.reduce((sum, f) => sum + 1.4 + (f === 'loop' ? 4.6 : 2.2), 0)
      continue
    }
    if (m.flyby) {
      min += (500 + (m.goal - 1) * 740 - 70) / (topSpeed + 49)
      continue
    }
    if (m.event === 'chase') min += 13
    if (m.event === 'regroup') min += 5
    const slack = m.radius + (m.kind === 1 ? Math.hypot(54, 10) : 0)
    let a = m.start, direction
    for (const b of m.route.slice(0, m.event === 'eruption' ? undefined : m.at)) {
      const leg = new T.Vector3().subVectors(b, a)
      min += leg.length() / topSpeed
      leg.normalize()
      if (direction) min -= slack * direction.distanceTo(leg) / topSpeed
      direction = leg
      a = b
    }
    min -= slack / topSpeed
  }
  return min
}

test('campaign duration at boost speed on both editions of the last two chapters', () => {
  const previous = missions.map(m => m.id < 42 ? m : courseFor({id:m.id, courseVersion:2}))
  assert.ok(minimumFlightTime(previous) > 3600)
  // The display routines can now be completed in place. The full
  // keyboard run below still checks an hour of actual flying.
  const min = minimumFlightTime(missions)
  console.log('Conservative flight time at boost speed:', Math.floor(min), 'seconds')
  assert.ok(min > 48 * 60)
})
test('complete all 54 flights on digital controls, requesting each earned aircraft', () => {
  const save = { records: {}, visited: [] }
  let time = 0,
    plane = 0
  for (let m of missions) {
    const s = launch(m.id, plane)
    time += fly(s, true)
    plane = m.id + 3
    assert.equal(unlocked(plane, save), false)
    save.records[m.id] = score(s)
    assert.equal(unlocked(plane, save), true)
  }
  console.log('Time in flight on digital inputs:', Math.round(time), 'seconds')
  assert.equal(Object.keys(save.records).length, 54)
  assert.ok(time > 3600)
})
test('every powered airframe handles every course and Bluebird flies for gliders', () => {
  for (let id = 0; id < 13; id++) for (const m of missions) {
    const s = launch(m.id, id)
    assert.equal(s.plane, fleet[id].glider ? 2 : id)
    fly(s)
  }
})
test('fleet and region rewards are distinct and renderable', () => {
  assert.equal(new Set(fleet.map((p) => p.name)).size, 67)
  for (const p of fleet) {
    const model = airplane(p.id, true)
    const body = model.children[0].geometry
    body.computeBoundingSphere()
    assert.ok(body.boundingSphere.radius >= 4)
  }
  const save = { records: {}, visited: [] }
  assert.equal(regions.length, 9)
  for (const [i, p] of fields.entries()) {
    const s = freeFlight(launch(0), i)
    assert.equal(runway(s, save.visited).field, i)
    assert.equal(unlocked(57 + i, save), false)
    Object.assign(s, p, { y: 150, z: p.z + 460, heading: 0 })
    assert.equal(flyby(s, save.visited), undefined)
    for (let j = 0; j < 120; j++) {
      advance(s, { lift: -1 }, 1 / 60)
      flyby(s, save.visited)
    }
    assert.ok(unlocked(57 + i, save))
    assert.equal(flyby(s, save.visited), undefined)
  }
  assert.equal(save.visited.length, 9)
})
test('recovery keeps progress, charges time, and permits a finish', () => {
  const s = launch(0)
  while (s.progress < 1 && s.time < 10) advance(s, {}, 1 / 60)
  assert.equal(s.progress, 1)
  s.y = 0
  assert.equal(advance(s, {}, 1 / 60), 'crash')
  assert.equal(s.progress, 1)
  assert.equal(s.penalty, 4)
  resetLeg(s)
  assert.equal(s.penalty, 8)
})
test('action gates reject a plain fly-through', () => {
  for (const id of [2, 4]) {
    const s = launch(id)
    s.progress = missions[id].route.findIndex((p) => p.action)
    const g = target(s),
      n = s.progress
    Object.assign(s, {
      heading: g.heading,
      x: g.x - Math.sin(g.heading) * 0.5,
      y: g.y,
      z: g.z + Math.cos(g.heading) * 0.5,
    })
    advance(s, {}, 1 / 60)
    assert.equal(s.progress, n)
    s.heading += TAU / 2
    advance(s, { roll: 1, boost: true }, 1 / 60)
    assert.equal(s.progress, n + 1)
  }
})
test('land, stop and take off at every airfield in both directions', () => {
  for (const p of fields)
    for (const sign of [-1, 1]) {
      const s = freeFlight(launch(0))
      Object.assign(s, { x: p.x, y: 61, z: p.z + sign * 385, heading: sign === 1 ? 0 : Math.PI })
      for (let i = 0; i < 300; i++) advance(s, { brake: true, lift: -1 }, 1 / 60)
      assert.equal(s.parked, true)
      assert.equal(s.speed, 0)
      for (let i = 0; i < 240; i++) advance(s, { lift: 1 }, 1 / 60)
      assert.ok(s.y > 55 && !s.parked && !s.takeoff)
      assert.equal(s.crashes, 0)
    }
})

test('one continuous free flight crosses all nine regions without a reset or fast travel', () => {
  const s = freeFlight(launch(0))
  const entered = new Set()
  for (const field of [...fields.slice(1), fields[0]]) {
    const start = s.time
    while (Math.hypot(field.x - s.x, field.z - s.z) > 150 && s.time - start < 200) {
      const cmd = {
        lift: s.y < 1450 ? 0.55 : 0,
        steer: clamp(2 * turn(bearing(s, field) - s.heading), -1, 1),
      }
      advance(s, cmd, 1 / 60)
      entered.add(regionAt(s.x, s.z).id)
    }
    assert.ok(Math.hypot(field.x - s.x, field.z - s.z) <= 150)
  }
  assert.equal(s.crashes, 0)
  assert.equal(entered.size, 9)
})

test('every aircraft uses the propulsion of its airframe', () => {
  const jetTypes = ['Airliner', 'Delta', 'Sport Jet', 'Flying Wing']
  for (const plane of fleet) {
    const expected = plane.type === 'Glider' ? 'glider' : jetTypes.includes(plane.type) ? 'jet' : 'prop'
    assert.equal(plane.propulsion, expected, plane.name)
  }
})

test('contact follows the wings through rolls, scale changes and fast crossings', () => {
  const p = airplane(0, true),
    other = airplane(0, true)
  const hit = () => new Encounters().check(p, [other])
  other.position.x = 11.6
  assert.equal(hit(), 'collision')
  p.rotation.z = Math.PI / 2
  assert.equal(hit(), undefined)
  other.position.set(0, 6, 0)
  assert.equal(hit(), 'collision')
  p.rotation.z = 0
  other.position.set(16, 0, 0)
  assert.equal(hit(), undefined)
  other.scale.setScalar(2)
  assert.equal(hit(), 'collision')
  const check = new Encounters()
  other.position.set(0, 0, -20)
  assert.equal(check.check(p, [other]), undefined)
  other.position.z = 20
  assert.equal(check.check(p, [other]), 'collision')
})

test('ghost racers, hidden planes and shielded passes cannot crash or score', () => {
  const p = airplane(0, true),
    other = airplane(0, true),
    check = new Encounters()
  other.userData.ghost = true
  assert.equal(check.check(p, [other]), undefined)
  other.userData.ghost = false
  other.visible = false
  assert.equal(check.check(p, [other]), undefined)
  other.visible = true
  assert.equal(check.check(p, [other], true), undefined)
  other.position.z = 30
  assert.equal(check.check(p, [other]), undefined)
})

test('near misses require safe separation and score only once per encounter', () => {
  const p = airplane(0, true),
    other = airplane(0, true),
    check = new Encounters()
  function at(x) {
    other.position.x = x
    return check.check(p, [other])
  }
  assert.equal(at(18), undefined)
  assert.equal(at(18), undefined)
  assert.equal(at(30), undefined)
  assert.equal(at(30), 'nearMiss')
  at(18)
  at(30)
  assert.equal(at(30), undefined)
  at(85)
  at(18)
  assert.equal(at(0), 'collision')
  assert.equal(at(30), undefined)
})

test('flyby course replenishes boost, detects a head-on hit and resumes with temporary protection', () => {
  const s = flybyRun(launch(0)),
    traffic = createTraffic(139)
  for (let i = 0; i < 300 && !s.nearMisses; i++) {
    s.charge = 0
    advance(s, {}, 1 / 60, traffic)
  }
  assert.equal(s.nearMisses, 1)
  assert.ok(s.charge >= 0.5)
  let event
  for (let i = 0; i < 480 && !event; i++) event = advance(s, {}, 1 / 60, traffic)
  assert.equal(event, 'collision')
  assert.equal(s.nearMisses, 1)
  assert.equal(s.shield, 3)
  assert.equal(s.penalty, 0)
  for (let i = 0; i < 190; i++) advance(s, {}, 1 / 60, traffic)
  assert.equal(s.shield, 0)
  assert.equal(s.crashes, 1)
  assert.equal(s.nearMisses, 1)
  assert.ok(s.z < traffic.impact.z - 150)
})

test('the fifth near miss unlocks Sundog once, including for existing saves', () => {
  const save = { records: {}, visited: [] }
  assert.equal(fleetSize(save), 3)
  assert.equal(unlocked(flybyPrize, save), false)
  for (let i = 1; i <= flybyGoal + 1; i++) {
    save.nearMisses = i
    assert.equal(unlocked(flybyPrize, save), i >= flybyGoal)
    assert.equal(fleetSize(save), i >= flybyGoal ? 4 : 3)
  }
})

test('a midair collision on a timed route returns to the last checkpoint and preserves progress', () => {
  const traffic = createTraffic(139),
    s = launch(0)
  while (s.progress < 1 && s.time < 8) advance(s, {}, 1 / 60, traffic)
  assert.equal(s.progress, 1)
  // Fly directly through an inter-island flight.
  const crossing = traffic.planes[2]
  Object.assign(s, crossing.position)
  assert.equal(advance(s, {}, 1 / 60, traffic), 'collision')
  assert.equal(s.progress, 1)
  assert.equal(s.penalty, 4)
  assert.equal(s.shield, 3)
  assert.equal(s.crashes, 1)
  assert.equal(dist(s, missions[0].route[0]), 0)
  assert.equal(crossing.visible, false)
  for (let i = 0; i < 190; i++) advance(s, {}, 1 / 60, traffic)
  assert.equal(s.crashes, 1)
  assert.equal(s.shield, 0)
})

test('all nine Flyby Run passes are possible with climb and dive alone', () => {
  const s = flybyRun(launch(0)),
    traffic = createTraffic(139)
  traffic.place(s)
  while (s.time < 60) {
    const next = traffic.course.find((p) => p.position.z < s.z)?.position
    const delta = next ? next.y + 7 - s.y : 0
    advance(s, { lift: Math.abs(delta) < 6 ? 0 : Math.sign(delta) }, 1 / 60, traffic)
  }
  assert.equal(s.crashes, 0)
  assert.equal(s.nearMisses, 9)
  assert.equal(flybyScore(s.flybys).longest, 9)
  assert.ok(s.flybys.every((p) => p.gap > 0 && p.gap < 10 && !p.boost))
})

test('Flyby Run awards each challenger once and caps the multiplier before a missed lane', () => {
  const s = flybyRun(launch(0))
  const course = createTraffic(139).course
  const hit = (i, gap = 4.5, boost = false) => resolveFlyby(s, course, { plane: course[i], gap, boost })
  hit(0)
  hit(0)
  hit(2)
  assert.equal(s.flybys.length, 1)
  assert.equal(flybyScore(s.flybys).points, 155)
  for (let i = 1; i < 6; i++) hit(i, 1, true)
  assert.equal(flybyScore(s.flybys).award, 240 * 5)
  resolveFlyby(s, course, null, course[6])
  assert.equal(flybyScore(s.flybys).streak, 0)
  hit(7, 0.12)
  course[8].position.z = s.z + 71
  resolveFlyby(s, course)
  hit(8)
  assert.deepEqual(flybyScore(JSON.parse(JSON.stringify(s.flybys))), {
    points: 155 + 240 * (2 + 3 + 4 + 5 + 5) + 199,
    count: 7, streak: 0, longest: 6, closest: 0.12, award: 0,
  })
})

test('predicted close passes and head-on warnings agree with the live hulls without scoring early', () => {
  const s = flybyRun(launch(0))
  const traffic = createTraffic(139)
  while (s.time < 3) advance(s, {}, 1 / 60, traffic)
  assert.equal(traffic.predict(s, {}, traffic.course[0]), 'close')
  assert.deepEqual(s.flybys, [])
  while (s.time < 9) advance(s, {}, 1 / 60, traffic)
  assert.equal(s.flybys.length, 1)
  assert.equal(traffic.predict(s, {}, traffic.course[1]), 'danger')
  while (s.time < 12) advance(s, {}, 1 / 60, traffic)
  assert.equal(s.crashes, 1)
  assert.equal(s.flybys[1], null)
  assert.equal(flybyScore(s.flybys).count, 1)
})

test('landing in an active flight preserves the checkpoint and supports retry', () => {
  const traffic = createTraffic(139)
  const s = launch(0)
  Object.assign(s, fields[0], { y: 24, pitch: -0.1, heading: 0, speed: 31, progress: 2 })
  assert.equal(advance(s, { brake: true }, 1 / 60, traffic), 'landed')
  assert.equal(s.parked, true)
  assert.equal(s.id, 0)
  assert.equal(s.progress, 2)
  assert.equal(s.penalty, 0)
  assert.equal(s.crashes, 0)
  resetLeg(s)
  assert.ok(!s.parked && !s.takeoff)
  assert.equal(dist(s, missions[0].route[1]), 0)
})

test('the paved runway accepts late, edge and cruise approaches in both directions', () => {
  const traffic = createTraffic(139)
  for (const [id, p] of fields.entries())
    for (const sign of [-1, 1]) {
      for (const [mode, plane, x, z, y, brake] of [
        [id * 6, 8, 0, 305, 30, true],
        [-1, 0, 27, 385, 61, true],
        [-1, 0, 0, -200, 55, true],
        [-1, 0, 0, 385, 61, false],
        [-1, 0, 0, 439, 24, true],
        [-1, 0, 0, -379, 24, true],
      ]) {
        const s = launch(mode, plane)
        // Set up an airborne approach even on runway-start courses.
        if (s.parked) Object.assign(s, { parked: false, speed: fleet[plane].speed })
        Object.assign(s, { x: p.x + x * sign, z: p.z + sign * z, y, heading: sign === 1 ? 0 : Math.PI })
        if (y === 24) s.speed = 31
        const label = regions[id].name + ' z=' + z + ' x=' + x + ' heading=' + s.heading
        let event
        for (let i = 0; i < 380 && !event; i++) event = advance(s, { brake, lift: -1 }, 1 / 60, traffic)
        assert.equal(event, 'landed', label)
        for (let i = 0; i < 300; i++) advance(s, {}, 1 / 60, traffic)
        assert.ok(s.parked && !s.speed && Math.abs(s.z - p.z) < 440, label)
        for (let i = 0; i < 240; i++) advance(s, { lift: 1 }, 1 / 60, traffic)
        assert.ok(s.y > 55 && !s.parked && !s.takeoff, label)
        assert.equal(s.crashes, 0, label)
      }
    }
})

test('landing still rejects grass, sideways approaches, boost and overruns', () => {
  const p = fields[0]
  for (const change of [
    { x: p.x + 31 },
    { heading: Math.PI / 2 },
    { boost: true, speed: topSpeed },
    { z: p.z - 430 },
  ]) {
    const s = { ...launch(-1), ...p, y: 24, speed: 31, pitch: -0.2, heading: 0, ...change }
    const input = { boost: !!s.boost }
    assert.equal(advance(s, input, 1 / 60), undefined)
    s.y = 20
    assert.equal(advance(s, input, 1 / 60), 'crash')
  }
})

test('all 54 flights remain flyable with digital controls through changing weather', () => {
  const clock = { dayTime: 400, weatherTime: 0 }
  for (const m of missions) fly(launch(m.id, m.id ? m.id + 2 : 0), true, clock)
})

test('a day lasts sixteen minutes and old saves keep their local hour and weather on reload', () => {
  const clock = { dayTime: 0, weatherTime: 0 }
  assert.equal(tickWeather(clock, 480).hour, 12)
  assert.equal(tickWeather(clock, 480).hour, 0)
  const old = ['Clear', 'Breeze', 'Showers', 'Clear', 'Mist', 'Squall']
  for (const [slot, name] of old.entries()) {
    for (const offset of [23, 67]) {
      const save = { dayTime: 360, weatherTime: slot * 72 + offset }
      migrateSky(save)
      migrateSky(save)
      assert.equal(conditions(save).hour, 18)
      assert.equal(conditions(save).name, offset === 23 ? name : old[(slot + 1) % old.length])
      assert.equal(save.weatherTime % weatherLength, offset)
    }
  }
})

test('fair spells separate fronts and any ten minutes of flying meet one', () => {
  const fair = (w) => w.name === 'Clear' || w.name === 'Breeze'
  assert.ok(forecast.filter(fair).length >= forecast.length * 0.8)
  for (const [i, weather] of forecast.entries()) {
    let gap = 0
    while (gap < forecast.length && fair(forecast[(i + gap + 1) % forecast.length])) gap++
    if (!fair(weather)) assert.ok(gap >= 4)
    assert.ok((gap + 1) * weatherLength <= 600)
  }
})

test('every v2 slot retains the time, cloud, rain and mist through both halves of a blend', () => {
  const fair = ['Clear', 'Breeze', 'Clear', 'Clear', 'Breeze', 'Clear', 'Clear', 'Breeze']
  const old = [...fair, 'Showers', ...fair, 'Clear', 'Mist', ...fair, 'Clear', 'Breeze', 'Squall']
  for (const [i, name] of old.entries()) for (const offset of [0, 32, 58, 63.5, 64, 69, 71.75]) {
    const save = { skyVersion: 2, weatherTime: i * 72 + offset, dayTime: 600, driftX: 42, driftZ: 3 }
    migrateSky(save)
    const once = { ...save }
    migrateSky(save)
    assert.deepEqual(save, once)
    const sky = conditions(save)
    const next = old[(i + 1) % old.length]
    assert.equal(sky.name, offset < 64 ? name : next)
    assert.equal(sky.hour, 15)
    assert.equal(sky.weatherTime % 72, offset)
    assert.deepEqual([sky.driftX, sky.driftZ], [42, 3])
    const u = Math.max(0, (offset - 56) / 16)
    const a = forecast.find((w) => w.name === name)
    const b = forecast.find((w) => w.name === next)
    for (const key of ['cloud', 'rain', 'mist'])
      assert.ok(Math.abs(sky[key] - a[key] - (b[key] - a[key]) * u ** 2 * (3 - 2 * u)) < 1e-9)
  }
})

test('the wind indicator stays put until a migrated system passes', () => {
  // Reference vectors from the 30-slot forecast at 0d434ae.
  for (const [weatherTime, x, z] of [
    [313, 3.3442395475, 1.2331195448],
    [567, 1.8787472929, 5.3689965164],
    [577, 0.1961132871, 3.2722780102],
    [2108, 12.3234756541, 5.6254222809],
  ]) {
    const save = { skyVersion: 2, dayTime: 600, weatherTime }
    migrateSky(save)
    const sky = conditions(save)
    assert.ok(Math.hypot(sky.windX - x, sky.windZ - z) < 1e-8)
    for (let i = 0; i < 150; i++) tickWeather(save, 1)
    assert.equal(save.resumeWind, undefined)
  }
})

test('weather fronts blend continuously and the sun and wind return after a full cycle', () => {
  const clock = { dayTime: 0, weatherTime: 0 }
  const first = conditions(clock)
  assert.equal(first.night, 1)
  assert.equal(first.speed, 0)
  assert.equal(conditions({ ...clock, dayTime: dayLength / 2 }).night, 0)
  assert.equal(conditions({ ...clock, dayTime: dayLength * 0.75 }).twilight, 1)
  let previous = first,
    maxSpeed = 0,
    maxDraft = 0
  const names = new Set()
  for (let step = 0; step < forecast.length * weatherLength * 32; step++) {
    const sky = tickWeather(clock, 1 / 32)
    names.add(sky.name)
    maxSpeed = Math.max(maxSpeed, sky.speed)
    maxDraft = Math.max(maxDraft, Math.abs(sky.draft))
    for (const key of ['rain', 'cloud', 'mist', 'night', 'twilight']) {
      assert.ok(sky[key] >= 0 && sky[key] <= 1)
      assert.ok(Math.abs(previous[key] - sky[key]) < 0.01)
    }
    assert.ok(Math.hypot(sky.windX - previous.windX, sky.windZ - previous.windZ) < 0.4)
    previous = sky
  }
  assert.equal(names.size, 5)
  assert.ok(maxSpeed > 16 && maxSpeed <= 16.5)
  assert.ok(maxDraft > 1.5 && maxDraft <= 2.1)
  assert.equal(clock.weatherTime, 0)
  assert.equal(previous.speed, 0)
  assert.equal(tickWeather(clock, dayLength - clock.dayTime).hour, 0)
})

test('gusts change the hands-off flight path and can be countered with the stick', () => {
  function run(name, plane = 0, pilot = () => ({})) {
    const clock = { dayTime: 420, weatherTime: weatherStart(name) }
    const s = { ...launch(-1, plane), x: 1000, y: 1050, z: 0 }
    let roll = 0,
      pitch = 0,
      heading = 0
    for (let i = 0; i < 900; i++) {
      const sky = tickWeather(clock, 1 / 60)
      const previous = s.bank
      advance(s, pilot(s), 1 / 60, undefined, sky)
      assert.ok(Math.abs(s.bank - previous) < 0.04)
      roll = Math.max(roll, Math.abs(s.bank))
      pitch = Math.max(pitch, Math.abs(s.pitch))
      heading = Math.max(heading, Math.abs(s.heading))
    }
    return { roll, pitch, heading, drift: s.x - 1000 }
  }
  assert.deepEqual(run('Clear'), { roll: 0, pitch: 0, heading: 0, drift: 0 })
  const breeze = run('Breeze'),
    storm = run('Squall')
  assert.ok(breeze.roll > 0.03 && storm.roll > breeze.roll)
  assert.ok(storm.roll < 0.32 && storm.pitch > 0.03 && storm.heading > 0.05)
  assert.ok(storm.drift > 60)
  assert.ok(run('Squall', 4).roll > run('Squall', 7).roll)
  const corrected = run('Squall', 0, (s) => ({ steer: -0.012 * (s.x - 1000) - 1.6 * s.heading }))
  assert.ok(Math.abs(corrected.drift) < storm.drift * 0.4)
})

test('wind travel survives weather changes and reloads without jumping', () => {
  const clock = { dayTime: 120, weatherTime: weatherStart('Squall') }
  const sky = tickWeather(clock, 0.1)
  assert.ok(sky.windTravel > 0)
  assert.equal(sky.driftX, sky.windX * 0.1)
  assert.equal(sky.driftZ, sky.windZ * 0.1)
  const restored = JSON.parse(JSON.stringify(clock))
  assert.deepEqual(conditions(restored), sky)
  restored.weatherTime = 0
  const calm = tickWeather(restored, 1)
  for (const key of ['windTravel', 'driftX', 'driftZ']) assert.equal(calm[key], sky[key])
})

test('squalls move the plane aloft but allow landing and a stationary stop in either direction', () => {
  const clock = { dayTime: 0, weatherTime: weatherStart('Squall') }
  const sky = conditions(clock)
  const level = launch(-1)
  const air = airMotion(level, sky, level.y - flightSurface(level.x, level.z))
  advance(level, {}, 1 / 60, undefined, sky)
  assert.equal(level.x, air.x / 60)
  assert.equal(level.y, 280 + air.y / 60)
  for (const p of fields)
    for (const sign of [-1, 1]) {
      const s = { ...launch(-1), x: p.x, z: p.z + sign * 350, y: 80, heading: sign === 1 ? 0 : Math.PI }
      const start = { ...clock }
      for (let i = 0; i < 600; i++)
        advance(s, { brake: true, lift: -1 }, 1 / 60, undefined, tickWeather(start, 1 / 60, sky))
      assert.ok(s.parked && !s.speed && s.crashes === 0)
      const { x, y, z } = s
      advance(s, {}, 1 / 60, undefined, sky)
      assert.deepEqual([s.x, s.y, s.z], [x, y, z])
    }
})

test('pursuit leaders bank and pitch smoothly through every waypoint above terrain', () => {
  for (const m of missions.filter((m) => m.kind === 3)) {
    const s = launch(m.id)
    for (let j = 0; j < m.route.length; j++) {
      s.leg = j
      s.fraction = 0.99999
      const before = target(s)
      s.leg = (j + 1) % m.route.length
      s.fraction = 0
      const after = target(s)
      assert.ok(dist(before, after) < 0.02)
      assert.ok(Math.abs(turn(before.heading - after.heading)) < 0.001)
      assert.ok(Math.abs(before.pitch - after.pitch) < 0.001)
      assert.ok(Math.abs(before.bank - after.bank) < 0.001)
      for (let step = 0; step < 80; step++) {
        s.fraction = step / 80
        const p = target(s)
        assert.ok(p.y > height(p.x, p.z) + 50)
      }
    }
  }
})

test('a Roundup escort clears the ridge beside the player without moving twice on render', () => {
  const traffic = createTraffic(139)
  const s = { ...launch(43, 0, 2), progress: 9, heading: 0, x: 420, y: 601, z: -4800 }
  const escort = traffic.roundup[8]
  traffic.place(s)
  let peak = 0,
    climb = false,
    descent = false
  for (let frame = 1; frame <= 2300; frame++) {
    const previous = escort.position.y
    s.time = frame / 60
    s.z -= s.speed / 60
    traffic.place(s)
    const { x, y, z } = escort.position
    const pitch = escort.rotation.x
    assert.ok(y > height(x, z) + 10)
    assert.ok(Math.abs(y - previous) < 0.8)
    if (pitch > 0.2 && y > previous) climb = true
    if (pitch < -0.2 && y < previous) descent = true
    peak = Math.max(peak, y)
    traffic.place(s)
    assert.equal(escort.position.y, y)
    assert.equal(escort.rotation.x, pitch)
  }
  assert.ok(climb && descent && peak > 745)
})

test('Roundup aircraft fly through their orbit and join the V without teleporting', () => {
  const traffic = createTraffic(139)
  const s = launch(1)
  const p = traffic.roundup[0]
  traffic.place(s)
  const previous = p.position.clone()
  for (let step = 1; step <= 900; step++) {
    s.time = step / 60
    traffic.place(s)
    const g = target(s)
    assert.ok(dist(g, p.position) < 0.001)
    assert.ok(Math.abs(turn(g.heading - bearing(previous, p.position))) < 0.01)
    assert.ok(Math.abs(Math.asin((g.y - previous.y) / dist(previous, g)) - g.pitch) < 0.01)
    assert.ok(Math.abs(p.rotation.z) > 0.3)
    previous.copy(p.position)
  }
  Object.assign(s, { x: previous.x, y: previous.y, z: previous.z + 75, heading: 0, progress: 1 })
  traffic.place(s)
  assert.equal(previous.distanceTo(p.position), 0)
  for (let frame = 1; frame <= 720; frame++) {
    s.time += 1 / 60
    s.z -= s.speed / 60
    traffic.place(s)
    const d = previous.distanceTo(p.position)
    assert.ok(d > 0.3 && d < 2.5)
    assert.ok(Math.abs(turn(-p.rotation.y - bearing(previous, p.position))) < 0.01)
    previous.copy(p.position)
  }
  assert.ok(p.position.z > s.z && Math.abs(p.position.x - s.x + 48) < 5)
})

test('gold pace planes have continuous positions and headings across every race gate', () => {
  for (const m of missions.filter((m) => ringCourse(m))) {
    const s = launch(m.id)
    for (let i = 0; i < m.route.length - 1; i++) {
      s.time = goldSplit(m, i) - 0.0001
      const a = pacePlane(s)
      s.time += 0.0002
      const b = pacePlane(s)
      assert.ok(dist(a, b) < 0.02 && b.y > height(b.x, b.z) + 35)
      assert.ok(Math.abs(turn(a.heading - b.heading)) < 0.001)
      assert.ok(Math.abs(a.pitch - b.pitch) < 0.001 && Math.abs(a.bank - b.bank) < 0.001)
    }
  }
})

test('all nine Flyby Run aircraft follow their approach and align before a boosted intercept', () => {
  const s = flybyRun(launch(0)),
    traffic = createTraffic(139)
  traffic.place(s)
  const previous = traffic.course.map((p) => p.position.clone())
  for (let step = 1; step <= 2400; step++) {
    s.time = step / 60
    traffic.place(s)
    traffic.course.forEach((p, i) => {
      const a = previous[i],
        b = p.position
      assert.ok(Math.abs(turn(-p.rotation.y - bearing(a, b))) < 0.005)
      assert.ok(Math.abs(p.rotation.x - Math.asin((b.y - a.y) / dist(a, b))) < 0.005)
      if (b.z >= 1100 - topSpeed * s.time) {
        assert.equal(a.x, b.x)
        assert.equal(a.y, b.y)
        assert.ok(Math.abs(p.rotation.z) < 1e-8)
      }
      a.copy(b)
    })
  }
})

test('missions stamp postcards without tracking, refilling boost or enabling rainbow trails', () => {
  const save = { cards: [] }
  const sky = conditions({ dayTime: 400, weatherTime: 0 })
  const s = { ...launch(0), charge: 0.12, failed: true, guide: 0, progress: 2 }
  explore(s, save, sky)
  const visitor = s.explore.events[0]
  assert.ok(encounterVisibility(dist(s, visitor)) > 0)
  assert.ok(!guide(s))
  for (const p of [landmarks[0], visitor]) {
    s.time += 10
    const { x, y, z } = discoveryPosition(p, s.time)
    Object.assign(s, { x, y, z })
    assert.equal(explore(s, save, sky).card.id, p.id)
    assert.equal(explore(s, save, sky), undefined)
    assert.equal(s.charge, 0.12)
    assert.equal(s.failed, true)
    assert.equal(s.progress, 2)
    assert.equal(s.explore.rainbow, undefined)
  }
  assert.deepEqual(save.cards, ['pier', visitor.id])
  const free = freeFlight(s)
  assert.deepEqual(discoveryPosition(free.explore.events[0], free.time), discoveryPosition(visitor, s.time))
  assert.equal(explore(free, save, sky), undefined)
  const repeat = { ...s, explore: { events: [{ ...visitor, collected: false }], next: 300 } }
  assert.equal(explore(repeat, save, sky), undefined)
  assert.equal(repeat.charge, 0.12)
})

test('village displays stay near groups of homes even in strong wind and at high cruise altitude', () => {
  const sky = { ...conditions({ dayTime: 0, weatherTime: 0 }), windX: 8, windZ: -6 }
  const local = ['fireworks', 'kites', 'lanterns', 'balloons', 'blimp']
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
  for (const site of settlements.villages) {
    assert.ok(height(site.x, site.z) > 0)
    assert.ok(settlements.lots.filter((lot) => distance(lot, site) < 90).length >= 3)
  }
  for (const id of local) {
    // Make this visitor the only missing postcard.
    const cards = visitors.map((v) => v.id).filter((other) => other !== id)
    const s = { ...freeFlight(launch(0)), y: 1950, explore: { seed: 1283, events: [], next: 0 } }
    explore(s, { cards }, sky)
    const [p] = s.explore.events
    assert.equal(p.id, id)
    assert.equal(encounterVisibility(dist(s, p)), 0)
    const centre = p.circle
      ? { x: p.x - p.circle.radius * Math.sin(p.heading), z: p.z + p.circle.radius * Math.cos(p.heading) }
      : p
    assert.ok(settlements.villages.some((site) => distance(centre, site) < 0.01))
    if (id === 'fireworks') assert.equal(p.base, height(p.x, p.z))
    if (id === 'kites') assert.equal(p.heading, Math.atan2(sky.windZ, sky.windX))
    for (const t of [0, 60, 180, 900]) {
      const point = discoveryPosition(p, t)
      const limit = id === 'blimp' ? 410 : ['fireworks', 'kites'].includes(id) ? 0 : 180
      assert.ok(distance(centre, point) <= limit)
      assert.ok(point.y < 1200)
    }
  }
})

test('a pilot facing away from the islands gets a sky encounter even with only fireworks left to collect', () => {
  const s = { ...freeFlight(launch(0)), x: 9200, z: 9200, heading: 2.35, explore: { seed: 1283, events: [], next: 0 } }
  const cards = visitors.map((v) => v.id).filter((id) => id !== 'fireworks')
  explore(s, { cards }, conditions({ dayTime: 0, weatherTime: 0 }))
  assert.ok(['whale', 'manta', 'saucers'].includes(s.explore.events[0].id))
})

test('visitors stay clear of all mission legs, including moving targets and pursuit loops', () => {
  const ground = ({ x, z }) => new T.Vector3(x, 0, z)
  const closest = new T.Vector3()
  for (const m of missions) {
    const path = [m.start, ...m.route]
    if (m.kind === 3) path.push(m.route[0])
    const legs = path.slice(1).map((p, i) => new T.Line3(ground(path[i]), ground(p)))
    for (const seed of [1, 831, 5341, 98545]) {
      const s = launch(m.id)
      const sky = conditions({ dayTime: seed === 831 ? 0 : 400, weatherTime: 90 })
      s.explore = { events: [], next: 0, seed }
      explore(s, { cards: [] }, sky)
      for (const p of s.explore.events) {
        for (let time = 0; time <= 900; time += 5) {
          const center = ground(discoveryPosition(p, time))
          for (const leg of legs) {
            leg.closestPointToPoint(center, true, closest)
            assert.ok(closest.distanceTo(center) > 580, m.name + ' / ' + p.id)
          }
        }
      }
    }
  }
})

test('discoveries skip Flyby Run and stay away from runways across old saves and reloads', (t) => {
  const save = { cards: [] }
  const sky = conditions({ dayTime: 400, weatherTime: 0 })
  const run = flybyRun(launch(0))
  assert.equal(explore(run, save, sky), undefined)
  assert.equal(run.explore, undefined)
  const s = freeFlight(launch(0))
  // Start without discovery data and reproduce the calm-weather balloon sighting.
  t.mock.method(Math, 'random', () => 2048 / 2 ** 32, { times: 1 })
  explore(s, save, sky)
  assert.equal(s.explore.events.length, 1)
  assert.equal(s.explore.events[0].id, 'balloons')
  assert.equal(encounterVisibility(dist(s, s.explore.events[0])), 0)
  let previous = s.explore.events[0]
  const copy = JSON.parse(JSON.stringify(s))
  const otherSave = structuredClone(save)
  for (let second = 1; second < 480; second++) {
    for (const flight of [s, copy]) {
      flight.time = second
      flight.z -= 40
      if (flight.z < -8600) flight.z = 8600
      explore(flight, flight === s ? save : otherSave, sky)
    }
    // Compare the saved data. JSON stores calm wind drift of -0 as 0.
    assert.equal(JSON.stringify(s.explore), JSON.stringify(copy.explore))
    assert.ok(s.explore.events.length <= 1)
    for (const p of s.explore.events) {
      assert.ok(fields.every((f) => Math.abs(f.x - p.x) >= 240 || Math.abs(f.z - p.z) >= 700))
      assert.ok(p.y >= height(p.x, p.z) + 160)
      if (previous !== p) {
        assert.ok(p.born - previous.born >= 120)
        assert.ok(dist(p, s) > 4800)
        previous = p
      }
    }
  }
})

test('the whole postcard set is reachable, with weather-specific surprises, one reward per visit and no duplicate stamps', () => {
  const save = { cards: [] }
  const s = freeFlight(launch(0))
  const sky = conditions({ dayTime: 400, weatherTime: 0 })
  s.explore = { events: [], next: 1e6, seed: 6888 }
  s.time = 1
  for (const card of landmarks) {
    assert.ok(card.y > height(card.x, card.z) + 90)
    Object.assign(s, { x: card.x, y: card.y, z: card.z, guide: card.region, charge: 0.1, failed: true })
    assert.equal(guide(s), card)
    assert.equal(explore(s, save, sky).card.id, card.id)
    assert.equal(s.guide, undefined)
    assert.equal(s.charge, 1)
    assert.equal(s.failed, false)
    assert.equal(explore(s, save, sky), undefined)
  }
  s.explore.next = 0
  const ids = new Set()
  for (const [dayTime, weatherTime] of [
    [400, 0],
    [0, 0],
    [400, weatherStart('Showers')],
  ]) {
    const now = conditions({ dayTime, weatherTime })
    for (let j = 0; j < 16; j++) {
      Object.assign(s, { x: 0, z: 1100, y: 300, heading: 0, time: s.time + 190 })
      explore(s, save, now)
      const event = s.explore.events[0]
      assert.ok(event)
      const v = visitors.find((p) => p.id === event.id)
      if (v.when === 'wet') assert.ok(now.rain > 0.25)
      if (v.when === 'dark') assert.ok(now.night > 0.25)
      if (v.when === 'fair') assert.ok(now.cloud < 0.6)
      assert.ok(dist(event, s) > 4800)
      Object.assign(s, { x: event.x, y: event.y, z: event.z, charge: 0 })
      const reward = explore(s, save, now)
      assert.equal(reward.fresh, !ids.has(event.id))
      assert.equal(s.explore.rainbow, s.time + 18)
      assert.equal(explore(s, save, now), undefined)
      // Leave the area before the next pass, beyond the return margin.
      Object.assign(s, { x: event.x > 0 ? -8000 : 8000, z: 0, time: s.time + 110 })
      explore(s, save, now)
      assert.equal(s.explore.events.length, 0)
      ids.add(event.id)
    }
  }
  assert.equal(ids.size, visitors.length)
  assert.equal(save.cards.length, postcards.length)
  assert.equal(new Set(save.cards).size, 18)
})

test('sailing courses point along the track and leave room for the hull and neighboring boats', () => {
  const routes = sailingRoutes()
  assert.ok(routes.length >= regions.length)
  for (const route of routes) {
    for (const course of route.courses) {
      for (let step = 0; step < 144; step++) {
        const t = (TAU * step) / (144 * course.rate)
        const a = pose(course, t),
          b = pose(course, t + 0.001)
        assert.ok(Math.abs((b.x - a.x) * 1000 - a.speed * Math.cos(a.yaw)) < 0.001)
        assert.ok(Math.abs((b.z - a.z) * 1000 + a.speed * Math.sin(a.yaw)) < 0.001)
        for (const dx of [-24, 0, 24])
          for (const dz of [-24, 0, 24]) {
            assert.ok(height(route.x + a.x + dx, route.z + a.z + dz) < -5)
          }
      }
    }
    for (let i = 1; i < route.courses.length; i++) {
      const [inner, outer] = route.courses.slice(i - 1, i + 1)
      assert.ok((outer.radius - inner.radius) * outer.aspect > 38)
    }
  }
})

test('wakes stay on the sea through turns and follow the stern track even in a crosswind', () => {
  const route = sailingRoutes()[0],
    scene = new T.Group(),
    sky = conditions({ dayTime: 400, weatherTime: weatherStart('Squall') })
  const fleet = regatta(scene, route, 0)
  for (const t of [0, 22, 130]) {
    fleet.animate(t, sky)
    const [boat, wake] = fleet.group.children
    const vertices = wake.geometry.attributes.position
    for (let j = 0; j < vertices.count; j++) assert.ok(Math.abs(vertices.getY(j) - 0.14) < 0.001)
    const centre = (i) =>
      new T.Vector3()
        .fromBufferAttribute(vertices, i)
        .lerp(new T.Vector3().fromBufferAttribute(vertices, i + 1), 0.5)
    const bow = centre(0),
      tail = centre(vertices.count - 2)
    const heading = boat.rotation.y
    assert.ok(Math.abs(bow.x - boat.position.x - 0.48 * 38 * boat.scale.x * Math.cos(heading)) < 0.001)
    assert.ok(Math.abs((tail.x - bow.x) * Math.sin(heading) + (tail.z - bow.z) * Math.cos(heading)) > 4)
  }
})

test('the pier spans dry shore to boarding deck, with a continuous walking surface', () => {
  const p = landmarks[0],
    site = new T.Group()
  landmarksArt.pier(site)
  site.updateMatrixWorld()
  assert.ok(height(p.x - 217, p.z) > 0)
  assert.ok(height(p.x, p.z) < 0)
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0), 0, 0.7)
  for (let x = -216; x <= 0; x += 0.5) {
    ray.ray.origin.set(x, 14.5, 1)
    assert.ok(ray.intersectObject(site).length, 'gap at ' + x)
  }
})

test('the Scarlet Gull and drifting encounters can be collected at their visible locations', () => {
  const ship = landmarks[1],
    s = freeFlight(launch(0)),
    save = { cards: [] }
  s.time = 12
  const boat = discoveryPosition(ship, s.time)
  s.explore = { events: [], next: 100, seed: 1 }
  Object.assign(s, { x: boat.x, y: boat.y, z: boat.z + 246, shield: 0 })
  assert.ok(dist(s, ship) > 300)
  assert.equal(explore(s, save, {}).card.id, 'ship')
  s.explore.events.push({
    id: 'lanterns',
    x: s.x - 305,
    y: s.y,
    z: s.z,
    born: 0,
    drift: { x: 1, y: 2, z: 0 },
  })
  assert.equal(explore(s, save, {}).card.id, 'lanterns')
})

test('the boom and the hull heel to leeward on either tack', () => {
  const fleet = regatta(new T.Group(), sailingRoutes()[0], 0)
  for (const sign of [-1, 1]) {
    fleet.animate(0, { windX: 0, windZ: 7 * sign })
    const [boat] = fleet.group.children
    assert.equal(Math.sign(boat.getObjectByName('sails').scale.z), sign)
    assert.equal(Math.sign(boat.rotation.x), sign)
  }
})

test('both cable cars clear the alpine slope all the way to their platforms', () => {
  const p = landmarks.find((p) => p.id === 'castle'),
    root = new T.Group()
  const animate = landmarksArt.castle(root)
  const [site, ...cars] = root.children.filter((part) => part.userData.site)
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0))
  assert.equal(cars.length, 2)
  for (let t = 0; t <= 103; t += 0.5) {
    animate(t)
    for (const {
      position: { x, y, z },
    } of cars) {
      const floor = y - 15
      assert.ok(floor > height(x + p.x, z + p.z) - p.base)
      ray.ray.origin.set(x, y - 4, z)
      const hit = ray.intersectObject(site)[0]
      if (hit) assert.ok(hit.point.y <= floor + 0.01)
    }
  }
})

test('a distant encounter emerges gradually and stays put through a long inspection and a return pass', () => {
  const s = freeFlight(launch(0))
  const sky = conditions({ dayTime: 400, weatherTime: 0 }),
    save = { cards: [] }
  s.explore = { events: [], seed: 1283, next: 0 }
  explore(s, save, sky)
  const p = s.explore.events[0]
  const distance = dist(s, p)
  assert.ok(distance > 4800 && distance < 5800)
  let last = 0
  for (let d = distance; d > 0; d -= 10) {
    const a = encounterVisibility(d)
    assert.ok(a >= last && a - last < 0.008)
    last = a
  }
  assert.equal(last, 1)
  for (const second of [40, 55, 99, 185, 300, 405]) {
    const point = discoveryPosition(p, second)
    Object.assign(s, { x: point.x + 500, y: point.y, z: point.z, time: second })
    explore(s, save, sky)
    assert.deepEqual(s.explore.events, [p])
  }
  const c = discoveryPosition(p, 406)
  Object.assign(s, { x: c.x, y: c.y, z: c.z, time: 406 })
  assert.equal(explore(s, save, sky).card.id, p.id)
  s.time = 445
  explore(s, save, sky)
  assert.deepEqual(s.explore.events, [p])
  s.x += 6500
  explore(s, save, sky)
  assert.ok(!s.explore.events.includes(p))
  assert.ok(s.explore.events.every((e) => dist(e, s) > 4800 && e.id !== p.id))
})

test('visitor paths have no 53-second stop and the airship points along its turn', () => {
  const p = { id: 'blimp', x: 3, y: 280, z: 119, heading: 0.7, born: 0, circle: { radius: 360, speed: 9 } }
  for (const t of [0, 52, 53, 90, 135, 255]) {
    const a = discoveryPosition(p, t),
      b = discoveryPosition(p, t + 0.01)
    assert.ok(Math.abs((b.x - a.x) * 100 + 9 * Math.cos(a.heading)) < 0.002)
    assert.ok(Math.abs((b.z - a.z) * 100 + 9 * Math.sin(a.heading)) < 0.002)
  }
  const balloon = { id: 'balloons', x: 0, y: 400, z: 0, drift: { x: 2, z: 1, y: 0.6 }, born: 0 }
  assert.ok(discoveryPosition(balloon, 80).x > discoveryPosition(balloon, 53).x + 30)
})

test('a rainbow only awards its card while visible and the launchpad stays empty until departure', () => {
  const s = freeFlight(launch(0)),
    save = { cards: [] }
  s.time = 12
  const event = { x: s.x, z: s.z, y: s.y, born: 0, id: 'rainbow', when: 'wet' }
  s.explore = { events: [event], seed: 2, next: 500 }
  const day = conditions({ dayTime: 400, weatherTime: 0 })
  assert.equal(explore(s, save, day), undefined)
  assert.equal(event.intensity, 0)
  assert.equal(explore(s, save, conditions({ dayTime: 400, weatherTime: weatherStart('Showers') })).card.id, 'rainbow')
  const pad = landmarks.find((p) => p.id === 'rocket')
  Object.assign(s, { x: pad.x, z: pad.z + 1100, time: 33 })
  explore(s, save, day)
  assert.equal(s.explore.launch, 33)
  s.time += 170
  explore(s, save, day)
  assert.equal(s.explore.launch, 33)
  s.x += 7500
  explore(s, save, day)
  assert.equal(s.explore.launch, undefined)
})

test('both cascades flow downhill into the pool and the outlet reaches sea level', () => {
  const root = new T.Group()
  landmarksArt.mill(root)
  const { position, flow } = root.children.find((o) => o.geometry?.attributes.flow).geometry.attributes
  let seconds = -1,
    y = Infinity,
    drops = 0,
    falling = false
  for (let i = 0; i < position.count; i++) {
    if (flow.getX(i) !== 0) continue
    const t = flow.getY(i)
    assert.ok(Number.isFinite(t) && t >= seconds)
    assert.ok(position.getY(i) <= y + 0.5)
    if (flow.getZ(i) > 0 && !falling) drops++
    falling = flow.getZ(i) > 0
    y = position.getY(i)
    seconds = t
  }
  assert.equal(drops, 2)
  assert.ok(y + landmarks.find((p) => p.id === 'mill').base <= 0)
})
