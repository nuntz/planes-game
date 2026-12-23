import { logDelivery } from '../src/logbook.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { fields, flightSurface, bearing, clamp } from '../src/world.js'
import { conditions, tickWeather } from '../src/weather.js'
import { advance, launch, runway, startDelivery, resetLeg } from '../src/flight.js'
import { cargoRules, premiums, routeBest, updateCargo } from '../src/contracts.js'
import { contracts, dispatch, deliver, migrateCourier, payout, buyLivery, rank } from '../src/deliveries.js'

const reload = (value) => JSON.parse(JSON.stringify(value))
function start(slot, from = 1) {
  const wallet = migrateCourier({})
  const offer = contracts(from, wallet)[slot]
  return startDelivery(launch(0), wallet, from, offer.to, offer)
}
const touchdown = (job) => ({ ...fields[job.to], heading: 0, speed: 35, pitch: 0, bank: 0 })

test('four repeatable offers rotate through every unlocked route without bypassing progression', () => {
  for (const from of fields.keys()) {
    for (const completed of [0, 2, 5]) {
      const wallet = { completed }
      const seen = new Set()
      for (let refreshes = 0; refreshes < 8; refreshes++) {
        wallet.refreshes = refreshes
        const offers = contracts(from, wallet)
        assert.deepEqual(offers, contracts(from, reload(wallet)))
        assert.equal(new Set(offers.map((j) => j.id)).size, 4)
        assert.deepEqual(new Set(offers.map((j) => j.cargo)), new Set(Object.keys(cargoRules)))
        assert.deepEqual(new Set(offers.map((j) => j.condition)), new Set(Object.keys(premiums)))
        for (const job of offers) {
          assert.ok(job.tier.required <= completed)
          assert.ok(dispatch(wallet, from, job.to, job))
          assert.ok(job.par > job.distance / 62)
          seen.add(job.to)
        }
        assert.equal(
          dispatch({ ...wallet, refreshes: refreshes + 1 }, from, offers[0].to, offers[0]),
          undefined,
        )
      }
      assert.deepEqual(seen, new Set([...fields.keys()].filter((to) => dispatch(wallet, from, to))))
    }
  }
})

test('low passes clear terrain, point down the flight path and include the caldera and river valleys', () => {
  const sites = new Set()
  for (const from of fields.keys())
    for (let refreshes = 0; refreshes < 8; refreshes++) {
      for (const job of contracts(from, { completed: 5, refreshes })) {
        if (!job.leg) continue
        const {
          name,
          markers: [a, b],
        } = job.leg
        sites.add(name)
        assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 220)
        for (let i = 0; i <= 50; i++) {
          const terrain = flightSurface(a.x + ((b.x - a.x) * i) / 50, a.z + ((b.z - a.z) * i) / 50)
          assert.ok(a.y - terrain > 40, name)
        }
      }
    }
  for (const name of ['Caldera', 'Copper Narrows', 'Bridal Veil', 'Kingfisher River'])
    assert.ok(sites.has(name))
})

test('the flight model can cross both markers at each site without a terrain strike', () => {
  const flown = new Set()
  for (const from of fields.keys()) {
    for (let refreshes = 0; refreshes < 8; refreshes++) {
      const account = { completed: 5, refreshes }
      for (const offer of contracts(from, account)) {
        if (!offer.leg || flown.has(offer.leg.name)) continue
        const s = startDelivery(launch(0), account, from, offer.to, offer)
        const [a, b] = offer.leg.markers
        Object.assign(s, a, { parked: false, speed: 62, heading: bearing(a, b) })
        s.delivery.departed = true
        for (let frame = 0; frame < 1200 && s.delivery.gate < 2; frame++) {
          assert.equal(advance(s, {}, 1 / 60), undefined, offer.leg.name)
        }
        assert.equal(s.delivery.gate, 2, offer.leg.name)
        assert.equal(runway(s).field, offer.to)
        flown.add(offer.leg.name)
      }
    }
  }
  assert.ok(flown.size >= 5)
})

