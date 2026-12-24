import assert from 'node:assert/strict'
import test from 'node:test'
import { advance, launch, resetLeg, score, target } from '../src/flight.js'
import { courseFor, dist, missions } from '../src/world.js'
import { linePoint } from '../src/objectives.js'
import { finishMission, hasRings } from '../src/racing.js'
import { conditions, pinnedSky, tickWeather } from '../src/weather.js'
import { destinationStep, dropSite, fogBanks, markRoute, release, supplyLine, validPath,
  wingSpeed, wingStation } from '../src/navigation.js'
import { createTraffic } from '../src/traffic.js'
import { fr } from '../src/fr.js'
import { es } from '../src/es.js'
import { chapters } from '../src/tour.js'

test('story skies override the picker and hold through a full day without advancing free flight', () => {
  for (const m of missions.slice(30, 42)) {
    const save = { weatherTime: 0, dayTime: 400 }
    const s = launch(m.id)
    assert.equal(pinnedSky(launch(m.id, 0, 2), save), undefined)
    const sky = tickWeather(save, 1100, {}, pinnedSky(s, save))
    assert.equal(sky.name, m.id < 36 ? 'Mist' : 'Clear')
    assert.equal(sky.hour, m.hour)
    if (m.id === 35) assert.equal(sky.phase, 'Sunset')
    if (m.id >= 36) assert.equal(sky.phase, 'Night')
    const restored = JSON.parse(JSON.stringify(s))
    assert.deepEqual(conditions(save, {}, pinnedSky(restored, save)).driftX, sky.driftX)
    assert.deepEqual(save, { weatherTime: 0, dayTime: 400 })
    assert.equal(hasRings(m), [31, 40].includes(m.id))
  }
})

test('the survey records turns and wind-blown fog costs time without blocking progress', () => {
  const s = launch(34), m = courseFor(s)
  const bank = fogBanks(s, m)[0]
  s.courseWind = { driftX: 40, driftZ: -17 }
  assert.notDeepEqual(fogBanks(s,m)[0], bank)
  Object.assign(s, bank)
  destinationStep(s, m, .5)
  assert.equal(s.penalty, 1)
  s.z += 400
  destinationStep(s, m, .5)
  assert.equal(s.penalty, 1)
  const progress = s.progress
  resetLeg(s)
  assert.equal(s.progress, progress)
  assert.equal(s.z, bank.z + 400)
  Object.assign(s, m.route[0])
  destinationStep(s, m, .5)
  assert.equal(s.progress, 100)
  const save = {records:{}}
  finishMission(s, save, score(s))
  const line = supplyLine(m, save.supplyPath)
  assert.equal(linePoint(line, line.route[1].along).z, bank.z + 400)
  const fallback = supplyLine(m)
  assert.deepEqual(supplyLine(m, []), fallback)
  assert.deepEqual(supplyLine(m, [m.start, m.start]), fallback)
  assert.notDeepEqual(line, fallback)
  assert.equal(dist(linePoint(fallback, fallback.length), m.route[0]), 0)
  const challenge = { ...s, attack:true, path:[m.start] }
  finishMission(challenge, save, score(challenge))
  assert.equal(save.supplyPath, s.path)
  for (let i=0; i<5000; i++) {
    s.z = 100 * (i % 20)
    markRoute(s)
  }
  assert.ok(validPath(s.path))
  assert.deepEqual(s.path.at(0), m.start)
  assert.equal(s.path.at(-1).z, s.z)
})

