import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Scene, Vector3, Raycaster } from 'three'
import {
  laneWidth,
  railGauge,
  wheelLine,
  roadEdge,
  routes,
  nearRoute,
  network,
  regionals,
  roads,
} from '../src/routes.js'
import { height, fields, dist, turn } from '../src/world.js'
import { automobile, train, localTrain } from '../src/vehicles.js'
import { sunlight } from '../src/lighting.js'
import { driverRadius } from '../src/trains.js'
import { rightOfWay } from '../src/ways.js'
import { station, localStop } from '../src/stations.js'
import { groundTransport } from '../src/transport.js'
import { timetable, shuttle, diversion, returnTrip } from '../src/services.js'
import { createObstacles } from '../src/obstacles.js'
import { launch } from '../src/flight.js'

test('vehicle dimensions fit their lanes and rolling stock sits on standard gauge rails', () => {
  const scene = new Scene()
  const bounds = (o) => new Box3().setFromObject(o, true)
  const car = bounds(automobile(scene, 0, false)).getSize(new Vector3())
  const truck = bounds(automobile(scene, 0, true)).getSize(new Vector3())
  assert.ok(car.x > 1.65 && car.x < 2 && car.y < 1.8 && car.z > 4 && car.z < 5)
  assert.ok(truck.x > 2.3 && truck.x < 2.6 && truck.y < 4 && truck.z > 8 && truck.z < 11)
  assert.ok((laneWidth - truck.x) / 2 > 0.4)
  assert.equal(railGauge, 1.435)
  for (const { body } of [...train(scene, true), ...train(scene, false), ...localTrain(scene, 0)]) {
    const box = bounds(body)
    assert.ok(box.max.x < 1.7 && box.max.y < 4.8 && Math.abs(box.min.y) < 0.001)
    const wheels = new Set()
    const points = body.children[0].geometry.attributes.position
    for (let i = 0; i < points.count; i++) {
      const p = new Vector3().fromBufferAttribute(points, i).applyMatrix4(body.matrixWorld)
      if (p.y > 0.001) continue
      assert.ok(Math.abs(Math.abs(p.x) - wheelLine) < 0.11)
      wheels.add(Math.sign(p.x))
    }
    assert.equal(wheels.size, 2)
  }
})

test('rail heads and boarding edges follow the grades at every regional stop', () => {
  for (const route of regionals) {
    const root = new Scene()
    rightOfWay(root, route)
    for (const d of shuttle(route).stops) localStop(root, route, d)
    root.updateMatrixWorld()
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
    for (const d of shuttle(route).stops) {
      for (let k = -26; k <= 26; k += 4) {
        const level = (offset) => {
          const p = route.at(d + k, route.service.side * offset)
          ray.ray.origin.set(p.x, p.y + 2, p.z)
          return ray.intersectObject(root)[0].point.y - p.y
        }
        assert.ok(Math.abs(level(wheelLine)) < 0.01)
        assert.ok(level(1.6) < 0)
        assert.ok(Math.abs(level(1.95) - 0.88) < 0.02)
      }
    }
  }
})

test('platform roofs, gantry and water spout leave the trains visible along every bend', () => {
  for (const route of [...routes.filter((r) => r.kind !== 'road'), ...regionals]) {
    const root = new Scene()
    const stops = route.service ? shuttle(route).stops : [timetable(route).platform]
    for (const d of stops) {
      if (route.service) localStop(root, route, d)
      else station(root, route, d)
    }
    root.updateMatrixWorld()
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
    for (const d of stops) {
      const half = route.service ? 32 : route.kind === 'steam' ? 42 : 56
      for (let k = -half; k <= half; k += 2) {
        for (const x of [-1.7, 0, 1.7]) {
          const p = route.at(d + k, x)
          ray.ray.origin.set(p.x, p.y + 40, p.z)
          assert.equal(ray.intersectObject(root).length, 0, route.kind + ' at ' + (d + k))
        }
      }
    }
  }
})

test('all four faces of the Azure Bay clock show the selected time while the train is stopped', () => {
  const scene = new Scene()
  const transport = groundTransport(scene)
  const bay = routes[0].at(timetable(routes[0]).platform)
  const setHour = (hour) => transport.update(bay, 99, { hour, windX: 0, windZ: 0 })
  setHour(0)
  const hands = scene.getObjectsByProperty('name', 'Hour hand')
  assert.equal(hands.length, 4)
  const tip = (hand) => new Vector3(0, 1, 0).applyQuaternion(hand.quaternion)
  for (const hand of hands) assert.ok(tip(hand).y > 0.99)
  setHour(3.5)
  const centre = hands.reduce((v, h) => v.add(h.position), new Vector3()).multiplyScalar(0.25)
  for (const hand of hands) {
    const normal = hand.position.clone().sub(centre).normalize()
    const right = new Vector3(0, 1, 0).cross(normal)
    assert.ok(tip(hand).dot(right) > 0.96)
  }
  const minutes = scene.getObjectsByProperty('name', 'Minute hand')
  assert.equal(minutes.length, 4)
  for (const hand of minutes) assert.ok(tip(hand).y < -0.99)
})

