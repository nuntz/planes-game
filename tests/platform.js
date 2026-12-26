import test from 'node:test'
import assert from 'node:assert/strict'
import { adaptiveQuality } from '../src/quality.js'
import { exportBackup, parseBackup, restoreBackup, storageKey } from '../src/backup.js'
import { dayLength, forecast, weatherLength } from '../src/weather.js'
import { defaults } from '../src/controls.js'
import { advance, launch, target, flybyRun, freeFlight, startDelivery, thermalClimb, migrateGliders } from '../src/flight.js'
import { drillStep } from '../src/drills.js'
import { startLesson, lessonInput, lessonCue } from '../src/school.js'
import { contracts, dailyContract, applySmoke } from '../src/deliveries.js'
import { pilotLog } from '../src/logbook.js'
import { finishMission, thermalKey, timingRecord, modelFor, loadGhost, ghostKey, recordPose, replayRecord, saveGhost } from '../src/racing.js'
import { services } from '../src/traffic.js'
import { timetable } from '../src/itinerary.js'
import { missions } from '../src/world.js'
import { ringGlyph } from '../src/ringSymbols.js'

test('auto responds to sustained frame rate, backs off on retries and ignores interrupted windows', () => {
  const quality = adaptiveQuality(false)
  let t = 0
  const run = (duration, step) => {
    quality.sample(t)
    for (let i = 0; i < duration; i += step) quality.sample((t += step))
  }
  run(2000, 50)
  quality.reset()
  run(2000, 50)
  t += 10000
  run(2000, 50)
  run(6000, 20)
  assert.equal(quality.high, true)
  run(4000, 40)
  assert.equal(quality.high, false)
  run(12000, 20)
  assert.equal(quality.high, false)
  run(10000, 16)
  assert.equal(quality.high, true)
  run(4000, 40)
  run(10000, 16)
  assert.equal(quality.high, false)
  run(10000, 16)
  assert.equal(quality.high, true)
  const touch = adaptiveQuality(true)
  assert.equal(touch.high, false)
  for (let now = 0; now <= 10000; now += 16) touch.sample(now)
  assert.equal(touch.high, true)
})

function memory() {
  const map = new Map()
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  }
}

function pilot() {
  return {
    plane: 3,
    records: { 0: { model: modelFor(false), time: 60, stars: 2, longest: 3 } },
    visited: [0, 1],
    cards: ['pier', 'ship'],
    nearMisses: 5,
    audio: true,
    music: false,
    climbKey: 'W',
    pace: 'best',
    quality: 'auto',
    dayTime: 200,
    weatherTime: 0,
    language: 'fr',
    controls: { ...defaults },
    courier: { coins: 501, completed: 8, owned: ['factory', 'lagoon'], equipped: 'lagoon' },
    flight: launch(0, 3),
    lesson: startLesson(),
  }
}

test('backup round trips both checkpoints and best runs without copying unrelated storage', () => {
  const save = pilot()
  save.edgeBlur = false
  save.flightPath = false
  save.tourIntros = [0, 3, 8]
  const storage = memory()
  storage.setItem('unrelated', 'private')
  const best = launch(0)
  recordPose(best)
  best.time = 60
  recordPose(best)
  saveGhost(best, storage)
  save.flight.itineraries = timetable(services, 100)
  recordPose(save.flight)
  const text = exportBackup(save, storage)
  assert.ok(!text.includes('private'))
  const target = memory()
  target.setItem('other', 'leave alone')
  target.setItem(ghostKey(5), 'stale')
  restoreBackup(parseBackup(text), target)
  assert.deepEqual(JSON.parse(target.getItem(storageKey)), JSON.parse(JSON.stringify(save)))
  assert.deepEqual(loadGhost(0, save.records[0], target), best.trace.frames)
  assert.equal(target.getItem('other'), 'leave alone')
  assert.equal(target.getItem(ghostKey(5)), null)
})

