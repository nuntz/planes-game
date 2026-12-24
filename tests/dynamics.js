import * as T from 'three'
import { chaseView } from '../src/camera.js'
import { playerGear } from '../src/gear.js'
import { cumulus, cloudAir } from '../src/cloudBanks.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, launch, park, landingStatus, resetLeg, score, target, pacePlane } from '../src/flight.js'
import { airMotion, flyStep, glideSink, minSink, turnRate } from '../src/dynamics.js'
import { fields, missions, turn } from '../src/world.js'
import { createTraffic } from '../src/traffic.js'
import { fleet } from '../src/planes.js'
import { pinnedSky, conditions, dayLength, forecast, windProfile, weatherLength, weatherStart, tickWeather, weatherVibration } from '../src/weather.js'
import { aimAtGate, goldTime, silverTime, timingRecord, finishRace, loadGhost } from '../src/racing.js'
import { control } from './pilot.js'

const dt = 1 / 60
function fly(s, seconds, input = {}, sky) {
  for (let i = 0; i < Math.round(seconds / dt); i++) advance(s, input, dt, undefined, sky)
  return s
}
const high = (plane = 0) => ({ ...launch(-1, plane), y: 1300 })

test('manual power balances drag at cruise and reaches maximum speed on one boost', () => {
  for (const p of fleet) {
    if (!p.climb) continue
    const start = { ...high(p.id), manual: true }
    for (const ratio of [0.8, 1.2]) {
      const s = fly({ ...start, speed: ratio * p.speed }, 24)
      assert.ok(Math.abs(s.speed - p.speed) < 0.1 && !s.crashes, p.name)
    }
    const fast = fly(start, p.boost - 0.05, { boost: 1 })
    assert.equal(fast.speed, p.topSpeed, p.name)
    assert.ok(fly(fast, 1).speed < p.topSpeed - 2, p.name)
  }
})

test('a sustained manual pull spends speed and loses energy to induced drag', () => {
  const s = { ...high(), manual: true }
  const initial = s.y + s.speed ** 2 / 19.62
  fly(s, 2, { steer: 1, lift: 0.4 })
  assert.ok(s.speed < 58 && s.y > 1300)
  assert.ok(s.y + s.speed ** 2 / 19.62 < initial - 2)
})

test('a slow manual approach needs nose-up trim, then breaks and recovers when unloaded', () => {
  const final = { ...high(), speed: 36, manual: true }
  const level = fly({ ...final }, 0.5, { brake: 1 })
  assert.equal(level.pitch, 0)
  assert.ok(level.verticalSpeed < -3)
  const held = fly({ ...final }, 0.5, { lift: 0.17, brake: 1 })
  assert.ok(held.pitch > 0.1 && Math.abs(held.verticalSpeed) < 0.5)
  while (!held.stalled && held.time < 15) advance(held, { lift: 0.3, brake: 1 }, dt)
  assert.ok(held.stalled && held.pitch > 0.16 && held.buffet === 1)
  fly(held, 4)
  assert.ok(!held.stalled && held.speed > 48 && held.separation < 0.001)
})

test('clean sea-level manual lift breaks at the listed speed and sustains the rated climb', () => {
  for (const p of fleet) {
    for (const factor of [0.999, 1.001]) {
      const s = { ...high(p.id), manual: true, y: 0, speed: p.stall * factor, liftRatio: 1 }
      flyStep(s, {}, dt)
      assert.equal(!!s.stalled, factor < 1, p.name)
    }
    if (!p.climb) continue
    // Trim at best climb speed. Hold the same pitch as the test stand
    // measures vertical speed and any change in kinetic energy.
    const speed = 0.635 * p.speed
    const liftRatio = (p.stall / speed) ** 2
    const trim = (p.stall / p.speed) ** 2
    const pitch = Math.asin(p.climb / speed) + 0.21 * (liftRatio - trim) / (1 - trim)
    let lift = 0
    while (0.68 * lift + 0.38 * lift ** 3 < pitch) lift += 0.0001
    assert.ok(lift < 1)
    const s = { ...high(p.id), y: 0, speed, pitch, liftRatio, manual: true }
    for (let i = 0; i < 120; i++) {
      s.y = 0
      s.time += dt
      flyStep(s, { lift }, dt)
    }
    assert.ok(Math.abs(s.speed - speed) < 0.05 && Math.abs(s.verticalSpeed - p.climb) < 0.1, p.name)
  }
})

test('manual turns follow actual bank and speed, with no heading kick from the stick', () => {
  for (const bank of [-1.02, -0.5, 0, 0.5, 1.02]) {
    for (const speed of [50, 62, 95]) {
      const expected = 1.8 * 9.81 * Math.tan(bank) / speed
      const s = { ...high(), manual: true, speed, bank, heading: 0 }
      advance(s, { steer: bank / 1.02 }, dt)
      assert.ok(Math.abs(s.heading / dt - expected) < 1e-9)
      assert.equal(turnRate(fleet[7], speed, bank, -1, true), expected)
    }
  }
})

test('back-pressure holds up a banked nose at the cost of speed', () => {
  const s = { ...high(), manual: true }
  const loose = fly({ ...s }, 4, { steer: 1 })
  const held = fly({ ...s }, 4, { steer: 1, lift: 0.2 })
  assert.ok(loose.pitch < -0.05 && loose.y < s.y - 15)
  assert.ok(Math.abs(held.y - s.y) < 4 && held.speed < s.speed - 4)
})

