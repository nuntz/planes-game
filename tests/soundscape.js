import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { instruments, sampleRate } from '../src/samples.js'
import { parts, perform } from '../src/band.js'
import { createScore } from '../src/score.js'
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

test('the band plays every part in time, with headroom for the cockpit', () => {
  parts.forEach(([tune, from, to], part) => {
    const { samples, sampleRate, length, bars } = perform(part)
    const [left, right] = samples
    assert.equal(samples.length, 2)
    assert.equal(left.length, right.length)
    // The last notes ring on past the downbeat of the next part.
    assert.ok(left.length > (length + 3) * sampleRate && left.length < (length + 5) * sampleRate)
    assert.equal(bars[0], 0)
    assert.equal(bars.length, to - from)
    bars.forEach((at, i) => {
      const seconds = (bars[i + 1] ?? length) - at
      assert.ok(seconds > 1.5 && seconds < 2.1, `part ${part}, bar ${i}`)
    })
    let peak = 0, energy = 0
    for (let i = 0; i < left.length; i++) {
      peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
      energy += left[i] ** 2 + right[i] ** 2
    }
    assert.ok(peak < 0.3 && Math.sqrt(energy / left.length / 2) > 0.012, `${tune}, part ${part}`)
    assert.ok(Math.abs(left.at(-1)) < 0.001 && Math.abs(right.at(-1)) < 0.001)
  })
})

test('the menu parts cover both tunes without a gap', () => {
  for (const tune of ['drive', 'boost']) {
    const runs = parts.slice(0, -2).filter(([name]) => name === tune)
    runs.forEach(([, from], i) => assert.equal(from, runs[i - 1]?.[2] ?? 0))
  }
})

test('the menu tunes take turns, resume at the bar and rest before repeating', () => {
  const param = { setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} }
  const started = [], asked = []
  const ctx = {
    currentTime: 0,
    createGain: () => ({ gain: param, connect: (next) => next }),
    createBuffer: (_, length, rate) => ({ duration: length / rate, copyToChannel() {} }),
    createBufferSource() {
      const source = {
        connect: (next) => next,
        start: (at, from) => started.push({ source, at, from }),
        stop: () => (source.stopped = true),
      }
      return source
    },
  }
  const music = createScore(ctx, {}, { postMessage: (message) => asked.push(message) })
  const reply = () =>
    music.accept({
      request: asked.at(-1).request, sampleRate: 100, length: 20, bars: [0, 5, 10, 15],
      samples: [new Float32Array(2300), new Float32Array(2300)],
    })
  music.play('menu')
  reply()
  reply()
  assert.deepEqual(asked.map(({ part }) => part), [0, 1])
  assert.ok(Math.abs(started[1].at - started[0].at - 20) < 1e-9)

  // Pick up the bar interrupted by a flight, with a new phrase in between.
  ctx.currentTime = 12
  music.play(null)
  assert.ok(started.every(({ source }) => source.stopped))
  music.play('unlock')
  assert.equal(asked.at(-1).part, 13)
  reply()
  const cues = asked.length
  started.at(-1).source.onended()
  assert.equal(asked.length, cues)
  music.play('menu')
  assert.equal(asked.at(-1).part, 0)
  reply()
  assert.equal(started.at(-1).from, 10)

  // Run to the end. The tunes are a few seconds apart, then nothing
  // starts again for at least two minutes.
  const first = started.length - 1
  for (let part = 1; part < 12; part++) {
    reply()
    started[first + part - 1].source.onended()
  }
  reply()
  const runs = started.slice(first)
  assert.equal(asked.at(-2).part, 11)
  assert.equal(asked.at(-1).part, 0)
  const gap = (i) => runs[i].at - runs[i - 1].at - 20
  assert.ok(gap(7) > 5 && gap(7) < 20)
  assert.ok(gap(12) > 140)
  for (const i of [2, 6, 8, 11]) assert.ok(Math.abs(gap(i)) < 1e-9)
})
