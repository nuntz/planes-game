import { clamp, turn, mix, dist, height, fields, runwaySize } from './world.js'
import { fleet } from './planes.js'
import { lowPassGate } from './contracts.js'
import { release } from './navigation.js'

export const programme = [
  'Fly through the gold ring', 'Skim the water', 'Follow the bearing',
  'Roll', 'Low flight', 'Auto-drop · Level below 125 m', 'Fly over the light', 'Level your wings',
]
export const gradeStars = grade => grade >= 85 ? 3 : grade >= 55 ? 2 : 1

export function grade(s, m) {
  const slots = s.formation
  const held = slots?.elapsed ? slots.held / slots.elapsed : 0
  const figures = (s.marks?.reduce((sum, mark) => sum + mark, 0) ?? 0) / m.goal
  const value = m.judged ? (slots ? (figures + held) / 2 : figures)
    : m.climb ? s.liftGain / 118
    : m.lake ? .55 * (s.perfect || 0) / m.route.length + .45 * s.pullout
    : m.finale ? .6 * held + .4 * s.beats / programme.length
    : slots ? held : s.pullout
  return Math.round(clamp(value - .08 * s.crashes) * 100)
}

// Each row has a little less turning authority. Use the same displacement
// for scoring and drawing, even after a reload or between rendered frames.
const spread = (drift, row) => drift * (1 + .18 * (row - 1))
export function trackFormation(s, m, before, dt) {
  const f = s.formation
  if (!f || !dt || s.phase === 'final') return
  if (m.rescue && (s.time - s.swapTime < 6 || s.progress === m.goal - 1)) {
    f.drift *= Math.exp(-dt)
    return
  }
  // A called aerobatic arc is coordinated, including the half-roll reversal.
  const arc = s.arc || before.arc
  const yaw = arc ? 0 : turn(s.heading - before.heading) / dt
  const pitch = arc ? 0 : (s.pitch - before.pitch) / dt
  const force = Math.max(Math.abs(yaw) / .44, Math.abs(pitch) / .95, Math.abs(s.bank) / .65)
  const wide = clamp((force - .48) * 1.5)
  f.drift = mix(f.drift, wide, 1 - Math.exp(-dt * (wide > f.drift ? 4 : .85)))
  f.elapsed += dt
  const count = m.escorts ?? 1
  let inPlace = 0
  for (let i = 0; i < count; i++)
    if (spread(f.drift, 1 + (i >> 1)) < .33) inPlace++
  f.held += dt * inPlace / count
  if (m.rescue) {
    s.miss = inPlace ? '' : 'Turn gently to keep Pip close'
    if (!inPlace) s.penalty += dt * .5
  }
}

export function displayPose(s, m, i) {
  const row = 1 + (i >> 1), sign = i % 2 ? 1 : -1
  const final = s.phase === 'final'
  const settle = final ? clamp((s.time - s.phaseStart) / 5) : 0
  // Pip stays closer than a display team, even when slipping out of position.
  const drift = spread(s.formation?.drift || 0, row) * (1 - settle) * (m.rescue ? .32 : 1)
  const approach = final ? clamp((150 - s.y) / 110) : 0
  const departure = m.runway ? clamp((48 - s.y) / 27) : 0
  const peel = i && final ? clamp((s.time - s.phaseStart - row * .5) / 7) : 0
  // The white sidelines are only 16 m from centre. Stagger the two
  // departing aircraft and Silver on landing to clear the lead's wings.
  const runway = Math.max(departure, !i ? approach : 0)
  const spacing = m.rescue ? 16 * fleet[s.plane].modelScale : m.exchange ? 21 : row * 19
  const side = sign * mix(spacing + drift * 13 + peel * peel * 160, 9, runway)
  const aft = mix((m.exchange ? 12 : m.rescue ? 3 : row * 6) + drift * 21 - peel * 110, final ? 14 : 10, runway)
  const angle = s.heading + (s.arc?.twist ?? 0) * Math.PI
  const sin = Math.sin(angle), cos = Math.cos(angle)
  let x = s.x + cos * side - sin * aft
  if (runway && fields[s.field]) {
    // A manual touchdown can be off centre. Keep the wingtip inside
    // the paint even if Silver has to follow directly behind the lead.
    const centre = fields[s.field].x
    const infield = clamp(x, centre - 10, centre + 10)
    const near = clamp(2 - Math.abs(s.x - centre) / (runwaySize.width / 2))
    x = mix(x, infield, runway * near)
  }
  const z = s.z + sin * side + cos * aft
  const wheels = Math.max(departure, approach)
  const altitude = s.parked && s.speed ? s.gear?.altitude ?? s.y : s.y
  const y = mix(s.y + row * 1.5 + drift * 6 + peel * peel * 95, altitude, wheels)
  return { x, z, y: Math.max(y, height(x, z) + 2), heading: s.heading + sign * peel * .9,
    pitch: mix(s.pitch, s.parked && !s.speed ? 0 : s.gear?.pitch ?? s.pitch, wheels) + peel * .26,
    // Traffic uses mesh rotations. Follow the leader's bank in the
    // rescue, but don't ask a lost pilot to copy aerobatics.
    bank: m.rescue ? -clamp(s.bank, -.65, .65) : s.bank + s.roll - sign * peel * .7 }
}

