import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { navigationLights } from '../src/navigationLights.js'
import { parseChallengeLink, shareButton } from '../src/challenge.js'
import { eruption, plumeStrength } from '../src/eruption.js'
import { airplane } from '../src/planes.js'
import { launch, score, target } from '../src/flight.js'
import { createTraffic } from '../src/traffic.js'
import { vapor } from '../src/vapor.js'
import { conditions, courseSky } from '../src/weather.js'
import { chapters, chapterState, closings, ending, nextFlight, openFlight, starCount, tourPosition } from '../src/tour.js'
import { chapterOpening, openingHold, openingShot, openings, shotPose } from '../src/openings.js'
import { flyover } from '../src/formation.js'
import { tourPanel, tourResult } from '../src/tourUI.js'
import { courseFor, missions, regions } from '../src/world.js'
import { fr } from '../src/fr.js'
import { es } from '../src/es.js'

test('each Tour prefix opens exactly one new flight, through the final chapter', () => {
  const records = {}
  for (let n = 0; n <= missions.length; n++) {
    assert.equal(nextFlight(records), missions[n])
    assert.equal(tourPosition(records), Math.min(8, Math.floor(n / 6)))
    for (const { id } of missions) assert.equal(openFlight(records, id), id <= n)
    for (const { id } of regions) {
      const state = chapterState(records, id)
      assert.equal(state.reached, id * 6 <= n)
      const panel = tourPanel(launch(0), { records }, { region: id, mode: 'tour', plane: 0, dayTime: 0, weatherTime: 0 })
      assert.equal(panel.includes('data-watch'), state.reached)
      assert.equal(state.complete, (id + 1) * 6 <= n)
      assert.equal(state.finished, Math.max(0, Math.min(6, n - id * 6)))
    }
    if (missions[n]) records[n] = { stars: 1 }
  }
  assert.equal(openFlight(records, 54), false)
})

test('out-of-order records remain open, without skipping a gap or opening adjacent flights', () => {
  const records = Object.freeze({ 0: { stars: 2 }, 2: { stars: 3 }, 6: {}, 53: { stars: 1 } })
  assert.equal(nextFlight(records).id, 1)
  assert.deepEqual(missions.filter(m => openFlight(records, m.id)).map(m => m.id), [0, 1, 2, 6, 53])
  assert.equal(chapterState(records, 1).reached, false)
  assert.equal(chapterState(records, 8).reached, false)
  assert.equal(starCount(records), 6)
  assert.equal(nextFlight({ ...records, 1: {} }).id, 3)
})

test('a replayable flight does not reveal a chapter until every earlier flight is done', () => {
  const records = { 30: { stars: 2 } }
  assert.equal(openFlight(records, 30), true)
  assert.equal(chapterState(records, 5).finished, 1)
  assert.equal(chapterState(records, 5).reached, false)
  for (let id = 0; id < 29; id++) records[id] = { stars: 1 }
  assert.equal(chapterState(records, 5).reached, false)
  records[29] = { stars: 3 }
  assert.equal(chapterState(records, 5).reached, true)
  assert.equal(nextFlight(records).id, 31)
})

test('every chapter has a translated title, opening, closing and six calls, with the runway ending last', () => {
  assert.equal(chapters.length, regions.length)
  assert.equal(closings.length, chapters.length)
  assert.equal(closings.at(-1), ending)
  for (const key of [...chapters.flat(), ...closings]) assert.ok(fr[key] && es[key], key)
  for (const lang of [null, fr, es]) {
    const story = [...chapters.map(c => c[1]), ...closings]
    assert.equal(new Set(story.map(line => lang ? lang[line] : line)).size, story.length)
  }
})

test('only a first unseen Tour launch gets a scene', () => {
  for (const { id } of regions) {
    const first = chapterState({}, id).flights[0].id
    const save = { records: {} }
    assert.equal(chapterOpening(launch(first), save), true)
    assert.equal(chapterOpening(launch(first), { ...save, tourIntros: [id] }), undefined)
    assert.equal(chapterOpening(launch(first + 1), save), undefined)
    assert.ok(openings[id]?.length)
  }
})

