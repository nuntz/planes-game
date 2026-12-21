import { clamp, mix, random } from './math.js'

export const volcano = { x: 2650, z: 2930, level: 467, lakeRadius: 195 }
export const mainVent = { x: volcano.x + 62, z: volcano.z - 52 }
export const fumaroles = []

function smooth(t) {
  const u = clamp(t)
  return u * u * (3 - 2 * u)
}

// A broken crown above long radial buttresses. The south side has lost
// part of its wall, leaving a saddle into the bowl for the low pass.
function cone(a, r) {
  const ribs = 0.54 * Math.cos(13 * a + r / 226) + 0.3 * Math.sin(21 * a) + 0.16 * Math.cos(35 * a + r / 128)
  const cracks = Math.sin(29 * a - r / 61) + 0.6 * Math.cos(47 * a + r / 84)
  const radial = r * (1 + 0.059 * Math.sin(a * 4) + 0.042 * Math.cos(a * 7) + 0.077 * ribs)
  const notch = smooth((Math.sin(a + 0.21) - 0.8) * 5)
  const rim = 752 + 32 * Math.cos(5 * a) + 38 * ribs + 16 * cracks - 182 * notch
  const floor = volcano.level - 26
  const wall = floor + smooth((radial - 113) / 153) * (rim - floor)
  const flank = rim - 1.31 * Math.max(0, radial - 247) + Math.max(0, radial - 560) * 0.61
  const foot = 139 - 0.32 * Math.max(0, radial - 540) + 37 * ribs + 11 * cracks
  const rock = Math.max(Math.min(wall, flank), foot)
  const ledges = smooth((rock - 460) / 105) * (7 * Math.sin(rock / 19 + 3 * ribs) + 4 * Math.sin(rock / 8))
  return Math.min(838, rock + ledges)
}

// Bake the gullies once. Both terrain heights and the molten surface
// sample this field, including across tile and detail boundaries.
export const lavaSpan = 1536
export const lavaSize = 1024
const scale = lavaSize / lavaSpan
export const lavaBeds = new Uint8Array(lavaSize * lavaSize)
function stamp(x, z, width) {
  const u = x * scale + lavaSize / 2 - 0.5
  const v = z * scale + lavaSize / 2 - 0.5
  const radius = width * scale * 2.6
  for (let j = Math.ceil(v - radius); j <= v + radius; j++)
    for (let i = Math.ceil(u - radius); i <= u + radius; i++) {
      const d = ((i - u) ** 2 + (j - v) ** 2) / (radius * radius)
      if (d < 1) {
        const k = j * lavaSize + i
        lavaBeds[k] = Math.max(lavaBeds[k], 255 * (1 - Math.sqrt(d)))
      }
    }
}

const rng = random(842)
function stream(angle, start, end, width, fork = 0) {
  const sign = Math.sign(end - start)
  let r = start,
    a = angle
  while ((end - r) * sign > 0) {
    const next = r + 17 * sign
    if (width > 7 && r < end - 112 && next >= end - 112)
      fumaroles.push({ x: volcano.x + r * Math.cos(a), z: volcano.z + r * Math.sin(a) })
    // Test a fan of downhill routes. Daughter flows diverge at the
    // split and then follow the same slope as the parent.
    let best = Infinity,
      turn = 0
    for (let j = -2; j <= 2; j++) {
      const step = (j * 6 + fork + rng() * 6 - 3) / r
      const cost = cone(a + step, next) + 4 * j * j + rng() * 16
      if (cost < best) {
        best = cost
        turn = step
      }
    }
    fork *= 0.58
    for (let m = 0; m < 17 && m < Math.abs(end - r); m += 2) {
      const d = r + sign * m
      const theta = a + (turn * m) / 17
      const w = width * (1 + 0.22 * Math.sin(d / 23 + 8 * a) + 0.11 * Math.cos(d / 7))
      stamp(d * Math.cos(theta), d * Math.sin(theta), w * smooth(Math.abs(end - d) / 86))
    }
    r = next
    a += turn
    if (width > 7 && r > 310 && end - r > 95 && rng() < 0.19)
      stream(a, r, Math.min(end + 40, r + 70 + rng() * 190), width * 0.48, rng() > 0.5 ? 20 : -20)
  }
}

// Each fissure feeds both faces of the rim. Angles are in radians,
// runout and half-width in metres.
for (const [a, end, width] of [
  [0.26, 638, 10], [0.82, 475, 5], [1.39, 575, 13], [2.18, 692, 12],
  [2.48, 446, 5], [3.24, 571, 8], [3.91, 705, 14], [4.28, 470, 6],
  [5.16, 623, 11], [5.77, 482, 5], [2.84, 590, 7],
]) {
  stream(a, 246, end, width)
  stream(a, 246, 58, width * 0.76)
}

export function lavaBed(x, z) {
  if (Math.abs(x) >= lavaSpan / 2 - 2 || Math.abs(z) >= lavaSpan / 2 - 2) return 0
  const u = x * scale + lavaSize / 2 - 0.5
  const v = z * scale + lavaSize / 2 - 0.5
  const k = Math.floor(u) + Math.floor(v) * lavaSize
  const row = (i) => mix(lavaBeds[i], lavaBeds[i + 1], u % 1)
  return mix(row(k), row(k + lavaSize), v % 1) / 255
}

export function caldera(x, z, h) {
  const u = x - volcano.x,
    w = z - volcano.z
  if (Math.abs(u) > 1130 || Math.abs(w) > 1130) return h
  const r = Math.hypot(u, w)
  const gully = 22 * smooth(lavaBed(u, w) * 1.5)
  const peak = cone(Math.atan2(w, u), r) - gully
  return Math.max(h, -110 + (peak + 110) * smooth((1130 - r) / 260))
}