// Store the contact in pilot coordinates so the joining plane eases
// back from its actual position, including after an interruption.
export function handover(s, g) {
  const sin = Math.sin(s.heading), cos = Math.cos(s.heading)
  s.formation = { elapsed: 0, held: 0, drift: 0 }
  s.swap = { side: (g.x - s.x) * cos + (g.z - s.z) * sin,
    ahead: (g.x - s.x) * sin - (g.z - s.z) * cos, rise: g.y - s.y,
    yaw: turn(g.heading - s.heading), bank: g.bank, pitch: g.pitch }
}

export function joinPose(s, m, leaving = false) {
  const g = displayPose(s, m, 0)
  if (m.rescue && s.progress === m.goal - 1) {
    // With the strip in sight, Pip rocks the wings and slips ahead.
    // Pace the wave by distance so it plays on every approach.
    const u = clamp((s.z - m.route.at(-2).z) / 520)
    const ahead = 85 * u * u * (3 - 2 * u)
    g.x += ahead * Math.sin(s.heading)
    g.z -= ahead * Math.cos(s.heading)
    g.y = Math.max(height(g.x, g.z) + 15, g.y - .25 * ahead)
    g.bank += .55 * Math.sin(4 * Math.PI * u) * Math.sin(Math.PI * u)
    return g
  }
  const age = s.time - (s.swapTime ?? s.phaseStart)
  const u = clamp((age - (m.relief ? 2 : 0)) / 6)
  const blend = u * u * (3 - 2 * u)
  const from = s.swap ?? { side: -43, ahead: 60, rise: 17, yaw: .18, bank: .38, pitch: -.12 }
  const sin = Math.sin(s.heading), cos = Math.cos(s.heading)
  if (leaving) {
    const d = age ** 2
    return { x: g.x - 5 * d * cos + 9 * age * sin, z: g.z - 5 * d * sin - 9 * age * cos,
      y: g.y + 2 * d, heading: g.heading - Math.atan(.22 * age), bank: g.bank + .8 * clamp(age), pitch: g.pitch + .06 * age }
  }
  // Arrive from high on the left, initially outside the chase camera.
  const side = m.relief ? -30 - 24 * Math.max(0, 3 - age) ** 2 : from.side - 15 * Math.sin(Math.PI * u)
  return { x: mix(s.x + side * cos + from.ahead * sin, g.x, blend),
    z: mix(s.z + side * sin - from.ahead * cos, g.z, blend), y: mix(s.y + from.rise, g.y, blend),
    heading: g.heading + from.yaw * (1 - blend), bank: mix(from.bank, g.bank, blend),
    pitch: mix(from.pitch, g.pitch, blend) }
}

export function pullOut(s, pass) {
  const mid = pass.markers[1].y
  s.pullout = clamp(1 - Math.abs(s.y - mid) / 100 - Math.abs(s.pitch) * .65 - Math.abs(s.bank) * .65)
}

// The player can miss a beat and still land. Only the approach requires
// lining up closely. Reuse the regular release and low-pass tolerances.
export function displayStep(s, m, sky, level) {
  const i = s.progress, g = m.route[i]
  const range = Math.hypot(s.x - g.x, s.z - g.z)
  if (m.lowPass) {
    s.miss = s.y > m.lowPass.ceiling ? 'Too high' : ''
    s.progress = lowPassGate(s, m.lowPass, i)
    if (s.progress === m.goal) {
      pullOut(s, m.lowPass)
      s.pullout *= clamp(1 - Math.abs(s.x - g.x) / 80)
    }
    return
  }
  if (m.finale) {
    const drop = i === 5 && release(s, m, level, sky, i)
    if (!drop && range > (i === 7 ? 80 : 110)) return
    if ((i === 0 || i === 5) && !drop && (g.x - s.x) * Math.sin(s.heading) - (g.z - s.z) * Math.cos(s.heading) > 0) return
    const hit = [dist(s, g) < 66, s.y < 122, range <= 110, s.rollReady > 0,
      lowPassGate(s, { ceiling: 115, markers: [g] }, 0), drop, dist(s, g) < 135, level][i]
    s.miss = ''
    if (hit) s.beats++
    s.progress = i + 1
    return drop || 'light'
  }
  if (range > (m.climb ? 85 : 120)) return
  s.miss = s.y < g.y - 135 ? 'Pull up' : s.y > g.y + 155 ? 'Too high' : ''
  if (s.miss) return
  s.progress++
  if (m.relief && s.progress === 3) s.swapTime = s.time
  return 'light'
}
