import assert from 'node:assert/strict'
import test from 'node:test'
import { missions, courseFor, dist, fields, height, waterLevel } from '../src/world.js'
import { advance, freeFlight, launch, resetLeg, target, score } from '../src/flight.js'
import { createTraffic } from '../src/traffic.js'
import { ringCourse, finishMission } from '../src/racing.js'
import { parseChallenge, shareButton } from '../src/challenge.js'
import { explore, landmarks } from '../src/explore.js'
import { plumeStrength } from '../src/eruption.js'
import { lessonKey } from '../src/schoolUI.js'
import { lowPassGate } from '../src/contracts.js'
import { ashBanks, guidePose, lineCeiling, revealDuration, beginPhase, linePoint, phaseCall, radioTarget, signal, skim } from '../src/objectives.js'
import { missionWeather, pinnedSky, tickWeather, weatherStart } from '../src/weather.js'
import { chapters, closings } from '../src/tour.js'
import { fr } from '../src/fr.js'
import { es } from '../src/es.js'
import { control } from './pilot.js'

const changed = [6, 9, 10, 11, 12, 13, 15, 17, 18, 20, 21, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 50, 51, 52, 53]
const dt = 1 / 60
test('only the revised story flights change edition, including in manual and assisted links', () => {
  assert.deepEqual(missions.filter(m => m.courseVersion >= 3).map(m => m.id), changed)
  assert.deepEqual(missions.filter(m => m.courseVersion === 4).map(m => m.id), [12])
  for (const m of missions) {
    if (!changed.includes(m.id)) {
      assert.equal(m.courseVersion, m.id < 6 ? undefined : 2)
      assert.equal(parseChallenge('#challenge=flight-' + m.id + '-123-v3'), undefined)
      continue
    }
    assert.equal(ringCourse(m), m.id === 31 || m.id === 40 || m.id === 46)
    for (let version = 1; version <= m.courseVersion; version++) for (const manual of [true, false]) {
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
    const s = launch(id, 0, 3), m = courseFor(s)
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
  for (const p of courseFor({ id: 12, courseVersion: 3 }).route)
    assert.ok(Math.abs(p.y - waterLevel(p.x, p.z) - 21) < 0.1)
})

test('Canopy Run clears the falls, finds a moving contact and escorts Pip through the gap to the runway', () => {
  const m = missions[12], traffic = createTraffic(12)
  assert.ok(m.length > 8000)
  for (const manual of [false, true]) {
    const clock = { dayTime: 360, weatherTime: weatherStart('Showers') }, sky = {}
    let s = { ...launch(12), manual }
    const flyTo = progress => {
      while (s.progress < progress && s.time < 220)
        advance(s, control(s), dt, null, tickWeather(clock, dt, sky, pinnedSky(s, clock)))
      assert.equal(s.progress, progress)
      assert.equal(s.crashes, 0)
    }
    assert.ok(!radioTarget(s, m))
    flyTo(m.radioAt)
    assert.ok(s.z > 4848 && s.y > 239 && !s.done && radioTarget(s, m))
    assert.ok(dist(target(s), target({ ...s, time: s.time + 1 })) > 20)
    traffic.place(s)
    assert.ok(!traffic.leader.visible)
    while (dist(s, target(s)) > 220 && s.time < 65)
      advance(s, control(s), dt, null, tickWeather(clock, dt, sky, pinnedSky(s, clock)))
    traffic.place(s)
    assert.ok(traffic.leader.visible && traffic.leader.userData.ghost)
    assert.equal(traffic.leader.userData.livery, 'mango')
    assert.ok(dist(traffic.leader.position, target(s)) < .01)
    flyTo(m.radioAt + 1)
    assert.ok(!radioTarget(s, m) && s.formation)
    assert.ok(s.centers.includes(m.radioAt), 'an intercept preserves a perfect streak')
    const joined = { ...s, progress: m.radioAt }
    traffic.place(s)
    assert.ok(dist(traffic.leader.position, target(joined)) < .01)
    s = JSON.parse(JSON.stringify(s))
    flyTo(8)
    resetLeg(s)
    flyTo(9)
    assert.ok(s.x > 6200 && s.x < 6400 && s.y < 350)
    assert.ok(s.formation.held > 30 && s.formation.held < s.formation.elapsed)
    flyTo(m.goal - 1)
    const { elapsed, held } = s.formation
    assert.ok(Math.abs(s.penalty - 4 - .5 * (elapsed - held)) < .001)
    while (s.z < 6850 && s.time < 220)
      advance(s, control(s), dt, null, tickWeather(clock, dt, sky, pinnedSky(s, clock)))
    traffic.place(s)
    assert.ok(traffic.leader.position.z > s.z + 60, 'Pip breaks ahead once the runway is in sight')
    flyTo(m.goal)
    assert.equal(s.formation.elapsed, elapsed)
    assert.ok(s.done && s.time > 100 && Math.abs(s.x - fields[2].x) < 58 && s.y < 140)
  }
})

test('gentle turns let the starter plane earn gold without losing Pip in showers', () => {
  const s = launch(12), clock = { dayTime: 360, weatherTime: weatherStart('Showers') }, sky = {}
  while (!s.done && s.time < 150) {
    const controls = control(s)
    // Let Assisted handle the climb. Ease the stick back as Pip joins.
    if (s.formation && s.time - s.swapTime > 5)
      controls.steer = Math.max(-.35, Math.min(.35, controls.steer))
    advance(s, { steer: controls.steer, boost: s.charge > .64 }, dt, null, tickWeather(clock, dt, sky, pinnedSky(s, clock)))
  }
  assert.ok(s.done && s.formation.held === s.formation.elapsed)
  assert.equal(s.penalty, 0)
  assert.equal(s.longest, missions[12].goal)
  assert.equal(score(s).stars, 3)
})

test('Pip follows the turn, clears the airliner and waits until joined before scoring formation', () => {
  const s = launch(12, 7), traffic = createTraffic(12)
  while (!s.formation && s.time < 60) advance(s, control(s), dt)
  assert.ok(s.formation)
  for (let i = 0; i < 300; i++) advance(s, control(s), dt)
  assert.equal(s.formation.elapsed, 0)
  assert.equal(s.penalty, 0)
  for (let i = 0; i < 120; i++) advance(s, control(s), dt)
  s.bank = .4
  traffic.place(s)
  assert.ok(traffic.leader.rotation.z < 0)
  assert.ok(dist(s, traffic.leader.position) > 25)
})

test('Canopy Run has translated instructions for every leg and keeps short runs on the old course', () => {
  const m = missions[12]
  for (const lang of [fr, es]) {
    for (const key of ['Pip’s back! All four pilots are safe.', 'Turn gently to keep Pip close',
      ...m.route.flatMap(g => g.call ? [g.hint, g.call] : [g.hint])]) assert.ok(lang[key], key)
  }
  const old = launch(12, 0, 3)
  while (!old.done && old.time < 20) advance(old, control(old), dt)
  assert.ok(old.done && !old.formation)
  assert.ok(!parseChallenge('#challenge=flight-13-10000-v4'))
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
      'Below {height} m', 'Too fast! We lost them.', 'In ash', 'Figures matched', 'Matched!',
      'All aircraft, return to base!', missions[26].call, ...changed.flatMap(id => {
        const m = missions[id]
        return [m.type, m.description, m.unit]
      })]) assert.ok(lang[key], key)
  }
  assert.doesNotMatch(chapters[2].join(' '), /silver/i)
  assert.match(closings[2], /silver plane/i)
  assert.match(closings[3], /Caldera/)
  assert.match(closings[4], /airshow is called off/i)
  assert.doesNotMatch(chapters[5][1], /airshow/i)
})