test('a trimmed glider sinks faster in a tighter circle at the same airspeed', () => {
  let last = 0
  for (const bank of [0, 0.51, 1.02]) {
    const s = { ...high(4), manual: true, bank, speed: 32 }
    // Settle the pitch at constant speed, so diving to accelerate
    // cannot account for any of the measured difference in sink.
    let lift = 0
    for (let i = 0; i < 600; i++) {
      s.speed = 32
      advance(s, { steer: bank / 1.02, lift }, dt)
      lift += (32 - s.speed) * 0.15
    }
    const sink = -s.verticalSpeed
    assert.ok(Math.abs(sink - glideSink(32, bank)) < 0.05 && sink > last + 0.1)
    last = sink
  }
})

test('manual Firefly can still take gold on every course', () => {
  for (const m of missions) {
    const s = { ...launch(m.id), manual: true }
    const traffic = m.flyby ? createTraffic(139) : undefined
    while (!s.done && s.time < (m.style ? 240 : goldTime(m))) {
      const input = control(s)
      if (!m.style && !(s.manual && m.corridor && m.length < 1000) && !s.phase && m.kind !== 3 && s.charge > 0.64) input.boost = true
      for (let j = 0; j < 6; j++) advance(s, input, dt, traffic, m.climb ? conditions({}, {}, pinnedSky(s, {})) : undefined)
    }
    assert.ok(s.done && score(s).stars === 3 && !s.crashes, m.name)
  }
})

test('manual rolls, loops and Immelmanns still qualify at pink rings', () => {
  for (const action of ['roll', 'loop', 'immelmann']) {
    const s = { ...launch(2), manual: true, y: 1200 }
    advance(s, { [action]: 1 }, dt)
    const reload = JSON.parse(JSON.stringify(s))
    while ((reload.spin || reload.arc) && reload.time < 12) advance(reload, {}, dt)
    assert.ok(!reload.arc && !reload.spin && reload.rollReady && !reload.crashes)
    const index = missions[2].route.findIndex((g) => g.action === 'roll')
    const gate = missions[2].route[index]
    Object.assign(reload, gate, { progress: index, z: gate.z + 0.1 * Math.cos(gate.heading),
      x: gate.x - 0.1 * Math.sin(gate.heading) })
    advance(reload, {}, dt)
    assert.equal(reload.progress, index + 1)
  }
})

test('assisted Firefly reproduces all eight pre-Manual First Flight crossings', () => {
  const s = launch(0)
  const path = []
  while (!s.done && s.time < 50) {
    const input = control(s)
    if (s.charge > 0.64) input.boost = true
    for (let i = 0; i < 6; i++) {
      if (advance(s, input, dt))
        path.push([s.time, s.x, s.y, s.z, s.speed, s.heading].map((n) => Math.round(n * 1000)))
    }
  }
  // Baseline 904cc4d, milliseconds, millimetres, mm/s and milliradians.
  assert.deepEqual(path, [
    [3567, 0, 280000, 784452, 85574, 0],
    [7767, -45051, 260873, 424640, 82682, -141],
    [12350, -128239, 235834, 34921, 82011, -218],
    [17450, -140002, 223943, -410304, 82466, -7],
    [22783, 18429, 315008, -818987, 79687, 410],
    [28367, 345528, 442249, -1110430, 77886, 886],
    [34367, 792038, 578753, -1260314, 77839, 1277],
    [39583, 1170197, 690630, -1119904, 77227, 2023],
  ])
})

test('every class has a usable envelope, with distinct acceleration, climb and roll response', () => {
  for (const p of fleet) {
    assert.ok(p.stall < p.speed && p.speed < p.topSpeed && p.rollTime > 0)
    assert.equal(p.climb === 0, p.propulsion === 'glider')
  }
  const [racer, biplane, airliner] = [0, 1, 7].map((id) => {
    const s = high(id)
    advance(s, { boost: true, roll: 1 }, dt)
    return fly(s, 1 - dt, { boost: true })
  })
  assert.ok(racer.speed - fleet[0].speed > airliner.speed - fleet[7].speed)
  assert.ok(racer.speed > biplane.speed && airliner.spin && !biplane.spin)
  assert.ok(fly(high(3), 4, { lift: 1 }).y > fly(high(1), 4, { lift: 1 }).y + 40)
})

test('braking into a turn tightens the line and hard banking consumes energy at cruise', () => {
  const straight = fly(high(), 2)
  const hard = fly(high(), 2, { steer: 1 })
  const slow = fly(high(), 2, { steer: 1, brake: 0.25 })
  assert.ok(!slow.stalled && slow.y === hard.y)
  assert.ok(slow.heading > hard.heading && slow.z > hard.z)
  assert.ok(straight.speed > hard.speed + 4 && hard.speed > slow.speed)
})

test('full braking in a steep turn gives a warning then stalls above the wings-level speed', () => {
  function turnToStall(s, step) {
    let warning
    while (!s.stalled && s.time < 3) {
      advance(s, { steer: 1, brake: 1 }, step)
      if (s.buffet > 0.2 && !s.stalled) warning ??= s.time
    }
    assert.ok(s.stalled && s.time - warning > 0.1)
    assert.ok(s.speed > fleet[s.plane].stall + 5)
    return s
  }
  const normal = turnToStall(high(), dt)
  const heavy = turnToStall({ ...high(), delivery: { cargo: 'Heavy', flown: 0 } }, dt)
  assert.ok(heavy.speed > normal.speed + 2)
  const straight = fly(high(), normal.time, { brake: 1 })
  assert.ok(!straight.stalled && !straight.buffet)
  for (const hz of [30, 144]) {
    const other = turnToStall(high(), 1 / hz)
    assert.ok(Math.abs(other.time - normal.time) < 0.05 && Math.abs(other.speed - normal.speed) < 0.5)
  }
})

