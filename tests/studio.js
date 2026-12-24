import { startLesson } from '../src/school.js'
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
import { airplane, attachPropellers } from '../src/planes.js'
import { sunlight } from '../src/lighting.js'
import { edgeBlur, shutterExposure } from '../src/motionBlur.js'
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

test('edge blur needs a boost or a fast low pass and stays off through touchdown', () => {
  const flight = launch(0)
  assert.equal(edgeBlur(flight, 10), 0)
  flight.speed = 90
  assert.equal(edgeBlur(flight, 300), 0)
  assert.ok(edgeBlur(flight, 10) > edgeBlur(flight, 60))
  flight.boost = true
  assert.ok(edgeBlur(flight, 300) > 0)
  assert.ok(edgeBlur(flight, 10) > edgeBlur(flight, 300))
  assert.ok(edgeBlur(flight, 10) < edgeBlur({ ...flight, speed: 112 }, 10))
  for (const key of ['parked', 'takeoff', 'landing', 'done'])
    assert.equal(edgeBlur({ ...flight, [key]: true }, 0), 0)
})

test('shutter tracks the plane and samples rotating blades without changing the frozen pose', () => {
  const flight = launch(0, 2)
  const plane = airplane(2, true)
  plane.position.copy(flight)
  plane.propellers = attachPropellers(plane)
  plane.propellers(0.1, 1)
  const blade = plane.children[1]
  const phase = blade.rotation.z
  const lens = new PhotoCamera()
  lens.shutter = 4
  const eye = new T.PerspectiveCamera()
  eye.position.copy(flight).addScalar(8)
  const origin = eye.position.clone()
  const cabin = new T.Group()
  const projection = sunlight.wingMatrix.value.clone()
  const trails = new T.Group()
  const shot = shutterExposure({ lens, save: true }, flight, eye, plane, cabin, trails)
  for (const t of [0.4, -0.2, 0.4, 0]) {
    shot.place(t)
    assert.equal(plane.position.z, flight.z - (flight.speed * t) / 30)
    assert.ok(eye.position.equals(cabin.position))
    assert.ok(eye.position.equals(new T.Vector3().setFromMatrixPosition(cabin.matrixWorld)))
    const offset = new T.Vector3().setFromMatrixPosition(trails.matrixWorld)
    assert.ok(offset.add(origin).equals(eye.position))
    assert.ok(
      eye.position
        .clone()
        .sub(plane.position)
        .distanceTo(new T.Vector3(8, 8, 8)) < 1e-9,
    )
    assert.ok(Math.abs(blade.rotation.z - phase - (63 * t) / 30) < 1e-9)
  }
  assert.ok(eye.position.equals(origin))
  assert.ok(sunlight.wingMatrix.value.equals(projection))
  plane.propellers(0, 1)
  assert.equal(blade.rotation.z, phase)
  lens.reset()
  assert.equal(lens.shutter, 0)
})

test('a shutter follows the recorded track even at a clip boundary and never streaks across a cut', () => {
  const clip = ghostClip([
    [0, 0, 800, 0, 0, 0, 0, 1, 0],
    [10, 40, 800, 0, 0, 0, 0, 1, 0],
    [420, 2000, 800, 0, 0, 0, 0, 1, 4],
    [430, 2040, 800, 0, 0, 0, 0, 1, 4],
  ])
  const lens = new PhotoCamera(clip)
  lens.shutter = 5
  const plane = new T.Group()
  const camera = new T.PerspectiveCamera()
  for (const time of [0, 0.05, 0.2, clip.duration]) {
    const pose = clip.sample(time)
    plane.position.copy(pose)
    const exposure = shutterExposure({ lens, time, clip }, pose, camera, plane)
    exposure.place(0.3)
    assert.ok(Math.abs(plane.position.x - pose.x - (time === 0.2 ? 0 : 2)) < 1e-8)
    exposure.place(0)
    assert.deepEqual(clip.sample(time), pose)
  }
})

test('the Immelmann exit stays level through a simultaneous heading, pitch and bank wrap', () => {
  const frames = [
    [0, 0, 400, 0, 0, 3142, 3050, 1, 0],
    [20, 0, 400, 40, 3142, 0, 0, 1, 0],
  ]
  for (const sample of [ghostClip(frames).sample(0.1), replayPose(frames, 0.1)]) {
    const rotation = new T.Euler(sample.pitch, -sample.heading, -sample.bank, 'YXZ')
    const forward = new T.Vector3(0, 0, -1).applyEuler(rotation)
    const up = new T.Vector3(0, 1, 0).applyEuler(rotation)
    assert.ok(forward.z > 0.99 && up.y > 0.99)
  }
})

test('a school retry preserves earlier footage and cuts directly to the new approach', () => {
  const recorder = flightRecorder()
  const sky = conditions({ dayTime: 200, weatherTime: 0 })
  const s = startLesson('turns')
  for (const time of [0, 1]) {
    s.time = time
    s.x = 30 * time
    playerGear(s)
    recorder.record(s, sky, time, 'factory')
  }
  const next = startLesson('turns')
  recorder.retry(next)
  next.time = 1.5
  playerGear(next)
  recorder.record(next, sky, next.time, 'factory')
  const clip = recorder.recent()
  assert.ok(clip.rings)
  assert.equal(clip.duration, 1.5)
  assert.equal(clip.sample(1.3).x, 30)
  assert.equal(clip.sample(1.5).x, 0)
  assert.equal(clip.sample(1.5).lesson.drill, 'turns')
})