test('backups accept the extended day and weather cycle only for the new sky clock', () => {
  const save = { ...pilot(), skyVersion: 3, dayTime: dayLength - 1, weatherTime: forecast.length * weatherLength - 1 }
  const read = () => parseBackup(exportBackup(save, memory())).save
  assert.equal(read().weatherTime, save.weatherTime)
  save.weatherTime = 30 * weatherLength - 1
  assert.throws(read, /Invalid Azure Air Club backup/)
  save.skyVersion = 2
  assert.equal(read().weatherTime, save.weatherTime)
  delete save.skyVersion
  assert.throws(read, /Invalid Azure Air Club backup/)
})

test('backup supports free flight, races, flybys and deliveries including scenic legs', () => {
  const save = pilot()
  delete save.lesson
  save.flybyBest = 3240
  const run = { ...flybyRun(save.flight), flybys: [null, { gap: 2.32, boost: true }] }
  const flights = [null, freeFlight(save.flight), run, ...missions.map((m) => launch(m.id))]
  for (const offer of contracts(0, save.courier))
    flights.push(startDelivery(save.flight, save.courier, 0, offer.to, offer))
  for (const flight of flights) {
    save.flight = flight
    assert.deepEqual(parseBackup(exportBackup(save, memory())).save, JSON.parse(JSON.stringify(save)))
  }
})

test('backups retain the logbook, daily challenge, Spanish and trail purchases', () => {
  const save = pilot()
  const job = dailyContract(20000)
  save.language = 'es'
  const log = pilotLog(save)
  Object.assign(log, { metres: 1234.5, seconds: 25, landings: 1, nights: [0], fragile: true })
  applySmoke(save.courier, 'lime')
  save.courier.daily = { day: job.day, stars: 2, time: 165 }
  save.flight = startDelivery(save.flight, save.courier, job.from, job.to, job)
  save.flight.delivery.targetTime = 16500
  const parse = () => parseBackup(exportBackup(save, memory())).save
  assert.deepEqual(parse(), JSON.parse(JSON.stringify(save)))
  for (const [obj, key, invalid] of [
    [log, 'nights', [0, 0]],
    [log, 'regions', [9]],
    [log, 'metres', -1],
    [log, 'seconds', 'NaN'],
    [save.courier, 'trail', 'rose'],
    [save.courier, 'smoke', ['lime', 'lime']],
    [save.courier.daily, 'day', 1.5],
    [save.flight.delivery, 'targetTime', -1],
    [save.flight.delivery, 'day', 'bad'],
  ]) {
    const value = obj[key]
    obj[key] = invalid
    assert.throws(parse, /Invalid Azure Air Club backup/)
    obj[key] = value
  }
})

test('broken files and unsafe nested fields are rejected before any storage changes', () => {
  for (const text of ['{', 'null', '{}', '{"__proto__":{}}']) assert.throws(() => parseBackup(text))
  for (const damage of [
    (b) => b.version++,
    (b) => (b.save.edgeBlur = 'yes'),
    (b) => (b.save.flightPath = 'yes'),
    (b) => (b.save.tourIntros = [0, 0]),
    (b) => (b.save.tourIntros = [9]),
    (b) => (b.save.flight.plane = 999),
    (b) => (b.save.flight.progress = 9),
    (b) => (b.save.flight.x = null),
    (b) => (b.save.flight.liftRatio = -1),
    (b) => (b.save.flight.buffet = 'high'),
    (b) => (b.save.flight.separation = 2),
    (b) => (b.save.flight.itineraries = []),
    (b) => (b.save.lesson.delivery.to = -1),
    (b) => (b.save.weatherTime = -1),
    (b) => (b.save.courier.owned = []),
    (b) => (b.save.cards = ['unknown']),
    (b) => (b.save.flybyBest = -20),
    (b) => (b.save.flight = { ...flybyRun(b.save.flight), flybys: [{ gap: 20, boost: true }] }),
    (b) => (b.save.flight.centers = [3]),
    (b) => (b.save.records[0].stars = 4),
    (b) => (b.save.flight.miss = '<b>invalid</b>'),
    (b) => (b.ghosts[0] = [[0], [1]]),
  ]) {
    const backup = JSON.parse(exportBackup(pilot(), memory()))
    damage(backup)
    assert.throws(() => parseBackup(JSON.stringify(backup)))
  }
})

