import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { fields, height, islands, flightSurface } from '../src/world.js'
import { banks } from '../src/relief.js'
import { launch } from '../src/flight.js'
import { wildlife, towerRadio, meadows, eyries, lagoon, gullColonies } from '../src/reactions.js'
import { islandLife } from '../src/islandLife.js'
import { seabirds } from '../src/seabirds.js'
import { soundscape } from '../src/soundscape.js'
import { regatta, sailingRoutes } from '../src/marine.js'
import { flightRecorder } from '../src/replay.js'
import { playerGear } from '../src/gear.js'

const clear = { night: 0, rain: 0 }
function inbound(p) {
  return { ...launch(-1), x: p.x, z: p.z + 140, y: p.y + 50, heading: 0 }
}

test('wildlife responds only to nearby live flight and remembers the incoming track', () => {
  const observe = wildlife()
  const p = gullColonies[0]
  const s = inbound(p)
  assert.equal(observe(s, clear, false).size, 0)
  for (const state of [{ parked: true }, { takeoff: true }, { speed: 0 }, { y: 400 }, { heading: Math.PI }])
    assert.equal(observe({ ...s, ...state }, clear, true).size, 0)
  for (const sky of [
    { night: 1, rain: 0 },
    { rain: 1, night: 0 },
  ])
    assert.equal(observe(s, sky, true).size, 0)
  const passes = observe(s, clear, true)
  assert.equal(passes.size, 1)
  s.heading = 0.3
  s.time = 2
  assert.equal(observe(s, clear, true), passes)
  s.time = 14
  assert.equal(observe(s, clear, true), passes)
  s.z += 500
  s.time = 16
  observe(s, clear, true)
  s.z -= 500
  s.time = 19
  const again = observe(s, clear, true)
  assert.equal(again.get(p).at, 19)
  assert.equal(passes.get(p).at, 0)
  assert.equal(observe(launch(0), clear, false).size, 0)
})

test('every island and outlying bank has a nearby flock with room to circle', () => {
  for (const [x, z, width, depth] of islands) {
    assert.ok(
      gullColonies.some((p) => Math.hypot((p.x - x) / width, (p.z - z) / depth) <= 1.01),
      [x, z],
    )
  }
  for (const { x, z } of banks)
    assert.ok(
      gullColonies.some((p) => Math.hypot(p.x - x, p.z - z) < 330),
      [x, z],
    )

  const scene = new T.Scene()
  const draw = seabirds(scene, new T.MeshBasicMaterial())
  const matrix = new T.Matrix4()
  const point = new T.Vector3()
  for (const [i, site] of gullColonies.entries()) {
    const flock = scene.children[i]
    assert.ok(flock.position.equals(site))
    const passes = wildlife()(inbound(site), clear, true)
    const label = JSON.stringify(site)
    assert.ok(passes.has(site))
    for (let t = 0; t < 80; t++) {
      draw({ position: flock.position }, t, clear, t, passes)
      assert.ok(flock.visible)
      for (let j = 0; j < flock.count; j++) {
        flock.getMatrixAt(j, matrix)
        point.setFromMatrixPosition(matrix).add(flock.position)
        assert.ok(point.y > flightSurface(point.x, point.z) + 5, label)
      }
    }
  }
  draw({ position: scene.children[0].position }, 0, { night: 1, rain: 0 })
  assert.ok(scene.children.every((o) => !o.visible))
})

test('gulls fan out on both sides, regain their orbit and scatter again when seeking instant replay', () => {
  const p = gullColonies[0],
    s = inbound(p)
  const scene = new T.Scene()
  const draw = seabirds(scene, new T.MeshBasicMaterial())
  const flock = scene.children[0]
  function sample(t, passes) {
    draw({ position: flock.position }, t, clear, t, passes)
    return Array.from({ length: flock.count }, (_, i) => {
      const matrix = new T.Matrix4()
      flock.getMatrixAt(i, matrix)
      return new T.Vector3().setFromMatrixPosition(matrix)
    })
  }
  const observe = wildlife(),
    recorder = flightRecorder()
  for (const time of [0, 2, 10]) {
    s.time = time
    playerGear(s)
    recorder.record(s, clear, time, 'factory', observe(s, clear, true))
  }
  const clip = recorder.recent()
  const rest = sample(2),
    scatter = sample(2, clip.sample(2).passes)
  const offsets = scatter.map((v, i) => v.x - rest[i].x)
  assert.ok(Math.max(...offsets) > 30 && Math.min(...offsets) < -30)
  assert.ok(scatter.every((v, i) => v.y > rest[i].y + 10))
  assert.deepEqual(sample(10, clip.sample(10).passes), sample(10))
  assert.deepEqual(sample(2, clip.sample(2).passes), scatter)
})

