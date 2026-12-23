import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { instruments, sampleRate } from '../src/samples.js'
import { remix } from '../src/remix.js'
import { shoreline, soundscape } from '../src/soundscape.js'
import { settlements } from '../src/world.js'
import { plungePools } from '../src/watersheds.js'
import { discoveryPosition, landmarks } from '../src/explore.js'
import { cloudLayer } from '../src/clouds.js'
import { gullColonies } from '../src/seabirds.js'

const clear = { rain: 0, night: 0 }
const scene = { planes: [], trains: [], right: [1, 0, 0] }
const high = { x: 0, y: 1800, z: 0, time: 0 }

test('surf follows a shoreline from either side and fades above it and over open sea', () => {
  const ground = (x) => x - 10
  for (const x of [-185, 80]) {
    const coast = shoreline({ x, y: 90, z: 15 }, ground)
    assert.ok(Math.abs(coast.x - 10) < 0.01 && Math.abs(coast.z - 15) < 0.01)
  }
  assert.equal(shoreline(high, ground), undefined)
  assert.equal(shoreline({ x: -400, y: 30, z: 0 }, ground), undefined)
})

test('only local sounds reach the plane, following weather, villages, docks and the ship', () => {
  const hear = (p, sky = clear) => soundscape()({ ...p, time: 23 }, sky, scene)
  assert.deepEqual(hear(high), {})
  assert.equal(hear(plungePools[0]).falls.level, 1)
  assert.equal(hear(settlements.lots[0]).town.level, 1)
  assert.equal(hear(settlements.streets.find((w) => w.wharf).wharf).port.level, 1)
  const ship = discoveryPosition(
    landmarks.find((p) => p.id === 'ship'),
    23,
  )
  assert.equal(hear({ ...ship, y: 8 }).ship.level, 1)
  assert.equal(hear({ ...ship, y: 8, run: true }).ship, undefined)
  const flock = gullColonies[0]
  assert.equal(hear(flock).gulls.level, 1)
  assert.equal(hear(flock, { rain: 0, night: 1 }).gulls, undefined)
  const squall = hear(flock, { rain: 1, night: 0 })
  assert.equal(squall.gulls, undefined)
  assert.equal(squall.drops.level, 1)
})

test('flybys pan with the camera, shift pitch with closure and ignore ghosts, gliders and parked pilots', () => {
  const listen = soundscape()
  const plane = { position: { ...high, x: 50 }, visible: true, userData: { propulsion: 'jet' } }
  const traffic = { ...scene, planes: [plane] }
  const first = listen(high, clear, traffic).jet
  assert.ok(first.pan > 0 && first.rate === 1)
  plane.position.x -= 10
  traffic.right = [-1, 0, 0]
  const closer = listen({ ...high, time: 0.1 }, clear, traffic).jet
  assert.ok(closer.rate > 1 && closer.level > first.level && closer.pan < 0)
  plane.position.x += 10
  assert.ok(listen({ ...high, time: 0.2 }, clear, traffic).jet.rate < 1)
  for (const extra of [{ ghost: true }, { phase: 'parked' }, { propulsion: 'glider' }]) {
    plane.userData = { propulsion: 'jet', ...extra }
    assert.deepEqual(soundscape()(high, clear, traffic), {})
  }
})

test('railway rhythms follow the train through station stops, including while the pilot is parked', () => {
  const listen = soundscape()
  const engine = { root: { visible: true }, position: { ...high }, steam: true }
  const hear = (parkedTime) => listen({ ...high, parkedTime }, clear, { ...scene, trains: [engine] })
  hear(0)
  engine.position.z += 1.4
  assert.ok(hear(0.1).steam.motion > 0.99)
  assert.equal(hear(0.2).steam.motion, 0)
  engine.root.visible = false
  assert.deepEqual(hear(0.3), {})
})

test('a visible lightning bolt yields one delayed thunderclap, including between mix updates', () => {
  const cover = cloudLayer(new T.Scene())
  const listen = soundscape()
  const storm = { ...clear, rain: 1, driftX: 0, driftZ: 0 }
  const camera = new T.Vector3(0, 100, 0)
  function hear(time) {
    cover(camera, time + 4, storm)
    return listen({ x: 0, y: 100, z: 0, time }, storm, { ...scene, strike: cover.strike })
  }
  assert.equal(hear(0).thunder, undefined)
  hear(0.02)
  assert.ok(cover.strike)
  assert.equal(hear(0.25).thunder, undefined)
  assert.equal(cover.strike, undefined)
  assert.equal(hear(4).thunder, undefined)
  assert.ok(hear(4.1).thunder)
  assert.equal(hear(4.2).thunder, undefined)
})

test('all synthesised clips are audible, bounded and fit a small offline buffer bank', () => {
  let bytes = 0
  for (const [name, render] of Object.entries(instruments)) {
    const data = render()
    const power = data.reduce((sum, v) => sum + v * v, 0) / data.length
    assert.ok(data.length >= sampleRate && power > 0.006 ** 2 && power < 0.04 ** 2, name)
    assert.ok(
      data.every((x) => Math.abs(x) <= 0.151),
      name,
    )
    bytes += data.byteLength
  }
  assert.ok(bytes < 7 * 1024 * 1024)
})

test('the full score stays in sync and leaves headroom for the cockpit, including at the loop', () => {
  const render = remix()
  const opening = render(0)
  const variations = new Set()
  for (let part = -1; part < 12; part++) {
    const stems = part === 0 ? opening : render(part)
    const length = sampleRate * (part < 0 ? 4.2 : 7.2)
    assert.equal(stems.length, 4)
    for (const stem of stems) {
      assert.equal(stem.length, length)
      assert.equal(stem[0], 0)
      assert.ok(Math.abs(stem.at(-1)) < 0.001)
    }
    let peak = 0, energy = 0
    for (let i = 0; i < length; i++) {
      const sum = stems[0][i] + stems[1][i] + stems[2][i] * 1.45 + stems[3][i] * 2
      peak = Math.max(peak, Math.abs(sum))
      energy += sum * sum
    }
    assert.ok(peak < 0.3 && Math.sqrt(energy / length) > 0.01, 'section ' + part)
    if (part >= 0) variations.add(energy)
  }
  assert.ok(variations.size >= 10)
  assert.deepEqual(render(12), opening)
})
