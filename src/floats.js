import { clamp, waterLevel } from './world.js'

export const floatHeight = 1.85
export const wheelDepth = 2.48
export const waterDrag = 18

// Shared by the wheel animation and the first point of water contact.
export function foldAngle(travel) {
  return (1 - travel * travel * (3 - 2 * travel)) * Math.PI / 2
}

export function wheelContact(travel) {
  const axle = wheelDepth + 0.14 - 0.31
  return Math.max(floatHeight + 0.1, 1.6 + (axle - 1.6) * Math.cos(foldAngle(travel)) + 0.31)
}

// The pilot selects the wheels. Travel belongs to the simulation so that
// skipping a render or saving halfway through a stroke cannot change contact.
export function floatGear(s, dt = 0) {
  const supported = s.parked || s.takeoff
  if (s.gear?.plane !== s.plane || !s.gear.amphibious) {
    const down = !!supported && !s.afloat
    s.gear = { plane: s.plane, amphibious: true, time: s.time, down, travel: Number(down) }
  }
  const g = s.gear
  if (supported) {
    g.down = !s.afloat
    g.travel = Number(g.down)
  } else if (dt) {
    g.travel = clamp(g.travel + dt * (g.down ? 1 / 2.6 : -1 / 2.2))
    if (Math.abs(g.travel - Number(g.down)) < 1e-9) g.travel = Number(g.down)
  }
  g.time = s.time + (s.parkedTime || 0)
  return g
}

// Short lakes and bends only need room to stop. Sample both floats,
// including the bows, and reject waterfall lips even over a submerged bed.
export function openWater(s, level) {
  const dx = Math.sin(s.heading), dz = -Math.cos(s.heading)
  const distance = 5 + s.speed ** 2 / (2 * waterDrag)
  const steps = Math.ceil(distance / 6)
  for (const side of [-2, 2]) {
    let last = level
    for (let i = 0; i <= steps; i++) {
      const d = distance * i / steps
      const next = waterLevel(s.x + dx * d + dz * side, s.z + dz * d - dx * side)
      if (next === undefined || Math.abs(next - last) > 1.2) return false
      last = next
    }
  }
  return true
}
