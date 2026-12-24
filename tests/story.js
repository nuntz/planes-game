import assert from 'node:assert/strict'
import test from 'node:test'
import { missions, courseFor, dist, fields, waterLevel } from '../src/world.js'
import { advance, freeFlight, launch, resetLeg, target } from '../src/flight.js'
import { createTraffic } from '../src/traffic.js'
import { ringCourse } from '../src/racing.js'
import { parseChallenge, shareButton } from '../src/challenge.js'
import { beginPhase, linePoint, phaseCall, signal, skim } from '../src/objectives.js'
import { missionWeather, pinnedSky, tickWeather, weatherStart } from '../src/weather.js'
import { chapters } from '../src/tour.js'
import { fr } from '../src/fr.js'
import { es } from '../src/es.js'
import { control } from './pilot.js'

const changed = [6, 9, 10, 11, 12, 13, 15, 17]
const dt = 1 / 60
test('only the eight story flights change edition, including in manual and assisted links', () => {
  assert.deepEqual(missions.filter(m => m.courseVersion === 3).map(m => m.id), changed)
  for (const m of missions) {
    if (!changed.includes(m.id)) {
      assert.equal(m.courseVersion, m.id < 6 ? undefined : 2)
      assert.equal(parseChallenge('#challenge=flight-' + m.id + '-123-v3'), undefined)
      continue
    }
    assert.equal(ringCourse(m), false)
    for (const version of [1, 2, 3]) for (const manual of [true, false]) {
      const hash = shareButton('flight', m.id, 70, manual, version).match(/data-share="([^"]+)"/)[1]
      const link = parseChallenge(hash)
      assert.equal(link.courseVersion ?? 1, version)
      assert.equal(!!link.manual, manual)
      assert.equal(courseFor(link), courseFor(launch(m.id, 0, version)))
      assert.equal(courseFor(link).name, m.name)
    }
  }
  assert.equal(courseFor(launch(6, 0, 2)).type, 'Sprint')
  assert.equal(courseFor(launch(15, 0, 2)).type, 'Pursuit')
})

test('low routes score forward distance once, penalize height and misses, and recover on the line', () => {
  for (const id of [6, 12]) {
    const m = missions[id], s = launch(id)
    assert.ok(m.route.every(p => !p.action))
    const first = linePoint(m, 25)
    Object.assign(s, first)
    skim(s, m)
    assert.ok(s.progress > 0)
    assert.equal(s.penalty, 0)
    const earned = s.progress
    Object.assign(s, m.start)
    skim(s, m)
    assert.equal(s.progress, earned)
    const high = linePoint(m, 50)
    Object.assign(s, high, { y: high.y + m.margin + 1 })
    skim(s, m)
    assert.equal(s.miss, 'Too high')
    assert.ok(Math.abs(s.penalty - 1) < 0.01)
    Object.assign(s, { x: s.x + 500 })
    skim(s, m)
    assert.equal(s.miss, 'Back to the line')
    resetLeg(s)
    assert.ok(dist(s, high) < 0.01)
    assert.equal(s.miss, '')
  }
  assert.ok(missions[6].route.some(p => Math.hypot(p.x - 8020, p.z + 1320) < 180))
  for (const p of missions[12].route) assert.ok(Math.abs(p.y - waterLevel(p.x, p.z) - 21) < 0.1)
})

test('the champion dives even if the pilot falls behind and high passes stop earning formation time', () => {
  const s = launch(9), m = missions[9]
  s.progress = m.at
  beginPhase(s, m)
  const high = target(s)
  s.time += 12
  const low = target(s)
  assert.equal(high.y - low.y, 180)
  Object.assign(s, low, { y: low.y + 90 })
  advance(s, {}, dt)
  assert.equal(s.progress, m.at)
  resetLeg(s)
  advance(s, {}, dt)
  assert.ok(s.near && s.progress > m.at)
})

