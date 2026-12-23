import test from 'node:test'
import assert from 'node:assert/strict'
import { fleet } from '../src/planes.js'
import { surfaceContact } from '../src/clearance.js'
import { advance, launch } from '../src/flight.js'
import { fields } from '../src/world.js'

test('Peregrine can skim open sea with daylight under the wing', () => {
  const s = { ...launch(-1, 10), x: 3150, y: 3, z: -3000, heading: 0 }
  assert.equal(advance(s, {}, 1 / 60), undefined)
})

test('Peregrine can touch down gently in Manual at 50 m/s with ample runway', () => {
  const s = { ...launch(-1, 10), ...fields[0], heading: 0, manual: true, y: 21, speed: 50, pitch: -0.02 }
  let event
  for (let i = 0; i < 120 && !event; i++) event = advance(s, { brake: true }, 1 / 60)
  assert.equal(event, 'landed')
})

test('propeller discs, fixed wheels and retractable wheels reach the water at different heights', () => {
  for (const [plane, depth] of [[0, 1.63], [1, 1.87], [10, 2.055]]) {
    const s = { ...launch(-1, plane), x: 3150, z: -3000, y: depth + 0.01, heading: 0 }
    if (plane === 10) s.gear = { plane, time: 0, travel: 1, down: true }
    assert.equal(surfaceContact(s), undefined)
    s.y -= 0.02
    assert.equal(surfaceContact(s).level, 0)
    if (plane === 10) {
      s.time += 2.2
      assert.equal(surfaceContact(s), undefined)
    }
  }
})

test('a banked airliner can catch the sea with its wing far above the old cutoff', () => {
  const s = { ...launch(-1, 7), x: 3150, y: 12, z: -3000, heading: 0, bank: 1 }
  const traffic = { reset() {}, check() {} }
  assert.equal(advance(s, { steer: 1 }, 1 / 60, traffic), 'crash')
  assert.equal(traffic.impact.splashLevel, 0)
  assert.equal(s.crashes, 1)
})

test('the contact path follows a rolling tip and a ridge between otherwise clear poses', () => {
  const s = { ...launch(-1, 10), x: 3150, y: 6.45, z: -3000, heading: 0, bank: 1.1 }
  assert.equal(surfaceContact(s), undefined)
  const from = { ...s.gear, x: s.x, z: s.z }
  s.bank = 2.1
  assert.equal(surfaceContact(s), undefined)
  assert.equal(surfaceContact(s, undefined, from).level, 0)

  s.bank = 0
  const terrain = (x, z) => Math.abs(z + 3007) < 1 ? 7 : -10
  assert.equal(surfaceContact(s, terrain), undefined)
  const obstacles = { begin() {}, check() {}, terrain }
  assert.equal(advance(s, {}, 0.2, undefined, undefined, obstacles), 'crash')
})

test('a wheel reaches the runway before the strut compresses, with room to go around above it', () => {
  const s = { ...launch(-1, 10), ...fields[0], heading: 0, manual: true, y: 20.75 }
  assert.equal(advance(s, {}, 1 / 60), undefined)
  assert.equal(s.gear.travel, 1)
  const low = structuredClone(s)
  low.y = 20.73
  assert.equal(advance(low, {}, 1 / 60), 'landed')
  for (let i = 0; i < 90; i++) advance(s, { lift: 0.5, boost: 1 }, 1 / 60)
  assert.ok(s.y > 40 && !s.crashes && !s.parked)
})

test('a braked Manual final from cruise stops Peregrine on either heading across tick rates', () => {
  for (const dt of [1 / 30, 1 / 60, 1 / 120]) for (const sign of [1, -1]) {
    const field = fields[0]
    const s = { ...launch(-1, 10), ...field, y: 30, z: field.z + 340 * sign, heading: sign > 0 ? 0 : Math.PI, manual: true }
    const events = []
    for (let i = 0; i < 9 / dt; i++) {
      const event = advance(s, { brake: true, lift: -0.1 }, dt)
      if (event) events.push(event)
      if (!s.speed) break
    }
    assert.deepEqual(events, ['landed', 'touchdown'])
    assert.ok(s.parked && !s.speed && s.landing.speed > 55 && !s.crashes)
    assert.ok(Math.abs(s.z - field.z) < 435)
  }
})

test('every aircraft can settle on its gear in Manual with no intermediate renders', () => {
  for (const p of fleet) {
    const s = { ...launch(-1, p.id), ...fields[0], y: 23, speed: p.stall + 12, manual: true, heading: 0 }
    if (p.frame === 6) s.gear = { plane: p.id, amphibious: true, down: true, travel: 1 }
    let event
    for (let i = 0; i < 300 && !event; i++) event = advance(s, { brake: true }, 1 / 60)
    assert.equal(event, 'landed', p.name)
  }
})

test('Manual still rejects an overrun, overspeed, steep strike and wing-first contact', () => {
  for (const change of [
    { z: fields[0].z - 410 }, { speed: 90 }, { pitch: -0.6 }, { bank: 0.85, y: 22 },
  ]) {
    const s = { ...launch(-1, 10), ...fields[0], heading: 0, manual: true, speed: 57, y: 20.7, ...change }
    assert.equal(advance(s, { brake: true }, 1 / 60), 'crash')
  }
})
