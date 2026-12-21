import test from 'node:test'
import assert from 'node:assert/strict'
import { buttons, controllers, defaults, readPad, stickOutput, vibrate } from '../src/controls.js'
import { advance, launch } from '../src/flight.js'

const pad = (index = 0, axes = [0, 0, 0, 0], presses = {}) => ({
  index,
  axes,
  mapping: 'standard',
  connected: true,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: presses[i] > 0.5, value: presses[i] || 0 })),
})

test('radial dead zone ignores diagonal drift, preserves direction and reaches full power', () => {
  const output = (x, y, curve = 0.45, invert = false) => stickOutput(x, y, 0.15, curve, invert)
  assert.deepEqual(output(0.1, -0.1), { x: 0, y: 0 })
  assert.deepEqual(output(undefined, NaN), { x: 0, y: 0 })
  const diagonal = output(1, -1)
  assert.equal(diagonal.x, diagonal.y)
  assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.y) - 1) < 1e-10)
  assert.equal(output(0, -1).y, 1)
  assert.equal(output(0, -1, 0.45, true).y, -1)
  assert.ok(output(0.4, 0, 0.75).x < output(0.4, 0, 0).x)
  assert.ok(output(0.151, 0).x < 0.001)
})

test('switching gamepads requires deliberate input and disconnecting the inactive one is harmless', () => {
  const hub = controllers()
  const drift = pad(0, [0.075, 0.04, 0, 0])
  const flying = pad(2, [-0.75, -0.6, 0, 0])
  assert.equal(hub.sample([drift, null], defaults, 0).pad, undefined)
  const first = hub.sample([drift, null, flying], defaults, 10)
  assert.ok(first.stick.x < 0 && first.stick.y > 0)
  assert.equal(hub.sample([null, null, flying], defaults, 20).pad.index, 2)
  const second = hub.sample([pad(0, undefined, { 0: 1 }), null, flying], defaults, 30)
  assert.equal(second.pad.index, 0)
  assert.ok(second.pressed & buttons.fly)
  assert.equal(hub.sample([null, null, flying], defaults, 40).lost, true)
  assert.equal(hub.sample([], defaults, 50).lost, false)
  assert.equal(hub.sample([{ ...flying, mapping: '' }], defaults, 60).connected, false)
})

test('menu confirmation and pause cannot repeat or bleed into flight while held', () => {
  const hub = controllers()
  const held = pad(0, undefined, { 0: 1, 9: 1, 7: 1 })
  assert.equal(hub.sample([held], defaults, 1).pressed, buttons.fly | buttons.pause | (1 << 7))
  hub.reset()
  assert.equal(hub.sample([held], defaults, 3000).stick, undefined)
  const idle = hub.sample([pad()], defaults, 3001)
  assert.equal(idle.boost, 0)
  assert.equal(idle.pressed, 0)
  assert.equal(hub.sample([held], defaults, 3002).boost, 1)
})

test('menu stick repeat is timed and independent of inverted flight pitch', () => {
  const hub = controllers()
  const nav = (t) => hub.sample([pad(0, [0, -1, 0, 0])], { ...defaults, padInvert: true }, t)
  const first = nav(0)
  assert.equal(first.stick.y, -1)
  assert.equal(first.nav, 'up')
  assert.equal(nav(140).nav, '')
  assert.equal(nav(370).nav, 'up')
  assert.equal(nav(380).nav, '')
  assert.equal(nav(510).nav, 'up')
})

test('trigger pressure scales thrust, fuel use and braking with steering still available', () => {
  function run(boost, brake = 0) {
    const s = launch(0)
    const value = readPad(pad(0, [0.4, 0, 0, 0], { 6: brake, 7: boost }), defaults)
    for (let i = 0; i < 60; i++) advance(s, { ...value, steer: value.stick.x }, 1 / 60)
    return s
  }
  const idle = run(0.04),
    half = run(0.52),
    full = run(1)
  assert.ok(!idle.boost && half.boost && full.boost)
  // Thrust is proportional, but the airframe loses speed to drag as it accelerates.
  const fraction = (half.speed - idle.speed) / (full.speed - idle.speed)
  assert.ok(fraction > 0.47 && fraction < 0.53)
  assert.ok(Math.abs(half.charge - (full.charge + 1) / 2) < 0.001)
  const slow = run(1, 0.52),
    stop = run(1, 1)
  assert.ok(!slow.boost && idle.speed > slow.speed && slow.speed > stop.speed)
  assert.ok(stop.heading > slow.heading && slow.heading > idle.heading)
})

test('rumble is optional and a disconnected actuator cannot interrupt a flight', () => {
  assert.doesNotThrow(() => vibrate(null, 100, 0.5))
  assert.doesNotThrow(() =>
    vibrate(
      {
        vibrationActuator: {
          playEffect() {
            throw new Error('disconnected')
          },
        },
      },
      100,
      0.5,
    ),
  )
  let effect
  vibrate(
    {
      vibrationActuator: {
        playEffect(type, params) {
          effect = { type, ...params }
        },
      },
    },
    90,
    0.6,
  )
  assert.deepEqual(effect, { type: 'dual-rumble', duration: 90, strongMagnitude: 0.36, weakMagnitude: 0.6 })
})
