import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { fields, settlements, height, nearStreet, dist } from '../src/world.js'
import { network, wheelLine } from '../src/routes.js'
import { landmarks } from '../src/explore.js'
import { landmarksArt } from '../src/landmarks.js'
import { contactShadows } from '../src/contactShadows.js'
import { streetScene } from '../src/streets.js'
import { house, villageLots } from '../src/houses.js'

const { streets, lots, farms, turbines } = settlements

test('the front doors of village homes are built to the same human scale across biomes', () => {
  for (const lot of lots) {
    // Face the model down +Z on level ground to measure the entrance panels.
    let door = false
    house(
      (a, b, c) => {
        if (a[2] !== b[2] || a[2] !== c[2] || a[2] <= lot.z) return
        if (Math.abs(a[0] + b[0] - 2 * lot.x) > 0.001) return
        const width = Math.abs(b[0] - a[0]),
          height = Math.abs(c[1] - b[1])
        if (width >= 0.85 && width <= 1.25 && height >= 2 && height <= 2.3) door = true
      },
      { ...lot, angle: 0 },
      () => lot.y,
    )
    assert.ok(door, lot.way.name)
  }
})

test('every plot faces a lane on dry ground, outside bridge spans and clear of other buildings', () => {
  const plots = [...lots, ...farms, ...turbines]
  const radius = (p) => (farms.includes(p) ? 34 : turbines.includes(p) ? 8 : 12)
  for (const [i, p] of plots.entries()) {
    assert.ok(network.includes(p.way) || streets.includes(p.way))
    assert.ok(p.d >= 0 && p.d <= p.way.length)
    assert.ok(!p.way.bridges.some(([a, b]) => p.d >= a && p.d <= b))
    const q = p.way.at(p.d)
    const gate = { x: p.x + Math.sin(p.angle) * p.setback, z: p.z + Math.cos(p.angle) * p.setback, y: p.y }
    assert.ok(dist(gate, q) < 1.5, p.way.name)
    for (let d = 0; d < p.setback - 5; d += 2) {
      const h = height(p.x + d * Math.sin(p.angle), p.z + d * Math.cos(p.angle))
      assert.ok(h > 0 && Math.abs(h - p.y) < 3, p.way.name)
    }
    for (const other of plots.slice(0, i))
      assert.ok(Math.hypot(p.x - other.x, p.z - other.z) > radius(p) + radius(other))
  }
  const lagoon = streets.find((s) => s.name === 'Lagoon jetty')
  const tip = lagoon.at(lagoon.length)
  const huts = villageLots(-1, 3, 1500).filter((p) => p.water)
  assert.equal(huts.length, 6)
  for (const hut of huts) {
    assert.ok(Math.abs(hut.x + 16 * Math.sin(hut.angle) - tip.x) < 0.01)
    assert.ok(hut.z > tip.z && hut.z <= tip.z + 90)
  }
})

test('the launch rocks at its berth while its shadow stays level on the sea or lake', () => {
  for (const way of streets.filter((s) => s.wharf)) {
    const scene = new T.Scene()
    const shadows = contactShadows(scene)
    const [batch] = scene.children
    const update = streetScene(scene, way)
    const boat = scene.getObjectByName('Launch')
    const { x, y, z, yaw } = way.wharf
    const anchor = new T.Vector3(x + 67 * Math.sin(yaw), y - 4, z + 67 * Math.cos(yaw))
    const matrix = new T.Matrix4()
    for (const t of [0, 1, 9]) {
      update(t)
      scene.updateMatrixWorld()
      assert.ok(boat.getWorldPosition(new T.Vector3()).distanceTo(anchor) < 0.1, way.name)
      shadows(anchor)
      assert.equal(batch.count, 1)
      batch.getMatrixAt(0, matrix)
      assert.equal(matrix.elements[9], 0)
      assert.ok(Math.abs(matrix.elements[13] - anchor.y) < 0.05)
    }
  }
})

test('all airfields meet a service street and local roads clear the terrain without elevated spans', () => {
  for (const field of fields)
    assert.ok(streets.some((s) => dist(s.at(0), { x: field.x - 52, y: 18.61, z: field.z - 270 }) < 0.1))
  for (const s of streets) {
    const railway = s.kind === 'incline'
    assert.equal(s.bridges.length, 0)
    for (let d = 0; d < s.length; d += 2) {
      for (const side of [-1, 0, 1]) {
        const p = s.at(d, side * (railway ? 6 : 4))
        const h = p.y - height(p.x, p.z)
        assert.ok(h > 0 && h < 3.4, s.name)
        assert.ok(nearStreet(p.x, p.z, 8))
        if (!railway) assert.ok(Math.abs(Math.tan(p.slope)) < 0.23, s.name)
      }
    }
    if (s.wharf) {
      const { x, y, z, yaw } = s.wharf
      assert.ok(height(x + 67 * Math.sin(yaw), z + 67 * Math.cos(yaw)) <= y - 4, s.name)
    }
  }
})