test('the rails and road shoulders clear the terrain without cutting through airfields', () => {
  for (const route of network) {
    const road = route.kind === 'road'
    const edge = road ? roadEdge : 2.75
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

test('steam driving axles follow distance through station stops, route changes and replay seeks', () => {
  const { trip, period } = timetable(routes[0])
  const engine = train(new Scene(), true)[0]
  const wheel = engine.body.getObjectByName('Driving axle')
  const pose = (time) => {
    engine.drive(trip(time).distance)
    return wheel.rotation.x
  }
  const initial = pose(0)
  let last = initial,
    stopped = 0
  for (let i = 1; i <= period * 10; i++) {
    const angle = pose(i / 10)
    const travel = (angle - last) * driverRadius
    assert.ok(travel >= -1e-6 && travel <= 1.40001)
    if (Math.abs(travel) < 1e-6) stopped++
    last = angle
  }
  assert.ok(stopped >= 156)
  assert.equal(pose(0), initial)
  assert.ok(Math.abs(pose(0.1) - initial - 1.4 / driverRadius) < 1e-6)
})

test('steam is reconstructed after a seek and regional headlight beams follow the leading cab', () => {
  const scene = new Scene()
  const transport = groundTransport(scene)
  const sky = { windX: 2, windZ: -1 }
  const plumeAt = (time) => {
    transport.update(routes[0].at(33), time, sky)
    const steam = scene.getObjectByName('Steam')
    assert.ok(steam.userData.effect)
    return steam.geometry.attributes.centerRadius.array.slice()
  }
  const start = plumeAt(0)
  assert.notDeepEqual(plumeAt(97), start)
  assert.deepEqual(plumeAt(0), start)
  const route = regionals[1],
    schedule = shuttle(route)
  const prior = sunlight.lamps.value
  try {
    sunlight.lamps.value = 1
    for (const time of [0, schedule.period / 2]) {
      const { d, sign } = schedule.trip(time)
      const p = route.at(d)
      transport.update(p, time, sky)
      const train = transport.trains.find((t) => t.root.visible && !t.steam)
      const beam = train.root.getObjectByName('Headlight beam')
      assert.ok(beam.visible && beam.userData.effect)
      assert.ok(dist(beam.position, route.at(d + sign * 19.3)) < 1)
      assert.ok(dist(beam.localToWorld(new Vector3(0, 0, 9.48)), route.at(d + sign * 28.78)) < 1.5)
      const lamps = train.root.getObjectsByProperty('name', 'Cab lamps')
      assert.equal(lamps.length, 2)
      for (const lamp of lamps) {
        const leading = lamp.parent.position.equals(beam.position)
        assert.equal(lamp.material.color.getHex(), leading ? 0xfff4bc : 0xff1c0a)
      }
    }
  } finally {
    sunlight.lamps.value = prior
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
  assert.equal(hit(routes[2], 1216, 2.6, laneWidth / 2), 'Truck')
  assert.equal(hit(routes[2], 1216, 2.6, laneWidth / 2, 20), undefined)
  assert.equal(hit(routes[3], 2260, 1, -(laneWidth / 2)), 'Car')
  assert.equal(hit(routes[3], 2260, 1, -(laneWidth / 2), 20), undefined)
  for (const route of regionals) {
    const { d } = shuttle(route).trip(0)
    assert.equal(hit(route, d, 2.6), 'Train')
    assert.equal(hit(route, d, 2.6, 0, 30), undefined)
    assert.equal(hit(route, route.service.middle, 4, route.service.side * 8), 'Station')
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
      for (const lane of [-(laneWidth / 2), 0, laneWidth / 2]) {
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
      assert.ok(dist(a, way.at(d + way.length * 0.5)) > laneWidth - 0.1)
    }
    const mid = route.length / 2
    assert.ok(dist(way.at(mid), route.at(mid, -(laneWidth / 2))) < 0.001)
    assert.ok(dist(way.at(way.length / 2 + mid), route.at(mid, laneWidth / 2)) < 0.001)
  }
})
