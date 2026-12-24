import { Vector3 } from 'three'
import { chaseView } from './camera.js'
import { jetTeam } from './formation.js'
import { chapterFlights } from './tour.js'
import { missions, mix } from './world.js'

// The same aircraft that fly Golden Flock and Sun Chaser. Sample the
// turn and its tangent together so a still can jump straight to any pose.
const dunePilots = {
  focus: t => new Vector3(4190 + 460 * Math.sin(.14 * t), 210 + 4 * t, -530 - 460 * Math.cos(.14 * t)),
  place({ roundup }, t, focus) {
    for (const side of [-1, 1]) {
      const plane = roundup[side < 0 ? 1 : 2]
      plane.visible = true
      plane.position.set(focus.x + side * 6, focus.y - side * 4, focus.z + side * 9)
      plane.rotation.set(.062, -Math.PI / 2 - .14 * t, -.62, 'YXZ')
    }
    return [roundup[1], roundup[2]]
  },
}

const champion = {
  focus: t => new Vector3(4950 - 420 * Math.cos(.18 * t), 134 + 7 * t, 65 - 420 * Math.sin(.18 * t)),
  place({ roundup }, t, focus) {
    const plane = roundup[0]
    plane.visible = true
    plane.position.copy(focus)
    plane.rotation.set(.092, -.18 * t, -.91, 'YXZ')
    return [plane]
  },
}

// A tracked subject supplies a focus point and places its models at the
// same time, optionally returning aircraft to draw in full detail.
// Camera offsets are world metres. End on the normal chase camera.
export const openings = {
  0: [
    {
      seconds: 4, caption: 'Three jets cross the bay on your first morning as a cadet.',
      follow: jetTeam, start: -4, from: [21, 37, -76], to: [53, 23, -61], fov: 43,
    },
    {
      seconds: 3.2, caption: 'The club is hosting the grand airshow this year.',
      aim: [-482, 26, 319], from: [129, 90, -181], to: [75, 68, -154], fov: 48,
    },
    {
      seconds: 3.6, caption: 'Your instructor wants to see what you can do.',
      orbit: 1.3,
    },
  ],
  1: [
    {
      seconds: 4.6, caption: 'The club has sent you east to fly with the dune pilots.',
      follow: dunePilots, start: -2.3, from: [-56, 20, 22], to: [-35, 12, 28], fov: 44,
    },
    {
      seconds: 3.2, caption: 'The breeze is picking up…',
      follow: champion, start: -1.6, from: [29, 7, 8], to: [20, 11, -17], fov: 39,
    },
    {
      seconds: 4, caption: '…just in time for your race against their champion.',
      orbit: 1.35,
    },
  ],
}

export function chapterOpening(s, save) {
  const chapter = missions[s.id]?.region.id
  if (chapter == null || s.lesson || s.attack || s.targetTime || save.records[s.id]) return
  if (s.id !== chapterFlights[chapter][0].id || save.tourIntros?.includes(chapter)) return
  // A launch can be parked. A trace can start before the clock ticks.
  if (s.time !== 0 || s.progress || s.penalty || s.crashes || s.done || s.takeoff || s.parkedTime || s.trace?.frames?.length) return
  return openings[chapter] ? 'scene' : 'card'
}

// Sample the same pose on every draw of a still, including after rotation.
export function openingShot(shots, time, reduced, pose) {
  for (const shot of shots) {
    if (time < shot.seconds) return shotPose(shot, reduced ? .5 : time / shot.seconds, pose)
    time -= shot.seconds
  }
}

export function shotPose(shot, progress, pose) {
  const offset = (progress - 1) * shot.seconds
  if (shot.orbit != null) {
    // Run in along the launch heading and reach the real start at the cut.
    const start = missions[pose.id].start
    pose.x = start.x + offset * pose.speed * Math.sin(pose.heading)
    pose.z = start.z - offset * pose.speed * Math.cos(pose.heading)
  }
  const time = (shot.start ?? 0) + progress * shot.seconds
  return { shot, progress, time, offset, focus: shot.follow?.focus(time) }
}

const fixed = new Vector3()
export function openingCamera(camera, player, gear, s, { shot, progress, focus }) {
  if (shot.orbit != null) {
    const left = (1 - progress) ** 2
    chaseView(camera, player, gear, s, 'Chase', shot.orbit * left, .18 * left, 0)
    camera.rotateX(-.23 * (1 - progress ** 3))
    return
  }
  const subject = focus ?? fixed.fromArray(shot.aim)
  const { from, to } = shot
  camera.fov = shot.fov
  const distance = Math.max(1, (shot.follow ? 1.05 : .7) / camera.aspect)
  camera.position.set(
    mix(from[0], to[0], progress),
    mix(from[1], to[1], progress),
    mix(from[2], to[2], progress),
  ).multiplyScalar(distance).add(subject)
  camera.lookAt(subject)
  camera.rotateX(-.055)
}