test('checkpoints, completed courses, challenges and other modes never offer an opening', () => {
  const save = { records: {} }
  for (const state of [
    { time: 0.01 }, { progress: 1 }, { done: true }, { penalty: 4 }, { crashes: 1 },
    { trace: { frames: [[0]] } }, { parkedTime: 1 }, { takeoff: true },
    { attack: true }, { targetTime: 1234 }, { lesson: { drill: 'turn' } },
  ]) assert.equal(chapterOpening({ ...launch(0), ...state }, save), undefined)
  assert.equal(chapterOpening(launch(0), { records: { 0: { stars: 2 } } }), undefined)
  for (const state of [{}, { delivery: {} }, { thermal: {} }, { run: true }])
    assert.equal(chapterOpening({ ...launch(-1), ...state }, save), undefined)
})

test('Tour scenes have translated captions and one fixed pose per reduced-motion shot', () => {
  for (const [chapter, shots] of Object.entries(openings)) {
    assert.ok([2, 3].includes(shots.length))
    assert.ok(Number.isFinite(shots.at(-1).orbit))
    const pose = launch(chapterState({}, Number(chapter)).flights[0].id)
    let start = 0
    for (const shot of shots) {
      assert.ok(fr[shot.caption] && es[shot.caption])
      const early = openingShot(shots, start + .1, true, pose)
      assert.equal(early.shot, shot)
      assert.equal(early.progress, ['3', '5', '6', '7', '8'].includes(chapter) && shot === shots.at(-1) ? 1 : .5)
      start += shot.seconds
      assert.deepEqual(openingShot(shots, start - .1, true, pose), early)
      assert.ok(openingShot(shots, start - .1, false, pose).progress > .9)
    }
    assert.ok(start >= 10 && start <= 15)
    assert.equal(openingShot(shots, start, false, pose), undefined)
  }
})

test('captions follow the two-sentence openings in shot order across all three languages', () => {
  for (const lang of [null, fr, es]) {
    const text = key => lang ? lang[key] : key
    for (const chapter of [1, 2, 5, 6, 7]) {
      const captions = openings[chapter].map(shot => text(shot.caption)).join(' ')
      const paragraph = text(chapters[chapter][1])
      assert.equal(paragraph.split('. ').length, 2)
      assert.ok([' ', ', '].some(join => captions.replace('… …', join) === paragraph), paragraph)
    }
    assert.match(text(openings[1][1].caption), /champion|campeón/i)
    assert.match(text(openings[7][0].caption), /invit/i)
  }
})

test('the Emerald Reach scene stays locked until the last Sunset Keys flight', () => {
  const records = Object.fromEntries(missions.slice(0, 11).map(m => [m.id, { stars: 1 }]))
  const panel = () => tourPanel(launch(11), { records }, { region: 2, mode: 'tour', plane: 0, dayTime: 360, weatherTime: 0 })
  assert.doesNotMatch(panel(), /data-watch|Under the canopy|squadron/)
  records[11] = { stars: 1 }
  assert.match(panel(), /data-watch/)
  assert.ok(!panel().includes(closings[2]))
})

test('Pip trails the squadron into the rain and is missing on the return, even after the finale', () => {
  const traffic = createTraffic(12)
  traffic.place(launch(53))
  assert.equal(traffic.roundup[0].userData.livery, 'silver')
  const pose = launch(12)
  for (const [i, shot] of openings[2].entries()) {
    const still = openingShot([shot], 0, true, pose)
    traffic.place(pose)
    shot.follow?.place(traffic, still.time, still.focus)
    assert.equal(traffic.roundup.filter(p => p.visible).length, [4, 3, 0][i])
    assert.equal(traffic.roundup.some(p => p.visible && p.userData.livery === 'mango'), i === 0)
    assert.ok(!traffic.all.some(p => p.visible && p.userData.livery === 'silver'))
    assert.equal(still.pulse != null, i > 0)
  }
})