test('storage quota failure preserves the old save and rolls back ghost changes', () => {
  const storage = memory()
  storage.setItem(storageKey, 'old progress')
  storage.setItem(ghostKey(5), 'old replay')
  const before = new Map(storage.map)
  const write = storage.setItem
  storage.setItem = (key, value) => {
    if (key === storageKey) throw new Error('quota')
    write(key, value)
  }
  const backup = parseBackup(exportBackup(pilot(), memory()))
  assert.throws(() => restoreBackup(backup, storage), /quota/)
  assert.deepEqual(storage.map, before)
})

test('ring symbols have distinct silhouettes independent of their colors', () => {
  const paths = ['ring', 'roll', 'boost'].map((action) => ringGlyph(action).match(/d="([^"]+)"/)[1])
  assert.equal(new Set(paths).size, 3)
})

test('manual settings and in-progress manoeuvres round trip, including legacy backup imports', () => {
  const save = pilot()
  save.manual = true
  const s = save.flight
  advance(s, { immelmann: true, manual: true }, 1 / 60)
  const backup = parseBackup(exportBackup(save, memory()))
  const restored = backup.save.flight
  for (const state of [s, restored]) advance(state, {}, 1 / 60)
  assert.deepEqual(restored.arc, s.arc)
  assert.equal(restored.pitch, s.pitch)
  restored.arc.radius = 0
  assert.throws(() => parseBackup(JSON.stringify(backup)))
  delete save.manual
  delete save.records[0].model
  const legacy = parseBackup(exportBackup(save, memory()))
  legacy.ghosts[0] = [[0, 0, 100, 0, 0, 0, 0, 0, 0], [100, 0, 100, 100, 0, 0, 0, 0, 0]]
  const storage = memory()
  restoreBackup(parseBackup(JSON.stringify(legacy)), storage)
  assert.equal(storage.getItem(ghostKey(0)), null)
  assert.deepEqual(JSON.parse(storage.getItem(storageKey)).records, save.records)
})

test('both modes keep their own times and ghosts through backup, with shared campaign stars', () => {
  const save = pilot()
  const storage = memory()
  for (const manual of [false, true]) {
    const s = launch(0, Number(manual))
    recordPose(s)
    advance(s, { manual }, 1 / 60)
    s.time = manual ? 72 : 55
    recordPose(s)
    const splits = Array(missions[0].goal).fill(s.time)
    assert.ok(finishMission(s, save, { model: s.model, time: s.time, stars: manual ? 3 : 2, splits }))
    saveGhost(s, storage)
  }
  const mixed = launch(1)
  for (const manual of [true, false, true]) advance(mixed, { manual }, 1 / 60)
  assert.ok(mixed.unranked)
  assert.equal(finishMission(mixed, save, { model: mixed.model, time: 5, stars: 2 }), false)
  assert.deepEqual(save.records[1], { stars: 2 })
  assert.equal(save.manualRecords[1], undefined)
  assert.equal(save.records[0].stars, 3)
  const target = memory()
  const backup = parseBackup(exportBackup(save, storage))
  restoreBackup(backup, target)
  assert.ok(target.getItem('planes.ghost.v7.0'))
  for (const manual of [false, true]) {
    const record = timingRecord(0, { ...backup.save, manual }, true)
    assert.equal(record.time, manual ? 72 : 55)
    assert.equal(loadGhost(0, record, target)[0][7], Number(manual))
  }
})

test('previous weather models import with their stars but cannot set the pace', () => {
  const save = pilot()
  save.records[0].model = 5
  save.manualRecords = { 0: { ...save.records[0], model: 6 } }
  const restored = parseBackup(exportBackup(save, memory())).save
  for (const manual of [false, true]) {
    const records = manual ? restored.manualRecords : restored.records
    assert.equal(loadGhost(0, records[0], { getItem: () => assert.fail() }), undefined)
    assert.equal(records[0].stars, 2)
  }
})

