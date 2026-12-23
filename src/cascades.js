import { clamp, mix } from './math.js'

// The spring runs east. Each section gives the northward offset from
// the stream axis, water level, distance downstream and half width.
export const springX = -7074, springZ = -331
export const spring = [
  [19, 215, -163, 2],
  [14, 210, -142, 9],
  [3, 201, -116, 7],
  [-6, 195, -96, 11],
  [-9, 193, -73, 9],
  [-3, 192, -51, 16],
  [5, 191, -26, 24],
  [4, 190.5, -7, 23],
  [0, 190, 16, 19],
]
export const basin = [
  [0, 100, 58, 22],
  [5, 99.6, 72, 29],
  [4, 99, 86, 32],
  [-2, 98.4, 103, 30],
  [-4, 98, 120, 24],
]
export const impact = [-8, -1, 166, 32]

// Recess the cliff behind each airborne sheet. Keep the bed shallow
// enough at the lips that it appears through the broken water.
const bed = [
  [19, 230, -185, 0],
  ...spring,
  [0, 100, 40, 21],
  ...basin,
  [-7, -3, 145, 30],
  impact,
  [-9, -20, 210, 46],
]

// All reaches, including the west-going outlet, use the same cross
// sections for the water mesh, terrain, forest clearings and rock toes.
function section(bed, d, side) {
  let i = 1
  while (i < bed.length - 1 && d > bed[i][2]) i++
  const a = bed[i - 1], b = bed[i]
  const t = clamp((d - a[2]) / (b[2] - a[2]))
  const bank = Math.abs(side - mix(a[0], b[0], t)) - mix(a[3], b[3], t)
  return { bank, level: mix(a[1], b[1], t) }
}

export function springBank(x, z) {
  return section(bed, x - springX, springZ - z)
}

export function springRelief(x, z, ground) {
  const d = x - springX, side = z - springZ
  if (d < -270 || d > 240 || Math.abs(side) > 285) return ground
  const { bank, level } = springBank(x, z)
  const fold = Math.sin(side / 27 + d / 43) + 0.54 * Math.cos(side / 11 - d / 26)
  const rim = bank + 1.15 * fold
  const shoulder = clamp((rim + 4) / 45)
  const ridge = 213 - 0.44 * (d + 20) - Math.max(0, d - 68) * 1.06 + 23 * fold
  const slope = Math.max(ground, ridge - 0.28 * Math.abs(side))
  const channel = mix(level - 7 + 1.55 * clamp(rim + 6.6, 0, 9), slope, shoulder * shoulder)
  const weight = clamp(Math.min((d + 270) / 85, (240 - d) / 79, (195 + 20 * fold - bank) / 125))
  return mix(ground, channel, weight * weight * (3 - 2 * weight))
}

// The last component of each section is the half-width. The two ledges
// share a pool, with a slower, winding runout down to the western inlet.
export const upper = [
  [-57, 12, -48, 3],
  [-55, 11.8, -32, 10],
  [-49, 11.65, -21, 15],
  [-45, 11.5, -5, 20],
  [-41, 11.4, 11, 16],
  [-38, 11.24, 20, 9],
  [-35, 11, 35, 7],
  [-36, 10.5, 47, 9],
  [-41, 10, 58, 13],
  [-42, 9.5, 65, 12],
]
export const shelf = [
  [-44, -34, 85, 14],
  [-44, -34.3, 91, 19],
  [-47, -34.6, 100, 16],
  [-51, -35.4, 110, 15],
]
export const lower = [
  [-52, -77, 128, 21],
  [-52, -77.4, 137, 27],
  [-50, -77.6, 147, 34],
  [-49, -77.7, 166, 46],
  [-55, -77.8, 181, 48],
  [-49, -77.9, 192, 40],
  [-44, -78, 207, 22],
  [-48, -78.1, 212, 4],
]
// Local cross-sections along -X, with the width across Z.
export const outlet = [
  [-86, -77.8, 181, 8],
  [-104, -78.4, 180, 9],
  [-126, -83, 173, 6],
  [-152, -89, 176, 8],
  [-173, -96, 188, 6],
  [-202, -104, 199, 7],
  [-224, -111, 201, 5],
  [-252, -120, 215, 7],
  [-276, -130, 222, 6],
  [-307, -142, 220, 5],
  [-328, -155, 229, 7],
  [-353, -169, 240, 6],
  [-375, -182, 255, 7],
  [-397, -195, 266, 6],
  [-423, -206, 284, 8],
  [-454, -217, 300, 12],
]

const millBed = [
  [-57, 19, -55, 0],
  ...upper,
  [-43, -33, 78, 13],
  ...shelf,
  [-52, -76, 121, 19],
  ...lower,
  [-48, -73, 221, 0],
]
const westBed = outlet.map(([x, y, z, w]) => [z, y, -x, w])

export function millBank(x, z) {
  const pool = section(millBed, z, x)
  pool.bank += Math.max(0, -55 - z, z - 221)
  if (x >= -86 || z < 140) return pool
  const stream = section(westBed, -x, z)
  return stream.bank < pool.bank ? stream : pool
}

export function millRelief(x, z, h) {
  if (x < -484 || x > 89 || z < -140 || z > 395) return h
  const { bank, level } = millBank(x, z)
  const fold = Math.sin(x / 13 - z / 27) * Math.cos(z / 8 + x / 37)
  const distance = bank + fold
  const inner = level - 4 + 1.3 * clamp(distance + 4.5, 0, 9)
  const width = 65 + 11 * fold
  const t = clamp(Math.max((distance - 3) / width, (-x - 441) / 42, (x + 24 - Math.max(0, z - 46) * 0.54) / 12))
  return mix(inner, h, t * t * (3 - 2 * t))
}

// Only the reaches between the airborne sheets support floats. The bed
// interpolates across those gaps as well, so test the mesh extents first.
function onReach(rows, d) {
  return d >= rows[0][2] && d <= rows.at(-1)[2]
}

export function cascadeLevel(x, z, mill) {
  const d = x - springX
  if (Math.abs(z - springZ) < 50 && (onReach(spring, d) || onReach(basin, d))) {
    const pool = springBank(x, z)
    if (pool.bank < 0) return pool.level
  }
  const u = x - mill.x, v = z - mill.z
  if (u < -470 || u > 0 || v < -50 || v > 320) return
  if (onReach(upper, v) || onReach(shelf, v) || onReach(lower, v)) {
    const pool = section(millBed, v, u)
    if (pool.bank < 0) return mill.base + pool.level
  }
  if (onReach(westBed, -u)) {
    const stream = section(westBed, -u, v)
    if (stream.bank < 0) return mill.base + stream.level
  }
}