test('a sharp pull can stall above the listed speed while an unloaded dive can fly below it', () => {
  const slow = { ...high(), speed: fleet[0].stall + 3 }
  assert.ok(fly({ ...slow }, 0.2, { lift: 1 }).stalled)
  assert.ok(!fly({ ...slow }, 0.2).stalled)
  const dive = { ...slow, speed: fleet[0].stall - 3 }
  for (let i = 0; i < 60; i++) {
    advance(dive, { lift: -1 }, dt)
    assert.ok(!dive.stalled)
  }
  assert.ok(dive.speed > slow.speed)
})

test('separated flow steepens the descent and easing off saves altitude across a reload', () => {
  const s = high()
  while (!s.stalled && s.time < 5) advance(s, { lift: 1, brake: 1 }, dt)
  assert.ok(s.stalled && s.separation < 0.2)
  fly(s, 0.6, { lift: 1 })
  assert.ok(s.separation > 0.8 && s.verticalSpeed < s.speed * Math.sin(s.pitch) - 4)
  const resumed = JSON.parse(JSON.stringify(s))
  const held = fly({ ...s }, 3, { lift: 1 })
  fly(s, 3)
  fly(resumed, 3)
  assert.deepEqual(resumed, s)
  assert.ok(!s.stalled && !s.unload && s.y > held.y + 5)
  assert.ok(held.unload && held.pitch <= 0)
  resetLeg(held)
  assert.ok(!held.stalled && !held.unload && !held.separation && !held.buffet && !held.liftRatio)
})

test('holding a steep climb stalls every class and easing off restores control', () => {
  for (let plane = 0; plane < 13; plane++) {
    const s = high(plane)
    while (!s.stalled && s.time < 40) advance(s, { lift: 1 }, dt)
    assert.ok(s.stalled && s.speed < fleet[plane].stall, fleet[plane].name)
    fly(s, 0.7, { lift: 1 })
    assert.ok(s.pitch < 0)
    fly(s, 5, { lift: 1 })
    assert.ok(!s.stalled && s.pitch <= 0 && !s.crashes)
    fly(s, 0.5, { lift: 0.2 })
    assert.ok(s.pitch > 0)
  }
})

// Drift the first bank over a known surface and isolate heating from wind.
function thermalSky({ x, z } = fields[0], weather = 'Clear') {
  return {
    ...conditions({
      dayTime: (13 * dayLength) / 24,
      weatherTime: weatherStart(weather),
      driftX: x - cumulus[0].position.x,
      driftZ: z - cumulus[0].position.z,
    }),
    windX: 0,
    windZ: 0,
    speed: 0,
  }
}

test('mist and heavy cover suppress heating while fair skies and showers stay soarable', () => {
  const s = { ...fields[0], y: 520 }
  const lift = (name) => cloudAir(s, thermalSky(s, name)).lift
  assert.equal(lift('Clear'), 6)
  assert.equal(lift('Breeze'), lift('Clear'))
  assert.ok(lift('Mist') <= 0.15 * lift('Clear'))
  assert.ok(cloudAir(s, { ...thermalSky(), cloud: 1 }).lift < 0.5 * lift('Clear'))
  assert.ok(lift('Showers') > 2 * minSink && lift('Showers') < lift('Clear'))
})

test('wind moves the low core upwind, narrows it and roughens its edges', () => {
  const sky = thermalSky()
  const breeze = { ...sky, windZ: 4, speed: 4 }
  const sample = (offset, y, wind) => cloudAir({ ...fields[0], z: fields[0].z + offset, y }, wind)
  const low = sample(-160, 200, breeze)
  assert.ok(low.lift > 5.9 && low.lift > sample(0, 200, breeze).lift + 1)
  assert.ok(sample(0, 820, breeze).lift > sample(-160, 820, breeze).lift)
  assert.ok(sample(160, 200, { ...breeze, windZ: -4 }).lift > 5.9)
  const edge = sample(-160 + 315, 200, breeze)
  assert.ok(edge.turbulence > 1.2 && edge.lift < sample(315, 200, sky).lift)
  assert.ok(sample(-160 + 315, 200, { ...sky, windZ: 8, speed: 8 }).lift <= 0)
})

test('lift follows the upwind foot over dry land, water and snow', () => {
  const lift = (x, z) => cloudAir({ x, y: 650, z }, thermalSky({ x, z })).lift
  const land = lift(fields[0].x, fields[0].z)
  assert.ok(lift(-6000, 6000) > land && lift(4300, 470) > land)
  for (const [x, z] of [[0, 0], [4540, 70], [-1350, -5810], [-6000, -6000]]) {
    assert.ok(lift(x, z) < 0.3 * land)
  }
  // Bank and aircraft over the bay, but the westerly puts the foot on land.
  const bay = { x: -185, y: 650, z: 540 }
  const wind = { ...thermalSky(bay), windX: 5, speed: 5 }
  assert.ok(lift(bay.x, bay.z) < 0.3 * land)
  assert.ok(cloudAir(bay, wind).lift > 0.9 * land)
})

