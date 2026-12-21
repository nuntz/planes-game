import { laneWidth } from './routes.js'

// Distances are measured along each piece of track. Trains can take the
// branch on alternate trips without changing the speed or car spacing.
const wrap = (d, length) => ((d % length) + length) % length

export function diversion(route) {
  const branch = route.branch
  const { from, to } = branch.join
  const extra = branch.length - (to - from)
  const length = route.length + extra
  function at(distance, lane = 0) {
    const d = wrap(distance, length)
    if (d < from) return route.at(d, lane)
    if (d < from + branch.length) return branch.at(d - from, lane)
    return route.at(d - extra, lane)
  }
  return { at, length, extra, kind: route.kind }
}

// Integrate constant acceleration, cruise, braking and a station stop.
// Compute phase from the flight clock so distant trains need no simulation.
function leg(length, speed, ramp, wait) {
  const travel = length / speed + ramp
  function distance(t) {
    if (t < ramp) return (speed * t * t) / (2 * ramp)
    if (t < travel - ramp) return speed * (t - ramp / 2)
    return length - (speed * Math.max(0, travel - t) ** 2) / (2 * ramp)
  }
  return { distance, period: travel + wait }
}

export function timetable(route) {
  const steam = route.kind === 'steam'
  const platform = steam ? 1225 : 1785
  const stop = platform + (steam ? 34 : 45)
  const speed = steam ? 14 : 18
  const ramp = steam ? 13 : 18
  const wait = steam ? 8 : 13
  const branch = diversion(route)
  const first = leg(route.length, speed, ramp, wait)
  const second = leg(branch.length, speed, ramp, wait)
  const period = first.period + second.period
  const phase = ((steam ? 33 : 447) + route.length - stop) / speed + ramp / 2
  function trip(time) {
    const t = wrap(time + phase, period)
    // The route coordinate jumps at a change of line. Keep the crank
    // angle continuous through both joins, even when seeking backwards.
    const laps = Math.floor((time + phase) / period) * (route.length + branch.length)
    const main = t < first.period
    const run = main ? first.distance(t) : second.distance(t - first.period)
    return {
      way: main ? route : branch,
      d: stop + (main ? 0 : branch.extra) + run,
      distance: laps + (main ? 0 : route.length) + run,
    }
  }
  return { platform, period, trip }
}

// Double-ended diesel sets shuttle between two termini via a local halt.
// The train stays on the same track and changes driving ends at rest.
export function shuttle(route) {
  const stops = [52, route.service.middle, route.length - 52]
  const calls = [0, 1, 2, 1, 0]
  const legs = calls.slice(1).map((to, i) => {
    const start = stops[calls[i]],
      delta = stops[to] - start
    return { ...leg(Math.abs(delta), 16, 12, to === 1 ? 6 : 10), start, sign: Math.sign(delta) }
  })
  const period = legs.reduce((sum, l) => sum + l.period, 0)
  function trip(time) {
    let t = wrap(time + period * 0.255, period)
    for (const l of legs) {
      if (t <= l.period) return { d: l.start + l.sign * l.distance(t), sign: l.sign }
      t -= l.period
    }
  }
  return { stops, period, trip }
}

// A broad, paved turning head at each end lets traffic change lanes on
// a continuous arc. Spend twice as long per metre through the hairpin.
export const turnApproach = 24
export function returnTrip(route) {
  const radius = 8,
    lane = laneWidth / 2,
    approach = turnApproach
  const half = route.length + 2 * Math.PI * radius
  function at(s) {
    const d = wrap(s, half * 2)
    const sign = d < half ? 1 : -1
    const along = d % half
    const turn = Math.max(0, along - route.length) / (2 * radius)
    const edge = Math.min(along, route.length - along)
    const t = Math.max(0, Math.min(1, 1 - edge / approach))
    const width = lane + (radius - lane) * t * t * (3 - 2 * t)
    const p = route.at(sign > 0 ? along : route.length - along, -sign * width * Math.cos(turn))
    p.x += sign * radius * Math.sin(turn) * Math.sin(p.yaw)
    p.z += sign * radius * Math.sin(turn) * Math.cos(p.yaw)
    const flare = ((along < route.length / 2 ? 1 : -1) * (radius - lane) * 6 * t * (1 - t)) / approach
    p.yaw += (sign < 0 ? Math.PI : 0) + turn + Math.atan(flare)
    p.slope *= sign * (1 - t)
    return p
  }
  return { at, length: half * 2, kind: 'road' }
}
