import { Color, Group, Mesh, MeshBasicMaterial, RingGeometry, Vector3 } from 'three'
import { mainVent } from './caldera.js'
import { chaseView } from './camera.js'
import { capeJets, jetTeam } from './formation.js'
import { guidePose } from './objectives.js'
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

// The same orange delta the player will find beyond the ridge trails
// the other three into the rain. Its slot is empty on the way back.
function squadron(returning) {
  const dir = returning ? -1 : 1
  return {
    focus: t => new Vector3(5135 + 330 * (1 - Math.cos(.18 * t)), 85 + dir * 12 * t, 4560 + dir * 330 * Math.sin(.18 * t)),
    place({ roundup, teamPilot }, t, focus) {
      const planes = roundup.slice(0, 3)
      if (!returning) planes.push(teamPilot(6))
      for (const [i, plane] of planes.entries()) {
        const side = [0, -1, 1, 0][i]
        plane.visible = true
        plane.rotation.set(dir * .2, (returning ? 0 : Math.PI) + dir * .18 * t, dir * .37, 'YXZ')
        plane.position.set(side * 13, i === 3 ? -4 : -side * 2, i === 3 ? 27 : side ? 12 : 0)
          .applyEuler(plane.rotation).add(focus)
      }
      return planes
    },
  }
}

// Borrow Coral Circuit's actual guide over the reef.
const stranger = {
  focus: t => new Vector3(-90 + 500 * Math.sin(.14 * t), 82, 5750 + 500 * (1 - Math.cos(.14 * t))),
  place({ leader }, t, focus) {
    leader.position.copy(focus)
    leader.rotation.set(0, -Math.PI / 2 - .14 * t, -.74, 'YXZ')
    return [leader]
  },
}

// Track between the two aircraft as the club plane loses ground.
const pursuit = {
  focus: t => new Vector3(-95 + 64 * t, 80, 5743),
  place({ leader, roundup }, t, focus) {
    const club = roundup[2]
    club.visible = true
    const gap = 5 + 6 * t
    const offset = new Vector3(gap, 2, 7)
    leader.position.copy(focus).add(offset)
    club.position.copy(focus).sub(offset)
    leader.rotation.set(0, -Math.PI / 2, 0, 'YXZ')
    club.rotation.copy(leader.rotation)
    return [leader, club]
  },
}

// Work backwards from the actual guide. It pulls away from the player
// even with the fastest aircraft selected, reaching its station at t = 0.
const breakaway = {
  focus(t, pose) {
    const guide = guidePose(pose, missions[pose.id])
    const travel = t * (pose.speed + 20)
    return new Vector3(guide.x + travel * Math.sin(pose.heading), guide.y, guide.z - travel * Math.cos(pose.heading))
  },
  place({ leader }, t, focus) {
    leader.position.copy(focus)
  },
}

// Only the distant view sees the wisp. Sample the rising puffs directly
// from shot time so a still or a resize needs no particle history.
const smokeTint = new Color(0x41394b)
const wisp = {
  focus: () => new Vector3(mainVent.x, 615, mainVent.z),
  place({ smoke }, t, { x, z }) {
    smoke.visible = true
    const count = smoke.geometry.instanceCount
    for (let i = 0; i < count; i++) {
      const age = (i / count + t / 24) % 1
      const drift = 195 * age ** 2 + 12 * Math.sin(17 * age - t * .55)
      smoke.setPuff(i, x + drift, 700 + 480 * age, z - drift * .2,
        25 + 51 * age, smokeTint, .62 * (1 - age ** 2))
    }
    smoke.refresh()
  },
}

// Borrow an Ice Floes village light and the first Snow Geese flare.
// Only the navigation models change. Keep the launch sky and flight.
const iceLight = {
  focus: () => new Vector3().copy(missions[36].route[2]).setY(101),
  place: ({ signals }, time) => signals({ progress: 2, sweep: .58 + .32 * Math.sin(time - 1.5) }, missions[36]),
}
const flare = {
  focus: () => new Vector3().copy(missions[37].route[0]).setY(24),
  place: ({ signals }, time, focus) => signals({ ...focus, time, drops: [] }, missions[37]),
}