test('Palm Atoll keeps the stranger and the replay out of the locked chapter', () => {
  const records = Object.fromEntries(missions.slice(0, 17).map(m => [m.id, { stars: 1 }]))
  const panel = () => tourPanel(launch(17), { records }, { region: 3, mode: 'tour', plane: 0, dayTime: 520, weatherTime: 0 })
  assert.doesNotMatch(panel(), /data-watch|stranger|silver plane|Coral Circuit/i)
  records[17] = { stars: 1 }
  assert.match(panel(), /data-watch/)
  assert.ok(!panel().includes(closings[3]))
  for (const lang of [null, fr, es]) {
    const text = key => lang ? lang[key] : key
    const paragraph = text(chapters[3][1]).toLowerCase()
    for (const shot of openings[3]) assert.ok(paragraph.includes(text(shot.caption).slice(0, -1).toLowerCase()))
  }
})

test('the club falls behind and the silver guide hands over at the actual pursuit start', () => {
  const traffic = createTraffic(12)
  const [solo, pair, player] = openings[3]
  const pose = launch(18)
  const guide = traffic.leader
  function draw(frame) {
    traffic.place(pose)
    frame.shot.follow.place(traffic, frame.time, frame.focus)
    assert.ok(guide.visible && guide.userData.livery === 'silver')
    return traffic.roundup.filter(p => p.visible)
  }
  assert.deepEqual(draw(shotPose(solo, .5, pose)), [])
  function gap(progress) {
    const club = draw(shotPose(pair, progress, pose))
    assert.equal(club.length, 1)
    assert.notEqual(club[0].userData.livery, 'silver')
    return guide.position.distanceTo(club[0].position)
  }
  assert.ok(gap(0) < gap(1))
  assert.deepEqual(draw(shotPose(player, 0, pose)), [])
  const initialGap = guide.position.distanceTo(pose)
  // Skip during either flyby or the run-in, or finish at a low frame rate.
  for (const still of [false, true]) for (const time of [1, 6, 10, 11.9]) {
    const frame = openingShot(openings[3], time, still, pose)
    draw(frame)
    draw(openingHold({ shots: openings[3], frame, pose }, still))
    assert.ok(guide.position.distanceTo(pose) > initialGap)
    const held = guide.position.clone()
    const flight = launch(18)
    traffic.place(flight)
    assert.deepEqual(guide.position, held)
    assert.deepEqual([pose.x, pose.y, pose.z, pose.time], [flight.x, flight.y, flight.z, 0])
  }
})

test('Copper Canyon keeps the scene locked and cuts its captions from the opening alone', () => {
  const records = Object.fromEntries(missions.slice(0, 23).map(m => [m.id, { stars: 1 }]))
  const panel = () => tourPanel(launch(23), { records }, { region: 4, mode: 'tour', plane: 0, dayTime: 680, weatherTime: 0 })
  assert.doesNotMatch(panel(), /data-watch|Smoke on the horizon|Caldera|Canyon Carve/i)
  records[23] = { stars: 1 }
  assert.match(panel(), /data-watch/)
  assert.ok(!panel().includes(closings[4]))
  for (const lang of [null, fr, es]) {
    const text = key => lang ? lang[key] : key
    const captions = openings[4].map(shot => text(shot.caption)).join(' ')
    assert.equal(captions.replace('… …', ' '), text(chapters[4][1]))
  }
})

test('only the distant sunset shot places smoke, even when replayed after the finale', () => {
  const pose = launch(24)
  const records = Object.fromEntries(missions.map(m => [m.id, { stars: 1 }]))
  const traffic = createTraffic(12)
  traffic.place(launch(53))
  const smoke = vapor(26)
  for (const [i, shot] of openings[4].entries()) {
    const frame = openingShot([shot], 0, true, pose)
    traffic.place(pose)
    smoke.visible = false
    shot.follow?.place({ ...traffic, smoke }, frame.time, frame.focus)
    assert.equal(smoke.visible, i === 0)
    assert.equal(!!shot.routeSky, i < 2)
    assert.equal(plumeStrength(records, pose, false), 0)
    assert.ok(!traffic.all.some(p => p.visible && p.userData.livery === 'silver'))
  }
})