test('Thermal climb checkpoints and separate bests survive backup, restore and reload', () => {
  const save = pilot()
  save.flight = thermalClimb(save.flight, save)
  save.flight.y += 42
  advance(save.flight, {}, 1 / 60)
  save[thermalKey({ manual: true })] = 155
  save[thermalKey({ manual: false })] = 245
  const storage = memory()
  const read = () => parseBackup(exportBackup(save, storage))
  restoreBackup(read(), storage)
  const restored = JSON.parse(storage.getItem(storageKey))
  migrateGliders(restored)
  assert.equal(restored.manualThermalBest, 155)
  assert.equal(restored.thermalBest, 245)
  assert.deepEqual(restored.flight, JSON.parse(JSON.stringify(save.flight)))
  assert.equal(restored.flight.thermal.gain, 42)
  for (const key of ['manualThermalBest', 'thermalBest']) {
    save[key] = -1
    assert.throws(read)
    delete save[key]
  }
  save.flight.thermal.gain = 0.5
  assert.throws(read)
  save.flight.thermal.gain = 1
  save.flight.plane = 0
  assert.throws(read)
})

test('old glider checkpoints become free flights without losing records, ghosts or the lesson', () => {
  const save = pilot(), storage = memory()
  const race = { ...launch(0), plane: 4, boost: true }
  recordPose(race)
  race.time = 60
  recordPose(race)
  saveGhost(race, storage)
  save.records[1] = { stars: 2 }
  const job = dailyContract(20000)
  const delivery = startDelivery(launch(0), save.courier, job.from, job.to, job)
  for (const flight of [race, { ...race, attack: true, targetTime: 6000 }, flybyRun(race), delivery]) {
    save.flight = { ...flight, plane: 4 }
    const data = parseBackup(exportBackup(save, storage))
    const target = memory()
    restoreBackup(data, target)
    const restored = JSON.parse(target.getItem(storageKey))
    migrateGliders(restored)
    assert.equal(restored.flight.id, -1)
    assert.equal(restored.flight.plane, 4)
    assert.ok(!restored.flight.run && !restored.flight.delivery && !restored.flight.boost)
    assert.deepEqual(restored.records, save.records)
    assert.deepEqual(restored.lesson, JSON.parse(JSON.stringify(save.lesson)))
    assert.deepEqual(loadGhost(0, restored.records[0], target), race.trace.frames)
  }
})

test('backups keep an original ring replay when the new course is a Pursuit', () => {
  const save = pilot()
  const old = launch(18, 0, 1)
  const storage = memory()
  recordPose(old)
  old.time = 160
  recordPose(old)
  saveGhost(old, storage)
  save.records[18] = { model: old.model, time: old.time, stars: 2, splits: Array(21).fill(7) }
  save.flight = { ...old, progress: 20, centers: [4] }
  const backup = parseBackup(exportBackup(save, storage))
  const target = memory()
  restoreBackup(backup, target)
  assert.equal(backup.save.flight.progress, 20)
  assert.deepEqual(loadGhost(18, backup.save.records[18], target), old.trace.frames)
  assert.equal(timingRecord(18, backup.save, true), undefined)
  save.flight = { ...launch(18, 0, 2), progress: 25.5 }
  assert.equal(parseBackup(exportBackup(save, storage)).save.flight.courseVersion, 2)
  save.flight.courseVersion = 3
  assert.equal(parseBackup(exportBackup(save, storage)).save.flight.progress, 25.5)
  save.flight.courseVersion = 4
  assert.throws(() => parseBackup(exportBackup(save, storage)), /Invalid Azure Air Club backup/)
})