test('the six built landmarks have unobstructed approaches into their entrance courts', () => {
  for (const [id, x, z, y] of [
    ['pier', -452, -175, 11],
    ['temple', 5775, 7305, 630],
    ['rocket', -5945, 6139, 497],
    ['mill', -5912, 92, 209],
    ['castle', 470, -5872, 518],
    ['stars', 6210, -5972, 210],
  ]) {
    const landmark = landmarks.find((p) => p.id === id)
    const way = streets.find((s) => s.name === landmark.name)
    const uphill = way.kind === 'incline'
    assert.ok(dist(way.at(uphill ? way.length : 0), { x, y, z }) < 1)
    const root = new T.Group()
    landmarksArt[id](root)
    root.position.set(landmark.x, landmark.base, landmark.z)
    root.updateMatrixWorld()
    const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0))
    for (let d = 2; d <= 150; d += 2) {
      const p = way.at(uphill ? way.length - d : d)
      ray.ray.origin.set(p.x, p.y + 60, p.z)
      const hit = ray.intersectObject(root)[0]
      assert.ok(!hit || hit.point.y < p.y + 0.3, landmark.name)
    }
  }
})

test('incline cars meet halfway, exchange stations, and wait at street level', () => {
  for (const way of streets.filter((s) => s.kind === 'incline')) {
    assert.ok(streets.some((s) => s.kind !== 'incline' && dist(s.at(s.length), way.at(0)) < 0.01))
    const scene = new T.Group()
    const animate = streetScene(scene, way)
    const cars = scene.children.filter((obj) => obj.userData.obstacle === 'Hill railway')
    assert.equal(cars.length, 2)
    animate(0)
    const start = cars.map((c) => c.position.clone())
    scene.updateMatrixWorld()
    for (const [i, car] of cars.entries()) {
      // The boarding edge should be just outside the cabin, at floor level.
      const across = new T.Vector3(i ? 1.6 : -1.6, 1, 0)
      const ray = new T.Raycaster(car.localToWorld(across), new T.Vector3(0, -1, 0))
      const surface = ray.intersectObject(scene)[0]
      assert.ok(Math.abs(surface.point.y - car.position.y - 0.3) < 0.08, way.name)
    }
    animate(3)
    cars.forEach((c, i) => assert.ok(c.position.equals(start[i])))
    animate(24)
    assert.ok(Math.abs(dist(cars[0].position, cars[1].position) - 3.9) < 0.01)
    animate(48)
    cars.forEach((c, i) => assert.ok(dist(c.position, start[1 - i]) < 4))
    animate(96)
    cars.forEach((c, i) => assert.ok(c.position.equals(start[i])))
  }
})

test('funicular wheels follow both rails while the observation cabins stay upright', () => {
  const up = new T.Vector3(0, 1, 0)
  const ray = new T.Raycaster()
  for (const way of streets.filter((s) => s.kind === 'incline')) {
    const scene = new T.Group()
    const move = streetScene(scene, way)
    const cars = scene.children.filter((obj) => obj.userData.obstacle === 'Hill railway')
    const fixed = scene.children.filter((obj) => !cars.includes(obj))
    const sample = (car, x, z) => {
      ray.ray.origin.set(x, 0, z).applyMatrix4(car.matrixWorld)
      ray.ray.direction.set(0, -1, 0).transformDirection(car.matrixWorld)
      return ray.intersectObjects(fixed)[0]?.distance
    }
    // Include the changes of grade at both ends and the mid-line passing point.
    for (let t = 4; t <= 44; t++) {
      move(t)
      scene.updateMatrixWorld()
      for (const car of cars) {
        const pods = car.children.filter((c) => c.isGroup)
        assert.equal(pods.length, 2)
        for (const pod of pods)
          assert.ok(up.clone().transformDirection(pod.matrixWorld).distanceTo(up) < 1e-6, way.name)
        // Wheel centres are 20 cm below the frame, with a 36 cm rolling radius.
        for (const x of [-wheelLine, wheelLine])
          for (const z of [-3.14, 3.14])
            assert.ok(Math.abs(sample(car, x, z) - 0.56) < 0.03, way.name + ' at ' + t)
        assert.ok(sample(car, 0, 0) > 0.08, way.name + ' cable clearance')
      }
    }
  }
})