test('Mist Isles keeps the replay locked until the final Copper Canyon flight', () => {
  const records = Object.fromEntries(missions.slice(0, 29).map(m => [m.id, { stars: 1 }]))
  const panel = () => tourPanel(launch(29), { records }, { region: 5, mode: 'tour', plane: 0, dayTime: 400, weatherTime: 0 })
  assert.doesNotMatch(panel(), /data-watch|Relief flights|supplies|Fog Cutter/i)
  records[29] = { stars: 1 }
  assert.match(panel(), /data-watch/)
  assert.ok(!panel().includes(closings[5]))
})

test('Fog Cutter finishes the orbit at the parked start even on skips and stills', () => {
  const shots = openings[5]
  assert.ok(shots[0].fog && shots[1].fog && !shots[2].fog)
  assert.ok(shots.every(shot => !shot.follow))
  const start = launch(30)
  assert.ok(start.parked)
  assert.equal(chapterOpening({ ...start, parkedTime: .1 }, { records: {} }), undefined)
  for (const reduced of [false, true]) for (const time of [1, 6, 9, 11.9]) {
    const pose = launch(30)
    const frame = openingShot(shots, time, reduced, pose)
    const hold = openingHold({ shots, frame, pose }, reduced)
    assert.equal(hold.shot, shots.at(-1))
    assert.equal(hold.progress, 1)
    assert.deepEqual(pose, start)
  }
})

test('Polar Sound only reveals its opening after Mist Isles', () => {
  const records = Object.fromEntries(missions.slice(0, 35).map(m => [m.id, { stars: 1 }]))
  const panel = () => tourPanel(launch(35), { records }, { region: 6, mode: 'tour', plane: 0 })
  assert.doesNotMatch(panel(), /data-watch|Night shift|Ice Floes|flares|longest crossings/i)
  records[35] = { stars: 1 }
  assert.match(panel(), /data-watch/)
  assert.ok(!panel().includes(closings[6]))
})

test('Polar Sound separates the supply request from the navigation cues', () => {
  for (const lang of [null, fr, es]) {
    const text = key => lang ? lang[key] : key
    const [crew, signals, crossing] = openings[6].map(shot => text(shot.caption))
    assert.match(crew, /(?:supplies too|vivres|suministros)\.$/)
    assert.match(signals, /^(?:Watch|Guettez|Busca).*?(?:flares|fusées|bengalas).*…$/)
    assert.match(crossing, /^…(?:where|où|donde) /)
    assert.equal(text(chapters[6][1]), crew + ' ' + signals.slice(0, -1) + ', ' + crossing.slice(1))
  }
})

test('village searchlights sweep in the opening and point up the incoming leg in flight', () => {
  const camera = new PerspectiveCamera()
  const draw = navigationLights(new Scene(), { matches: false })
  const signals = (s, m) => draw(s, m, camera)
  const mission = missions[36]
  const pose = launch(36)
  function aim(time, still) {
    const frame = openingShot(openings[6], time, still, pose)
    const lamp = frame.shot.follow.place({ signals }, frame.time, frame.focus)
    assert.ok(lamp.searchlight && lamp.direction.y > 0)
    return lamp.direction.clone()
  }
  assert.ok(aim(0, false).angleTo(aim(3, false)) > .3)
  assert.deepEqual(aim(0, true), aim(3, true))
  for (const [progress] of mission.route.entries()) {
    const lamp = signals({ progress }, mission)
    const village = progress > 0 && progress < mission.route.length - 1
    assert.equal(!!lamp.searchlight, village)
    const from = new Vector3().copy(mission.route[progress - 1] ?? mission.start)
    assert.ok(lamp.direction.angleTo(from.sub(lamp.origin)) < .001)
  }
})

