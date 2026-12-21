import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { PhotoCamera, pilotView } from '../src/camera.js'
import { flightRecorder, ghostClip } from '../src/replay.js'
import { conditions, dayLength } from '../src/weather.js'
import { launch } from '../src/flight.js'
import { playerGear } from '../src/gear.js'
import { flightSurface, turn } from '../src/world.js'
import { replayPose } from '../src/racing.js'
import { studioSky } from '../src/studio.js'

test('the viewer matches the race ghost, cuts penalties and seeks to the actual last frame', () => {
  const frames = [
    [0, 4, 400, 0, 3100, 0, -3000, 1, 0],
    [20, 8, 440, -40, -3100, 120, 3000, 1, 0],
    [440, 2000, 500, 800, 0, 0, 0, 1, 4],
    [460, 2004, 500, 796, 0, 0, 0, 1, 4],
  ]
  const clip = ghostClip(frames)
  assert.equal(clip.duration, 0.6)
  const first = clip.sample(0.1)
  for (const [key, value] of Object.entries(replayPose(frames, 0.1)))
    assert.ok(Math.abs(first[key] - value) < 1e-9, key)
  assert.equal(clip.sample(0.3).x, 2)
  assert.equal(clip.sample(0.4).x, 500)
  assert.equal(clip.sample(clip.duration).x, 501)
  assert.equal(clip.sample(-5).x, 1)
  assert.deepEqual(clip.sample(0.1), first)
  assert.equal(ghostClip([frames[1], frames[0]]), undefined)
  assert.equal(ghostClip([]), undefined)
})

test('recent footage retains one minute including parked time without retaining a live save', () => {
  const recorder = flightRecorder()
  const s = launch(0)
  const sky = conditions({ dayTime: 200, weatherTime: 0 })
  assert.equal(recorder.recent(), undefined)
  for (let i = 0; i <= 800; i++) {
    s.time = Math.min(i / 10, 70)
    s.parkedTime = i / 10 - s.time
    s.parked = i >= 700
    playerGear(s)
    recorder.record(s, sky, i / 10, 'factory')
  }
  const clip = recorder.recent()
  assert.equal(clip.duration, 60)
  assert.equal(clip.sample(0).time, 20)
  assert.equal(clip.sample(60).parkedTime, 10)
  assert.equal(clip.sample(60).travel, 1)
  sky.dayTime = 0
  s.x = 12345
  assert.equal(clip.sample(2).sky.dayTime, 200)
  assert.notEqual(clip.sample(2).x, 12345)
  assert.equal(s.trace, undefined)
})

test('temporary sunlight and smooth midnight playback leave the flight clocks untouched', () => {
  const recorder = flightRecorder()
  const s = launch(0)
  const sky = conditions({ dayTime: dayLength - 0.1, weatherTime: 12 })
  const before = structuredClone(sky)
  assert.equal(studioSky(sky, 0).phase, 'Night')
  assert.equal(studioSky(sky, 18).phase, 'Sunset')
  assert.deepEqual(sky, before)
  playerGear(s)
  recorder.record(s, sky, 0, 'factory')
  s.time = 0.2
  playerGear(s)
  recorder.record(s, conditions({ dayTime: 0.1, weatherTime: 12.2 }), 0.2, 'factory')
  assert.ok(Math.abs(turn(recorder.recent().sample(0.1).sky.angle + Math.PI / 2)) < 1e-8)
})

test('a free camera detaches from the pilot without losing roll and clears the terrain', () => {
  const camera = new T.PerspectiveCamera()
  const plane = new T.Group()
  plane.userData = { id: 0, span: 6 }
  plane.rotation.set(0.4, -2.6, -1.3, 'YXZ')
  plane.position.set(20, 500, 25)
  const lens = new PhotoCamera()
  lens.select('Cockpit')
  lens.place(camera, plane)
  const expected = new T.PerspectiveCamera()
  pilotView(expected, plane, 0, 0)
  assert.ok(camera.quaternion.angleTo(expected.quaternion) < 1e-7)
  lens.select('Free')
  plane.position.x += 100
  lens.place(camera, plane)
  assert.ok(camera.quaternion.angleTo(expected.quaternion) < 1e-7)
  assert.deepEqual(camera.position, expected.position)
  lens.move(0, -2000, 0)
  lens.place(camera, plane)
  const { x, y, z } = camera.position
  assert.ok(y > flightSurface(x, z))
  lens.reset()
  lens.place(camera, plane, { heading: 0 })
  const direction = camera.getWorldDirection(new T.Vector3())
  assert.ok(direction.dot(plane.position.clone().sub(camera.position).normalize()) > 0.999)
})
