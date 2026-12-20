import assert from 'node:assert/strict'
import test from 'node:test'
import { advance, launch, resetLeg, startDelivery, runway, flyby } from '../src/flight.js'
import { fields, missions } from '../src/world.js'
import { fleet, fleetSize } from '../src/planes.js'
import { dispatch, deliver, migrateCourier, payout, route, buyLivery, equipLivery } from '../src/deliveries.js'

test('old saves gain an empty account without rewriting race data or the current checkpoint', () => {
  const save = {
    flight: { ...launch(3), progress: 2, trace: { step: 20, frames: [[20, 2]] } },
    plane: 2, records: { 1: { time: 12, stars: 3, splits: [3, 7, 12] } },
    visited: [5], cards: ['pier'], nearMisses: 6, controls: { rumble: false }, other: 'keep',
  }
  const old = structuredClone(save)
  const before = fleetSize(save)
  const account = migrateCourier(save)
  assert.deepEqual(account, { completed: 0, coins: 0, owned: ['factory'], equipped: 'factory' })
  assert.deepEqual(save, { ...old, courier: account })
  assert.equal(fleetSize(save), before)
  assert.equal(missions.length, 54)
  account.coins = 100
  assert.equal(migrateCourier(save).coins, 100)
})

test('all nine origins have starter routes and the 72 routes open by actual distance', () => {
  const wallet = migrateCourier({})
  assert.equal(dispatch(wallet, 2, 2), undefined)
  assert.equal(dispatch(wallet, -1, 1), undefined)
  assert.equal(dispatch(wallet, 0, 9), undefined)
  for (const from of fields.keys()) {
    const destinations = [...fields.keys()].filter((to) => to !== from)
    assert.ok(destinations.some((to) => dispatch(wallet, from, to)))
    for (const to of destinations) {
      const distance = route(from, to).distance
      for (const completed of [0, 1, 2, 4, 5]) {
        assert.equal(!!dispatch({ completed }, from, to),
          distance <= 7000 || (distance <= 10000 && completed >= 2) || completed >= 5)
      }
    }
  }
})

test('only a real destination touchdown pays once, even across a saved flare and rollout', () => {
  let save = { records: {}, visited: [] }
  const wallet = migrateCourier(save)
  const s = startDelivery(launch(0), wallet, 1, 8)
  assert.ok(s.parked && !s.delivery.departed)
  assert.equal(s.x, fields[1].x)
  assert.equal(runway(s, [8]).field, 8)
  assert.equal(flyby(s, save.visited), undefined)
  resetLeg(s)
  assert.ok(s.parked)
  for (let i = 0; i < 400 && !s.delivery.departed; i++) advance(s, { lift: 1 }, 1/60)
  assert.ok(s.delivery.departed)
  resetLeg(s)
  assert.equal(s.delivery.recoveries, 1)
  Object.assign(s, fields[8], { y: 30, speed: 38, heading: 0, pitch: -0.05 })
  assert.equal(deliver(s, wallet), undefined)
  assert.equal(advance(s, { brake: 1 }, 1/60), 'landed')
  assert.equal(deliver(s, wallet), undefined)
  save.flight = s
  save = JSON.parse(JSON.stringify(save))
  const flight = save.flight
  let event
  for(let i=0;i<100 && event!=='touchdown';i++) event = advance(flight, {}, 1/60)
  assert.equal(event, 'touchdown')
  const paid = deliver(flight, migrateCourier(save))
  assert.ok(paid.total >= 60)
  assert.equal(save.courier.coins, paid.total)
  assert.equal(save.courier.completed, 1)
  assert.equal(save.courier.last.to, 8)
  const resumed = JSON.parse(JSON.stringify(save))
  assert.equal(deliver(resumed.flight, migrateCourier(resumed)), undefined)
  assert.deepEqual(resumed, save)
  for (let i = 0; i < 300 && event !== 'delivered'; i++) {
    event = advance(resumed.flight, { lift: 1 }, 1 / 60)
  }
  assert.equal(event, 'delivered')
  assert.equal(resumed.flight.speed, 0)
  assert.equal(flyby(resumed.flight, resumed.visited), undefined)
  assert.deepEqual(resumed.visited, [])
  resumed.flight.z -= 1200
  flyby(resumed.flight, resumed.visited)
  Object.assign(resumed.flight, fields[8], { parked: false, y: 80 })
  assert.equal(flyby(resumed.flight, resumed.visited), 8)
  assert.deepEqual(save.records, {})
  assert.deepEqual(save.visited, [])
})

