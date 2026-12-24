import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, launch, resetLeg, score } from '../src/flight.js'
import { missions, turn, courseFor } from '../src/world.js'
import {
  modelFor,
  raceTime,
  recordPose,
  replayPose,
  split,
  loadGhost,
  saveGhost,
  aimAtGate,
  finishRace,
  timingRecord,
} from '../src/racing.js'
import { control } from './pilot.js'

function cross(s, offset = 0, input = {}) {
  const gate = courseFor(s).route[s.progress]
  const { x, y, z, heading } = gate
  Object.assign(s, { x: x - Math.sin(heading) * 0.5, y: y + offset, z: z + Math.cos(heading) * 0.5, heading })
  return advance(s, input, 1 / 60)
}

test('the sight predicts the point of passage in a crosswind and drops a gate behind you', () => {
  const s = launch(0)
  const gate = missions[0].route[0]
  const still = aimAtGate(s, gate, {}, 52)
  assert.ok(still.centered)
  assert.equal(still.point.z, gate.z)
  const sky = { speed: 6, windX: 6, windZ: 0, draft: 1 }
  const drift = aimAtGate(s, gate, sky, 52)
  assert.ok(drift.point.x > 25 && !drift.centered)
  assert.ok(drift.point.y > gate.y)
  const protectedPass = aimAtGate({ ...s, shield: 3 }, gate, sky, 52)
  assert.ok(protectedPass.point.x > still.point.x && protectedPass.point.x < drift.point.x)
  const low = aimAtGate({ ...s, y: 30 }, gate, sky, 52)
  assert.ok(low.point.x < drift.point.x)
  assert.ok(low.point.y > 30 && low.point.y < drift.point.y)
  s.heading = Math.PI
  assert.equal(aimAtGate(s, gate, {}, 52), undefined)
})

test('a slower perfect flight keeps the best splits and a faster flight keeps the perfect chain', () => {
  const records = {}
  const s = { id: 0, longest: 6 }
  assert.ok(finishRace(s, records, { time: 50, splits: [4] }))
  s.longest = 8
  assert.equal(finishRace(s, records, { time: 55, splits: [5] }), false)
  assert.deepEqual(records[0], { time: 50, splits: [4], longest: 8 })
  s.longest = 3
  assert.ok(finishRace(s, records, { time: 48, splits: [3] }))
  assert.equal(s.improvement, 2)
  assert.deepEqual(records[0], { time: 48, splits: [3], longest: 8 })
})

test('perfect streaks count the actual crossing, keep the longest chain and break on retry', () => {
  const s = launch(0)
  for (const offset of [0, 14, 14, 30, 0]) assert.equal(cross(s, offset), 'pass')
  assert.deepEqual([s.perfect, s.longest, s.streak], [4, 3, 1])
  resetLeg(s)
  assert.equal(s.streak, 0)
  assert.equal(cross(s), 'pass')
  assert.deepEqual([s.perfect, s.longest, s.streak], [5, 3, 1])
  assert.equal(s.splits[5], s.time + 4)
  assert.equal(cross(s, 100), undefined)
  assert.equal(s.splits.length, 6)
  cross(s)
  assert.equal(cross(s), 'complete')
  assert.equal(score(s).splits.length, 8)
  assert.equal(score(s).splits.at(-1), score(s).time)
})

test('only centered rings grant progressive boost, capped at 20% per pass and one full tank', () => {
  const s = launch(0)
  for (const [offset, expected] of [[0, 10], [0, 15], [0, 20], [0, 20], [40, 0], [0, 10]]) {
    s.charge = 0.25
    s.failed = true
    assert.equal(cross(s, offset, { boost: true }), 'pass')
    assert.equal(Math.round(s.refill * 100), expected)
    assert.equal(s.failed, !expected)
    assert.ok(Math.abs(s.charge - (0.25 + 0.102 / 60 + expected / 100)) < 1e-9)
  }
  assert.deepEqual(s.centers, [0, 1, 2, 3, 5])
  resetLeg(s)
  s.charge = 0.96
  cross(s)
  assert.equal(s.charge, 1)
  assert.equal(Math.round(s.refill * 100), 4)
  const roundup = launch(1)
  roundup.charge = 0.5
  cross(roundup)
  assert.equal(roundup.progress, 1)
  assert.equal(roundup.refill, undefined)
})

test('roll and boost gates grant no streak or time split until their action succeeds', () => {
  for (const id of [2, 4]) {
    const s = launch(id)
    const start = missions[id].route.findIndex((g) => g.action)
    s.progress = start
    assert.equal(cross(s), undefined)
    assert.equal(s.splits, undefined)
    assert.equal(cross(s, 0, { roll: 1, boost: true }), 'pass')
    assert.equal(s.streak, 1)
    assert.equal(s.progress, start + 1)
  }
})