test('parcel release rejects altitude and bank, measures drift and tracks the boat until impact', () => {
  const s = launch(32), m = courseFor(s)
  const p = dropSite(m, 0, 0)
  Object.assign(s, { x:p.x, z:p.z + 30, heading:0, y:130 })
  assert.equal(release(s, m, true), undefined)
  assert.equal(s.miss, 'Too high')
  s.y = 80
  s.bank = 1
  advance(s, {}, 1/60)
  assert.equal(s.miss, 'Level your wings')
  assert.equal(s.progress, 0)
  s.heading = s.bank = 0
  const wind = { windX: 1.2 }
  assert.equal(release(s, m, true, wind), 'drop')
  const [drop] = s.drops
  const boat = dropSite(m, 0, drop.time + drop.duration)
  assert.notEqual(boat.x, p.x)
  assert.equal(drop.end.x, s.x + wind.windX * drop.duration)
  assert.equal(drop.error, Math.hypot(boat.x - drop.end.x, boat.z - drop.end.z))
  assert.ok(s.penalty > 0)
  assert.equal(release(s, m, true), undefined)
})

test('all six drop orders work and a saved supply route cannot affect the result', () => {
  for (const order of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]) {
    const fly = (path, offset) => {
      const s = launch(35)
      if (path) s.supplyPath = path
      for (const i of order) {
        const p = missions[35].route[i]
        Object.assign(s, { x:p.x + offset, y:76, z:p.z + 30, heading:0 })
        advance(s, {}, 1/60)
      }
      assert.deepEqual(s.drops.map(p => p.i), order)
      assert.equal(s.phase, 'final')
      assert.equal(s.done, false)
      resetLeg(s)
      assert.equal(s.drops.length, 3)
      return score(s)
    }
    const route = [missions[34].start, ...missions[34].route]
    assert.deepEqual(fly(route,0), fly(undefined,0))
    assert.ok(fly(route,50).time > fly(route,0).time)
  }
})

test('the lights advance singly and passing above the arch does not finish', () => {
  const s = launch(36), m = courseFor(s)
  Object.assign(s, m.route[1])
  destinationStep(s,m,1)
  assert.equal(s.progress,0)
  Object.assign(s, m.route[0])
  destinationStep(s,m,1)
  assert.equal(s.progress,1)
  const ice = launch(38), arch = courseFor(ice).route[0]
  Object.assign(ice, arch, {y:220, z:arch.z+.3, heading:0})
  advance(ice,{},1/60)
  assert.ok(!ice.done)
  resetLeg(ice)
  assert.equal(ice.x, arch.x)
  Object.assign(ice, arch, {z:arch.z+.3})
  assert.equal(advance(ice,{},1/60),'complete')
})

test('silver waits for a straggler, matches cruise and awards only the right wing', () => {
  const s = launch(39), leader = target(s)
  assert.ok(wingSpeed(s, leader) < 51)
  const {x,y,z} = wingStation(s, leader)
  Object.assign(s, {x,y,z,heading:leader.heading,speed:51})
  assert.ok(Math.abs(wingSpeed(s, leader) - 51) < .01)
  advance(s, {}, 1/60)
  assert.equal(s.held, 1/60)
  Object.assign(s, {x:leader.x, z:leader.z})
  advance(s, {}, 1/60)
  assert.equal(s.held, 1/60)
  resetLeg(s)
  assert.equal(s.held, s.progress)
  const traffic = createTraffic(139)
  for (const id of [39,40,41]) {
    const state = launch(id)
    traffic.place(state)
    const silver = traffic.all.find(p => p.visible && p.userData.livery === 'silver')
    assert.ok(silver?.userData.ghost)
    if (id === 41) {
      Object.assign(state, {phase:'final',phaseStart:0,time:11,progress:missions[id].route.length})
      traffic.place(state)
      assert.ok(!silver.visible)
    }
  }
})

test('both locales cover all new flight directions, feedback and objectives', () => {
  for (const lang of [fr, es]) for (const key of [
    ...chapters[5], ...chapters[6], 'In fog', 'Line up with the arch', 'Landing error', 'In formation',
    'Climb over the ridge', 'Auto-drop · Level below 125 m', 'Turn over the approach light',
    'Tower · Heading {course}° · You {heading}°', 'Ease back · Let the leader catch up', 'Pacer', 'Parcel away',
    ...missions.slice(30,42).flatMap(m => [m.description,m.type,m.unit]),
  ]) assert.ok(lang[key],key)
})