test('the circuit changes once, the stranger crosses the nose, then escapes after a real chase', () => {
  const m = missions[15]
  let s = launch(m.id), phases = 0
  const fly = () => advance(s, control(s), dt)
  while (!s.phase && s.time < 60) if (fly() === 'phase') phases++
  assert.equal(phases, 1)
  assert.equal(s.progress, m.at)
  assert.equal(s.phase, 'chase')
  const left = target(s)
  s.time += 5
  assert.ok(left.x > s.x && target(s).x < s.x)
  s.x -= 500
  advance(s, {}, dt)
  assert.equal(s.follow, 0)
  s.time += 240
  assert.ok(dist(left, target(s)) < 2300, 'lost contact remains within reach')
  resetLeg(s)
  assert.equal(s.phase, 'chase')
  s = JSON.parse(JSON.stringify(s))
  let end
  while (!s.done && s.time - s.phaseStart < 30) {
    end = fly()
    assert.notEqual(end, 'phase')
  }
  assert.equal(end, 'complete')
  assert.ok(s.follow >= 13 && !s.crashes)
  assert.equal(s.miss, '')
})

test('a foreground rival, radio contacts and a silent observer share the live traffic scene', () => {
  const traffic = createTraffic(32)
  const s = launch(11)
  traffic.place(s)
  const rival = traffic.all.find(p => p.visible && p.position.distanceTo(s) < 50)
  assert.ok(rival && !rival.userData.ghost)
  const radio = launch(13)
  traffic.place(radio)
  assert.ok(traffic.roundup.every(p => !p.visible))
  Object.assign(radio, target(radio))
  traffic.place(radio)
  assert.equal(traffic.roundup.filter(p => p.visible).length, 1)
  assert.ok(signal(100) > signal(400) && signal(400) > signal(800))
  traffic.place(launch(15))
  assert.equal(rival.visible, false)
  const cup = launch(17)
  traffic.place(cup)
  assert.ok(rival.visible && rival.userData.ghost && rival.userData.livery === 'silver')
  const before = rival.position.clone()
  cup.time += 10
  traffic.place(cup)
  assert.ok(rival.position.distanceTo(before) > 300)
})

test('both finales require landing on the right runway and wait for rollout after a reload', () => {
  for (const id of [11, 17]) {
    const m = missions[id]
    let s = { ...launch(id), progress: m.route.length }
    beginPhase(s, m)
    assert.equal(s.phase, 'final')
    Object.assign(s, fields[0], { parked: true, y: 20.6, speed: 0 })
    advance(s, {}, dt)
    assert.ok(!s.done)
    resetLeg(s)
    while (!s.parked && s.time < 45) advance(s, {}, dt)
    assert.ok(s.parked && !s.done)
    s = JSON.parse(JSON.stringify(s))
    for (let i = 0; i < 600 && !s.done; i++) advance(s, { boost: true }, dt)
    assert.ok(s.done && s.parked && !s.speed)
    const free = freeFlight(s)
    advance(free, {}, dt)
    assert.ok(free.parked && !free.speed && !free.crashes)
  }
})

test('selected story fronts hold through a long flight and can still be changed in Pause', () => {
  for (const id of [6, 12, 13, 17]) {
    const s = launch(id)
    const save = { dayTime: 100, weatherTime: weatherStart(missionWeather[id]) }
    assert.equal(tickWeather(save, 110, {}, pinnedSky(s, save)).name, missionWeather[id])
    save.weatherTime = weatherStart('Clear')
    assert.equal(pinnedSky(s, save), undefined)
  }
})

test('both catalogues cover story prompts and the intro and preview leave the sighting for the flight', () => {
  for (const lang of [fr, es]) {
    for (const key of [...Object.values(phaseCall), 'Back to the line', 'Too high', 'On course',
      'Below {height} m', 'Too fast! We lost them.', ...changed.flatMap(id => {
        const m = missions[id]
        return [m.type, m.description, m.unit]
      })]) assert.ok(lang[key], key)
  }
  assert.doesNotMatch(chapters[2].join(' '), /silver/i)
})