test('the eastbound assignment opens chapter 2 and chapter 5 hints at smoke without giving away the eruption', () => {
  for (const [lang, east, smoke, spoilers] of [
    [null, /east.*dune pilots/i, /smoke.*horizon.*Caldera/i, /ash|eruption|airshow/i],
    [fr, /à l’est.*pilotes des dunes/i, /fumée.*horizon.*Caldeira/i, /cendres|éruption|spectacle aérien/i],
    [es, /al este.*pilotos de las dunas/i, /humo.*horizonte.*Caldera/i, /ceniza|erupción|espectáculo aéreo/i],
  ]) {
    const text = line => lang ? lang[line] : line
    assert.doesNotMatch(text(closings[0]), /dun[ea]/i)
    assert.match(text(chapters[1][1]), east)
    assert.match(text(chapters[4][1]), smoke)
    assert.doesNotMatch(text(chapters[4][1]), spoilers)
  }
})

test('the eruption holds the aircraft, survives a checkpoint and changes the world only on completion', () => {
  const m = missions[24], s = launch(24)
  const records = Object.fromEntries(missions.slice(0, 24).map(m => [m.id, { stars: 1 }]))
  while (!s.phase && s.time < 65) advance(s, control(s), dt)
  assert.equal(s.phase, 'eruption')
  assert.equal(s.progress, m.at)
  const { time, x, z } = s
  assert.ok(height(x, z) < 0)
  assert.equal(plumeStrength(records, s), 0)
  for (let i = 0; i < 90; i++) advance(s, { lift: -1 }, dt)
  assert.ok(plumeStrength(records, s) > 0 && plumeStrength(records, s) < 1)
  assert.equal(plumeStrength(records, s, true), 1)
  assert.deepEqual([s.time, s.x, s.z], [time, x, z])
  const restored = JSON.parse(JSON.stringify(s))
  while (restored.reveal < revealDuration) advance(restored, {}, dt)
  assert.equal(plumeStrength(records, restored), 1)
  assert.equal(plumeStrength(records, freeFlight(restored)), 0)
  resetLeg(restored)
  while (!restored.done && restored.time < 300) assert.notEqual(advance(restored, control(restored), dt), 'phase')
  assert.ok(restored.done)
  finishMission(restored, { records }, score(restored))
  assert.equal(plumeStrength(records, freeFlight(restored)), 1)
})

