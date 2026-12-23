import test from 'node:test'
import assert from 'node:assert/strict'
import { fields, missions } from '../src/world.js'
import { postcards } from '../src/explore.js'
import { advance, launch, freeFlight, startDelivery } from '../src/flight.js'
import { migrateCourier, dailyContract, dateLabel, applySmoke, deliver, dispatch, today } from '../src/deliveries.js'
import { pilotLog, logStep, achievements, collected, logDelivery } from '../src/logbook.js'
import { parseChallenge, shareButton, verdict } from '../src/challenge.js'
import { es } from '../src/es.js'
import { fr } from '../src/fr.js'
import { coins, setLanguage, tr } from '../src/i18n.js'
import { raceTime } from '../src/racing.js'

const pilot = () => ({ records: {}, visited: [2], cards: [], nearMisses: 0 })

test('logbook migrates runway visits and counts flight without resets, taxi or instruction', () => {
  const save = pilot()
  const log = pilotLog(save)
  assert.deepEqual(log.regions, [2])
  const courier = { bests: { '1/8/direct/Fragile/Squall': { stars: 2 } } }
  assert.equal(pilotLog({ ...pilot(), courier }).fragile, true)
  const s = launch(0)
  const tick = (event) => logStep(log, s, event, {}, 0.1, s.x - 3, s.z + 4)
  tick()
  assert.deepEqual(log.regions, [2, 0])
  assert.deepEqual(save.visited, [2])
  tick('collision')
  tick('crash')
  s.lesson = {}
  tick()
  delete s.lesson
  s.takeoff = true
  tick()
  s.takeoff = false
  s.parked = true
  tick()
  assert.equal(log.seconds, 0.1)
  assert.equal(log.metres, 5)
  assert.deepEqual(pilotLog(JSON.parse(JSON.stringify(save))), log)
})

test('a saved flare counts once at contact, with a separate stamp per night runway', () => {
  const save = pilot()
  const log = pilotLog(save)
  for (const id of [0, 0, ...fields.keys()]) {
    let s = { ...freeFlight(launch(0)), ...fields[id], y: 30, speed: 38, heading: 0, pitch: -0.05 }
    const before = log.landings
    for (let i = 0; i < 200; i++) {
      const { x, z } = s
      const event = advance(s, { brake: 1 }, 1 / 60)
      logStep(log, s, event, { phase: before ? 'Night' : 'Day' }, 1 / 60, x, z)
      if (event === 'landed' || event === 'touchdown') s = JSON.parse(JSON.stringify(s))
      if (event === 'landed') assert.equal(log.landings, before)
    }
    assert.equal(log.landings, before + 1)
    if (!before) assert.deepEqual(log.nights, [])
  }
  assert.deepEqual(log.nights, [...fields.keys()])
  assert.ok(achievements(save).find((a) => a.name === 'Night shift').earned)
})

test('full collection requires the complete fleet including Sundog and all postcards', () => {
  const save = pilot()
  save.records = Object.fromEntries(missions.map((m) => [m.id, {}]))
  save.visited = [...fields.keys()]
  save.cards = postcards.map((p) => p.id)
  assert.ok(!collected(save))
  save.nearMisses = 5
  assert.ok(collected(save))
  assert.ok(achievements(save).at(-1).earned)
  save.cards.pop()
  assert.ok(!collected(save))
})

test('daily seed reproduces routes, cargo and weather across ranks and refreshes', () => {
  assert.equal(dateLabel(20000), '2024-10-04')
  const combinations = new Set()
  for (let day = 20000; day < 20365; day++) {
    const offer = dailyContract(day)
    combinations.add(offer.cargo + offer.condition)
    const start = (account) => dispatch(account, offer.from, offer.to, offer)
    const job = start({ completed: 0 })
    assert.equal(job.day, day)
    assert.deepEqual(job, start({ completed: 37, refreshes: 15 }))
    assert.notEqual(job.from, dailyContract(day + 1).from)
    assert.equal(dispatch({ completed: 5 }, offer.from, offer.to, { ...offer, day: day + 1 }), undefined)
  }
  assert.equal(combinations.size, 16)
})

