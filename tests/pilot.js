import { fleet } from '../src/planes.js'
import { turnRate } from '../src/dynamics.js'
import { target } from '../src/flight.js'
import { bearing, turn, dist, clamp, missions } from '../src/world.js'

export function control(s) {
  // Unload and let the wings level before pulling back toward the target.
  if (s.stalled || s.unload) return { steer: 0, lift: 0, boost: true }
  const g = target(s),
    d = dist(s, g)
  const course = turn(bearing(s, g) - s.heading)
  const incline = Math.asin(clamp((g.y - s.y) / d, -1, 1))
  const p = fleet[s.plane]
  const rate = turnRate(p, s.speed, 1.02, 1)
  const chase = missions[s.id].kind === 3
  return {
    steer: clamp((2.25 * course) / Math.max(0.65, rate), -1, 1),
    lift: clamp(1.65 * incline, -1, 1),
    boost: (g.action === 'boost' && d < 175) || (chase && d > 150 && s.charge > 0.1),
    roll: g.action === 'roll' && d < 120 ? 1 : 0,
  }
}