test('a shallow sink ring fades with the thermal and spares Flyby Run', () => {
  const sky = thermalSky()
  const radius = cumulus[0].scale * 29
  const s = { ...launch(0), ...fields[0], y: 520, x: fields[0].x + 1.22 * radius }
  const sink = airMotion(s, sky, 500).y
  assert.ok(sink < -1 && sink >= -1.5)
  assert.ok(airMotion(s, { ...sky, mist: 1 }, 500).y > sink * 0.15)
  assert.equal(airMotion(s, sky, 12).y, 0)
  assert.equal(airMotion(s, { ...sky, night: 1 }, 500).y, 0)
  assert.equal(airMotion({ ...s, run: true }, sky, 500).y, 0)
  assert.equal(airMotion({ ...s, x: fields[0].x + 1.5 * radius }, sky, 500).y, 0)
  // A powered aircraft crossing the entire ring at cruise loses only metres.
  const pass = { ...s, x: fields[0].x + radius, heading: Math.PI / 2 }
  fly(pass, 0.45 * radius / pass.speed, {}, sky)
  assert.ok(pass.y < s.y && pass.y > s.y - 3)
})

test('thermal cycles repeat from sky time and leave most banks working throughout fair days', () => {
  const period = 3 * weatherLength
  const first = { ...fields[0], y: 520 }
  // A contract holds the sun and weather steady while the cycle runs.
  const wind = thermalSky()
  const lift = (elapsed) => cloudAir(first, conditions({}, {}, { wind, elapsed })).lift
  const decay = lift(88)
  assert.ok(decay > 0 && decay < lift(0))
  assert.equal(lift(period / 2), 0)
  assert.ok(lift(128) > 0 && lift(128) < lift(period))
  assert.equal(lift(88), decay)
  assert.equal(lift(period), lift(0))

  for (const hour of [8, 10, 13, 16]) {
    for (let weatherTime = 0; weatherTime < period; weatherTime += 3) {
      const sky = conditions({ dayTime: (hour * dayLength) / 24, weatherTime })
      const working = cumulus.filter(
        ({ position, base }) => cloudAir({ ...position, y: base - 150 }, sky).lift > minSink,
      ).length
      assert.ok(working > 0.6 * cumulus.length && working < cumulus.length, String(working))
    }
  }
})

test('sun heating builds in the morning, peaks after noon and tapers before twilight', () => {
  const lift = (hour) => cloudAir(
    { ...fields[0], y: 520 },
    conditions({ ...thermalSky(), dayTime: (hour * dayLength) / 24 }),
  ).lift
  assert.ok(lift(8) < lift(10) && lift(10) < lift(12))
  assert.ok(lift(12) < lift(13) && lift(13) > lift(14))
  assert.ok(lift(14) > lift(17) && lift(17) > lift(18))
  assert.equal(lift(0), 0)
})

test('free gliding sinks without thrust and the same drifting, wrapping cloud lifts it', () => {
  const sky = thermalSky()
  const calm = fly(high(4), 4, { boost: true }, sky)
  assert.ok(calm.y < 1295 && !calm.boost && calm.charge === 1)
  const s = { ...high(4), ...fields[0], y: 520 }
  assert.ok(airMotion(s, { ...sky, driftX: sky.driftX + 16000 }, 100).y > 5)
  const dark = { ...s }
  fly(s, 1, {}, sky)
  assert.ok(s.y > 523 && s.verticalSpeed > 3)
  // Thermals stop after dark. Slope lift does not depend on the sun.
  const night = conditions({ ...sky, dayTime: 0 })
  assert.equal(night.night, 1)
  assert.ok(fly(dark, 1, {}, night).verticalSpeed < -2)
  const slope = { ...high(), x: 700, z: -170, y: 400 }
  assert.ok(airMotion(slope, { windX: 8, windZ: 0, speed: 8, draft: 0, night: 1 }, 100).y > 3)
  // Sink is least just above the stall and grows with speed.
  assert.ok(glideSink(32) === minSink && glideSink(fleet[4].stall) < 1.2)
  assert.ok(glideSink(fleet[4].speed) > 2.4 && glideSink(fleet[4].topSpeed) > 3 * glideSink(fleet[4].speed))
  const glide = fly(high(4), 10)
  assert.ok(glide.speed === fleet[4].speed && glide.y < 1300 - 24 && glide.y > 1300 - 28)
})

test('boost launches gliders from the runway but never changes airborne speed or sink', () => {
  for (const manual of [false, true]) {
    for (const p of fleet.filter(p => p.glider)) {
      const ground = park(launch(-1, p.id), 0)
      fly(ground, 0.5, { manual, boost: 1 })
      assert.ok(ground.takeoff && ground.speed > 0)
      while (ground.takeoff && ground.time < 8) advance(ground, { boost: 1, lift: 0.6 }, dt)
      assert.ok(!ground.takeoff && !ground.parked && !ground.crashes && ground.y > 21)
      for (const mode of [{}, { id: 0 }, { delivery: { flown: 0 } }, { run: true }, { thermal: { gain: 0 } }]) {
        const start = { ...high(p.id), manual, ...mode }
        const glide = fly(structuredClone(start), 3)
        const held = fly(start, 3, { boost: 1 })
        assert.ok(!held.boost && held.charge === 1 && held.y < 1300)
        assert.equal(held.speed, glide.speed)
        assert.equal(held.y, glide.y)
      }
    }
  }
})

