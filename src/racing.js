import { tickWeather } from './weather.js'
import { language } from './i18n.js'
import { bearing, dist, courseFor, missions, mix, turn } from './world.js'
import { flyStep } from './dynamics.js'
import { fleet } from './planes.js'

// Mixed flights can show gold gates without scheduling a ghost past the
// change of objective. School drills also have gates but no numbered kind.
export const hasRings = m => m && !m.sites && !m.figures && !m.corridor && !m.flyby && m.kind !== 1 && m.kind !== 3
export const ringCourse = m => hasRings(m) && !m.event && !m.rescue
// Weather changes both paths. Keep separate ghost namespaces, including legacy v5/v6.
export const flightModel = 8
export const modelFor = (manual) => manual ? flightModel : 7
export const recordsFor = (save) => save.manual ? save.manualRecords ?? {} : save.records
export const thermalKey = save => save.manual ? 'manualThermalBest' : 'thermalBest'
export const flybyKey = (save) => save.manual ? 'manualFlybyBest' : 'flybyBest'

// Use the mode actually flown on each tick, including after a reload. A
// mixed flight can still unlock an aircraft, but cannot replace either best.
export function trackModel(s) {
  const model = modelFor(s.manual)
  if (s.delivery ? !s.delivery.elapsed && !s.delivery.departed : !s.time && !s.penalty) s.model = model
  if (s.model !== model) s.unranked = true
  if (s.unranked) {
    delete s.targetTime
    if (s.delivery) delete s.delivery.targetTime
  }
}

export const sweetSpot = 0.3

// Firefly with well-timed boost averages 80–86 m/s over the campaign.
// Allow for climbing and re-accelerating after each change of direction.
// The clock, ghost and score all use the same cumulative leg times.
const schedules = new WeakMap()
function schedule(m) {
  if (schedules.has(m)) return schedules.get(m)
  let time = 0,
    previous = m.start,
    heading = m.hd
  const splits = m.route.map((gate) => {
    const course = bearing(previous, gate)
    const corner = turn(course - heading)
    const climb = Math.max(0, gate.y - previous.y)
    time += dist(previous, gate) / (m.kind === 1 ? 73 : 76) + 0.95 * corner ** 2 + climb / 170
    previous = gate
    heading = course
    return time
  })
  schedules.set(m, splits)
  return splits
}
export const goldSplit = (m, index) => schedule(m)[index]
export function goldTime(m) {
  if (m.par) return m.par
  if (m.lights) return m.length / 61
  if (m.figures) return 85
  if (m.event === 'eruption') return schedule(m).at(-1) * 1.14
  if (m.event === 'pass') return schedule(m).at(-1) + 16
  if (m.diversion) return goldSplit(m, m.at - 1) + 33
  if (m.guide) return m.length / 67 + (m.event === 'final' ? 30 : 8)
  if (m.corridor) return m.length / (m.corridor < 60 ? 48 : 70)
  if (m.flyby) return 62
  if (m.event === 'chase') return goldSplit(m, m.at - 1) + 15
  if (m.kind === 3) return m.goal * 1.12 + 6
  return schedule(m).at(-1) + (m.event === 'final' ? 27 : 0)
}
// The field responds to the player like the dune champion, but each pilot
// also keeps an individual pace. Compare the very same clocks at each gate.
export const fieldClock = (s, i) => mix(s.time, s.rivalTime ?? 0, .25) * (1 - i * .032)

export function racePlace(s, m) {
  const split = goldSplit(m, s.progress - 1)
  const count = missions[43].goal
  let place = 1
  while (place <= count && fieldClock(s, place - 1) > split) place++
  return place + ' / ' + (count + 1)
}

export const silverTime = (m) => (m.kind === 3 ? m.goal * 1.45 + 10 : goldTime(m) * 1.4)

