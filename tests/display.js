import test from 'node:test'
import assert from 'node:assert/strict'
import { launch, advance, score } from '../src/flight.js'
import { missions, courseFor, dist } from '../src/world.js'
import { programme, gradeStars, displayPose, joinPose, trackFormation } from '../src/display.js'
import { createTraffic } from '../src/traffic.js'
import { chapters, runwayEnding, ending } from '../src/tour.js'
import { fr } from '../src/fr.js'
import { es } from '../src/es.js'
import { phaseCall } from '../src/objectives.js'
import { parseChallenge, briefing } from '../src/challenge.js'
import { lessonKey } from '../src/schoolUI.js'
import { racePlace } from '../src/racing.js'
import { control } from './pilot.js'

const dt = 1 / 60
function fly(s, input = control) {
  while (!s.done && s.time < 180 && !s.crashes) advance(s, input(s), dt)
  assert.ok(s.done, s.id + ' stopped at ' + s.progress)
  return s
}

test('the instructors score entry and recovery, and move on even after three misses', () => {
  assert.deepEqual([0, 54, 55, 84, 85, 100].map(gradeStars), [1, 1, 2, 2, 3, 3])
  for (const id of [44, 50]) {
    const clean = fly(launch(id))
    assert.equal(score(clean).stars, 3)
    assert.ok(clean.marks.every(v => v > .85))
    const rough = fly({ ...launch(id), bank: .6 }, s => !s.time ? { roll: 1 } : control(s))
    assert.ok(rough.marks[0] < clean.marks[0])
    const missed = fly(launch(id), () => ({}))
    assert.deepEqual(missed.marks, [0, 0, 0])
    assert.equal(score(missed).stars, 1)
    missed.time = 1
    assert.equal(score(missed).stars, 1)
  }
  const s = launch(44)
  Object.assign(s, { speed: 30, progress: 1, marks: [1], matches: [true] })
  advance(s, { loop: true }, dt)
  assert.ok(s.arc)
})

test('a straight assisted takeoff clears the crowd line but a precise pass scores higher', () => {
  const s = fly(launch(48), s => s.parked || s.takeoff ? { boost: true } : {})
  assert.ok(score(s).stars < 3)
  assert.equal(score(fly(launch(48))).stars, 3)
})

test('the runway team stays inside the sidelines and trails the lead, even on an offset landing', () => {
  const traffic = createTraffic(1)
  const start = launch(48)
  const end = fly(launch(53))
  for (const s of [start, end, { ...end, x: start.x - 12 }, { ...end, x: start.x + 12, heading: Math.PI }]) {
    traffic.place(s)
    const team = traffic.roundup.filter(p => p.visible)
    assert.equal(team.length, s.done ? 1 : 2)
    for (const p of team) {
      assert.ok(Math.abs(p.position.x - start.x) + p.userData.span < 16)
      assert.ok((p.position.z - s.z) * Math.cos(s.heading) >= 10)
      assert.equal(p.position.y, s.y)
    }
  }
})

test('steep banks visibly separate the formation, smooth flight brings the wings back', () => {
  for (const id of [47, 50, 52, 53]) {
    const s = launch(id), m = missions[id]
    const station = displayPose(s, m, 0)
    const bank = value => {
      s.bank = value
      for (let i = 0; i < 60; i++) trackFormation(s, m, s, dt)
    }
    bank(.9)
    assert.ok(dist(displayPose(s, m, 0), station) > 20)
    assert.ok(s.formation.held < .2)
    const wide = structuredClone(s)
    assert.deepEqual(displayPose(wide, m, 0), displayPose(s, m, 0))
    bank(0)
    bank(0)
    bank(0)
    assert.ok(dist(displayPose(s, m, 0), station) < 3)
    assert.ok(s.formation.held > 1 && s.formation.held < s.formation.elapsed)
  }
})

test('the same pilots race, then vacate and regain the left slot without a cut', () => {
  const traffic = createTraffic(1)
  const paints = id => {
    traffic.place(launch(id))
    return traffic.roundup.filter(p => p.visible).map(p => p.userData.livery)
  }
  const colours = paints(43)
  assert.equal(new Set(colours).size, 6)
  assert.deepEqual(paints(46), colours)
  assert.deepEqual(paints(53).slice(0, 7), ['silver', ...colours])
  for (const id of [47, 51]) {
    const s = launch(id), m = missions[id]
    while (!s.swapTime && !s.swap && s.time < 100) advance(s, control(s), dt)
    const joined = joinPose(s, m)
    assert.ok(dist(joined, displayPose(s, m, 0)) > 30)
    const resumed = JSON.parse(JSON.stringify(s))
    assert.deepEqual(joinPose(resumed, m), joined)
    resumed.time += 9
    assert.ok(dist(joinPose(resumed, m), displayPose(resumed, m, 0)) < .001)
  }
})

test('landing completes the programme even without the roll and reveals the ending only when parked', () => {
  const records = missions.map(() => ({ stars: 1 }))
  const complete = fly(launch(53))
  const traffic = createTraffic(1)
  traffic.place({ ...complete, done: false, time: complete.phaseStart + 1 })
  assert.equal(traffic.roundup.filter(p => p.visible).length, 8)
  traffic.place(complete)
  assert.equal(traffic.roundup.filter(p => p.visible).length, 1)
  assert.equal(complete.beats, programme.length)
  assert.equal(complete.drops.length, 1)
  assert.ok(runwayEnding(complete, records))
  assert.ok(!runwayEnding({ ...complete, speed: 1 }, records))
  assert.ok(!runwayEnding(complete, records.slice(1)))
  const missed = fly(launch(53), s => ({ ...control(s), roll: 0 }))
  assert.equal(missed.beats, programme.length - 1)
  assert.ok(score(missed).grade < score(complete).grade)
  assert.ok(runwayEnding(missed, records))
})

test('older links retain their original charts and locked previews withhold the programme', () => {
  for (const m of missions.slice(42)) {
    assert.equal(m.courseVersion, m.id === 49 ? 2 : 3)
    for (const suffix of ['', '-v2']) {
      const link = parseChallenge('#challenge=flight-' + m.id + '-23000' + suffix)
      assert.equal(courseFor(link).courseVersion ?? 1, suffix ? 2 : 1)
      assert.ok(!briefing(link).includes(m.name))
    }
  }
})

test('all programme cues, calls, results and the original ending have both translations', () => {
  for (const lang of [fr, es]) for (const key of [
    ...programme, ...chapters[7], ...chapters[8], ending, phaseCall.lead, missions[45].call,
    'Line offset', 'Race position', 'Markers', 'Instructor', 'Immelmann', 'Style', 'Lift', 'In formation',
    ...missions.slice(42).map(m => m.description),
  ]) assert.ok(lang[key], key)
})

test('the field can be beaten and can outrun a slow pilot', () => {
  const m = missions[46]
  const slow = fly(launch(46))
  const fast = fly(launch(46), s => ({ ...control(s), boost: s.charge > .64 || control(s).boost }))
  assert.equal(racePlace(fast, m), '1 / 7')
  assert.notEqual(racePlace(slow, m), '1 / 7')
})

test('an unsteady team can finish and the instructor uses the school controls on all devices', () => {
  const s = fly(launch(47))
  s.formation.held = 0
  assert.equal(score(s).stars, 1)
  for (const mode of ['keyboard', 'gamepad', 'touch', 'mouse'])
    for (const action of missions[44].figures) assert.ok(lessonKey(action, mode))
})