test('low passes must be flown in order under the ceiling before the destination pays', () => {
  const s = start(3)
  const job = s.delivery
  job.departed = true
  const [a, b] = job.leg.markers
  const enter = (point) => updateCargo(Object.assign(s, point), 1 / 60, 0)
  enter(b)
  assert.equal(runway(s), a)
  enter(a)
  assert.equal(runway(s), b)
  enter({ ...b, y: job.leg.ceiling + 1 })
  assert.equal(runway(s), a)
  s.landing = touchdown(job)
  const wallet = migrateCourier({})
  assert.equal(deliver(s, wallet), undefined)
  enter(a)
  enter(b)
  assert.equal(runway(s).field, job.to)
  assert.ok(deliver(s, wallet))
  assert.equal(job.stops, 1)
})

test('a pinned sky holds its forecast through reload and preserves free flight time and drift', () => {
  const save = { dayTime: 12, weatherTime: 78, windTravel: 5, driftX: 4, driftZ: 3 }
  const before = structuredClone(save)
  for (const slot of [0, 1, 2, 3]) {
    const job = start(slot).delivery
    const initial = conditions(save, {}, job)
    assert.equal(initial.phase, slot === 1 ? 'Night' : 'Day')
    assert.equal(initial.name, ['Clear', 'Clear', 'Crosswind', 'Squall'][slot])
    job.elapsed = 190
    const sky = tickWeather(save, 1, {}, job)
    assert.equal(sky.name, initial.name)
    assert.equal(sky.hour, initial.hour)
    assert.deepEqual(conditions(save, {}, reload(job)), sky)
    if (slot === 2) assert.ok(sky.windX > 4 && sky.windZ === 0)
    if (slot === 3) assert.ok(sky.rain && sky.surge !== initial.surge && sky.windTravel > 0)
    assert.deepEqual(save, before)
  }
})

test('the takeoff clock survives a save, counts recoveries and charges heavy cargo a longer roll and slower climb', () => {
  const light = start(0),
    heavy = start(2)
  for (const s of [light, heavy]) {
    for (let i = 0; i < 60; i++) advance(s, {}, 1 / 60)
    assert.equal(s.delivery.elapsed, 0)
    for (let i = 0; i < 180; i++) advance(s, { lift: 1 }, 1 / 60)
    assert.ok(Math.abs(s.delivery.elapsed - 3) < 1e-6)
  }
  assert.ok(light.delivery.departed && !heavy.delivery.departed)
  for (const s of [light, heavy]) for (let i = 0; i < 160; i++) advance(s, { lift: 1 }, 1 / 60)
  assert.ok(heavy.delivery.departed && heavy.pitch < light.pitch && heavy.y < light.y)
  const resumed = reload(heavy)
  resetLeg(resumed)
  assert.equal(resumed.delivery.elapsed, heavy.delivery.elapsed + 4)
})

test('fragile loads feel hard turns, boost and gusts while livestock reject rolls and steep dives', () => {
  const s = start(1)
  const job = s.delivery
  updateCargo(s, 1, 0)
  assert.equal(job.smoothness, 100)
  for (const [bank, boost, exposure] of [
    [1, false, 0],
    [0, true, 0],
    [0, false, 1],
  ]) {
    const before = job.smoothness
    updateCargo(Object.assign(s, { bank, boost }), 1, { exposure, gust: 3, draft: 0 })
    assert.ok(job.smoothness < before)
  }
  updateCargo(Object.assign(s, { boost: true }), 30, 0)
  assert.equal(job.smoothness, 0)
  assert.ok(payout(job, touchdown(job)).half)
  for (const move of [{ spin: 1 }, { pitch: -0.54 }]) {
    const animal = start(3)
    updateCargo(Object.assign(animal, { pitch: -0.5 }), 1, 0)
    assert.ok(!animal.delivery.damaged)
    updateCargo(Object.assign(animal, move), 1, 0)
    assert.ok(animal.delivery.damaged)
  }
})

