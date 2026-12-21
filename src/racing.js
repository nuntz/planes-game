import { language } from './i18n.js'
import { dist, flightSurface, missions, mix, turn } from './world.js'
import { windExposure, verticalWind } from './weather.js'
import { fleet } from './planes.js'

export const ringCourse = (m) => m && m.kind !== 1 && m.kind !== 3
export const goldSpeed = 68
export const sweetSpot = 0.3

// Both the gate sight and the flyby warning include wind drift.
export function groundVelocity(s, sky) {
  const speed = s.speed * Math.cos(s.pitch)
  const clearance = sky.speed ? s.y - flightSurface(s.x, s.z) : 0
  const exposure = windExposure(s, clearance)
  const x = speed * Math.sin(s.heading) + (exposure ? sky.windX * exposure : 0)
  const z = -speed * Math.cos(s.heading) + (exposure ? sky.windZ * exposure : 0)
  const y = s.speed * Math.sin(s.pitch) + (exposure ? verticalWind(sky, clearance) * exposure : 0)
  return { x, y, z }
}

export function aimAtGate(s, g, sky, radius) {
  const { x, y, z } = groundVelocity(s, sky)
  const nx = Math.sin(g.heading),
    nz = -Math.cos(g.heading)
  const sec = ((g.x - s.x) * nx + (g.z - s.z) * nz) / (x * nx + z * nz)
  if (!(sec > 0 && sec < 6)) return
  const point = { x: s.x + x * sec, y: s.y + y * sec, z: s.z + z * sec }
  return { point, centered: dist(point, g) <= radius * sweetSpot }
}

// Splits include penalties. A retry keeps earlier gates but breaks the chain.
export function checkpoint(s, offset) {
  const m = missions[s.id]
  s.splits ??= []
  s.splits[s.progress] = s.time + s.penalty
  if (!ringCourse(m)) return
  const perfect = offset <= m.radius * sweetSpot
  s.streak = perfect ? (s.streak || 0) + 1 : 0
  s.longest = Math.max(s.longest || 0, s.streak)
  s.perfect = (s.perfect || 0) + Number(perfect)
  s.refill = 0
  if (perfect) {
    s.centers ??= []
    s.centers.push(s.progress)
    // Reward precision with time on the throttle. Never change the pilot's
    // airspeed or fire boost for them as they line up the next turn.
    s.refill = Math.min(1 - s.charge, (5 + 5 * Math.min(3, s.streak)) / 100)
    s.charge += s.refill
    s.failed = false
  }
}

// Use the same opponent for the clock and every checkpoint. Roundup has
// splits but no ghost, so it can always use a complete personal record.
export function timingRecord(id, save, ghost) {
  const m = missions[id]
  const best = save.records[id]
  if (!m || best?.splits?.length !== m.goal || !best.splits.every(Number.isFinite)) return
  if (m.kind === 1 || save.pace === 'off' || (save.pace === 'best' && ghost)) return best
}

export function split(s, record) {
  const m = missions[s.id]
  const elapsed = s.splits[s.progress - 1]
  const best = record?.splits?.[s.progress - 1]
  if (best != null) return { label: 'Best', delta: elapsed - best }
  let length = 0
  for (let i = 0; i < s.progress; i++) length += dist(m.route[i - 1] || m.start, m.route[i])
  return { label: 'Gold', delta: elapsed - length / goldSpeed }
}

export function raceTime(seconds) {
  const ticks = Math.round(seconds * 100)
  return (
    Math.floor(ticks / 6000) +
    ':' +
    String(Math.floor(ticks / 100) % 60).padStart(2, '0') +
    (language === 'fr' ? ',' : '.') +
    String(ticks % 100).padStart(2, '0')
  )
}

// Keep the fastest splits and longest chain independently. A pilot can
// improve precision on a slower run without replacing their fastest ghost.
export function finishRace(s, records, result) {
  const previous = records[s.id]
  const faster = !previous || result.time < previous.time
  if (faster) {
    if (previous) s.improvement = previous.time - result.time
    records[s.id] = result
  }
  if (s.longest != null || previous?.longest != null)
    records[s.id].longest = Math.max(s.longest || 0, previous?.longest || 0)
  return faster
}

// Record in simulation time, independently of render rate. Keep a bounded
// number of samples even if the pilot goes exploring halfway round a race.
export function recordPose(s) {
  if (!ringCourse(missions[s.id]) || s.parked) return
  if (!s.trace) {
    if (s.time) return // A save from before recording was introduced.
    s.trace = { step: 20, frames: [] }
  }
  const trace = s.trace
  const tick = Math.round((s.time + s.penalty) * 100)
  const last = trace.frames.at(-1)
  if (last && tick - last[0] < trace.step && !s.done && last[8] === s.penalty) return
  if (trace.frames.length >= 1600) {
    trace.frames = trace.frames.filter((_, i) => i % 2 === 0)
    trace.step *= 2
  }
  trace.frames.push([
    tick,
    Math.round(s.x * 4),
    Math.round(s.y * 4),
    Math.round(s.z * 4),
    Math.round(s.heading * 1000),
    Math.round(s.pitch * 1000),
    Math.round((s.bank + s.roll) * 1000),
    s.plane,
    s.penalty,
  ])
}

export function replayPose(frames, seconds) {
  const tick = seconds * 100
  if (tick < frames[0][0] || tick > frames.at(-1)[0]) return
  let low = 0,
    high = frames.length - 1
  while (high - low > 1) {
    const mid = (low + high) >> 1
    if (frames[mid][0] <= tick) low = mid
    else high = mid
  }
  const a = frames[low],
    b = frames[high]
  // Never draw a shortcut from a crash site to the respawn point.
  if (a[8] !== b[8]) return
  const t = (tick - a[0]) / (b[0] - a[0] || 1)
  const position = (i) => mix(a[i], b[i], t) / 4
  const angle = (i) => a[i] / 1000 + turn((b[i] - a[i]) / 1000) * t
  return {
    x: position(1),
    y: position(2),
    z: position(3),
    heading: angle(4),
    pitch: angle(5),
    bank: angle(6),
    plane: a[7],
  }
}

// Keep optional recordings separate so saving progress never rewrites the
// whole fleet of ghosts. A missing or out-of-date replay falls back to gold.
export const ghostKey = (id) => 'planes.ghost.v1.' + id
export function saveGhost(s, storage) {
  if (!s.trace?.frames.length) return
  try {
    ;(storage ?? localStorage).setItem(
      ghostKey(s.id),
      JSON.stringify({ time: s.time + s.penalty, frames: s.trace.frames }),
    )
  } catch {
    // The record and rewards still work if the browser has no space for a replay.
  }
}

export function loadGhost(id, record, storage) {
  if (!ringCourse(missions[id]) || !record) return
  try {
    const ghost = JSON.parse((storage ?? localStorage).getItem(ghostKey(id)))
    if (ghost?.time === record.time && validFrames(ghost.frames) && ghost.frames.length >= 2)
      return ghost.frames
  } catch {
    // Private storage may be disabled.
  }
}

export function validFrames(frames) {
  return (
    Array.isArray(frames) &&
    frames.length <= 1600 &&
    frames.every((f, i) => {
      if (!Array.isArray(f) || f.length !== 9 || !f.every(Number.isFinite)) return false
      if (!Number.isInteger(f[7]) || !fleet[f[7]]) return false
      const tick = f[0] - f[8] * 100
      const prev = frames[i - 1]
      return tick >= 0 && (!prev || (f[8] >= prev[8] && tick >= prev[0] - prev[8] * 100))
    })
  )
}
