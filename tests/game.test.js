import test from 'node:test'
import assert from 'node:assert/strict'
import {
  advance,
  launch,
  freeFlight,
  resetLeg,
  flyby,
  target,
  topSpeed,
  score,
  runway,
} from '../src/flight.js'
import { missions, fields, dist, regions, TAU, bearing, turn, clamp, regionAt } from '../src/world.js'
import { fleet, airplane } from '../src/planes.js'
import { unlocked } from '../src/menus.js'
import { control } from './pilot.js'

function fly(s, digital = false) {
  let passed = 0,
    complete = false
  while (!s.done && s.time < 440) {
    // Read the next marker ten times a second, with the same movement inputs as the game.
    const input = control(s)
    if (digital) {
      input.steer = Math.abs(input.steer) > 0.095 ? Math.sign(input.steer) : 0
      input.lift = Math.abs(input.lift) > 0.09 ? Math.sign(input.lift) : 0
    }
    for (let j = 0; j < 6; j++) {
      const event = advance(s, input, 1 / 60)
      if (event === 'pass') passed++
      if (event === 'complete') complete = true
      assert.ok(s.speed <= topSpeed)
    }
  }
  let m = missions[s.id],
    label = m.name + ' / ' + fleet[s.plane].name + ' gate ' + s.progress
  assert.ok(complete, label)
  assert.equal(s.crashes, 0, label)
  assert.equal(s.progress, m.goal, label)
  if (m.kind !== 3) assert.equal(passed, m.goal - 1, label)
  return s.time
}

test('campaign duration, including a conservative lower bound for a perfect run', () => {
  // Treat both ends of every leg as if a pilot could enter and exit at the closest
  // edges for free. Moving tag targets get extra slack. Pursuit uses formation time.
  let min = 0
  for (const m of missions) {
    if (m.kind === 3) {
      min += m.goal
      continue
    }
    const slack = m.radius + (m.kind === 1 ? Math.hypot(47, 24) : 0)
    m.route.forEach((p, j) => {
      min += Math.max(0, dist(p, j ? m.route[j - 1] : m.start) - 2 * slack) / topSpeed
    })
  }
  console.log('Conservative flight time at boost speed:', Math.floor(min), 'seconds')
  assert.ok(min > 3600)
})
test('complete all 54 flights on digital controls, switching to each earned aircraft', () => {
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
test('every airframe handles every course with analog controls', () => {
  for (let id = 0; id < 13; id++) for (const m of missions) fly(launch(m.id, id))
})
test('fleet and region rewards are distinct and renderable', () => {
  assert.equal(new Set(fleet.map((p) => p.name)).size, 66)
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
        lift: s.y < 1450 ? 1 : 0,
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
