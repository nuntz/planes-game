import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { basin, lower, outlet, shelf, spring, springX, springZ, upper } from '../src/cascades.js'
import { height, hillSites, mix, TAU } from '../src/world.js'
import { landmarks, gullCourse, pose } from '../src/explore.js'
import { landmarkModel } from '../src/models.js'
import { landmarksArt } from '../src/landmarks.js'
import { daylight, dayLength } from '../src/weather.js'

test('the launch bridges retract before ignition and reset for a new approach', () => {
  const root = new T.Group()
  const update = landmarksArt.rocket(root)
  const rocket = root.getObjectByName('Rocket')
  const bridges = root.children.filter((part) => part.name === 'Access bridge')
  assert.equal(bridges.length, 2)
  const clearance = (arm) => new T.Box3().setFromObject(arm).max.x
  update(5)
  for (const arm of bridges) assert.ok(clearance(arm) > -18)
  update(9.6)
  assert.equal(rocket.getObjectByName('Exhaust').visible, false)
  for (const arm of bridges) assert.ok(clearance(arm) < -35)
  update(12)
  assert.ok(rocket.position.y > 0)
  assert.equal(rocket.getObjectByName('Exhaust').visible, true)
  update(60)
  assert.equal(rocket.visible, false)
  update(0)
  assert.ok(rocket.visible && rocket.position.y === 0)
  for (const arm of bridges) assert.ok(clearance(arm) > -18)
})

test('carousel horses alternate without hitting the platform or canopy', () => {
  const root = new T.Group()
  const update = landmarksArt.pier(root)
  const carousel = root.getObjectByName('Carousel')
  const horses = carousel.children.filter((part) => part.name === 'Horse')
  assert.equal(horses.length, 8)
  const rest = horses[0].position.y
  const down = new T.Vector3(0, -1, 0),
    up = new T.Vector3(0, 1, 0)
  const ray = new T.Raycaster()
  const platform = carousel.children.filter((part) => part.isMesh)
  const canopy = carousel.parent.children.filter((part) => part.isMesh)
  for (let i = 0; i < 32; i++) {
    update(i * 0.15)
    root.updateMatrixWorld()
    for (const horse of horses) {
      // Sample the actual ride surfaces just beside the brass pole.
      const centre = horse.localToWorld(new T.Vector3(1, 0, 0))
      ray.set(centre, down)
      const floor = ray.intersectObjects(platform)[0].point.y
      ray.set(centre, up)
      const ceiling = ray.intersectObjects(canopy)[0].point.y
      const bounds = new T.Box3().setFromObject(horse, true)
      assert.ok(bounds.min.y > floor && bounds.max.y < ceiling)
      const height = bounds.max.y - bounds.min.y
      assert.ok(height > 4 && height < 7)
    }
  }
  assert.ok((horses[0].position.y - rest) * (horses[1].position.y - rest) < 0)
})

test('waving adults stand out on the ice on both sides of each entrance', () => {
  const root = new T.Group()
  landmarksArt.ice(root)
  const banks = new Set()
  for (const bird of root.getObjectsByProperty('name', 'Penguin')) {
    const bounds = new T.Box3().setFromObject(bird, true)
    const height = bounds.max.y - bounds.min.y
    assert.ok(height >= 3.5 && height <= 5)
    const { x, z } = bird.position
    // Keep the birds on the flat snow out in front of the ice wall.
    assert.ok(Math.abs(z) > 65 && Math.hypot(Math.abs(x) - 140, Math.abs(z) - 69) < 40)
    banks.add([Math.sign(x), Math.sign(z)].join(','))
  }
  assert.equal(banks.size, 4)
})

test('Highwind clock follows the selected time even when the flight is paused', () => {
  const root = new T.Group()
  const update = landmarksArt.castle(root)
  const tip = (name) =>
    new T.Vector3(0, 1, 0).applyQuaternion(root.getObjectByName(name + ' hand').quaternion)
  update(5, daylight((dayLength * 3.5) / 24))
  assert.ok(tip('Minute').y < -0.99 && tip('Hour').x > 0.96)
  update(5, daylight(0))
  assert.ok(tip('Minute').y > 0.99 && tip('Hour').y > 0.99)
})

test('painted panels keep crisp colours and smooth normals around a closed surface', () => {
  const m = landmarkModel(new T.Group())
  m.panels(24, 2, (u, v) => [Math.cos(2 * Math.PI * u), v, Math.sin(2 * Math.PI * u)],
    (i) => i < 12 ? 0xff0000 : 0x0000ff)
  const { geometry } = m.finish().children[0]
  const { position, normal, color } = geometry.attributes
  const joins = new Map()
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(position.getZ(i)) > 1e-6) continue
    const key = [position.getX(i), position.getY(i)].join()
    if (!joins.has(key)) joins.set(key, [])
    joins.get(key).push(i)
  }
  assert.equal(joins.size, 6)
  const at = (attr, i) => new T.Vector3().fromBufferAttribute(attr, i)
  for (const pair of joins.values()) {
    assert.equal(pair.length, 2)
    const [a, b] = pair
    assert.deepEqual(at(normal, a), at(normal, b))
    assert.ok(Math.abs(normal.getX(a)) > 0.99)
    assert.deepEqual(at(color, a).add(at(color, b)).toArray(), [1, 0, 1])
  }
})