test('training checkpoints and best precision survive backup without replacing the solo flight', () => {
  const save = pilot()
  const storage = memory()
  save.school = { delivery: 0, turns: 3, solo: 4 }
  const original = JSON.stringify(save.flight)
  for (const id of ['turns', 'pitch', 'timing', 'show', 'stall', 'final', 'solo']) {
    save.lesson = startLesson(id)
    if (id === 'turns') {
      const s = save.lesson
      for (let i = 0; i < 600 && !s.progress; i++) {
        const command = lessonInput(s, { steer: +(lessonCue(s) === 'right') })
        if (command) drillStep(s, advance(s, command, 1 / 60))
      }
      assert.equal(s.progress, 1)
    }
    const restored = parseBackup(exportBackup(save, storage)).save
    assert.deepEqual(restored.lesson, JSON.parse(JSON.stringify(save.lesson)))
    assert.deepEqual(restored.school, save.school)
    assert.equal(JSON.stringify(restored.flight), original)
  }
  for (const corrupt of [
    b => b.lesson.lesson.drill = 'invalid',
    b => b.lesson.lesson.leg = 4,
    b => b.lesson.lesson.hits.push({ dx: 0, dy: 0 }),
    b => b.school.turns = 5,
  ]) {
    const copy = structuredClone(save)
    corrupt(copy)
    assert.throws(() => parseBackup(exportBackup(copy, storage)))
  }
})

test('v2 records, checkpoints and ghosts survive a v3 finish and backup restore', () => {
  const save = pilot(), storage = memory()
  const s = launch(6, 0, 2)
  recordPose(s)
  s.time = 150
  recordPose(s)
  saveGhost(s, storage)
  save.records[6] = { model: s.model, courseVersion: 2, time: s.time, stars: 3, splits: Array(21).fill(5) }
  save.flight = { ...s, progress: 20, centers: [2] }
  const old = parseBackup(exportBackup(save, storage))
  assert.equal(old.save.flight.courseVersion, 2)
  assert.equal(old.save.flight.progress, 20)
  assert.deepEqual(old.ghosts[6], s.trace.frames)
  save.flight = { ...launch(6), progress: 15.7 }
  const result = { model: s.model, courseVersion: 3, time: 105, stars: 1 }
  finishMission(save.flight, save, result)
  finishMission(save.flight, save, { ...result, time: 104 })
  assert.equal(finishMission(s, save, old.save.records[6]), false)
  const backup = parseBackup(exportBackup(save, storage))
  const restored = memory()
  restoreBackup(backup, restored)
  const record = backup.save.records[6]
  assert.equal(record.time, 104)
  assert.equal(record.stars, 3)
  assert.deepEqual(record.previous, old.save.records[6])
  assert.deepEqual(loadGhost(6, record.previous, restored), s.trace.frames)
  assert.equal(backup.save.flight.progress, 15.7)
  save.flight.phase = 'chase'
  assert.throws(() => parseBackup(exportBackup(save, storage)))
})

test('Canopy Run keeps the old ghost and short river time separate from the rescue after a restore', () => {
  const save = pilot(), storage = memory()
  const finish = (s, time, stars) => finishMission(s, save, { time, stars, model: s.model, courseVersion: s.courseVersion })
  const circuit = launch(12, 0, 2), river = launch(12, 0, 3), rescue = launch(12)
  recordPose(circuit)
  circuit.time = 145
  recordPose(circuit)
  saveGhost(circuit, storage)
  finish(circuit, circuit.time, 3)
  finish(river, 11, 2)
  assert.ok(finish(rescue, 165, 1))
  assert.ok(finish(rescue, 160, 2))
  assert.ok(!finish(river, 9, 3))
  save.flight = launch(12)
  save.flight.progress = missions[12].radioAt
  Object.assign(save.flight, target(save.flight))
  advance(save.flight, {}, 1 / 60)
  const backup = parseBackup(exportBackup(save, storage))
  const restored = memory()
  restoreBackup(backup, restored)
  const record = backup.save.records[12]
  assert.equal(record.time, 160)
  assert.equal(record.stars, 3)
  assert.equal(record.previous.time, 11)
  assert.deepEqual(loadGhost(12, replayRecord(record), restored), circuit.trace.frames)
  assert.ok(backup.save.flight.formation)
  assert.deepEqual(backup.save.flight.swap, save.flight.swap)
  delete save.flight.formation
  assert.throws(() => parseBackup(exportBackup(save, storage)))
})