test('gate splits compare with the corresponding best pass or fall back to gold for older saves', () => {
  const s = launch(0)
  s.time = 4 - 1 / 60
  cross(s)
  assert.deepEqual(split(s, { splits: [5.25] }), { label: 'Best', delta: -1.25 })
  const gold = split(s, { time: 90 })
  assert.equal(gold.label, 'Gold')
  assert.equal(gold.delta, 4 - 315 / 76)
  assert.deepEqual(split(s), gold)
  assert.equal(raceTime(59.999), '1:00.00')
})

test('the timer and splits share a reference when hiding the ghost, selecting gold or flying Roundup', () => {
  const best = { model: modelFor(false), time: 48, splits: Array(missions[0].goal).fill(6) }
  const roundup = { model: modelFor(false), time: 55, splits: Array(missions[1].goal).fill(7) }
  const save = { records: { 0: best, 1: roundup }, pace: 'best' }
  assert.equal(timingRecord(0, save, true), best)
  assert.equal(timingRecord(0, save, false), undefined)
  save.pace = 'off'
  assert.equal(timingRecord(0, save, false), best)
  save.pace = 'gold'
  assert.equal(timingRecord(0, save, true), undefined)
  assert.equal(timingRecord(1, save, false), roundup)
  assert.equal(timingRecord(-1, save, false), undefined)
})

test('ghost interpolates through a heading wrap and hides the teleport during a penalty', () => {
  const s = { ...launch(0), heading: Math.PI - 0.1 }
  recordPose(s)
  Object.assign(s, { time: 0.2, x: 10, heading: -Math.PI + 0.1 })
  recordPose(s)
  const pose = replayPose(s.trace.frames, 0.1)
  assert.ok(Math.abs(turn(pose.heading - Math.PI)) < 0.001)
  assert.equal(pose.x, 5)
  resetLeg(s)
  recordPose(s)
  s.time += 0.2
  recordPose(s)
  assert.equal(replayPose(s.trace.frames, 2), undefined)
  assert.equal(replayPose(s.trace.frames, 4.3).x, s.x)
  assert.equal(replayPose(s.trace.frames, 5), undefined)
})

test('ghost survives a saved race, follows the recorded flight and only replays the matching record', () => {
  const data = new Map()
  const storage = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) }
  let s = launch(0)
  recordPose(s)
  let midway
  for (let i = 0; i < 4800 && !s.done; i++) {
    advance(s, control(s), 1 / 60)
    recordPose(s)
    if (!midway && s.time >= 15) {
      s = JSON.parse(JSON.stringify(s))
      midway = { ...s }
    }
  }
  assert.ok(s.done)
  saveGhost(s, storage)
  const frames = loadGhost(0, score(s), storage)
  const pose = replayPose(frames, midway.time)
  assert.ok(Math.hypot(pose.x - midway.x, pose.y - midway.y, pose.z - midway.z) < 1)
  assert.equal(loadGhost(0, { time: 40 }, storage), undefined)
  assert.equal(loadGhost(2, score(s), storage), undefined)
  for (const id of [-1, 1, 3]) {
    const other = launch(id)
    recordPose(other)
    assert.equal(other.trace, undefined)
  }
})

test('unusually long flights have bounded recordings', () => {
  const s = launch(0)
  for (let i = 0; i < 15000; i++) {
    s.time = i / 5
    recordPose(s)
  }
  assert.ok(s.trace.frames.length <= 1600)
  assert.equal(s.trace.frames[0][0], 0)
  assert.ok(replayPose(s.trace.frames, 2800))
})

test('a legacy airdrop only advances through a green gate with the wings level', () => {
  const s = launch(30, 0, 2)
  const drop = courseFor(s).route.findIndex(p => p.action === 'parcel')
  s.progress = drop
  s.bank = 1
  assert.equal(cross(s), undefined)
  assert.equal(s.miss, 'Level your wings')
  assert.equal(s.progress, drop)
  assert.equal(s.splits, undefined)
  s.bank = 0
  assert.equal(cross(s, 0, { roll: 1 }), undefined)
  resetLeg(s)
  assert.equal(cross(s), 'pass')
  assert.equal(s.progress, drop + 1)
  assert.equal(s.miss, '')
  assert.equal(s.splits[drop], s.time + s.penalty)
})

test('old times cannot pace a new course even when the number of gates matches', () => {
  const s = launch(6, 0, 2)
  const records = { 6: { time: 50, model: s.model, stars: 3, longest: 21, splits: Array(21).fill(2) } }
  const save = { pace: 'off', records }
  assert.equal(timingRecord(6, save, null, courseFor(s)), undefined)
  Object.assign(s, { time: 200, longest: 2, splits: Array(21).fill(9) })
  assert.ok(finishRace(s, records, score(s)))
  assert.equal(timingRecord(6, save, null, courseFor(s)).time, 200)
  assert.equal(records[6].stars, 3)
  assert.equal(records[6].longest, 2)
  assert.equal(s.improvement, undefined)
})
