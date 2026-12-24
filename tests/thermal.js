import test from 'node:test'
import assert from 'node:assert/strict'
import { cumulus } from '../src/cloudBanks.js'
import { soaringCore } from '../src/seabirds.js'
import { bearing, clamp, fields, flightSurface, regionAt, turn, waterLevel } from '../src/world.js'
import { conditions, pinnedSky, tickWeather, weatherStart } from '../src/weather.js'
import { advance, launch, flybyRun, startDelivery, planeRestriction, thermalClimb, thermalDuration } from '../src/flight.js'
import { fleet, unlocked } from '../src/planes.js'
import { startLesson } from '../src/school.js'
import { dailyContract } from '../src/deliveries.js'
import { exploring } from '../src/explore.js'

const beginner = { records: {}, visited: [] }
const start = () => thermalClimb(launch(-1), beginner)
const dt = 1 / 60

test('the Hangar and all powered starts keep gliders out, including daily challenges', () => {
  const job = dailyContract(20000)
  for (const p of fleet.filter(p => p.glider)) {
    const free = launch(-1, p.id)
    const race = launch(0, p.id)
    const run = flybyRun(free)
    const delivery = startDelivery(free, { completed: 0 }, job.from, job.to, job)
    for (const s of [race, run, delivery]) {
      assert.equal(fleet[s.plane].name, 'Bluebird')
      assert.match(planeRestriction(p.id, s), /Free flight or Thermal climb/)
      assert.equal(planeRestriction(p.id, s, { mode: 'free' }), undefined)
    }
    for (const mode of ['tour', 'challenges']) assert.ok(planeRestriction(p.id, free, { mode }))
    assert.equal(planeRestriction(p.id, free), undefined)
    assert.equal(planeRestriction(p.id, start()), undefined)
    assert.ok(planeRestriction(0, start()))
    assert.ok(planeRestriction(p.id, startLesson()))
  }
})

test('Thermal climb lends Comet or picks the selected or first owned glider', () => {
  assert.equal(start().plane, 4)
  assert.ok(!unlocked(4, beginner))
  const save = { records: { 14: {}, 27: {} }, visited: [] }
  assert.equal(thermalClimb(launch(-1, 30), save).plane, 30)
  assert.equal(thermalClimb(launch(-1, 4), save).plane, 17)
  assert.equal(thermalClimb(launch(0), save).plane, 17)
})

// Find the nearest flock once, then fly a 100 m right-hand orbit.
// Correct towards the centre when wide. Trim for 35 m/s in the turn.
function soaringPilot(s, sky) {
  const distance = p => Math.hypot(s.x - p.x, s.z - p.z)
  const core = cumulus.map(bank => soaringCore(bank, sky, s)).filter(Boolean)
    .sort((a, b) => distance(a) - distance(b))[0]
  assert.ok(core && distance(core) > 400 && distance(core) < 500)
  return () => {
    const error = turn(bearing(s, core) - s.heading - Math.PI / 2 + Math.atan((distance(core) - 100) / 80))
    return {
      steer: clamp((s.manual ? 0.6 : 0.27) + 1.4 * error, -1, 1),
      lift: clamp((s.manual ? 0.16 : -0.015) + 0.07 * (s.speed - 35), -0.45, 0.5),
    }
  }
}

test('circling the closest thermal beats flying straight in both modes, even from a stormy save', () => {
  const save = { dayTime: 0, weatherTime: weatherStart('Squall'), driftX: 240, driftZ: 350 }
  const original = { ...save }
  for (const manual of [false, true]) for (const circle of [false, true]) {
    const s = { ...start(), manual }
    const sky = conditions(save, {}, pinnedSky(s, save))
    assert.equal(regionAt(s.x, s.z).name, 'Copper Canyon')
    assert.equal(waterLevel(s.x, s.z), undefined)
    assert.ok(Math.abs(s.y - flightSurface(s.x, s.z) - 300) < 10)
    assert.ok(!exploring(s))
    const pilot = soaringPilot(s, sky)
    const altitude = s.y
    let peak = altitude
    while (!s.done && s.time < thermalDuration + 1) {
      tickWeather(save, dt, sky, pinnedSky(s, save))
      advance(s, circle ? pilot() : {}, dt, undefined, sky)
      peak = Math.max(peak, s.y)
    }
    assert.equal(sky.name, 'Clear')
    assert.equal(sky.hour, 13)
    assert.deepEqual(save, original)
    assert.equal(s.thermal.gain, Math.round(peak - altitude))
    assert.ok(s.done && !s.unranked)
    if (circle) {
      assert.equal(s.time, 180)
      assert.ok(!s.crashes && s.thermal.gain > 500)
    } else {
      assert.ok(s.crashes && s.time < 180 && s.thermal.gain < 50)
    }
  }
})

test('peak gain survives a descent, landing, collision or timeout and stops at the deadline', () => {
  const s = start()
  s.y += 101.8
  advance(s, {}, dt)
  s.y -= 30
  advance(s, {}, dt)
  assert.equal(s.thermal.gain, 102)
  const landed = { ...structuredClone(s), ...fields[0], y: 24, speed: 35 }
  assert.equal(advance(landed, {}, dt), 'landed')
  const hit = structuredClone(s)
  assert.equal(advance(hit, {}, dt, { check: () => 'collision' }), 'collision')
  s.time = thermalDuration - 0.005
  advance(s, {}, dt)
  assert.equal(s.time, thermalDuration)
  for (const ended of [landed, hit, s]) {
    assert.ok(ended.done)
    ended.y += 100
    advance(ended, {}, dt)
    assert.equal(ended.thermal.gain, 102)
  }
  const mixed = start()
  advance(mixed, { manual: true }, dt)
  advance(mixed, { manual: false }, dt)
  assert.ok(mixed.unranked)
})