test('Ice Floes borrows only the village light and flare, then holds the airborne launch pose', () => {
  const shots = openings[6]
  const start = launch(36)
  assert.ok(!start.parked)
  assert.ok(shots.every(shot => !shot.routeSky))
  const signals = []
  for (const shot of shots.slice(0, 2)) {
    const frame = shotPose(shot, .5, start)
    shot.follow.place({ signals: (pose, m) => signals.push([m.id, pose.progress]) }, frame.time, frame.focus)
  }
  assert.deepEqual(signals, [[36, 2], [37, undefined]])
  for (const reduced of [false, true]) for (const time of [0, 5, 9, 11.99]) {
    const pose = launch(36)
    const frame = openingShot(shots, time, reduced, pose)
    assert.equal(openingHold({ shots, frame, pose }, reduced).progress, 1)
    assert.deepEqual(pose, start)
  }
})

test('Alpine Peaks shows only its opening, after the last Polar Sound flight', () => {
  const records = Object.fromEntries(missions.slice(0, 41).map(m => [m.id, { stars: 1 }]))
  const panel = () => tourPanel(launch(41), { records }, { region: 7, mode: 'tour', plane: 0 })
  assert.doesNotMatch(panel(), /data-watch|Rebuilding the show|Summit Run|airshow is back|rehearsal/i)
  records[41] = { stars: 1 }
  assert.match(panel(), /data-watch/)
  assert.ok(!panel().includes(closings[7]))
  for (const m of missions.slice(43)) assert.ok(!panel().includes(m.name))
})

test('the Alpine arrivals fly alone in their team colours and leave the launch clear', () => {
  const traffic = createTraffic(23)
  const shots = openings[7]
  const start = launch(42)
  assert.ok(shots.every(shot => !shot.routeSky))
  traffic.place(launch(43))
  const cast = () => traffic.roundup.filter(p => p.visible).map(p => [p.userData.id, p.userData.livery])
  const team = cast()
  for (const [i, slot] of [0, 5].entries()) {
    const shot = shots[i]
    const pose = launch(42)
    traffic.place(pose)
    const frame = shotPose(shot, .5, pose)
    shot.follow.place(traffic, frame.time, frame.focus)
    assert.deepEqual(cast(), [team[slot]])
    assert.equal(traffic.leader.visible, false)
    assert.notEqual(team[slot][1], 'silver')
  }
  traffic.place(launch(42))
  assert.deepEqual(cast(), [])
  for (const reduced of [false, true]) for (const time of [0, 5, 9, 12.49]) {
    const pose = launch(42)
    const frame = openingShot(shots, time, reduced, pose)
    assert.equal(openingHold({ shots, frame, pose }, reduced).progress, 1)
    assert.deepEqual(pose, start)
  }
})

test('Lavender Cape cuts the opening paragraph without showing later flights', () => {
  const records = Object.fromEntries(missions.slice(0, 48).map(m => [m.id, { stars: 1 }]))
  const panel = tourPanel(launch(48), { records }, { region: 8, mode: 'tour', plane: 0 })
  assert.match(panel, /data-watch/)
  assert.ok(!panel.includes(ending))
  for (const m of missions.slice(49)) assert.ok(!panel.includes('>' + m.name + '</strong>'))
  for (const lang of [null, fr, es]) {
    const text = key => lang ? lang[key] : key
    const captions = openings[8].map(shot => text(shot.caption)).join(' ')
    assert.equal(captions.replaceAll('…', ''), text(chapters[8][1]))
  }
})