test('reversing the wind swaps slope lift for rough lee air and a low flare reduces sink', () => {
  const s = { ...high(), x: 700, z: -170, y: 400 }
  const wind = { windX: 8, windZ: 0, speed: 8, draft: 0 }
  const up = airMotion(s, wind, 100)
  const down = airMotion(s, { ...wind, windX: -8 }, 100)
  assert.ok(up.y > 3 && !up.rough && down.y < 0 && down.rough > 0)
  assert.equal(airMotion(s, wind, 600).y, 0)
  const low = { ...high(), ...fields[0], y: 27, pitch: -0.1, manual: true }
  const far = { ...low, y: 130 }
  for (const plane of [low, far]) advance(plane, {}, dt)
  assert.ok(low.verticalSpeed < 0 && low.verticalSpeed > far.verticalSpeed)
})

test('only trailing in the Pursuit wake gives a draft', () => {
  const s = launch(3)
  const lead = target(s)
  Object.assign(s, lead, { x: lead.x - 70 * Math.sin(lead.heading), z: lead.z + 70 * Math.cos(lead.heading) })
  const wide = { ...s, x: s.x + 45 * Math.cos(s.heading), z: s.z + 45 * Math.sin(s.heading) }
  for (const plane of [s, wide]) fly(plane, 0.5)
  assert.ok(s.drafting && !wide.drafting && s.speed > wide.speed)
})

test('manual runway rotation, abort, crosswind correction and default takeoff assist', () => {
  const start = () => park(launch(-1), 0)
  const wind = { speed: 7, windX: 7, windZ: 0, draft: 0 }
  const s = fly(start(), 2, { manual: true, boost: 1 }, wind)
  assert.ok(s.takeoff && s.y === 20.6 && !s.pitch && s.x > fields[0].x)
  const abort = fly({ ...s }, 3, { brake: 1 })
  assert.ok(abort.parked && !abort.speed && !abort.takeoff)
  const straight = fly({ ...s }, 1.5, { lift: 0.55 }, wind)
  fly(s, 1.5, { lift: 0.55, steer: -0.1 }, wind)
  assert.ok(!s.takeoff && s.y > 30 && s.x < straight.x && !s.crashes)
  assert.ok(fly(start(), 3, { boost: 1 }).y > 34)
})

test('manual approach skips capture, bounces a hard touchdown and allows a go-around', () => {
  const s = { ...high(), ...fields[0], y: 27, speed: 36, pitch: -0.08, manual: true }
  advance(s, { brake: 1 }, dt)
  assert.ok(!s.parked && s.y > 25)
  const hard = { ...s, y: 20.62, pitch: -0.28 }
  assert.equal(advance(hard, { brake: 1 }, dt), 'bounce')
  assert.ok(!hard.parked && hard.pitch > 0 && !hard.landing)
  fly(hard, 2, { lift: 0.6, boost: 1 })
  assert.ok(hard.y > 40 && !hard.crashes)
  let event
  for (let i = 0; i < 300 && !event; i++) event = advance(s, { brake: 1 }, dt)
  assert.equal(event, 'landed')
  assert.ok(s.parked && s.y === 20.6 && !s.landing.drop)
})

test('loop and Immelmann fly through the vertical, survive a reload and exit upright', () => {
  for (const action of ['loop', 'immelmann']) {
    let s = high()
    advance(s, { [action]: true }, dt)
    fly(s, 1.5)
    assert.ok(s.arc && s.pitch > 1 && s.y > 1330 && s.speed < fleet[0].speed)
    const retry = structuredClone(s)
    resetLeg(retry)
    assert.ok(!retry.arc && retry.pitch === 0)
    s = JSON.parse(JSON.stringify(s))
    while (s.arc && s.time < 10) advance(s, {}, dt)
    assert.ok(!s.arc && s.pitch === 0 && s.roll === 0 && s.rollReady > 0)
    const half = action === 'immelmann'
    assert.ok(Math.abs(turn(s.heading - (half ? Math.PI : 0))) < 1e-6)
    assert.ok(half ? s.y > 1400 : Math.abs(s.y - 1300) < 1)
  }
})

test('the sight integrates held turn and boost through the crossing without flying the player', () => {
  const s = high()
  const input = { steer: 0.24, boost: true }
  fly(s, 0.2, input)
  const actual = fly(structuredClone(s), 2, input)
  const before = structuredClone(s)
  const hit = aimAtGate(s, { ...actual, heading: 0 }, {}, 52)
  assert.ok(hit.centered && Math.abs(hit.point.x - actual.x) < 2)
  assert.deepEqual(s, before)
})

test('old times and ghosts cannot win against current runs or erase earned stars', () => {
  const old = { time: 1, stars: 3, longest: 6, splits: Array(8).fill(1) }
  const save = { records: { 0: old }, pace: 'best' }
  assert.equal(timingRecord(0, save, true), undefined)
  assert.equal(loadGhost(0, old, { getItem: () => assert.fail('read an old ghost') }), undefined)
  const s = { ...launch(0), time: 100 }
  assert.ok(finishRace(s, save.records, score(s)))
  assert.equal(s.improvement, undefined)
  assert.equal(save.records[0].stars, 3)
  assert.equal(save.records[0].longest, 6)
  assert.equal(save.records[0].time, 100)
})