test('herds bolt away from the track, follow the hillside, stay in the clearing and walk back', () => {
  const scene = new T.Scene(),
    life = islandLife(scene)
  for (const p of meadows) {
    const root = scene.children.find((g) => g.position.x === p.x && g.position.z === p.z)
    const passes = wildlife()(inbound(p), clear, true)
    const home = root.children.map((g) => g.position.clone())
    for (const t of [1.2, 3, 7]) {
      life.update(root.position, t, passes)
      root.children.forEach(({ position: v }, i) => {
        assert.ok(Math.abs(v.x) > Math.abs(home[i].x))
        assert.ok(Math.hypot(v.x, v.z) <= 30.001)
        assert.ok(Math.abs(v.y + p.y - height(v.x + p.x, v.z + p.z)) < 1e-6)
      })
    }
    life.update(root.position, 12, passes)
    assert.deepEqual(
      root.children.map((g) => g.position),
      home,
    )
  }
})

test('flocks climb on a low pass and return to the same pose when rewinding', () => {
  const scene = new T.Scene(),
    life = islandLife(scene)
  for (const p of [lagoon, ...eyries]) {
    const root = scene.children.find((g) => g.position.x === p.x && g.position.z === p.z)
    life.update(root.position, 3)
    const rest = root.children[0].position.clone()
    life.update(root.position, 3, wildlife()(inbound(p), clear, true))
    assert.ok(root.children[0].position.y > rest.y + 8)
    life.update(root.position, 3)
    assert.deepEqual(root.children[0].position, rest)
  }
})

test('the orca family surfaces and dives in open water south of Penguin Passage', () => {
  const scene = new T.Scene()
  const life = islandLife(scene)
  const pod = scene.getObjectByName('Orcas')
  const swimmers = pod.children.filter((o) => o.children.some((part) => part.isMesh && !part.isInstancedMesh))
  assert.equal(swimmers.length, 3)
  const surfaced = new Set(),
    submerged = new Set()
  for (let time = 0; time < 75; time += 0.5) {
    life.update(pod.position, time)
    for (const body of swimmers) {
      const { x, y, z } = body.position
      assert.ok(height(pod.position.x + x, pod.position.z + z) < -8)
      if (y > 0) surfaced.add(body)
      if (y < -4.5) submerged.add(body)
    }
  }
  assert.equal(surfaced.size, 3)
  assert.equal(submerged.size, 3)
})

test('the tower calls once on either final at all nine fields and rearms after a go-around', () => {
  for (const [index, field] of fields.entries()) {
    const approach = towerRadio()
    const s = { ...launch(-1), ...field, z: field.z + 970, y: 136, heading: 0 }
    for (const extra of [
      { parked: true },
      { takeoff: true },
      { heading: Math.PI },
      { heading: 0.29 },
      { y: 420 },
      { pitch: 0.25 },
      { x: field.x + 300 },
      { z: field.z },
    ])
      assert.equal(approach({ ...s, ...extra }), undefined)
    assert.deepEqual(approach(s), { index, runway: 36 })
    s.x += 200
    assert.equal(approach(s), undefined)
    s.x = field.x
    assert.equal(approach(s), undefined)
    s.z = field.z - 1700
    assert.equal(approach(s), undefined)
    s.heading = Math.PI
    s.z = field.z - 820
    assert.deepEqual(approach(s), { index, runway: 18 })
  }
})

test('horns follow the actual fishing, moored and sailing hulls on an incoming low pass', () => {
  const scene = new T.Scene(),
    boats = []
  const life = islandLife(scene, boats)
  const fleet = regatta(scene, sailingRoutes()[0], 0, boats)
  fleet.animate(0)
  for (const boat of [boats[1], boats[3], boats.at(-3)]) {
    life.update(boat.parent.position, 0)
    scene.updateMatrixWorld()
    const p = boat.getWorldPosition(new T.Vector3())
    const s = { ...inbound(p), z: p.z + 85, x: p.x - 20 }
    const hear = (extra) =>
      soundscape()({ ...s, ...extra }, clear, { boats, planes: [], trains: [], right: [1, 0, 0] }).boat
    assert.ok(hear().approaching && hear().pan > 0)
    assert.equal(hear({ heading: Math.PI }).approaching, false)
    assert.equal(hear({ y: 260 }), undefined)
    assert.equal(hear({ parked: true }), undefined)
    boat.parent.visible = false
    assert.equal(hear(), undefined)
  }
})