test('Lilac Laps holds the actual runway pair and flypast at flight time zero', () => {
  const shots = openings[8]
  const start = launch(48)
  const sky = courseSky(missions[48], start)
  assert.equal(sky.hour, 15)
  assert.equal(sky.condition, 'Clear')
  assert.ok(shots.every(shot => !shot.routeSky))
  const scene = new Scene()
  const formation = flyover(scene)
  const traffic = createTraffic(23)
  function draw(pose, reduced, frame) {
    traffic.place(pose)
    formation(pose, { rain: 0 }, false, true, reduced, frame)
    frame?.shot.follow?.place({ formation }, frame.time, frame.focus)
    assert.equal(traffic.leader.visible, false)
    const pair = traffic.roundup.filter(p => p.visible)
    assert.deepEqual(pair.map(p => p.userData.livery), ['crown', 'lagoon'])
    const jets = scene.children[0]
    const planes = jets.visible ? [...pair, ...jets.children.filter(p => p.isGroup)] : pair
    return planes.map(p => [p.position.toArray(), p.rotation.toArray()])
  }
  for (const reduced of [false, true]) {
    const direct = draw(start, reduced)
    assert.equal(direct.length, reduced ? 2 : 5)
    for (const time of [0, 6, 10, 13.49]) {
      const pose = launch(48)
      const frame = openingShot(shots, time, reduced, pose)
      draw(pose, reduced, frame)
      const hold = openingHold({ shots, frame, pose }, reduced)
      assert.deepEqual(draw(pose, reduced, hold), direct)
      for (const key of ['x', 'y', 'z', 'heading', 'speed', 'time']) assert.equal(pose[key], start[key])
    }
  }
})

test('a fully recorded final chapter stays hidden behind an earlier gap', () => {
  const records = Object.fromEntries(missions.slice(48).map(m => [m.id, { stars: 1 }]))
  const locked = tourPanel(launch(0), { records }, { region: 8, mode: 'tour' })
  assert.match(locked, /Finish chapter 8/)
  assert.ok(!locked.includes(chapters[8][1]) && !locked.includes(ending))
})

test('even the first flight can close a chapter without previewing the next flight', () => {
  const records = {}
  for (const { id } of regions) {
    const [first, ...rest] = chapterState(records, id).flights
    for (const m of rest) records[m.id] = { stars: 1 }
    const s = launch(first.id)
    records[first.id] = score(s)
    const html = tourResult(s, { records }, records[first.id])
    assert.ok(html.includes(closings[id]))
    assert.match(html, /Chapter complete[\s\S]*Continue/)
    assert.doesNotMatch(html, /Next flight/)
    const next = nextFlight(records)
    if (next) assert.ok(!html.includes(next.name))
  }
})

test('pasted links use the same validated course, target and flight mode as direct links', () => {
  const hash = '#challenge=flight-53-19224-manual'
  const expected = { type: 'flight', id: 53, target: 19224, manual: true }
  assert.deepEqual(parseChallengeLink(hash), expected)
  assert.deepEqual(parseChallengeLink('https://azureair.club/' + hash), expected)
  for (const invalid of ['test', 'invalid' + hash, '#challenge=flight-54-1000', '#challenge=flight-2-0'])
    assert.equal(parseChallengeLink(invalid), undefined)
})

test('the Pursuit leader changes finish with the chapter, including on a return to Azure Bay', () => {
  const traffic = createTraffic(12)
  const sky = conditions({ dayTime: 100, weatherTime: 0 })
  const silver = airplane(3, true, 'silver').getObjectByName('skin').geometry
  for (const id of [9, 15, 51, 3]) {
    traffic.place(launch(id, 0, 2), sky)
    const painted = traffic.all.filter(p => p.visible && p.getObjectByName('skin')?.geometry === silver)
    assert.equal(painted.length, id === 9 || id === 3 ? 0 : 1)
  }
})

test('the saved Tour prefix controls the vent in every mode, even with pre-update records', () => {
  const scene = new Scene()
  eruption(scene)
  const [smoke, spray] = scene.children
  const records = { 24: { stars: 1 } }
  const free = launch(-1)
  for (let id = 0; id < 24; id++) {
    assert.equal(plumeStrength(records, free), 0, 'isolated challenge record')
    records[id] = { stars: 1, courseVersion: 2 }
  }
  for (const s of [free, { ...free, delivery: {} }, launch(48), launch(20), launch(24, 0, 2)]) {
    assert.equal(plumeStrength(records, s), 1)
    assert.equal(plumeStrength({}, s), 0)
  }
  scene.userData.volcano(0, false, 9, true)
  assert.equal(smoke.visible, false)
  assert.equal(spray.visible, false)
  scene.userData.volcano(0, false, 10)
  assert.equal(smoke.visible, true)
  assert.equal(smoke.material.uniforms.pressure.value, 0)
  assert.equal(spray.visible, false)
  scene.userData.volcano(1, false, 11)
  assert.equal(spray.visible, true)
  scene.userData.volcano(1, true, 12)
  assert.equal(smoke.material.uniforms.time.value, 0)
  assert.equal(smoke.material.uniforms.pressure.value, 1)
  assert.equal(spray.visible, false)
})