test('three-star pace is achievable with the starter on all 54 routes', () => {
  for (const m of missions) {
    const s = launch(m.id)
    const traffic = m.flyby ? createTraffic(139) : undefined
    while (!s.done && s.time < (m.style ? 240 : goldTime(m))) {
      const input = control(s)
      if (!m.style && !(s.manual && m.corridor && m.length < 1000) && !s.phase && m.kind !== 3 && s.charge > 0.64) input.boost = true
      for (let j = 0; j < 6; j++) advance(s, input, dt, traffic, m.climb ? conditions({}, {}, pinnedSky(s, {})) : undefined)
    }
    assert.ok(s.done && score(s).stars === 3 && !s.crashes, m.name)
    if (m.figures || m.style) {
      assert.equal(score({ ...s, time: 999 }).stars, 3)
      continue
    }
    const reference = launch(m.id)
    reference.time = goldTime(m) + 0.01
    assert.equal(score(reference).stars, 2)
    assert.equal(pacePlane(reference), undefined)
    reference.time = silverTime(m) + 0.01
    assert.equal(score(reference).stars, 1)
  }
})

test('each windy front holds its bearing and contract crosswinds stay across the strip', () => {
  const clock = { dayTime: 400 }
  for (const [slot, front] of forecast.entries()) {
    if (!front.speed) continue
    const angles = []
    let initial
    for (let i = -8; i < weatherLength - 8; i += 0.25) {
      const sky = conditions({ ...clock, weatherTime: slot * weatherLength + i })
      const angle = Math.atan2(sky.windX, -sky.windZ)
      initial ??= angle
      angles.push(turn(angle - initial))
    }
    assert.ok(Math.max(...angles) - Math.min(...angles) < Math.PI / 6, front.name)
  }
  for (let elapsed = 0; elapsed < 400; elapsed++) {
    const sky = conditions(clock, {}, { condition: 'Crosswind', wind: {}, elapsed })
    assert.ok(sky.windX > 4 && sky.windZ === 0)
    assert.equal(sky.turbulence, 1.5)
    assert.equal(sky.windX, 6 + sky.gust)
  }
})

test('the wind at the strip builds through the boundary layer and strengthens aloft', () => {
  const sky = { speed: 10, windX: 10, windZ: 0, draft: 1, night: 1 }
  for (const manual of [true, false]) {
    const s = { ...high(), ...fields[0], manual }
    const sample = (h, extra) => airMotion({ ...s, ...extra }, sky, h)
    assert.ok(sample(2.6).x > 3 && sample(2.6).x < sample(10).x)
    assert.ok(sample(10).x >= 5 && sample(10).x <= 6 && sample(10).y > 0)
    assert.ok(sample(10).x < sample(120).x && sample(120).x < sample(1000).x)
    assert.equal(sample(10, { shield: 3 }).x, 0)
    assert.equal(sample(10, { shield: 1.5 }).x, sample(10).x / 2)
    assert.ok(Math.abs(sample(10, { run: true }).x / sample(10).x - 0.35) < 1e-8)
  }
})

test('a headwind lull can stall a slow wing while steady wind only changes ground track', () => {
  const slow = { ...high(), time: 2, speed: 29, manual: true }
  const approach = (gust, direction = 1) => {
    const speed = 11 + gust
    return fly({ ...slow }, 0.4, { brake: 1 }, { speed, windX: 0, windZ: direction * speed, gust })
  }
  const calm = fly({ ...slow }, 0.4, { brake: 1 })
  const steady = approach(0)
  assert.equal(steady.speed, calm.speed)
  assert.equal(steady.liftRatio, calm.liftRatio)
  assert.ok(steady.z > calm.z && !steady.stalled)
  const lull = approach(-5)
  assert.ok(lull.stalled && lull.liftRatio > steady.liftRatio)
  const surge = approach(5)
  assert.ok(!surge.stalled && surge.pitch > 0 && surge.liftRatio < steady.liftRatio)
  assert.ok(approach(5, -1).stalled)
})

const runwaySky = (windZ, wetness = 0) => ({ speed: Math.abs(windZ), windX: 0, windZ, wetness })

test('wind changes both assisted and manual takeoff runs in either direction', () => {
  for (const manual of [true, false]) for (const sign of [1, -1]) {
    function distance(head) {
      const s = { ...park(launch(-1), 0), ...fields[0], heading: sign > 0 ? 0 : Math.PI }
      const sky = runwaySky(head * sign)
      while (s.y < 21.2 && s.time < 6) advance(s, { manual, boost: true, lift: 1 }, dt, undefined, sky)
      assert.ok(s.y >= 21.2 && !s.crashes)
      return sign * (fields[0].z - s.z)
    }
    const calm = distance(0)
    assert.ok(distance(10) < calm - 5 && distance(-10) > calm + 5)
  }
})

test('runway advice and rollout share the same wind, wet grip and stopping margin', () => {
  for (const sign of [1, -1]) {
    function stop(head, wetness = 0, room = 440) {
      const sky = runwaySky(head * sign, wetness)
      const z = fields[0].z + sign * (room - 440)
      const s = { ...high(), ...fields[0], z, heading: sign > 0 ? 0 : Math.PI, y: 23.9, speed: 40 }
      const status = landingStatus(s, sky)
      const event = advance(s, { brake: 1 }, dt, undefined, sky)
      if (status === 'short') {
        assert.equal(event, undefined) // Rejection still leaves room to go around.
        s.y = 20.7
        assert.equal(advance(s, { brake: 1 }, dt, undefined, sky), 'crash')
        return
      }
      assert.equal(status, 'clear')
      assert.equal(event, 'landed')
      // Even if completing the contract changes the sky, finish this roll.
      const resumed = fly(JSON.parse(JSON.stringify(s)), 8)
      assert.ok(resumed.parked && !resumed.speed)
      const distance = (z - resumed.z) * sign
      assert.ok(distance <= room - 5)
      return distance
    }
    const dry = stop(0)
    assert.ok(stop(10) < dry && stop(-10) > dry)
    assert.ok(stop(0, 1) > stop(0, 0.5) && stop(0, 0.5) > dry)
    assert.ok(stop(10, 0, 50))
    assert.equal(stop(-10, 0, 50), undefined)
    assert.equal(stop(0, 1, 60), undefined)
    assert.ok(stop(-10, 1, 90))
  }
})

