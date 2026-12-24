import { Vector3 } from 'three'
import { chaseView } from './camera.js'
import { formationPath } from './formation.js'
import { chapterFlights } from './tour.js'
import { missions, mix } from './world.js'

// Chapter indices match tourIntros. For a tracking shot, from/to are camera
// offsets in world metres from the subject. End on the normal chase camera.
export const openings = {
  0: [
    {
      seconds: 4, caption: 'Three jets cross the bay on your first morning as a cadet.',
      jets: -4, from: [21, 37, -76], to: [53, 23, -61], fov: 43,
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
  const jets = shot.jets == null ? null : shot.jets + progress * shot.seconds
  return { shot, progress, jets, offset }
}

const subject = new Vector3()
export function openingCamera(camera, player, gear, s, { shot, progress, jets }) {
  if (shot.orbit != null) {
    const left = (1 - progress) ** 2
    chaseView(camera, player, gear, s, 'Chase', shot.orbit * left, .18 * left, 0)
    camera.rotateX(-.23 * (1 - progress ** 3))
    return
  }
  if (jets != null) formationPath(subject, jets - .15, 0)
  else subject.fromArray(shot.aim)
  const { from, to } = shot
  camera.fov = shot.fov
  const distance = Math.max(1, (jets == null ? .7 : 1.05) / camera.aspect)
  camera.position.set(
    mix(from[0], to[0], progress),
    mix(from[1], to[1], progress),
    mix(from[2], to[2], progress),
  ).multiplyScalar(distance).add(subject)
  camera.lookAt(subject)
  camera.rotateX(-.055)
}