test('Turtle Lagoon stamps once, including on a last-second recovery', () => {
  const save = { cards: [] }, s = launch(18)
  const end = missions[18].route.at(-1)
  assert.ok(dist(end, landmarks[3]) < 30)
  Object.assign(s, end, { time: 70, shield: 1, charge: .2 })
  const sky = { night: 0, rain: 0 }
  assert.equal(explore(s, save, sky).card.id, 'turtle')
  assert.equal(explore(s, save, sky), undefined)
  assert.deepEqual(save.cards, ['turtle'])
  assert.equal(s.charge, .2)
})

test('mirror flight scores completed figures, including mistakes, late starts and saved loops', () => {
  const m = missions[20]
  let s = launch(20)
  for (const mode of ['keyboard', 'mouse', 'gamepad', 'touch'])
    for (const action of ['roll', 'loop']) assert.ok(lessonKey(action, mode))
  const pose = guidePose({ ...s, time: 2.5 }, m)
  assert.ok(Math.abs(pose.bank) > 3)
  while (s.progress < 1 && s.time < 6) advance(s, control(s), dt)
  const top = guidePose({ ...s, time: s.cueStart + 3.7 }, m)
  assert.ok(top.y > s.y + 60 && Math.cos(top.pitch) < 0)
  while (!s.arc && s.time < 15) advance(s, control(s), dt)
  assert.equal(s.copy, 'loop')
  s = JSON.parse(JSON.stringify(s))
  while (s.progress < 2 && s.time < 25) advance(s, {}, dt)
  while (s.progress < 3 && s.time < 50) advance(s, {}, dt)
  while (!s.done && s.time < 75) advance(s, { roll: +(s.time - s.cueStart > 7 && !s.copy) }, dt)
  assert.deepEqual(s.matches, [true, true, false, false])
  const save = { records: {} }
  finishMission(s, save, score(s))
  const perfect = { ...s, matches: Array(4).fill(true), time: 120 }
  assert.equal(score(perfect).stars, 3)
  assert.ok(finishMission(perfect, save, score(perfect)))
  assert.equal(finishMission(s, save, score(s)), false)
  assert.equal(save.records[20].matched, 4)
})