// Hold current controls. Advance a private weather clock and the same
// integrator as live flight without changing the flight or its contract.
export function predictFlight(s, sky, seconds, crossing) {
  const next = { ...s, arc: s.arc && { ...s.arc } }
  const input = s.stick || {}
  const wind = sky && { ...sky }
  const job = s.delivery?.wind && { ...s.delivery, wind: { ...s.delivery.wind } }
  const dt = 1 / 30
  let from = crossing(next, 0)
  for (let i = 1; i <= seconds / dt; i++) {
    const { x, y, z } = next
    next.time += dt
    next.shield = Math.max(0, next.shield - dt)
    if (wind?.weatherTime != null) {
      tickWeather(wind, dt, wind, job)
      if (job) job.elapsed += dt
    } else if (wind?.speed && wind.driftX != null) {
      wind.driftX += wind.windX * dt
      wind.driftZ += wind.windZ * dt
    }
    flyStep(next, input, dt, wind)
    const to = crossing(next, i * dt)
    if (from * to <= 0 && from !== to) {
      const u = from / (from - to)
      next.x = mix(x, next.x, u)
      next.y = mix(y, next.y, u)
      next.z = mix(z, next.z, u)
      next.time = s.time + (i - 1 + u) * dt
      return next
    }
    from = to
  }
}

export function aimAtGate(s, g, sky, radius) {
  if (s.parked || s.takeoff) return
  const nx = Math.sin(g.heading),
    nz = -Math.cos(g.heading)
  const side = (p) => (g.x - p.x) * nx + (g.z - p.z) * nz
  if (Math.abs(side(s)) > (fleet[s.plane].topSpeed + (sky?.speed || 0)) * 6) return
  const hit = predictFlight(s, sky, 6, side)
  if (!hit) return
  const point = { x: hit.x, y: hit.y, z: hit.z }
  const offset = dist(point, g)
  return { point, offset, centered: offset <= radius * sweetSpot }
}