// Two solo arrivals from opposite sides of the summit. The team slots
// supply the same aircraft and paint as the Alpine reunion.
function arrival(slot, side, x, y, z, speed) {
  const turn = speed / 640
  return {
    focus: t => new Vector3(x + side * 640 * Math.sin(turn * t), y + 5 * t, z - 640 * (1 - Math.cos(turn * t))),
    place({ teamPilot }, t, focus) {
      const plane = teamPilot(slot)
      plane.visible = true
      plane.position.copy(focus)
      plane.rotation.set(Math.atan(5 / speed), side * (turn * t - Math.PI / 2), side * Math.atan(speed * turn / 9.81), 'YXZ')
      return [plane]
    },
  }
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
      seconds: 3.2, caption: 'Their champion is ready…',
      follow: champion, start: -1.6, from: [29, 7, 8], to: [20, 11, -17], fov: 39,
    },
    {
      seconds: 4, caption: '…and the breeze is picking up for your race.',
      orbit: 1.35,
    },
  ],
  2: [
    {
      seconds: 3.6, caption: 'Four pilots flew into the rain…',
      follow: squadron(false), start: -3.6, from: [68, 52, -102], to: [25, 33, -89], fov: 45,
      rainFront: [1050, 470],
    },
    {
      seconds: 4, caption: '…but only three came back.',
      follow: squadron(true), from: [47, 16, -63], to: [-5, 13, -72], fov: 44,
      rainFront: [470, 430], radio: true,
    },
    {
      seconds: 4.4, caption: 'Pip’s last call came from the falls.',
      orbit: .55, radio: [5198, 176, 4790],
    },
  ],
  3: [
    {
      seconds: 4, caption: 'The silver plane is back over the lagoon.',
      follow: stranger, start: -4, from: [15, 14, 27], to: [-16, 6, 22], fov: 40, routeSky: true,
    },
    {
      seconds: 4.5, caption: 'Nobody has kept up for long.',
      follow: pursuit, from: [-36, 12, 12], to: [-68, 9, 4], fov: 43, routeSky: true,
    },
    {
      seconds: 3.5, caption: 'Nobody at the club knows the pilot.',
      orbit: .78, follow: breakaway,
    },
  ],
  4: [
    {
      seconds: 5, caption: 'At sunset, you spot smoke on the horizon above the Caldera.',
      follow: wisp, from: [1180, 40, 1770], to: [935, 30, 1630], fov: 72, routeSky: true,
    },
    {
      seconds: 3, caption: 'The tower sends you out over the sea…',
      aim: [-3200, 72, 3990], from: [1620, 285, -485], to: [1120, 122, -390], fov: 48, routeSky: true,
    },
    {
      seconds: 4, caption: '…to check the route back to Copper Canyon.',
      orbit: -.95,
    },
  ],
  5: [
    {
      seconds: 3.5, caption: 'Ash has cut off the islands…',
      aim: [-5976, 157, 283], from: [169, 91, 151], to: [80, 48, 105], fov: 44,
      fog: { x: -5900, y: 194, z: 380 },
    },
    {
      seconds: 5, caption: '…so the club is counting on you to fly supplies through the fog.',
      aim: [-3550, 100, -2900], from: [-143, 44, 73], to: [-73, 10, 81], fov: 40,
      fog: { x: -3550, y: 137, z: -2900 },
    },
    {
      seconds: 3.5, caption: 'You’ll have a route of your own.',
      orbit: 1.25,
    },
  ],
  6: [
    {
      seconds: 3.5, caption: 'The night crew needs supplies too.',
      follow: iceLight, from: [-185, 86, 178], to: [-62, 44, 145], fov: 44,
    },
    {
      seconds: 4.5, caption: 'Watch for lights on the ice and flares over Polar Sound…',
      follow: flare, from: [54, -7, 62], to: [7, -12, 58], fov: 48,
    },
    {
      seconds: 4, caption: '…where the longest crossings come after dark.',
      orbit: 1.15,
    },
  ],
  7: [
    {
      seconds: 3.5, caption: 'The club’s airshow is back, and you’re invited to fly.',
      follow: arrival(0, 1, -820, 1420, -6230, 76), start: -1.75,
      from: [-42, 18, -36], to: [-15, 8, -25], fov: 46,
    },
    {
      seconds: 4, caption: 'Gather the pilots…',
      follow: arrival(5, -1, 360, 1340, -5680, 55), start: -2,
      from: [12, 5, 26], to: [34, 11, 22], fov: 44,
    },
    {
      seconds: 5, caption: '…for rehearsal in the Alpine Peaks.',
      orbit: -.95,
    },
  ],
  8: [
    {
      seconds: 4.5, caption: 'Six flights over the cape…',
      follow: capeJets, start: -18.5, from: [62, 28, -55], to: [66, 14, -15], fov: 44,
    },
    {
      seconds: 3.5, caption: '…to give the crowd a show.',
      aim: [7046, 19.4, -4821], from: [4, 2.2, 19], to: [3, .7, 8], fov: 45,
    },
    {
      seconds: 5.5, caption: 'By the last pass, every pilot you’ve met will be on your wing.',
      orbit: -.62,
    },
  ],
}