test('the concealed pilot leaves a recoverable route and the duet meets over the centre each lap', () => {
  const s = launch(21), m = missions[21]
  assert.ok(guidePose(s, m))
  s.progress = 35
  assert.equal(guidePose(s, m), undefined)
  s.x += 4000
  resetLeg(s)
  assert.ok(dist(s, linePoint(m, .35 * m.length)) < .01)
  assert.equal(missionWeather[21], 'Squall')
  const duet = launch(23), eight = missions[23]
  for (const progress of [25, 50, 75, 100]) {
    duet.progress = progress
    const other = guidePose(duet, eight)
    const player = linePoint(eight, eight.length * progress / 100)
    assert.ok(dist(other, eight.start) < 19)
    assert.ok(Math.cos(player.heading - other.heading) < -.99)
  }
  assert.equal(beginPhase(duet, eight), 'phase')
  duet.time += .3
  assert.ok(guidePose(duet, eight).bank > .4)
  duet.time += 3
  assert.ok(guidePose(duet, eight).x > 100 && guidePose(duet, eight).z < eight.start.z)
})

test('a descending ceiling and drifting banks penalize exposure and leave room on the line', () => {
  const river = missions[25]
  let previous = Infinity
  for (const p of river.route) {
    const ceiling = lineCeiling(river, p.along)
    assert.ok(ceiling > p.y && ceiling < previous)
    previous = ceiling
  }
  const s = launch(29), m = missions[29]
  const cloud = ashBanks(m, 0)[0]
  assert.ok(dist(cloud, ashBanks(m, 7)[0]) > 40)
  Object.assign(s, cloud, { progress: 18 })
  advance(s, {}, dt)
  assert.equal(s.miss, 'In ash')
  assert.ok(!s.done && s.penalty >= dt * 2)
  const still = { ...s, time: 7, penalty: 0 }
  advance(still, { reducedMotion: true }, dt)
  assert.equal(still.miss, 'In ash')
  resetLeg(s)
  assert.equal(s.miss, '')
  assert.ok(dist(s, cloud) > cloud.radius)
})

test('diversion retires nine remaining gates and both canyon approaches lead to the runway', () => {
  for (const id of [26, 29]) {
    const m = missions[id], s = launch(id)
    if (m.diversion) assert.equal(m.at * 2, m.route.length)
    s.progress = m.at
    assert.equal(beginPhase(s, m), 'phase')
    resetLeg(s)
    assert.equal(target(s).field, 4)
    for (let j = 0; j < 2100 && !s.done; j++) advance(s, {}, dt)
    assert.ok(s.parked && s.done && !s.speed)
  }
})

test('each radio contact joins and the third stays on the wing through the home call', () => {
  const s = launch(27), traffic = createTraffic(23)
  const m = missions[27]
  assert.equal(m.route.length, 3)
  for (let i = 0; i < 3; i++) {
    Object.assign(s, target(s))
    advance(s, {}, dt)
    traffic.place(s)
    assert.equal(traffic.roundup.filter(p => p.visible).length, i + 1)
  }
  assert.equal(s.phase, 'regroup')
  assert.equal(s.done, false)
})

test('the warning requires a complete low pass across the pad, with a second chance above the ceiling', () => {
  const s = launch(28), m = missions[28], leg = m.lowPass
  const [a, b] = leg.markers
  assert.ok(a.x < landmarks[4].x && b.x > landmarks[4].x)
  s.progress = m.route.length
  beginPhase(s, m)
  Object.assign(s, a)
  advance(s, {}, dt)
  assert.equal(target(s), b)
  s.y = leg.ceiling + 1
  advance(s, {}, dt)
  assert.equal(s.miss, 'Too high')
  assert.equal(target(s), a)
  assert.equal(lowPassGate(s, leg, 1), 0)
  resetLeg(s)
  while (!s.done && s.time < 20) advance(s, control(s), dt)
  assert.ok(s.done && !s.crashes)
})