test('sideways drift bounces a manual landing and costs Fragile smoothness unless corrected', () => {
  const sky = { speed: 10, windX: 10, windZ: 0 }
  function contact(manual, heading) {
    const delivery = { cargo: 'Fragile', smoothness: 100, flown: 0 }
    const s = { ...high(), ...fields[0], manual, heading, y: 20.61, pitch: -0.04, speed: 36, delivery }
    const status = landingStatus(s, sky)
    const event = advance(s, { brake: 1 }, dt, undefined, sky)
    return { event, status, s }
  }
  const drift = contact(true, 0)
  assert.equal(drift.status, 'drift')
  assert.equal(drift.event, 'bounce')
  assert.ok(drift.s.delivery.smoothness < 100 && drift.s.pitch > 0 && !drift.s.parked)
  assert.equal(contact(true, -0.125).event, 'landed')
  assert.equal(contact(false, 0).event, 'landed')
})

test('turbulence follows the air mass and intensifies in clouds and at thermal edges', () => {
  const sky = conditions({ dayTime: 400, weatherTime: weatherStart('Breeze') })
  const s = { ...high(), x: -1560, z: -2680, y: 520 }
  const sample = airMotion(s, sky, 500)
  const moved = { ...s, x: s.x + 350, z: s.z - 140 }
  assert.notEqual(airMotion(moved, sky, 500).gust, sample.gust)
  assert.deepEqual(airMotion(moved, { ...sky, driftX: 350, driftZ: -140 }, 500), sample)
  assert.deepEqual(airMotion({ ...s, time: 42 }, sky, 500), sample)
  assert.equal(cloudAir(s, sky).turbulence, 0)
  assert.ok(cloudAir({ ...s, x: s.x - 400 }, sky).turbulence > 0.25)
  assert.ok(cloudAir({ ...s, y: 986 }, sky).turbulence > 0.9)
  assert.equal(cloudAir({ ...s, x: s.x - 400 }, { ...sky, night: 1 }).turbulence, 0)
})

test('the sight and a reloaded flight encounter the same moving gusts', () => {
  const clock = { dayTime: 400, weatherTime: weatherStart('Squall'), driftX: 13, driftZ: 42 }
  const sky = conditions(clock)
  const s = { ...high(), time: 2 }
  function run(state, weather) {
    for (let i = 0; i < 120; i++) advance(state, {}, dt, undefined, tickWeather(weather, dt))
    return state
  }
  const actual = run({ ...s }, { ...clock })
  const hit = aimAtGate(s, { ...actual, heading: 0 }, sky, 52)
  assert.ok(Math.hypot(hit.point.x - actual.x, hit.point.y - actual.y) < 1)
  assert.deepEqual(sky, conditions(clock))
  assert.deepEqual(run(JSON.parse(JSON.stringify(s)), clock), actual)
})

test('Squall has sustained wind, sharp gusts and local downdraughts under rain cells', () => {
  const clock = { dayTime: 400, weatherTime: weatherStart('Squall') }
  const sky = conditions(clock)
  const samples = Array.from({ length: 56 * 60 }, () => tickWeather(clock, dt).speed)
  const mean = samples.reduce((sum, speed) => sum + speed) / samples.length
  assert.ok(mean > 10 && mean < 12 && Math.max(...samples) > 16 && Math.min(...samples) < 6)
  const core = { ...high(), x: -1560, y: 530, z: -2680 }
  assert.ok(airMotion(core, sky, 500).y < -3)
  assert.ok(airMotion({ ...core, x: -1110 }, sky, 500).y > -1)
  assert.equal(cloudAir(core, { ...sky, rain: 0 }).cell, 0)
})

test('hands off over open sea, Showers sit between Breeze and Squall', () => {
  for (const [plane, ranges] of [
    [0, [[2, 4], [6, 8], [9, 15]]],
    [1, [[2.5, 5], [7, 11], [11, 18]]],
    [4, [[2.5, 5], [7, 11], [10, 18]]],
    [7, [[1, 3], [3, 6], [6, 12]]],
  ]) {
    for (const [i, name] of ['Breeze', 'Showers', 'Squall', 'Clear', 'Mist'].entries()) {
      const clock = { dayTime: 400, weatherTime: weatherStart(name) }
      const s = { ...launch(-1, plane), x: 2200, y: 600, z: 0 }
      let bank = 0, pitch = 0
      for (let frame = 0; frame < 2400; frame++) {
        advance(s, {}, dt, undefined, tickWeather(clock, dt))
        bank = Math.max(bank, Math.abs(s.bank) * 180 / Math.PI)
        pitch = Math.max(pitch, Math.abs(s.pitch) * 180 / Math.PI)
        assert.ok(!s.stalled && !s.crashes)
      }
      const [low, high] = ranges[i] ?? [0, name === 'Clear' ? 0 : 2]
      assert.ok(bank >= low && bank <= high, fleet[plane].type + ' ' + name + ' ' + bank)
      assert.ok(pitch <= [3, 7, 10, 0, 2][i])
    }
  }
})

