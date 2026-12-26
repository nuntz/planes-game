import { CatmullRomCurve3, Vector3 } from 'three'

// Metres from the centreline. The track gauge is measured between the
// inner faces of the rails, and each wheel runs on the middle of its rail.
export const railGauge = 1.435
export const railHead = 0.12
export const wheelLine = (railGauge + railHead) / 2
export const laneWidth = 3.5
export const roadEdge = laneWidth + 0.85
export const streetEdge = (kind) => (kind === 'road' ? roadEdge : kind === 'track' ? 1.9 : 2.9)

// Survey points follow the hillside contours. Heights are the top
// of the road or rails, independent of the noise in the hillside below.
export function path(kind, bridges, points, closed = true) {
  const curve = new CatmullRomCurve3(
    points.map((p) => new Vector3(...p)),
    closed,
  )
  // Include every control point in the length table. Unequal spans
  // otherwise cause a small speed jump at the joins.
  curve.arcLengthDivisions = points.length * 128
  const length = curve.getLength()
  // Resolve the short changes of grade between level platforms and steep inclines.
  const count = Math.ceil(length / (kind === 'incline' ? 2 : 4))
  const step = length / count
  const samples = Array.from({ length: closed ? count : count + 1 }, (_, i) => {
    const p = curve.getPointAt(i / count)
    const dir = curve.getTangentAt(i / count)
    const yaw = Math.atan2(dir.x, dir.z)
    return { ...p, yaw, slope: Math.asin(dir.y) }
  })
  function at(distance, lane = 0) {
    const u = closed
      ? (((distance / step) % count) + count) % count
      : Math.max(0, Math.min(count, distance / step))
    const i = Math.min(count - 1, Math.floor(u)),
      f = u - i
    const a = samples[i],
      b = samples[(i + 1) % samples.length]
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
  return { kind, bridges, length, step, samples, at, closed }
}
export const routes = [
  path(
    'steam',
    [
      [-118, 68],
      [736, 880],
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
  path(
    'diesel',
    [[180, 609]],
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
  path(
    'road',
    [],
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
  path(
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

// A branch shares its end bearings with the trunk. Keep the original
// alignment available as a shorter route between the two switches.
function branch(parent, from, to, points, bridges) {
  const base = routes[parent]
  const onMain = (d, offset = 0) => {
    const { x, y, z } = base.at(d, offset)
    return [x, y, z]
  }
  const spur = path(
    base.kind,
    bridges,
    [onMain(from), onMain(from + 20, 1.4), ...points, onMain(to - 20, 1.4), onMain(to)],
    false,
  )
  // Blend the turnout into the exact trunk tangent, including the lane
  // offsets. Otherwise a truck snaps sideways at the point of the fork.
  for (const dir of [1, -1]) {
    const edge = dir === 1 ? from : to
    const origin = base.at(edge)
    const end = dir === 1 ? 0 : spur.samples.length - 1
    for (let i = 0; i < 5; i++) {
      const s = spur.samples[end + dir * i]
      const u = i / 5
      const weight = (1 - u) ** 2
      const distance = dir * i * spur.step
      s.x += (origin.x + distance * Math.sin(origin.yaw) - s.x) * weight
      s.z += (origin.z + distance * Math.cos(origin.yaw) - s.z) * weight
      s.y += (origin.y + distance * origin.slope - s.y) * weight
      s.slope += (origin.slope - s.slope) * weight
      const delta = origin.yaw - s.yaw
      s.yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * weight
    }
  }
  base.branch = spur
  spur.join = { from, to }
  return spur
}
export const branches = [
  branch(
    0,
    568,
    1070,
    [
      [828, 87, 557],
      [930, 90, 563],
      [1060, 90, 585],
      [1175, 87, 556],
      [1260, 83, 526],
      [1322, 81, 556],
      [1316, 80, 642],
      [1220, 80, 711],
      [1075, 79, 790],
      [960, 78, 875],
    ],
    [[580, 1110]],
  ),
  branch(
    1,
    82,
    990,
    [
      [-7090, 115, 5591],
      [-6920, 115, 5680],
      [-6810, 115, 5800],
      [-6730, 115, 5950],
      [-6707, 115, 6110],
      [-6790, 115, 6200],
      [-6940, 115, 6227],
      [-7170, 115, 6235],
      [-7280, 115, 6262],
    ],
    [
      [232, 735],
      [915, 1342],
    ],
  ),
  branch(
    2,
    1640,
    2070,
    [
      [-892, 94, 509],
      [-1000, 99, 442],
      [-1140, 104, 428],
      [-1250, 110, 395],
      [-1280, 117, 311],
      [-1170, 126, 268],
      [-1000, 119, 229],
      [-865, 114, 207],
    ],
    [[164, 324]],
  ),
  branch(
    3,
    1980,
    2585,
    [
      [5460, 255, -6827],
      [5342, 245, -6752],
      [5230, 245, -6746],
      [5105, 250, -6780],
      [5078, 257.45, -6864],
    ],
    [],
  ),
]
// Diesel passenger services link coastal settlements on open track.
export const regionals = [
  path(
    'diesel',
    [],
    [
      [4690, 124, -7020],
      [4700, 124, -6880],
      [4785, 121, -6750],
      [4930, 117, -6670],
      [5100, 115, -6550],
      [5310, 112, -6530],
      [5480, 110, -6510],
      [5660, 109, -6625],
      [5800, 111, -6720],
      [5970, 108, -6820],
      [6150, 110, -6790],
      [6340, 110, -6780],
    ],
    false,
  ),
  path(
    'diesel',
    [[851, 1340]],
    [
      [6720, 81, -557],
      [6850, 85, -538],
      [6940, 92, -418],
      [7010, 94, -241],
      [7140, 92, -168],
      [7290, 90, -154],
      [7400, 89, 0],
      [7480, 91, 210],
      [7540, 95, 365],
      [7580, 97, 509],
      [7590, 98, 678],
      [7500, 96, 820],
      [7340, 96, 875],
      [7180, 96, 860],
    ],
    false,
  ),
  path(
    'diesel',
    [],
    [
      [-6600, 105, 1590],
      [-6589, 105, 1410],
      [-6522, 104, 1250],
      [-6400, 101, 1140],
      [-6210, 98, 1100],
      [-6030, 98, 1060],
      [-5860, 100, 1130],
      [-5710, 106, 1230],
      [-5610, 111, 1330],
      [-5550, 117, 1450],
      [-5444, 118, 1545],
      [-5380, 118, 1670],
    ],
    false,
  ),
]
// Country roads end at village greens, station forecourts and overlooks.
export const roads = [
  path(
    'road',
    [],
    [
      [7240, 96, 915],
      [7320, 96, 925],
      [7460, 98, 892],
      [7585, 105, 965],
      [7690, 106, 1030],
      [7830, 102, 998],
      [8010, 102, 953],
      [8160, 97, 858],
      [8180, 95, 680],
      [8090, 95, 507],
      [7910, 91, 465],
      [7760, 90, 491],
      [7665, 90, 410],
    ],
    false,
  ),
  path(
    'road',
    [[1130, 1308]],
    [
      [-6555, 105, 1540],
      [-6510, 112, 1430],
      [-6460, 116, 1320],
      [-6310, 112, 1247],
      [-6120, 117, 1230],
      [-6000, 119, 1270],
      [-5860, 121, 1325],
      [-5700, 124, 1410],
      [-5630, 131, 1540],
      [-5520, 129, 1685],
      [-5480, 129, 1810],
    ],
    false,
  ),
  path(
    'road',
    [[525, 838]],
    [
      [6270, 83, 5508],
      [6160, 87, 5518],
      [5970, 96, 5508],
      [5780, 101, 5530],
      [5640, 109, 5460],
      [5470, 122, 5430],
      [5350, 135, 5400],
      [5250, 145, 5390],
      [5110, 150, 5440],
      [5030, 150, 5390],
    ],
    false,
  ),
  path(
    'road',
    [[426, 584]],
    [
      [-6481, 64, -5995],
      [-6490, 64, -5880],
      [-6460, 72, -5760],
      [-6310, 77, -5680],
      [-6170, 86, -5580],
      [-6040, 86, -5510],
      [-5920, 80, -5590],
      [-5760, 78, -5770],
      [-5718, 78, -5890],
    ],
    false,
  ),
  path(
    'road',
    [[147, 224]],
    [
      [5090, 115, -6505],
      [5000, 115, -6540],
      [4890, 114, -6580],
      [4780, 119, -6640],
      [4720, 126, -6730],
      [4650, 126, -6810],
      [4600, 124, -6910],
      [4520, 121, -6979],
      [4485, 121, -7070],
    ],
    false,
  ),
]
// The station on each local line that shares a forecourt with a road.
regionals[0].service = { style: 'cape', color: 0x753691, middle: 670, road: roads[4], side: -1 }
regionals[1].service = { style: 'keys', color: 0x007b87, middle: 700, road: roads[0], side: 1 }
regionals[2].service = { style: 'mist', color: 0xba3c2c, middle: 1040, road: roads[1], side: -1 }

export const network = [...routes, ...branches, ...regionals, ...roads]

// Only query grades near a route. A cell includes its neighbours so even
// a wide triangle can find a road running through the middle of an edge.
const cells = new Map()
const key = (x, z) => Math.floor(x / 64) * 1024 + Math.floor(z / 64)
for (const { samples, bridges, length, step } of network) {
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
export function grade(x, z, ground, width = 41) {
  const p = nearest(x, z, 41)
  if (!p) return ground
  const dx = x - p.x,
    dz = z - p.z
  const along = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)
  const y = p.y + along * Math.tan(p.slope) - 1.55
  const blend = Math.max(0, Math.min(1, (width - Math.hypot(dx, dz)) / (width - 12)))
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
