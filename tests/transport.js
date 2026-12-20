import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { routes, nearRoute, network, regionals, roads } from '../src/routes.js'
import { height, fields, dist, turn } from '../src/world.js'
import { groundTransport } from '../src/transport.js'
import { timetable, shuttle, diversion, returnTrip } from '../src/services.js'
import { createObstacles } from '../src/obstacles.js'
import { launch } from '../src/flight.js'

test('the rails and road shoulders clear the terrain without cutting through airfields', () => {
  for (const route of network) {
    const road = route.kind === 'road'
    const edge = road ? 6.1 : 3.7
    for (let d = 0; d < route.length; d += 2) {
      const center = route.at(d)
      assert.ok(Math.abs(center.slope) < (road ? 0.12 : 0.06))
      for (const f of fields) assert.ok(Math.abs(center.x - f.x) > 140 || Math.abs(center.z - f.z) > 521)
      for (const lane of [-edge, 0, edge]) {
        const p = route.at(d, lane)
        assert.ok(nearRoute(p.x, p.z, 8))
        assert.ok(p.y - height(p.x, p.z) > 1.3)
      }
    }
    if (!route.closed) continue
    const a = route.at(-0.05),
      b = route.at(0.05)
    assert.ok(Math.abs(dist(a, b) - 0.1) < 0.003)
    assert.ok(Math.abs(turn(a.yaw - b.yaw)) < 0.01)
  }
})

test('the two loop trains brake, dwell at the platform, and depart without jumping at the loop seam', () => {
  for (const route of routes.filter((r) => r.kind !== 'road')) {
    const { period, trip, platform } = timetable(route)
    let stopped = 0
    const position = (t) => {
      const { way, d } = trip(t)
      return way.at(d)
    }
    for (let i = 0; i < period * 10; i++) {
      const t = i / 10
      const p = position(t)
      const speed = dist(p, position(t + 0.1)) * 10
      assert.ok(speed < 18.3)
      assert.ok(dist(position(t + period), p) < 1e-5)
      if (speed < 0.001) {
        stopped++
        assert.ok(dist(p, route.at(platform)) < 48)
      }
    }
    assert.ok(stopped >= 156 && stopped <= 260)
  }
})

test('moving vehicles, stations, bridge piers and open spans follow the same flight clock', () => {
  const transport = groundTransport(new Scene())
  const obstacles = createObstacles(transport.solids)
  const hit = (route, d, h, lane = 0, time = 0, parkedTime = 0) => {
    const p = route.at(d, lane)
    const s = { ...launch(-1), x: p.x, y: p.y + h, z: p.z, heading: Math.PI - p.yaw, time, parkedTime }
    obstacles.begin(s)
    s.z += 0.05
    return obstacles.check(s)
  }
  assert.equal(hit(routes[0], 33, 4), 'Train')
  assert.equal(hit(routes[0], 33, 9), undefined)
  assert.equal(hit(routes[0], 33, 4, 0, 20), undefined)
  assert.equal(hit(routes[0], 1253, 12, -11), 'Station')
  assert.equal(hit(routes[1], 447, 4), 'Train')
  assert.equal(hit(routes[1], 447, 4, 0, 0, 20), undefined)
  assert.equal(hit(routes[1], 394.5, -64), 'Railway')
  assert.equal(hit(routes[1], 416, -61), undefined)
  assert.equal(hit(routes[2], 1216, 2.6, 2.54), 'Truck')
  assert.equal(hit(routes[2], 1216, 2.6, 2.54, 20), undefined)
  assert.equal(hit(routes[3], 2260, 1, -2.54), 'Car')
  assert.equal(hit(routes[3], 2260, 1, -2.54, 20), undefined)
  for (const route of regionals) {
    const { d } = shuttle(route).trip(0)
    assert.equal(hit(route, d, 4), 'Train')
    assert.equal(hit(route, d, 4, 0, 30), undefined)
    assert.equal(hit(route, route.service.middle, 7, route.service.side * 10), 'Station')
  }
})

test('each branch splits from the main line and rejoins at grade in both lanes', () => {
  for (const route of routes) {
    const way = diversion(route)
    const { from, to } = route.branch.join
    for (const [trunk, branch] of [
      [from, from],
      [to, to + way.extra],
    ]) {
      for (const lane of [-2.54, 0, 2.54]) {
        const main = route.at(trunk, lane)
        const a = way.at(branch - 0.01, lane),
          b = way.at(branch + 0.01, lane)
        assert.ok(dist(main, a) < 0.013 && dist(main, b) < 0.013)
        assert.ok(Math.abs(turn(a.yaw - b.yaw)) < 0.002)
      }
    }
    const mid = route.branch.length / 2
    assert.ok(dist(way.at(from + mid), route.branch.at(mid)) < 0.001)
    assert.ok(dist(way.at(from + mid), route.at(from + mid)) > 50)
  }
})

test('regional diesels serve every platform, stop before reversing and keep both cabs on track', () => {
  for (const route of regionals) {
    const { stops, period, trip } = shuttle(route)
    const calls = new Set()
    let reversals = 0
    for (let i = 0; i < period * 10; i++) {
      const t = i / 10,
        a = trip(t),
        b = trip(t + 0.1)
      assert.ok(a.d >= 30 && a.d <= route.length - 30)
      assert.ok((b.d - a.d) * b.sign >= -0.001 && Math.abs(b.d - a.d) <= 1.601)
      assert.ok(Math.abs(trip(t + period).d - a.d) < 1e-6)
      if (a.d === b.d) calls.add(stops.findIndex((p) => Math.abs(p - a.d) < 0.01))
      if (a.sign !== b.sign) {
        assert.ok(Math.abs(a.d - b.d) < 0.01)
        reversals++
      }
    }
    assert.deepEqual(calls, new Set([0, 1, 2]))
    assert.equal(reversals, 2)
    assert.ok(stops.some((d) => dist(route.at(d), route.service.road.at(0)) < 52))
  }
})

test('road traffic rounds each turning circle continuously and returns in the opposite lane', () => {
  for (const route of roads) {
    const way = returnTrip(route)
    for (let d = 0; d < way.length; d += 0.5) {
      const a = way.at(d),
        b = way.at(d + 0.5)
      assert.ok(dist(a, b) > 0.23 && dist(a, b) < 0.59)
      assert.ok(Math.abs(turn(b.yaw - a.yaw)) < 0.055)
      assert.ok(dist(a, way.at(d + way.length * 0.5)) > 4.9)
    }
    const mid = route.length / 2
    assert.ok(dist(way.at(mid), route.at(mid, -2.54)) < 0.001)
    assert.ok(dist(way.at(way.length / 2 + mid), route.at(mid, 2.54)) < 0.001)
  }
})