test('a slow glider can work the leaning Showers core over sunlit land', () => {
  const sky = conditions({ dayTime: 520, weatherTime: weatherStart('Showers') })
  const bank = cumulus[0]
  // Place the foot over the strip and sample a circle around the tilted axis.
  const lean = 29 * bank.scale * windProfile((bank.base - 105 * sky.rain) / 2) * 0.1
  sky.driftX = fields[0].x + sky.windX * lean - bank.position.x
  sky.driftZ = fields[0].z + sky.windZ * lean - bank.position.z
  for (let a = 0; a < 6.28; a += 0.2) {
    const x = fields[0].x + sky.windX * lean / 2 + 110 * Math.sin(a)
    const z = fields[0].z + sky.windZ * lean / 2 + 110 * Math.cos(a)
    const { lift } = cloudAir({ x, y: 410, z }, sky)
    assert.ok(lift > glideSink(32, 0.7) && lift < 3.1, String(lift))
  }
})

test('outside views follow pilot pitch but leave most of a gust on the plane', () => {
  const camera = new T.PerspectiveCamera(56, 1.6)
  const plane = new T.Group()
  plane.userData.span = 6
  const sky = { windX: 7, windZ: 0, speed: 7, gust: 0, draft: -4 }
  const start = { ...high(), time: 4, heading: 0 }
  const level = fly({ ...start }, 0.5)
  const climb = fly({ ...start }, 0.5, { lift: 0.4 })
  const gust = fly({ ...start }, 0.5, {}, sky)
  const both = fly({ ...start }, 0.5, { lift: 0.4 }, sky)
  assert.ok(gust.pitch < -0.08)
  assert.ok(Math.abs(both.pitch - both.gustPitch - climb.pitch) < 1e-9)
  for (const mode of ['Chase', 'Wide', 'Overhead']) {
    const pitch = (s) => {
      chaseView(camera, plane, playerGear(s), s, mode, 0, 0, 0)
      return camera.rotation.x
    }
    assert.ok(pitch(climb) - pitch(level) > 0.8 * climb.pitch)
    assert.ok(Math.abs(pitch(gust) - pitch(level)) < 0.2 * Math.abs(gust.pitch))
    assert.ok(Math.abs(pitch(both) - pitch(climb)) < 0.2 * Math.abs(gust.pitch))
  }
  resetLeg(gust)
  assert.equal(gust.gustPitch, 0)
})

test('gusts and downdraughts drive controller rumble unless motion is reduced', () => {
  const s = { ...high(), time: 4 }
  const feel = (gust, draft = 0, reduced = false) => {
    const wing = { ...s }
    advance(wing, {}, dt, undefined, { windX: 7, windZ: 0, speed: 7, gust, draft })
    return weatherVibration(wing, reduced)
  }
  const clear = fly(s, 1, {}, conditions({ dayTime: 400, weatherTime: 0 }))
  assert.equal(weatherVibration(clear, false), 0)
  assert.equal(feel(5, -6, true), 0)
  assert.equal(feel(1), 0)
  assert.ok(feel(3) > 0)
  assert.ok(feel(3) < feel(5) && feel(5) < feel(5, -6))
  assert.equal(feel(5, -6), 0.16)
})

test('one moving shaft spends at most 32 m in Assisted, including after a reload', () => {
  function cross(y, manual, reload) {
    const clock = { dayTime: 400, weatherTime: weatherStart('Squall') }
    let s = { ...launch(-1), x: -1560, y, z: -2200, manual }
    let entry, low = y, rate = 0
    for (let i = 0; i < 1200; i++) {
      const before = s.y
      advance(s, {}, dt, undefined, tickWeather(clock, dt))
      assert.equal(s.crashes, 0)
      if (s.cell) {
        entry ??= before
        rate = Math.min(rate, s.verticalSpeed)
        low = Math.min(low, s.y)
      } else if (entry) break
      if (i === 360 && reload) s = JSON.parse(JSON.stringify(s))
    }
    assert.ok(entry && !s.cell && s.cellFloor == null && rate < -8)
    return { loss: entry - low, y: s.y }
  }
  const pass = cross(530, false)
  assert.deepEqual(cross(530, false, true), pass)
  assert.ok(pass.loss > 29 && pass.loss <= 32)
  assert.ok(cross(100, false).loss < 25)
  assert.ok(cross(530, true).loss > 50)
  const run = { ...launch(-1), x: -1560, y: 530, z: -2680, run: true }
  assert.equal(airMotion(run, conditions({ dayTime: 400, weatherTime: weatherStart('Squall') }), 530).cell, 0)
})

test('assisted First Flight can beat both medal cutoffs in Showers and Squall', () => {
  for (const name of ['Showers', 'Squall']) {
    const clock = { dayTime: 400, weatherTime: weatherStart(name) }
    const s = launch(0)
    while (!s.done && s.time < silverTime(missions[0])) {
      const input = control(s)
      if (s.charge > 0.64) input.boost = true
      for (let j = 0; j < 6; j++) advance(s, input, dt, undefined, tickWeather(clock, dt))
    }
    assert.ok(s.done && !s.crashes && score(s).stars === 3, name)
  }
})