test('daily best survives repeat flights, reload and older links, fragile achievement needs a clean squall', () => {
  const save = pilot()
  const log = pilotLog(save)
  const account = migrateCourier(save)
  let day = 20000
  while (day < 20365 && !dailyContract(day).id.endsWith('/Fragile/Squall')) day++
  function finish(date, elapsed, flags) {
    const offer = dailyContract(date)
    const s = startDelivery(launch(0), account, offer.from, offer.to, offer)
    Object.assign(s.delivery, { departed: true, gate: 2, elapsed, ...flags })
    s.landing = { ...fields[offer.to], pitch: 0, heading: 0, speed: 35, bank: 0 }
    if (flags?.manual) s.manual = true
    if (flags?.unranked) s.unranked = true
    const resumed = JSON.parse(JSON.stringify(s))
    const bill = deliver(resumed, account)
    logDelivery(log, bill)
    assert.equal(deliver(resumed, account), undefined)
  }
  finish(day, 99, { damaged: true })
  finish(day, 98, { crashed: true })
  assert.equal(log.fragile, false)
  finish(day, 95)
  finish(day, 100)
  finish(day - 1, 84)
  finish(day, 82, { manual: true })
  finish(day, 60, { unranked: true })
  assert.equal(account.manualBests.daily.time, 82)
  assert.ok(log.fragile)
  assert.deepEqual(account.daily, { day, time: 95, stars: 3 })
})

test('wing trails are permanent, independent purchases with a free reset', () => {
  const account = migrateCourier({})
  account.coins = 100
  assert.ok(!applySmoke(account, 'lime'))
  assert.ok(!applySmoke(account, 'unknown'))
  assert.ok(applySmoke(account, 'rose'))
  assert.ok(applySmoke(account, 'standard'))
  assert.ok(applySmoke(account, 'rose'))
  assert.deepEqual(account.smoke, ['rose'])
  assert.equal(account.coins, 0)
  assert.equal(account.equipped, 'factory')
})

test('challenge links use the displayed centiseconds and reject invalid route or time data', () => {
  assert.match(shareButton('flight', 0, 61.239), /#challenge=flight-0-6124/)
  assert.deepEqual(parseChallenge('#challenge=flight-0-6124'), { type: 'flight', id: 0, target: 6124 })
  assert.match(shareButton('flight', 0, 61.239, true), /#challenge=flight-0-6124-manual/)
  assert.equal(parseChallenge('#challenge=flight-0-6124-manual').manual, true)
  assert.match(verdict(6124, 61.239), /Tie/)
  assert.match(verdict(6124, 61.23), /Challenge won/)
  assert.match(verdict(6124, 61.25), /Try again/)
  for (const bad of ['flight-54-10', 'flight-0-0', 'flight-2-3.4', 'flight-0-200<script>', 'daily-' + (today() + 1) + '-45'])
    assert.equal(parseChallenge('#challenge=' + bad), undefined)
})

test('Spanish locales have the complete catalog with matching placeholders and clock precision', () => {
  assert.deepEqual(Object.keys(es).sort(), Object.keys(fr).sort())
  const slots = (text) => (text.match(/\{\w+\}/g) || []).sort()
  for (const key of Object.keys(es)) {
    assert.ok(es[key].trim())
    assert.deepEqual(slots(es[key]), slots(key), key)
  }
  try {
    assert.equal(setLanguage('es-MX'), 'es')
    assert.equal(coins(1), '1 moneda')
    assert.equal(raceTime(63.5), '1:03,50')
    assert.equal(tr('First Flight'), 'Primer vuelo')
  } finally {
    setLanguage('en')
  }
})
