import { fogBanks, wingStation } from '../src/navigation.js'
import { demonstration } from '../src/objectives.js'
import { fleet } from '../src/planes.js'
import { turnRate } from '../src/dynamics.js'
import { target } from '../src/flight.js'
import { bearing, turn, dist, clamp, courseFor } from '../src/world.js'

export function control(s, destination) {
  // Unload and let the wings level before pulling back toward the target.
  if (s.stalled || s.unload) return { steer: 0, lift: 0, boost: true }
  const m = courseFor(s)
  if (m.runway && !s.phase && (s.parked || s.takeoff)) return { lift: 1, boost: true }
  let g = destination ?? (m.wing ? wingStation(s, target(s)).aim : target(s))
  if (m.survey) {
    const banks = fogBanks(s, m)
    const next = banks.find(p => p.x > s.x + 35)
    if (next) g = { ...next, z: m.start.z + 390 }
  }
  if (m.figures) {
    const { figure, waiting } = demonstration(s, m)
    return waiting >= 0.25 && !s.copy ? { [figure]: 1 } : {}
  }
  if (s.phase === 'farewell' || s.phase === 'regroup') return {}
  if (m.flyby) {
    // Aim just above each wing and hold course through the pass.
    g.y += 8
    g.z = Math.min(s.z - 65, g.z)
  }
  const d = dist(s, g)
  const course = turn(bearing(s, g) - s.heading)
  const incline = Math.asin(clamp((g.y - s.y) / d, -1, 1))
  const p = fleet[s.plane]
  const rate = turnRate(p, s.speed, 1.02, 1)
  const chase = m.kind === 3 && !m.wing || s.phase === 'chase'
  if (s.phase === 'final' && !s.joining) {
    if (s.parked) return {}
    const low = s.y < 32
    const approach = m.drops && s.z > 2040 ? Math.max(incline, -.028) : incline
    return {
      steer: low ? 0 : clamp(2 * course, -1, 1),
      lift: s.manual ? low ? -0.055 : 1.5 * approach : 0,
      brake: s.manual && d < 200 && s.speed > 48,
    }
  }
  return {
    steer: clamp((2.25 * course) / Math.max(0.65, rate), -1, 1),
    lift: clamp(1.65 * incline + (s.manual && m.corridor ? Math.abs(s.bank) * 0.09 : 0), -1, 1),
    boost: (g.action === 'boost' && d < 175) || (chase && d > 150 && s.charge > 0.1),
    roll: (g.action === 'roll' && d < 120 || m.finale && s.progress === 3 && d < 185) ? 1 : 0,
  }
}