test('each chapter has its own event order, pace and six distinct tower calls', () => {
  const orders = new Set(), calls = new Set()
  for (const region of regions) {
    const flights = chapterState({}, region.id).flights
    orders.add(flights.map(m => m.type).join('/'))
    const messages = chapters[region.id].slice(2)
    assert.equal(messages.length, flights.length)
    messages.forEach(line => calls.add(line))
    const lengths = flights.filter(m => m.kind !== 3).map(m => m.length)
    assert.ok(Math.max(...lengths) > 1.5 * Math.min(...lengths), region.name)
  }
  assert.equal(orders.size, regions.length)
  assert.equal(calls.size, missions.length)
})

test('new courses follow island features and vary the work between gates', () => {
  const trades = courseFor({ id: 6, courseVersion: 2 }).route
  assert.ok(trades.some((p, j) => p.action === 'boost' && trades[j - 1].action === 'boost'))
  assert.ok(courseFor({ id: 12, courseVersion: 2 }).route.some(p => Math.hypot(p.x - 6300, p.z - 5290) < 225))
  assert.ok(missions[23].route.some(p => p.y < 100))
  assert.ok(missions[24].start.x > 2000 && missions[24].route.at(-1).x < -7000)
  for (const id of [30, 32, 35, 37]) {
    assert.ok(courseFor({ id, courseVersion: 2 }).route.filter(g => g.action === 'parcel').length >= 2)
    assert.ok(missions[id].drops && missions[id].route.length >= 2)
  }
  assert.ok(missions[42].route.at(-1).y > missions[42].start.y + 1000)
  assert.ok(missions[45].start.y > missions[45].route.at(-1).y + 1000)
})

test('the cape display grows in pairs, then releases its wingmen on a shorter Roundup', () => {
  const traffic = createTraffic(123)
  for (const [id, count] of [[48, 2], [50, 4], [52, 6], [53, 8]]) {
    traffic.place(launch(id))
    const escorts = traffic.roundup.filter(p => p.visible)
    assert.equal(escorts.length, count)
    assert.ok(escorts.every(p => p.userData.ghost && Number.isFinite(p.position.y)))
    assert.equal(escorts[0].userData.livery === 'silver', id === 53)
  }
  traffic.place(launch(7))
  assert.equal(traffic.roundup.filter(p => p.visible).length, missions[7].goal)
  assert.ok(traffic.roundup.every(p => !p.userData.ghost))
  assert.equal(traffic.roundup[0].userData.livery, 'factory')
})

test('old links and checkpoints keep their course when the flight changes event', () => {
  const old = parseChallengeLink('#challenge=flight-18-10000')
  const link = shareButton('flight', 18, 100, true).match(/data-share="([^"]+)"/)[1]
  const current = parseChallengeLink(link)
  assert.deepEqual(current, { ...old, manual: true, courseVersion: 3 })
  assert.equal(courseFor(old).type, 'Circuit')
  assert.equal(courseFor(current), missions[18])
  assert.equal(missions[18].type, 'Pursuit')
  assert.equal(parseChallengeLink('#challenge=daily-1-123-v2'), undefined)
  const checkpoint = JSON.parse(JSON.stringify(launch(18, 0, 1)))
  checkpoint.progress = 20
  assert.equal(target(checkpoint), courseFor(old).route.at(-1))
  assert.equal(score(checkpoint).courseVersion, undefined)
  assert.equal(score(launch(18)).courseVersion, 3)
})
