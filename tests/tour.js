import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { parseChallengeLink } from '../src/challenge.js'
import { eruption } from '../src/eruption.js'
import { airplane } from '../src/planes.js'
import { launch } from '../src/flight.js'
import { createTraffic } from '../src/traffic.js'
import { conditions } from '../src/weather.js'
import { chapters, chapterState, ending, nextFlight, openFlight, starCount, tourPosition } from '../src/tour.js'
import { missions, regions } from '../src/world.js'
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

test('each chapter has a translated title, story and radio message', () => {
  assert.equal(chapters.length, regions.length)
  for (const key of [...chapters.flat(), ending]) assert.ok(fr[key] && es[key], key)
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
    traffic.place(launch(id), sky)
    const painted = traffic.all.filter(p => p.visible && p.getObjectByName('skin')?.geometry === silver)
    assert.equal(painted.length, id === 9 || id === 3 ? 0 : 1)
  }
})

test('Caldera vents in chapter five, smokes in six and seven and clears for the finale', () => {
  const scene = new Scene()
  eruption(scene)
  for (const [chapter, smoke, spray] of [[4,false,false], [5,true,true], [6,true,false], [7,true,false], [8,false,false]]) {
    scene.userData.volcano(chapter - 1)
    assert.deepEqual(scene.children.map(p => p.visible), [smoke, spray])
  }
  scene.userData.volcano()
  assert.ok(scene.children.every(p => p.visible))
})