// Splits include penalties. A retry keeps earlier gates but breaks the chain.
export function checkpoint(s, offset) {
  const m = courseFor(s)
  s.splits ??= []
  s.splits[s.progress] = s.time + s.penalty
  if (!hasRings(m)) return
  // Joining a moving plane already requires a close pass. Reward the
  // intercept without asking the pilot to fly through the other plane.
  const perfect = m.route[s.progress]?.contact || offset <= m.radius * sweetSpot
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
export function timingRecord(id, save, ghost, m = missions[id]) {
  const best = recordsFor(save)[id]
  if (
    !m ||
    best?.model !== modelFor(save.manual) ||
    best.courseVersion !== m.courseVersion ||
    best.splits?.length !== (m.at ?? m.route.length) ||
    !best.splits.every(Number.isFinite)
  )
    return
  if (!ringCourse(m) || save.pace === 'off' || (save.pace === 'best' && ghost)) return best
}

export function split(s, record) {
  const m = courseFor(s)
  const elapsed = s.splits[s.progress - 1]
  const best = record?.splits?.[s.progress - 1]
  if (best != null) return { label: 'Best', delta: elapsed - best }
  return { label: 'Gold', delta: elapsed - goldSplit(m, s.progress - 1) }
}

export function raceTime(seconds) {
  const ticks = Math.round(seconds * 100)
  return (
    Math.floor(ticks / 6000) +
    ':' +
    String(Math.floor(ticks / 100) % 60).padStart(2, '0') +
    (language !== 'en' ? ',' : '.') +
    String(ticks % 100).padStart(2, '0')
  )
}

// Keep the fastest splits and longest chain independently. A pilot can
// improve precision on a slower run without replacing their fastest ghost.
export function finishRace(s, records, result) {
  const previous = records[s.id]
  const comparable = previous && previous.model === result.model && previous.courseVersion === result.courseVersion
  const faster = !comparable || (result.grade != null ? result.grade > previous.grade : result.matched != null
    ? result.matched > previous.matched : result.time < previous.time)
  if (faster) {
    if (!comparable && previous) s.firstModelFinish = true
    if (comparable && result.matched == null && result.grade == null) s.improvement = previous.time - result.time
    if (previous?.stars) result.stars = Math.max(result.stars, previous.stars)
    records[s.id] = result
  }
  const longest = previous?.courseVersion === result.courseVersion ? previous?.longest : undefined
  if (s.longest != null || longest != null)
    records[s.id].longest = Math.max(s.longest || 0, longest || 0)
  return faster
}

// save.records also holds shared campaign progress for older saves and unlocks.
// A first manual or mixed finish adds stars without inventing an assisted time.
export function finishMission(s, save, result) {
  if (courseFor(s)?.survey && !s.attack) save.supplyPath = s.path
  const records = s.manual ? (save.manualRecords ??= {}) : save.records
  if (!s.unranked && !records[s.id]) s.firstModelFinish = true
  // An old link can still unlock a plane, but cannot displace a new best.
  const previous = records[s.id]
  if ((previous?.courseVersion ?? 1) > (s.courseVersion ?? 1)) s.unranked = true
  // Mixed and ringless courses have no pace ghost. Keep the prior time and
  // splits with its recording, including across subsequent improvements.
  if (!s.unranked && s.courseVersion >= 3 && previous?.time != null)
    result.previous = previous.courseVersion === s.courseVersion ? previous.previous : previous
  const faster = !s.unranked && finishRace(s, records, result)
  const progress = save.records[s.id] ??= {}
  progress.stars = Math.max(progress.stars ?? 0, result.stars)
  return faster
}

// Record in simulation time, independently of render rate. Keep a bounded
// number of samples even if the pilot goes exploring halfway round a race.
export function recordPose(s) {
  if (!ringCourse(courseFor(s)) || s.parked) return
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

// At the end of an Immelmann the same attitude changes Euler coordinates
// by half a turn on all three axes. Interpolate on the incoming branch.
export function interpolateAttitude(a, b, t) {
  let { heading, pitch, bank } = b
  if (Math.cos(heading - a.heading) < 0 && Math.cos(pitch - a.pitch) < 0) {
    heading += Math.PI
    pitch = Math.PI - pitch
    bank += Math.PI
  }
  return {
    heading: a.heading + turn(heading - a.heading) * t,
    pitch: a.pitch + turn(pitch - a.pitch) * t,
    bank: a.bank + turn(bank - a.bank) * t,
  }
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
  const angles = (f) => ({ heading: f[4] / 1000, pitch: f[5] / 1000, bank: f[6] / 1000 })
  return {
    x: position(1),
    y: position(2),
    z: position(3),
    ...interpolateAttitude(angles(a), angles(b), t),
    plane: a[7],
  }
}

// Keep optional recordings separate so saving progress never rewrites the
// whole fleet of ghosts. A missing or out-of-date replay falls back to gold.
export const ghostKey = (id, model = modelFor(false), version) =>
  'planes.ghost.v' + model + '.' + id + (version === 3 ? '.course3' : '')
export function saveGhost(s, storage) {
  if (s.unranked || s.model !== modelFor(s.manual) || !s.trace?.frames.length) return
  try {
    ;(storage ?? localStorage).setItem(
      ghostKey(s.id, s.model, s.courseVersion),
      JSON.stringify({ time: s.time + s.penalty, frames: s.trace.frames }),
    )
  } catch {
    // The record and rewards still work if the browser has no space for a replay.
  }
}

export function replayRecord(record) {
  while (record?.previous) record = record.previous
  return record
}
export function loadGhost(id, record, storage) {
  if (![modelFor(false), flightModel].includes(record?.model) || !ringCourse(courseFor({ id, courseVersion: record.courseVersion }))) return
  try {
    const ghost = JSON.parse((storage ?? localStorage).getItem(ghostKey(id, record.model, record.courseVersion)))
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
