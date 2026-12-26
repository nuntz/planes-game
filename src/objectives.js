import { volcano } from './caldera.js'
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
  const ceiling = lineCeiling(m, next)
  const belowGuide = m.guide && s.y < ceiling - 200
  s.miss = best > m.corridor || belowGuide ? 'Back to the line' : s.y > ceiling ? 'Too high' : ''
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
  if (s.phase === 'eruption') s.reveal = 0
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
    lift: clamp((g.y - s.y) * (s.drops && d > 460 ? 1.32 : 1.7) / d + (input.lift || 0) * 0.15, -0.65, 0.25),
    brake: d < 480 ? true : input.brake,
  }
}

export const signal = distance => clamp(1 - (distance - 78) / 900)
export const radioTarget = (s, m) => m?.radio || m?.finale && s.progress === 2 || m?.rescue && m.route[s.progress]?.contact
export const phaseCall = {
  lead: 'Your lead · Fly smoothly',
  cargo: 'Parcel away',
  eruption: 'Caldera eruption! All aircraft, return to base. Continue to Copper Narrows.',
  farewell: 'A wing wave! They’re off to the Caldera.',
  regroup: 'All three are with you. Welcome home!',
  pass: 'Fly low over Canyon Launchpad.',
  dive: 'The champion is diving. Stay low!',
  chase: 'There! Follow that silver plane.',
  final: 'Line up with the runway. Brake and descend.',
}

export const revealDuration = 5
export const loopRadius = 31
export const lineCeiling = (m, along) => linePoint(m, along).y + (m.margin ?? 100) - (m.closing || 0) * along / m.length
export const figureFinished = s => !s.spin && !s.arc

// Each demonstration has a lead-in, one complete figure and a response
// window. Once the player starts a figure, always let them finish it.
export function demonstration(s, m) {
  const figure = m.figures[s.progress]
  if (m.judged) return { figure, waiting: s.time - s.cueStart }
  const duration = figure === 'loop' ? 4.6 : 2.2
  const elapsed = s.time - s.cueStart - 1.4
  return { figure, duration, angle: 2 * Math.PI * clamp(elapsed / duration), waiting: elapsed - duration }
}

export function mirrorStep(s, m) {
  const { figure, waiting } = demonstration(s, m)
  if (waiting < 0) return
  if (!figureFinished(s)) {
    const started = s.arc ? s.arc.angle < 0.2 : s.rollStart >= s.time - 0.03
    if (started && (!m.judged || !s.copy)) {
      s.copy = s.arc ? s.arc.half ? 'immelmann' : 'loop' : 'roll'
      if (m.judged) s.entry = Math.abs(s.bank) + Math.abs(s.arc?.pitch ?? s.pitch)
    }
    return
  }
  if (!s.copy && waiting < 10) return
  s.matches.push(s.copy === figure)
  if (m.judged) {
    // Award a clean entry and recovery. A late response or a banked
    // exit still earns partial credit for the right figure.
    const error = s.entry + Math.abs(s.bank) + Math.abs(s.pitch) + .05 * Math.max(0, waiting - 6)
    s.marks.push(s.copy === figure ? clamp(1 - .7 * error, .25, 1) : 0)
    delete s.entry
  }
  delete s.copy
  s.cueStart = s.time
  s.progress++
  return true
}

// Pace the guide by the player's distance along the line. The route is
// recoverable after any detour and checkpoints need no second flight clock.
export function guidePose(s, m) {
  if (m.figures) {
    const { figure, angle, duration } = demonstration(s, m)
    const loop = figure === 'loop'
    const heading = s.heading
    // Allow the pilot to catch up as the leader turns back over the
    // top. At cruise the horizontal displacement is a circle in world space.
    const leadIn = clamp((s.time - s.cueStart) / 1.4)
    const radius = loopRadius
    const ahead = 90 + (loop ? radius * Math.sin(angle) +
      s.speed * duration * (leadIn - angle / (2 * Math.PI)) : 0)
    return { x: s.x + ahead * Math.sin(heading), z: s.z - ahead * Math.cos(heading),
      y: s.y + 7 + (loop ? radius * (1 - Math.cos(angle)) : 0),
      heading, pitch: loop ? angle : 0, bank: loop ? 0 : angle }
  }
  const along = m.length * s.progress / 100
  const reverse = m.guide === 'opposite'
  if (s.phase === 'farewell') {
    const t = s.time - s.phaseStart, heading = bearing(m.start, volcano)
    return { x: m.start.x + Math.sin(heading) * t * 82, z: m.start.z - Math.cos(heading) * t * 82,
      y: m.start.y + 18 + 8 * t, heading, pitch: 0.1, bank: 0.52 * Math.sin(t * 5) * clamp(3 - t) }
  }
  const trail = m.guide === 'trail'
  if (trail && along > 425 && along < m.length - 430) return
  const at = reverse ? m.length - along : along + (trail && along < 425 ? 88 + along * 0.45 : 106)
  const sample = offset => linePoint(m, clamp(at + (reverse ? -offset : offset), 0, m.length))
  const a = sample(-55), b = sample(55), p = sample(0)
  const heading = at >= m.length ? p.heading : bearing(a, b)
  const bank = at >= m.length ? 0 : turn(bearing(a, p) - bearing(p, b))
  return { ...p, y: p.y + (reverse ? 18 : 4), heading,
    pitch: Math.atan2(b.y - a.y, 110), bank: clamp(bank * 1.8, -0.65, 0.65) }
}

// The same drifting volumes drive the warning, time penalty and billows.
export function ashBanks(m, time) {
  return [0.18, 0.33, 0.51, 0.69, 0.82].map((fraction, i) => {
    const p = linePoint(m, fraction * m.length)
    const offset = (i % 2 ? 1 : -1) * (197 + 52 * Math.sin(time * 0.19 + i))
    return { x: p.x + Math.cos(p.heading) * offset, z: p.z + Math.sin(p.heading) * offset, y: p.y, radius: 136 }
  })
}
export const inAsh = (s, m, reduced) => ashBanks(m, reduced ? 0 : s.time).some(p => dist(s, p) < p.radius)
