import { CatmullRomCurve3, Vector3 } from 'three'

// Survey points run along the benches of four hills. Heights are the top
// of the road or rails, independent of the noise in the hillside below.
function circuit(kind, bridges, points) {
  const curve = new CatmullRomCurve3(
    points.map((p) => new Vector3(...p)),
    true,
  )
  // Include every control point in the length table. Unequal spans
  // otherwise cause a small speed jump at the joins.
  curve.arcLengthDivisions = points.length * 128
  const length = curve.getLength()
  const count = Math.ceil(length / 4)
  const step = length / count
  const samples = Array.from({ length: count }, (_, i) => {
    const p = curve.getPointAt(i / count)
    const dir = curve.getTangentAt(i / count)
    const yaw = Math.atan2(dir.x, dir.z)
    return { ...p, yaw, slope: Math.asin(dir.y) }
  })
  function at(distance, lane = 0) {
    const u = (((distance / step) % count) + count) % count
    const i = Math.floor(u),
      f = u - i
    const a = samples[i],
      b = samples[(i + 1) % count]
    const diff = b.yaw - a.yaw
    const yaw = a.yaw + f * Math.atan2(Math.sin(diff), Math.cos(diff))
    return {
      x: a.x + (b.x - a.x) * f + Math.cos(yaw) * lane,
      z: a.z + (b.z - a.z) * f - Math.sin(yaw) * lane,
      y: a.y + (b.y - a.y) * f,
      slope: a.slope + (b.slope - a.slope) * f,
      yaw,
    }
  }
  return { kind, bridges, length, step, samples, at }
}
export const routes = [
  circuit(
    'steam',
    [
      [-118, 68],
      [148, 504],
      [657, 957],
    ],
    [
      [451, 79, 615],
      [426, 78, 494],
      [520, 78, 388],
      [646, 81, 449],
      [747, 85, 522],
      [862, 87, 595],
      [959, 84, 675],
      [942, 81, 804],
      [905, 78, 891],
      [766, 80, 902],
      [632, 82, 926],
      [497, 84, 878],
      [464, 78, 745],
    ],
  ),
  circuit(
    'diesel',
    [
      [180, 609],
      [2250, 2424],
    ],
    [
      [-7310, 115, 5510],
      [-7150, 115, 5605],
      [-7070, 115, 5765],
      [-7180, 115, 5940],
      [-7250, 115, 6150],
      [-7380, 115, 6310],
      [-7670, 115, 6270],
      [-7910, 115, 6290],
      [-8110, 115, 6208],
      [-8300, 115, 6060],
      [-8310, 115, 5800],
      [-8250, 115, 5590],
      [-8110, 115, 5450],
      [-7940, 115, 5390],
      [-7720, 115, 5420],
      [-7500, 115, 5440],
    ],
  ),
  circuit(
    'road',
    [[1160, 1350]],
    [
      [-630, 94, 343],
      [-598, 81, 473],
      [-596, 70, 678],
      [-638, 67, 834],
      [-610, 73, 1002],
      [-670, 83, 1146],
      [-785, 82, 1113],
      [-901, 74, 1042],
      [-867, 71, 960],
      [-802, 73, 854],
      [-860, 79, 728],
      [-797, 87, 617],
      [-850, 94, 477],
      [-894, 102, 367],
      [-810, 111, 240],
      [-700, 104, 220],
    ],
  ),
  circuit(
    'road',
    [],
    [
      [5010, 256, -6940],
      [4880, 243, -7100],
      [4847, 228, -7270],
      [4895, 218, -7445],
      [4980, 225, -7612],
      [5160, 230, -7680],
      [5360, 240, -7620],
      [5510, 253, -7510],
      [5625, 268, -7330],
      [5625, 272, -7100],
      [5540, 262, -6925],
      [5320, 251, -6810],
      [5170, 258, -6850],
    ],
  ),
]

// Only query grades near a route. A cell includes its neighbours so even
// a wide triangle can find a road running through the middle of an edge.
const cells = new Map()
const key = (x, z) => Math.floor(x / 64) * 1024 + Math.floor(z / 64)
for (const { samples, bridges, length, step } of routes) {
  samples.forEach((p, i) => {
    const d = i * step
    p.distance = d
    p.bridges = bridges
    p.length = length
    for (let x = -64; x <= 64; x += 64)
      for (let z = -64; z <= 64; z += 64) {
        const k = key(p.x + x, p.z + z)
        if (!cells.has(k)) cells.set(k, [])
        cells.get(k).push(p)
      }
  })
}
function nearest(x, z, radius) {
  const points = cells.get(key(x, z))
  if (!points) return
  let best = radius * radius,
    result
  for (const p of points) {
    const r = (x - p.x) ** 2 + (z - p.z) ** 2
    if (r < best) {
      best = r
      result = p
    }
  }
  return result
}
export function nearRoute(x, z, radius) {
  return !!nearest(x, z, radius)
}
export function grade(x, z, ground) {
  const p = nearest(x, z, 41)
  if (!p) return ground
  const dx = x - p.x,
    dz = z - p.z
  const along = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)
  const y = p.y + along * Math.tan(p.slope) - 1.45
  const blend = Math.min(1, (41 - Math.hypot(dx, dz)) / 27)
  // Cut a bench and feather the shoulders into the natural hillside.
  // Keep the valley floor under a bridge open for low passes.
  let fill = 1
  if (ground < y)
    for (const [start, end] of p.bridges) {
      const d = p.distance + along
      const at = d > p.length + start ? d - p.length : d
      const span = Math.min(at - start, end - at)
      if (span >= 18) return ground
      if (span > 0) fill = 1 - span / 18
    }
  return ground + (y - ground) * blend * blend * (3 - 2 * blend) * fill
}