test('water, wrong strips and unflown cargo do not count as deliveries', () => {
  const account = migrateCourier({})
  const s = startDelivery(launch(0), account, 1, 8)
  s.landing = { ...fields[8], heading: 0, pitch: 0, bank: 0, speed: 36 }
  assert.equal(deliver(s, account), undefined)
  s.delivery.departed = true
  s.afloat = true
  assert.equal(deliver(s, account), undefined)
  s.afloat = false
  Object.assign(s.landing, fields[2])
  assert.equal(deliver(s, account), undefined)
  assert.equal(s.delivery.stops, 2)
  assert.equal(account.completed, 0)
  assert.equal(account.coins, 0)
})

test('flight and touchdown bonuses are independent, bounded and reward a soft, straight approach', () => {
  const job = dispatch({completed:0}, 1, 8)
  const clean = { ...fields[8], pitch: -0.04, bank: 0, heading: Math.PI, speed: 35 }
  const perfect = payout(job, clean)
  assert.deepEqual(perfect, { base: 60, flying: 30, touchdown: 30, total: 120 })
  for (const fault of [{ recoveries: 1 }, { stops: 1 }, { flown: 8500 }]) {
    const score = payout({ ...job, ...fault }, clean)
    assert.ok(score.flying < perfect.flying)
    assert.equal(score.touchdown, perfect.touchdown)
  }
  for (const error of [{ bank: .25 }, { pitch: -.5 }, { heading: .27 }, {x: clean.x+18}]) {
    const score = payout(job, { ...clean, ...error })
    assert.ok(score.touchdown < perfect.touchdown)
    assert.equal(score.flying, perfect.flying)
  }
  assert.equal(payout({ ...job, recoveries: 7 }, clean).flying, 0)
  assert.ok(payout(dispatch({completed:5}, 2, 6), clean).base > perfect.base)
})

test('paint purchases reject missing funds and duplicates, persist ownership and leave aircraft stats alone', () => {
  const before = structuredClone(fleet)
  const wallet = migrateCourier({})
  assert.equal(buyLivery(wallet, 'lagoon'), false)
  assert.equal(equipLivery(wallet, 'lagoon'), false)
  wallet.coins = 200
  assert.equal(buyLivery(wallet, 'missing'), false)
  assert.ok(buyLivery(wallet, 'lagoon'))
  assert.equal(buyLivery(wallet, 'lagoon'), false)
  assert.equal(wallet.coins, 155)
  assert.equal(wallet.equipped, 'factory')
  assert.ok(equipLivery(wallet, 'lagoon'))
  const reloaded = migrateCourier(JSON.parse(JSON.stringify({ courier: wallet })))
  assert.deepEqual(reloaded, wallet)
  assert.ok(equipLivery(reloaded, 'factory'))
  assert.deepEqual(fleet, before)
})

test('repeat trips unlock the next distance bands even when the pilot spends the earnings', () => {
  let save = { records: { 3: { stars: 2, time: 68 } }, visited: [0], nearMisses: 3 }
  const size = fleetSize(save)
  for (let trip = 1; trip <= 5; trip++) {
    const account = migrateCourier(save)
    const s = startDelivery(launch(1), account, 1, 8)
    s.delivery.departed = true
    s.landing = { ...fields[8], pitch: -0.03, bank: 0, speed: 40, heading: 0 }
    deliver(s, account)
    assert.equal(account.completed, trip)
    if (trip === 1) assert.ok(buyLivery(account, 'lagoon'))
    save = JSON.parse(JSON.stringify(save))
    assert.equal(!!dispatch(save.courier, 1, 0), trip >= 2)
    assert.equal(!!dispatch(save.courier, 1, 6), trip >= 5)
    assert.deepEqual(save.records, { 3: { stars: 2, time: 68 } })
    assert.equal(fleetSize(save), size)
  }
})
