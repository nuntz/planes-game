import { clamp, dist, mix } from './math.js'
import { courseFor } from './world.js'
import { interpolateAttitude, ringCourse } from './racing.js'
import { fleet } from './planes.js'
import { daylight, dayLength } from './weather.js'

// Both sources provide an absolute pose at any time. No physics, input,
// checkpoint or traffic updates are needed to seek, even backwards.
function clip(frames, splits) {
  const start = frames[0].at
  const duration = frames.at(-1).at - start
  if (!(duration > 0)) return
  function sample(seconds) {
    const at = seconds >= duration ? frames.at(-1).at : start + Math.max(0, seconds)
    let low = 0,
      high = frames.length
    while (high - low > 1) {
      const mid = (low + high) >> 1
      if (frames[mid].at <= at) low = mid
      else high = mid
    }
    const a = frames[low],
      b = frames[high]
    if (!b || b.cut || at === a.at) return { ...a }
    const u = (at - a.at) / (b.at - a.at)
    const pose = { ...a, at }
    for (const key of ['x', 'y', 'z', 'speed', 'time', 'travel', 'clock', 'parkedTime'])
      pose[key] = mix(a[key], b[key], u)
    Object.assign(pose, interpolateAttitude(a, b, u))
    if (a.sky) {
      const sky = (pose.sky = { ...a.sky })
      const delta = (b.sky.dayTime - sky.dayTime + dayLength) % dayLength
      daylight((sky.dayTime + delta * u) % dayLength, sky)
      for (const key of ['driftX', 'driftZ', 'windTravel', 'cloud', 'rain', 'wetness', 'mist'])
        sky[key] = mix(sky[key], b.sky[key], u)
    }
    return pose
  }
  const mission = courseFor(frames[0])
  const rings =
    ringCourse(mission) &&
    (!splits || (Array.isArray(splits) && splits.length === mission.goal && splits.every(Number.isFinite)))
  return {
    duration,
    rings,
    sample(seconds) {
      const pose = sample(seconds)
      if (rings && splits) {
        pose.progress = 0
        while (splits[pose.progress] <= pose.time + pose.penalty) pose.progress++
      }
      return pose
    },
  }
}

// Ghosts store quarter metres, milliradians and a centisecond race
// clock. Cut out penalty time and never interpolate through a respawn.
export function ghostClip(frames, id, splits = [], courseVersion) {
  if (!frames?.length) return
  const poses = []
  for (const [tick, x, y, z, heading, pitch, bank, plane, penalty] of frames) {
    const at = (tick - Math.round(penalty * 100)) / 100
    const previous = poses.at(-1)
    if (at < 0 || (previous && at < previous.at)) return
    const cut = previous && (previous.penalty !== penalty || previous.plane !== plane)
    const pose = {
      id,
      courseVersion,
      at,
      time: at,
      clock: at,
      parkedTime: 0,
      plane,
      penalty,
      cut,
      x: x / 4,
      y: y / 4,
      z: z / 4,
      heading: heading / 1000,
      pitch: pitch / 1000,
      bank: bank / 1000,
      roll: 0,
      speed: fleet[plane].speed,
      travel: 0,
    }
    if (previous && !cut && at > previous.at) {
      pose.speed = previous.speed = clamp(dist(previous, pose) / (at - previous.at), 0, 125)
      pose.boost = pose.speed > fleet[plane].speed + 10
    }
    poses.push(pose)
  }
  return clip(poses, splits)
}

// A rolling minute of rendered poses also covers takeoffs, free flight,
// lessons and deliveries. Keep this entirely out of the serialized save.
export function flightRecorder() {
  let flight, cut = false, frames = []
  // A school retry starts a fresh approach on the same clock. Keep
  // the miss in the clip but never interpolate through the reset.
  function retry(next) {
    flight = next
    cut = true
  }
  function record(s, sky, clock, finish, passes) {
    if (flight !== s) {
      flight = s
      cut = false
      frames = []
    }
    const last = frames.at(-1)
    const at = s.time + (s.parkedTime || 0)
    if (last && (at <= last.at || (at - last.at < 0.075 && !s.done))) return
    const { altitude, heading, pitch, bank, travel } = s.gear
    const frame = {
      id: s.id,
      lesson: s.lesson?.drill ? { drill: s.lesson.drill } : undefined,
      field: s.lesson?.drill === 'final' ? s.field : undefined,
      courseVersion: s.courseVersion,
      run: s.run,
      phase: s.phase, phaseStart: s.phaseStart, reveal: s.reveal,
      progress: s.progress,
      at,
      clock,
      passes,
      finish,
      sky: { ...sky },
      time: s.time,
      parkedTime: s.parkedTime || 0,
      x: s.x,
      y: altitude,
      z: s.z,
      heading,
      pitch,
      bank,
      roll: 0,
      travel,
      speed: s.speed,
      cell: s.cell,
      plane: s.plane,
      boost: s.boost,
      condensedAt: s.condensedAt,
      parked: s.parked,
      takeoff: s.takeoff,
      afloat: s.afloat,
      crashes: s.crashes,
      penalty: s.penalty,
    }
    frame.cut =
      last &&
      (cut || last.crashes !== s.crashes ||
        last.penalty !== s.penalty ||
        last.plane !== s.plane ||
        dist(frame, last) > 130 * (at - last.at) + 3)
    cut = false
    frames.push(frame)
    while (at - frames[0].at > 60) frames.shift()
  }
  return { record, retry, recent: () => (frames.length > 1 ? clip(frames.slice()) : undefined) }
}