test('the pier gondolas stay upright and clear the boarding deck through a revolution', () => {
  const root = new T.Group()
  const update = landmarksArt.pier(root)
  const cars = root.getObjectsByProperty('name', 'Gondola')
  assert.equal(cars.length, 20)
  const point = new T.Vector3()
  const up = new T.Vector3(0, 1, 0)
  for (let i = 0; i < 120; i++) {
    update((2 * Math.PI * i) / (120 * 0.035))
    root.updateMatrixWorld()
    for (const car of cars) {
      assert.ok(point.copy(up).transformDirection(car.matrixWorld).dot(up) > 0.999)
      if (point.setFromMatrixPosition(car.matrixWorld).y > 26) continue
      car.traverse((body) => {
        if (!body.isMesh) return
        const { position } = body.geometry.attributes
        for (let k = 0; k < position.count; k++) {
          point.fromBufferAttribute(position, k).applyMatrix4(body.matrixWorld)
          // The corner posts rise another two metres above the platform.
          const x = Math.abs(point.x)
          const post = x > 11.5 && x < 12.5 && Math.abs(point.z) > 2.8
          assert.ok(point.y > (post ? 18 : 16))
        }
      })
    }
  }
})

test('alpine gondolas hang upright from the rolling carriages and settle level at both stations', () => {
  const root = new T.Group()
  const update = landmarksArt.castle(root)
  const cars = root.getObjectsByProperty('name', 'Alpine gondola')
  assert.equal(cars.length, 2)
  const up = new T.Vector3(0, 1, 0)
  const point = new T.Vector3()
  const { x, base, z } = hillSites.castle
  for (let i = 0; i <= 160; i++) {
    update((i * Math.PI) / (160 * 0.062))
    root.updateMatrixWorld()
    for (const car of cars) {
      const truck = car.parent.getObjectByName('Cable carriage')
      assert.ok(point.copy(up).transformDirection(car.matrixWorld).dot(up) > 0.999)
      if (i === 80) assert.ok(truck.rotation.z < -1)
      if (i === 0 || i === 160) {
        assert.ok(Math.abs(truck.rotation.z) < 1e-8)
        assert.ok(Math.abs(car.rotation.x) + Math.abs(car.rotation.z) < 1e-8)
      }
      // Include the projecting skis, steps and underside in the clearance.
      const box = new T.Box3().setFromObject(car, true)
      for (const dx of [box.min.x, box.max.x])
        for (const dz of [box.min.z, box.max.z])
          assert.ok(box.min.y + base > height(x + dx, z + dz))
      if (box.min.x < 110) assert.ok(box.min.y >= 10 - 0.01)
      if (box.max.x > 442) assert.ok(box.min.y >= hillSites.castle.benches[1][1] - 0.01)
    }
  }
})


test('the summit buildings sit on the island surface and service roads clear the slopes', () => {
  for (const [id, { x, z, base, benches, road }] of Object.entries(hillSites)) {
    const [cx, y, cz, radius] = benches[0]
    for (let i = 0; i < 48; i++) {
      const a = TAU * i / 48
      const h = height(x + cx + radius * 0.92 * Math.cos(a), z + cz + radius * 0.92 * Math.sin(a))
      assert.ok(Math.abs(h - base - y) < 0.2, id)
    }
    for (let i = 1; i < road.length; i++) {
      for (let j = 0; j <= 24; j++) {
        const [dx, deck, dz] = road[i - 1].map((a, k) => mix(a, road[i][k], j / 24))
        assert.ok(height(x + dx, z + dz) < base + deck, id)
      }
    }
  }
})

test('the two Mist Isles streams have submerged beds and meet both banks between drops', () => {
  const mill = hillSites.mill
  for (const path of [spring, basin, upper, shelf, lower, outlet]) {
    for (let i = 1; i < path.length; i++) {
      for (let j = 0; j <= 10; j++) {
        const [x, y, z, width] = path[i - 1].map((a, k) => mix(a, path[i][k], j / 10))
        // The head is buried in the slope. The pool and its outlet
        // intentionally overlap where the stream turns west.
        if (path === spring && i === 1) continue
        const depth = (side) => {
          const offset = width * side
          if (path === spring || path === basin)
            return y - height(springX + z, springZ - x - offset)
          const u = path === outlet ? x : x + offset
          const v = path === outlet ? z + offset : z
          return mill.base + y - height(mill.x + u, mill.z + v)
        }
        assert.ok(depth(0) > 0, 'dry bed at ' + [x, z])
        if (path === outlet && i === 1) continue
        if (path !== lower || z < 170 || z > 192) assert.ok(depth(-1) <= 0, 'open bank at ' + [x, z])
        assert.ok(depth(1) <= 0, 'open bank at ' + [x, z])
      }
    }
  }
})

test('the coastal shelves leave room for the ship, the turtle family and the ice passage', () => {
  const [, ship, , turtles, , , ice] = landmarks
  for (let i = 0; i < 64; i++) {
    const a = TAU * i / 64
    const p = pose(gullCourse, a / gullCourse.rate)
    assert.ok(height(ship.x + p.x, ship.z + p.z) < -12)
    assert.ok(height(turtles.x + 50 * Math.sin(a), turtles.z + 50 * Math.cos(a)) < -12)
  }
  for (const side of [-1, 1]) {
    const shoal = height(ice.x + side * 140, ice.z)
    assert.ok(shoal < 0 && shoal > height(ice.x, ice.z) + 15)
  }
})
