import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { routes, nearRoute } from '../src/routes.js'
import { height, fields, dist, turn } from '../src/world.js'
import { timetable, groundTransport } from '../src/transport.js'
import { createObstacles } from '../src/obstacles.js'
import { launch } from '../src/flight.js'

test('the rails and road shoulders clear the terrain without cutting through airfields', () => {
  for (const route of routes) {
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
    const a = route.at(-0.05),
      b = route.at(0.05)
    assert.ok(Math.abs(dist(a, b) - 0.1) < 0.003)
    assert.ok(Math.abs(turn(a.yaw - b.yaw)) < 0.01)
  }
})

test('both trains brake, dwell at the platform, and depart without jumping at the loop seam', () => {
  for (const route of routes.filter((r) => r.kind !== 'road')) {
    const { period, distance, platform } = timetable(route)
    let stopped = 0
    const position = (t) => route.at(distance(t))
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
    assert.ok(stopped >= 78 && stopped <= 130)
  }
})

test('moving vehicles, stations, bridge piers and open spans follow the same flight clock', () => {
  const transport = groundTransport(new Scene())
  const obstacles = createObstacles(transport.solids)
  const hit = (i, d, h, lane = 0, time = 0, parkedTime = 0) => {
    const p = routes[i].at(d, lane)
    const s = { ...launch(-1), x: p.x, y: p.y + h, z: p.z, heading: Math.PI - p.yaw, time, parkedTime }
    obstacles.begin(s)
    s.z += 0.05
    return obstacles.check(s)
  }
  assert.equal(hit(0, 33, 4), 'Train')
  assert.equal(hit(0, 33, 9), undefined)
  assert.equal(hit(0, 33, 4, 0, 20), undefined)
  assert.equal(hit(0, 1253, 12, -11), 'Station')
  assert.equal(hit(1, 447, 4), 'Train')
  assert.equal(hit(1, 447, 4, 0, 0, 20), undefined)
  assert.equal(hit(1, 394.5, -64), 'Railway')
  assert.equal(hit(1, 416, -61), undefined)
  assert.equal(hit(2, 1216, 2.6, 2.54), 'Truck')
  assert.equal(hit(2, 1216, 2.6, 2.54, 20), undefined)
  assert.equal(hit(3, 2260, 1, -2.54), 'Car')
  assert.equal(hit(3, 2260, 1, -2.54, 20), undefined)
})
