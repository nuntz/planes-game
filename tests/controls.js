import test from 'node:test'
import assert from 'node:assert/strict'
import { flightKeys } from '../src/keyboard.js'
import { fleet } from '../src/planes.js'
import { launch, advance } from '../src/flight.js'

test('rolls ease in and out and keep the same direction and duration across a save', () => {
  for (const direction of [-1, 1]) {
    let s = launch(-1)
    const angles = []
    for (let i = 0; i < 93; i++) {
      advance(s, { roll: i === 0 ? direction : 0 }, 0.01)
      if (i === 31) s = JSON.parse(JSON.stringify(s))
      angles.push(s.roll * direction)
    }
    assert.ok(angles[0] > 0 && angles[0] < 0.01)
    for (let i = 1; i < 92; i++) assert.ok(angles[i] > angles[i - 1])
    assert.ok(angles[91] > 2 * Math.PI - 0.01)
    assert.equal(s.spin, 0)
    assert.equal(s.roll, 0)
    assert.ok(s.rollReady > 1)
  }
})

test('climbs cost airspeed, dives build it, and leveling out gradually restores cruise', () => {
  for (const lift of [1, -1]) {
    const s = launch(-1)
    const cruise = s.speed
    for (let i = 0; i < 120; i++) advance(s, { lift }, 1 / 60)
    const change = (cruise - s.speed) * lift
    assert.ok(change > 5, `lift ${lift} left speed at ${s.speed} m/s`)
    for (let i = 0; i < 60; i++) advance(s, {}, 1 / 60)
    const remaining = (cruise - s.speed) * lift
    assert.ok(remaining > 1 && remaining < change)
    for (let i = 0; i < 480; i++) advance(s, {}, 1 / 60)
    assert.ok(Math.abs(s.speed - cruise) < 0.1)
  }
})

test('steep flight reaches the class ceiling or stalls below minimum flying speed', () => {
  const dive = launch(-1)
  dive.y = 1200
  const climb = launch(-1)
  let stalled = false
  for (let i = 0; i < 240; i++) {
    advance(dive, { lift: -1, boost: true }, 1 / 60)
    advance(climb, { lift: 1, brake: true }, 1 / 60)
    assert.ok(dive.speed <= fleet[0].topSpeed)
    if (climb.stalled && climb.speed < fleet[0].stall) stalled = true
  }
  assert.equal(dive.speed, fleet[0].topSpeed)
  assert.ok(stalled && climb.pitch < 0)
})

test('light trigger pressure cannot slow a dive with boost or speed up a climb with brakes', () => {
  for (const lift of [1, -1]) {
    const s = launch(-1)
    for (let i = 0; i < 120; i++) advance(s, { lift }, 1 / 60)
    const assisted = { ...s }
    const trigger = lift > 0 ? { brake: 0.05 } : { boost: 0.05 }
    advance(s, { lift }, 1 / 60)
    advance(assisted, { lift, ...trigger }, 1 / 60)
    assert.ok(lift > 0 ? assisted.speed < s.speed : assisted.speed > s.speed)
  }
})

test('inverted pitch reverses both W/S and the arrow keys with the same gradual response', () => {
  const normal = flightKeys()
  const inverted = flightKeys()
  for (const [a, b] of [
    ['KeyW', 'KeyS'],
    ['KeyS', 'KeyW'],
    ['ArrowUp', 'ArrowDown'],
    ['ArrowDown', 'ArrowUp'],
  ]) {
    normal.press(a)
    inverted.press(b)
    normal.press('KeyD')
    inverted.press('KeyD')
    for (let i = 0; i < 36; i++) assert.deepEqual(inverted.step(1 / 60, 'S'), normal.step(1 / 60))
    normal.clear()
    inverted.clear()
  }
  inverted.press('KeyW')
  inverted.press('ArrowUp')
  normal.press('KeyS')
  assert.equal(inverted.step(1 / 60, 'S').lift, normal.step(1 / 60).lift)
  inverted.clear()
  inverted.press('KeyW')
  inverted.press('ArrowDown')
  assert.equal(inverted.step(1 / 60, 'S').lift, 0)
})

test('a tap nudges the nose, a longer press builds pitch and bank, and a hold keeps full authority', () => {
  function fly(frames) {
    const keys = flightKeys()
    const s = launch(-1)
    keys.press('KeyW')
    keys.press('KeyD')
    for (let i = 0; i < frames; i++) advance(s, keys.step(1 / 60), 1 / 60)
    const pitch = s.pitch
    const bank = s.bank
    keys.release('KeyW')
    keys.release('KeyD')
    for (let i = 0; i < 60; i++) advance(s, keys.step(1 / 60), 1 / 60)
    assert.ok(s.pitch < 0.005 && s.bank < 0.005)
    return { pitch, bank }
  }
  const tap = fly(6)
  const correction = fly(15)
  const hold = fly(60)
  assert.ok(tap.pitch > 0.01 && tap.pitch < 0.05)
  assert.ok(tap.bank > 0.03 && tap.bank < 0.1)
  assert.ok(correction.pitch > 0.1 && correction.pitch < 0.2)
  assert.ok(correction.bank > 0.2 && correction.bank < 0.4)
  assert.ok(hold.pitch > 0.65 && hold.bank > 1)
})

test('between-frame taps give the same small input at different refresh rates', () => {
  const totals = [60, 90, 120, 144].map((hz) => {
    const keys = flightKeys()
    for (const key of ['ArrowDown', 'KeyA']) {
      keys.press(key)
      keys.release(key)
    }
    let x = 0,
      y = 0
    for (let i = 0; i < hz; i++) {
      const { steer, lift } = keys.step(1 / hz)
      x += steer / hz
      y += lift / hz
    }
    assert.ok(x < 0 && y < 0 && x > -0.01 && y > -0.01)
    return { x, y }
  })
  for (const { x, y } of totals) {
    assert.ok(Math.abs(x - totals[0].x) < 1e-8)
    assert.ok(Math.abs(y - totals[0].y) < 1e-8)
  }
})

test('aliases share an axis, opposites cancel, and reversing or pausing starts gently again', () => {
  const keys = flightKeys()
  keys.press('KeyW')
  for (let i = 0; i < 32; i++) keys.step(1 / 60)
  keys.press('ArrowUp')
  keys.press('KeyA')
  const diagonal = keys.step(1 / 60)
  assert.equal(diagonal.lift, 1)
  assert.ok(diagonal.steer < 0 && diagonal.steer > -0.05)
  keys.press('KeyD')
  assert.equal(keys.step(1 / 60).steer, 0)
  keys.release('KeyW')
  keys.release('ArrowUp')
  keys.press('KeyS')
  for (let i = 0; i < 4; i++) keys.step(1 / 60)
  const reverse = keys.step(1 / 60).lift
  assert.ok(reverse < 0 && reverse > -0.2)
  for (let i = 0; i < 32; i++) keys.step(1 / 60)
  assert.equal(keys.step(1 / 60).lift, -1)
  keys.clear()
  keys.press('ArrowDown')
  const resumed = keys.step(1 / 60)
  assert.equal(resumed.steer, 0)
  assert.ok(resumed.lift < 0 && resumed.lift > -0.05)
})