test('a mirror score preserves the old Palm Twist ghost, even after another improvement', () => {
  const save = pilot(), storage = memory()
  const old = launch(20, 0, 2)
  recordPose(old)
  old.time = 150
  recordPose(old)
  saveGhost(old, storage)
  save.records[20] = { model: old.model, courseVersion: 2, time: old.time, stars: 3 }
  const current = launch(20)
  save.flight = { ...current, progress: 1, matches: [true], cueStart: 5, time: 9 }
  for (const matched of [2, 4]) finishMission(current, save, {
    courseVersion: 3, model: old.model, time: 40 + matched, matched, stars: 2,
  })
  const backup = parseBackup(exportBackup(save, storage))
  const restored = memory()
  restoreBackup(backup, restored)
  const best = backup.save.records[20]
  assert.equal(best.matched, 4)
  assert.equal(best.stars, 3)
  assert.deepEqual(loadGhost(20, best.previous, restored), old.trace.frames)
  assert.deepEqual(backup.save.flight.matches, [true])
  save.flight.matches = []
  assert.throws(() => parseBackup(exportBackup(save, storage)))
})

test('legacy night checkpoints and both Sprint editions survive a backup round trip', () => {
  const save = pilot(), storage = memory()
  for (let id = 30; id <= 41; id++) {
    save.flight = launch(id, 3, 2)
    save.flight.progress = 1
    const old = parseBackup(exportBackup(save, storage))
    assert.deepEqual(old.save.flight, save.flight)
    assert.equal(old.save.supplyPath, undefined)
  }
  for (const id of [31, 40]) for (const courseVersion of [2,3]) {
    const s = launch(id, 0, courseVersion)
    recordPose(s)
    s.time = courseVersion * 60
    recordPose(s)
    finishMission(s, save, {time:s.time,model:s.model,courseVersion,stars:2})
    saveGhost(s, storage)
  }
  save.flight = launch(34)
  const path = save.flight.path
  path.push(...missions[34].route)
  save.supplyPath = path
  const backup = parseBackup(exportBackup(save,storage))
  const restored = memory()
  restoreBackup(backup,restored)
  assert.deepEqual(backup.save.supplyPath,path)
  for (const id of [31,40]) {
    const best = backup.save.records[id]
    assert.equal(loadGhost(id,best,restored).at(-1)[0],18000)
    assert.equal(loadGhost(id,best.previous,restored).at(-1)[0],12000)
  }
  for (const bad of [[], [{}], [{x:0,y:0,z:99000}], Array(513).fill(path[0])])
    assert.throws(() => parseBackup(exportBackup({...save,supplyPath:bad},storage)))
})

test('a legacy final checkpoint, three stars and ghost survive the first new style result', () => {
  const save = pilot(), storage = memory()
  const old = save.flight = launch(53, 0, 2)
  recordPose(old)
  old.time = 225
  recordPose(old)
  saveGhost(old, storage)
  const best = save.records[53] = { model: old.model, courseVersion: 2, time: 225, stars: 3 }
  const backup = () => parseBackup(exportBackup(save, storage))
  assert.equal(backup().save.flight.courseVersion, 2)
  const s = save.flight = launch(53)
  const result = { model: s.model, courseVersion: 3, grade: 64, stars: 2, time: 90 }
  assert.ok(finishMission(s, save, result))
  assert.ok(!finishMission(s, save, { ...result, grade: 60, time: 80 }))
  assert.equal(save.records[53].stars, 3)
  assert.equal(save.records[53].grade, 64)
  const target = memory()
  restoreBackup(backup(), target)
  assert.deepEqual(save.records[53].previous, best)
  assert.deepEqual(loadGhost(53, best, target), old.trace.frames)
  s.formation.held = 1
  assert.throws(backup)
  s.formation.held = 0
  s.ending = true
  assert.throws(backup)
})
