import { fields, flightSurface, height, islands, runwaySize, TAU } from './world.js'
import { banks } from './relief.js'

export const gullColonies = [
  [202, 91, 145],
  [156, 210, 690],
  [-6660, 113, -278],
  [-150, 86, 5950],
  // The twin reef cays and the limestone stacks sit outside the island rims.
  [140, 95, 5510],
  [6180, 356, 4840],
  [6950, 230, 4780],
].map(([x, y, z]) => ({ x, y, z }))

// Look around each island's rim for a low, open stretch of coast. Sampling
// the orbit as well as its centre keeps birds above the neighbouring cliffs.
function colony(cx, cz, width, depth) {
  let best,
    score = Infinity
  for (let i = 0; i < 16; i++) {
    const a = (TAU * i) / 16
    const x = Math.round(cx + width * Math.sin(a))
    const z = Math.round(cz + depth * Math.cos(a))
    if (gullColonies.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < 470 ** 2)) continue
    // Allow for a 125 m orbit plus the outward sweep on a low pass.
    let peak = flightSurface(x, z)
    for (let j = 0; j < 16; j++) {
      const angle = (TAU * j) / 16
      peak = Math.max(peak, flightSurface(x + 212 * Math.sin(angle), z + 212 * Math.cos(angle)))
    }
    // Prefer the shallow shelf just offshore over deep ocean or dry land.
    const cost = peak + Math.abs(height(x, z) + 38)
    if (cost < score) {
      score = cost
      best = { x, y: Math.ceil(peak) + 74, z, radius: 125 }
    }
  }
  if (best) gullColonies.push(best)
}
for (const [x, z, width, depth] of islands) colony(x, z, width, depth)
for (const { x, z } of banks) colony(x, z, 310, 215)

export const eyries = [
  { x: -1070, y: 714, z: -5940, kind: 'eagle' },
  { x: -550, y: 452, z: -7670, kind: 'eagle' },
  { x: -5880, y: 365, z: 4560, kind: 'condor' },
  { x: -6350, y: 490, z: 5900, kind: 'condor' },
  { x: 6500, y: 168, z: 7060, kind: 'macaw' },
  { x: 6970, y: 180, z: 5200, kind: 'macaw' },
  { x: -6770, y: 84, z: 0, kind: 'puffin' },
]
export const meadows = [
  [-830, 436, 'sheep'],
  [5164, -6502, 'horse'],
  [551, -5402, 'deer'],
  [4410, -95, 'camel'],
].map(([x, z, kind]) => ({ x, y: height(x, z), z, kind }))
export const lagoon = { x: 4421, y: 0, z: 27 }
const gulls = new Set(gullColonies)
const sites = [...gullColonies, ...eyries, ...meadows, lagoon]

export function airborne(s) {
  return !s.parked && !s.takeoff && !s.done && !s.run && s.speed > 15
}

// Store the line of flight at the instant the animals spot the plane.
// A turn after the pass shouldn't pull them back across its path. Replace
// the map only on a new encounter so replay frames can share a snapshot.
export function wildlife() {
  let flight, passes
  return (s, sky, live) => {
    if (flight !== s) {
      flight = s
      passes = new Map()
    }
    if (!live || !airborne(s)) return passes
    const now = s.time + (s.parkedTime || 0)
    const sin = Math.sin(s.heading),
      cos = Math.cos(s.heading)
    for (const p of sites) {
      const dx = p.x - s.x,
        dz = p.z - s.z
      const vertical = Math.abs(s.y - p.y)
      const gull = gulls.has(p)
      const flying = gull || eyries.includes(p)
      const previous = passes.get(p)
      if (previous) {
        // Let them settle and wait for the pilot to leave before rearming.
        if (now - previous.at > 12 && (vertical > 140 || dx * dx + dz * dz > (flying ? 310 : 210) ** 2)) {
          passes = new Map(passes)
          passes.delete(p)
        }
        continue
      }
      if (vertical > (flying ? 105 : 85)) continue
      const ahead = dx * sin - dz * cos,
        across = dx * cos + dz * sin
      if (ahead < -15 || ahead > (flying ? 235 : 165) || Math.abs(across) > (flying ? 165 : 94)) continue
      if (gull && (1 - sky.night) * (1 - sky.rain) <= 0.02) continue
      passes = new Map(passes)
      passes.set(p, { at: now, across, sin, cos })
    }
    return passes
  }
}

// The northbound threshold is marked 36, the southbound one 18. Hold
// the call through corrections and rollout until the pilot leaves final.
export function towerRadio() {
  let flight, called
  return (s) => {
    if (flight !== s) {
      flight = s
      called = undefined
    }
    if (called) {
      if (Math.abs(s.x - called.x) < 330 && Math.abs(s.z - called.z) < 1450 && s.y < 270) return
      called = undefined
    }
    if (!airborne(s) || s.y < 19 || s.y > 185 || s.pitch > 0.09 || s.spin) return
    const forward = Math.cos(s.heading)
    if (Math.abs(forward) < 0.93) return
    const index = fields.findIndex((field) => {
      const along = (s.z - field.z) * Math.sign(forward) - runwaySize.length / 2
      if (along < 0 || along > 710) return false
      const lateral = s.x - field.x
      const track = lateral + (along * Math.sin(s.heading)) / Math.abs(forward)
      return Math.abs(lateral) < 65 + along * 0.18 && Math.abs(track) < 110
    })
    if (index < 0) return
    called = fields[index]
    return { index, runway: forward > 0 ? 36 : 18 }
  }
}