test('deadlines, streaks, weather and short-field bonuses apply once at wheel contact', () => {
  const job = start(0).delivery
  job.elapsed = job.par
  const landing = touchdown(job)
  const clean = payout(job, landing)
  assert.equal(clean.stars, 3)
  assert.equal(clean.speed, 15)
  assert.equal(payout(job, landing, 10).total, Math.round(clean.total * 1.5))
  for (const sign of [-1, 1]) {
    const entry = { ...landing, heading: sign === 1 ? 0 : Math.PI, z: landing.z + 300 * sign }
    assert.equal(payout(job, entry).shortField, 25)
    assert.equal(payout(job, { ...entry, z: landing.z - 300 * sign }).shortField, 0)
  }
  for (const [condition, multiplier] of Object.entries(premiums)) {
    assert.equal(payout({ ...job, condition }, landing).total, Math.round(clean.total * multiplier))
  }
  assert.equal(payout({ ...job, crashed: true }, landing, 3).streak, 0)
  job.elapsed += 0.01
  const late = payout(job, landing, 3)
  assert.equal(late.stars, 1)
  assert.equal(late.total, Math.floor((clean.total - clean.speed) / 2))
  assert.equal(late.streak, 0)
  job.cargo = 'Heavy'
  assert.equal(payout(job, landing).stars, 2)
  job.elapsed = job.par * 1.25 + 0.01
  assert.equal(payout(job, landing).stars, 1)
})

test('a faster flight with a crash preserves the top star rating and cannot pay a second time on reload', () => {
  const save = { records: { 0: { time: 34 } }, visited: [2] }
  let account = migrateCourier(save)
  for (const [elapsed, crashed, fastest] of [
    [95, false, 95],
    [93, true, 93],
    [98, false, 93],
  ]) {
    const s = start(0)
    const job = Object.assign(s.delivery, { departed: true, elapsed, crashed })
    s.landing = touchdown(job)
    const result = deliver(s, account)
    assert.equal(result.streak, crashed ? 0 : 1)
    save.flight = s
    const restored = reload(save)
    account = migrateCourier(restored)
    assert.equal(deliver(restored.flight, account), undefined)
    assert.deepEqual(routeBest(account, job.path), {
      time: fastest,
      stars: 3,
    })
    save.courier = account
    assert.deepEqual(restored.records, { 0: { time: 34 } })
  }
  assert.equal(account.completed, 3)
})

test('senior ranks unlock cosmetic purchases without spending delivery progress', () => {
  const account = migrateCourier({})
  account.coins = 10000
  for (const [required, id] of [
    [10, 'copper'],
    [20, 'aurora'],
    [35, 'crown'],
  ]) {
    account.completed = required - 1
    assert.equal(buyLivery(account, id), false)
    account.completed++
    assert.equal(rank(account).required, required)
    assert.equal(buyLivery(account, id), true)
    assert.equal(account.completed, required)
  }
})

test('a starter can earn Steady hands on a full Fragile Squall delivery', () => {
  const wallet = migrateCourier({})
  wallet.refreshes = 15
  const offer = contracts(2, wallet)[0]
  const s = startDelivery(launch(-1), wallet, 2, offer.to, offer)
  const goal = fields[offer.to]
  const sky = {}
  let bill
  // Hold a shallow crab and start down 2 km out. Use only the same
  // controls and wind information available to the pilot.
  for (let frame = 0; frame < 60 * 150 && !bill; frame++) {
    tickWeather({}, 1 / 60, sky, s.delivery)
    const distance = s.z - goal.z
    const altitude = clamp((distance - 250) * 0.2 + 15, 10, 400)
    const steer = clamp(-0.009 * (s.x - goal.x) - 1.6 * s.heading - 0.022 * sky.windX, -0.45, 0.45)
    const lift = clamp((altitude - s.y) / 110, -0.48, 0.58)
    const event = advance(s, { steer, lift, brake: distance < 600 }, 1 / 60, undefined, sky)
    if (event === 'touchdown') bill = deliver(s, wallet)
  }
  assert.ok(bill && !s.crashes && bill.smoothness > 0 && bill.smoothness < 100)
  const log = {}
  logDelivery(log, bill)
  assert.ok(log.fragile)
})