export function chapterOpening(s, save) {
  const chapter = missions[s.id]?.region.id
  if (chapter == null || s.lesson || s.attack || s.targetTime || save.records[s.id]) return
  if (missions[s.id].rescue && s.courseVersion !== missions[s.id].courseVersion) return
  if (s.id !== chapterFlights[chapter][0].id || save.tourIntros?.includes(chapter)) return
  // A launch can be parked. A trace can start before the clock ticks.
  if (s.time !== 0 || s.progress || s.penalty || s.crashes || s.done || s.takeoff || s.parkedTime || s.trace?.frames?.length) return
  return true
}

// Finish the turn even on a still or a skip when the guide must reach
// its station, or the runway, first light or climb must line up ahead.
const finishOrbit = (shot, pose) => shot.orbit != null && (shot.follow || pose.parked || missions[pose.id].lights || missions[pose.id].climb)
const stillProgress = (shot, pose) => finishOrbit(shot, pose) ? 1 : .5

// Keep the frame already on screen if the shot can freeze here.
export function openingHold({ shots, frame, pose }, reduced) {
  const last = shots.at(-1)
  if (frame?.shot === last && (frame.progress === 1 || !finishOrbit(last, pose))) return frame
  return shotPose(last, reduced ? stillProgress(last, pose) : 1, pose)
}

// Sample the same pose on every draw of a still, including after rotation.
export function openingShot(shots, time, reduced, pose) {
  for (const shot of shots) {
    if (time < shot.seconds) return shotPose(shot, reduced ? stillProgress(shot, pose) : time / shot.seconds, pose)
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
  const time = shot.orbit != null ? offset : (shot.start ?? 0) + progress * shot.seconds
  // Leave time for the chase camera to turn towards the river and
  // let the last pulse die away before the welcome.
  const phase = shot.orbit == null ? progress : (progress - .16) / .68
  const pulse = shot.radio && phase >= 0 && phase < 1 ? phase * 3 : undefined
  return { shot, progress, time, offset, pulse, focus: shot.follow?.focus(time, pose) }
}

// Broadcast from the lead plane, then echo the same signal upriver.
// These arcs are in world space so the camera can turn onto the bearing.
export function radioWaves(scene) {
  const waves = new Group()
  const arc = new RingGeometry(.957, 1, 24, 1, -.63, 1.26)
  for (const side of [0, Math.PI]) {
    for (let i = 0; i < 3; i++) {
      const wave = new Mesh(arc, new MeshBasicMaterial({
        color: 0xffefac, transparent: true, depthWrite: false, fog: false,
      }))
      wave.rotation.z = side
      wave.renderOrder = 2
      waves.add(wave)
    }
  }
  scene.add(waves)
  return (frame, camera) => {
    waves.visible = frame?.pulse != null
    if (!waves.visible) return
    if (frame.focus) waves.position.copy(frame.focus)
    else waves.position.fromArray(frame.shot.radio)
    waves.quaternion.copy(camera.quaternion)
    waves.children.forEach((wave, i) => {
      const age = frame.pulse % 1 - (i % 3) * .16
      wave.scale.setScalar((frame.focus ? 5 : 32) * (1 + age))
      wave.material.opacity = age > 0 && age < .68 ? Math.sin(Math.PI * age / .68) * .88 : 0
    })
  }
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
