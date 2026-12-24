import { bearing, clamp, dist, fields, mix, turn } from './world.js'

// Measure forward travel once. A loop, a retry or a shortcut across a
// bend can't earn the same metres again. The lead point moves continuously.
export function linePoint(m, along) {
  let a = m.start
  for (const b of m.route) {
    if (along <= b.along) {
      const t = (along - (a.along || 0)) / (b.along - (a.along || 0))
      return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t), heading: b.heading }
    }
    a = b
  }
  return a
}

export function skim(s, m) {
  const along = m.length * s.progress / 100
  let a = m.start, best = Infinity, next = along
  for (const b of m.route) {
    const start = a.along || 0
    if (start > along + m.corridor * 2) break
    if (b.along >= along) {
      const dx = b.x - a.x, dz = b.z - a.z
      const t = clamp(((s.x - a.x) * dx + (s.z - a.z) * dz) / (b.along - start) ** 2)
      const lateral = Math.hypot(s.x - a.x - t * dx, s.z - a.z - t * dz)
      if (lateral < best) {
        best = lateral
        next = mix(start, b.along, t)
      }
    }
    a = b
  }
  const point = linePoint(m, next)
  const ceiling = point.y + m.margin
  s.miss = best > m.corridor ? 'Back to the line' : s.y > ceiling ? 'Too high' : ''
  if (next <= along || best > m.corridor * 2 || next - along > m.corridor * 2) return
  // Count the missed metres as time, so a wide turn never ends a flight.
  if (s.miss) s.penalty += (next - along) / 25
  else s.lowMetres = (s.lowMetres || 0) + (next - along)
  s.progress = 100 * next / m.length
}

// Give a new pilot a little help following rising water and dune crests
// while they steer. Leave deliberate climbs, dives and aerobatics alone.
export function guideHeight(s, m, input) {
  if (s.arc || s.spin || Math.abs(input.lift || 0) > 0.45) return input
  const g = linePoint(m, m.length * s.progress / 100 + m.corridor * 1.65)
  if (Math.abs(turn(bearing(s, g) - s.heading)) > 0.9) return input
  const lift = clamp((g.y - s.y) * 1.4 / Math.max(40, dist(s, g)), 0, 0.55)
  return lift > (input.lift || 0) && lift > 0 ? { ...input, lift: lift + Math.min(0, input.lift || 0) } : input
}

export function beginPhase(s, m) {
  if (!m.event || s.phase || s.progress < (m.at ?? m.route.length)) return
  s.phase = m.event
  s.phaseStart = s.time
  if (s.phase === 'chase') s.follow = 0
  if (s.phase === 'final') s.field = m.region.id
  return 'phase'
}

// Cross the nose from the left, bank down the course and open the throttle
// only after the pilot has actually followed for ten seconds.
export function crossingPlane(s, m) {
  const origin = m.route[m.at - 1]
  const t = s.time - s.phaseStart
  const u = clamp(t / 5), run = Math.max(0, t - 5)
  const escape = Math.max(0, s.follow - 10)
  const angle = 0.76
  // If the pilot loses contact, circle over the island so they can
  // intercept again without a retry. Fly out on the tangent to escape.
  const radius = 480
  const path = 52 * (run - escape)
  const arc = Math.max(0, path - 1040) / radius
  const dash = 52 * escape + 30 * escape ** 2
  const along = 130 * u * u + Math.min(path, 1040) + radius * Math.sin(arc) + dash * Math.cos(arc)
  const across = radius * (1 - Math.cos(arc)) + dash * Math.sin(arc)
  const ahead = 185 + along * Math.cos(angle) - across * Math.sin(angle)
  const right = -105 + 260 * u - 130 * u * u + along * Math.sin(angle) + across * Math.cos(angle)
  const sin = Math.sin(origin.heading), cos = Math.cos(origin.heading)
  return {
    x: origin.x + ahead * sin + right * cos,
    z: origin.z - ahead * cos + right * sin,
    y: origin.y + 24 + escape ** 2 * 6,
    heading: origin.heading + Math.atan2(1 - u + u * Math.sin(angle), u * Math.cos(angle)) + arc,
    bank: 0.45 * (1 - u) - 0.52 * clamp(arc * 8) * clamp(1 - escape),
    pitch: Math.atan2(12 * escape, 52 + 60 * escape),
  }
}

export function finalAim(s) {
  const f = fields[s.field]
  const sign = Math.cos(s.heading) < 0 ? -1 : 1
  return { x: f.x, z: f.z + sign * 225, y: 20, field: s.field, heading: sign < 0 ? Math.PI : 0 }
}

// Capture a lined-up approach. Let the pilot pull away or override the
// correction. Contact, braking distance and rollout still use normal physics.
export function guideFinal(s, input, sky) {
  const g = finalAim(s)
  const d = dist(s, g)
  const angle = turn(bearing(s, g) - s.heading)
  if (d > 1450 || Math.abs(angle) > 0.5 || Math.abs(g.x - s.x) > 155 || input.boost || input.lift > 0.3)
    return input
  const cross = (sky?.windX || 0) * Math.cos(s.heading) / s.speed
  return {
    ...input,
    steer: clamp((input.steer || 0) * 0.45 + 2 * (angle - cross), -1, 1),
    lift: clamp((g.y - s.y) * 1.7 / d + (input.lift || 0) * 0.15, -0.65, 0.25),
    brake: d < 480 ? true : input.brake,
  }
}

export const signal = distance => clamp(1 - (distance - 78) / 900)
export const phaseCall = {
  dive: 'The champion is diving. Stay low!',
  chase: 'There! Follow that silver plane.',
  final: 'Line up with the runway. Brake and descend.',
}
