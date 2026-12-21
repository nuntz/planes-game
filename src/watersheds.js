// Survey each valley downstream. Stations give distance, transverse centre,
// water elevation and half-width in metres. A level reach makes a lake,
// a close pair of stations with a large drop makes a lip and plunge pool.
const saturate = (t) => Math.max(0, Math.min(1, t))
const smooth = (t) => {
  const u = saturate(t)
  return u * u * (3 - 2 * u)
}

function valley(name, axis, origin, stations, profile = 'river') {
  const alongX = axis.endsWith('x'),
    sign = axis.startsWith('-') ? -1 : 1
  const length = stations.at(-1)[0]
  const sections = []
  // Monotone cubic interpolation keeps the water running downhill even
  // where a short waterfall meets a long, nearly flat reach.
  function tangent(i, k) {
    if (i === 0 || i === stations.length - 1) return 0
    const a = stations[i - 1],
      b = stations[i],
      c = stations[i + 1]
    const left = (b[k] - a[k]) / (b[0] - a[0]),
      right = (c[k] - b[k]) / (c[0] - b[0])
    return left * right <= 0 ? 0 : (2 * left * right) / (left + right)
  }
  let i = 0
  for (let d = 0; d <= length; d += 2) {
    if (d > stations[i + 1][0]) i++
    const a = stations[i],
      b = stations[i + 1],
      span = b[0] - a[0],
      t = (d - a[0]) / span
    function sample(k) {
      return (
        a[k] +
        (b[k] - a[k]) * smooth(t) +
        span * t * (1 - t) * ((1 - t) * tangent(i, k) - t * tangent(i + 1, k))
      )
    }
    // Let the ocean take over the last half metre of fall, before
    // the banks fan out and no longer contain the freshwater sheet.
    const level = sample(2)
    const center = sample(1),
      y = level * smooth((level - 0.5) / 0.65),
      width = sample(3),
      along = origin + sign * d
    sections.push({ d, center, y, width, x: alongX ? along : center, z: alongX ? center : along })
  }
  for (const s of sections) {
    const k = s.d / 2
    s.slope = (sections[Math.max(0, k - 1)].y - sections[Math.min(length / 2, k + 1)].y) / 4
  }
  const lo = Math.min(...stations.map((p) => p[1] - p[3])) - 380
  const hi = Math.max(...stations.map((p) => p[1] + p[3])) + 380
  return { name, alongX, sign, origin, length, lo, hi, sections, profile }
}

export const valleys = [
  valley(
    'Copper Narrows',
    'x',
    -7370,
    [
      [0, 4650, 142, 0],
      [168, 4620, 142, 85],
      [310, 4650, 142, 43],
      [450, 4710, 134, 30],
      [670, 4760, 122, 34],
      [890, 4700, 115, 26],
      [1130, 4580, 98, 32],
      [1310, 4598, 91, 37],
      [1490, 4710, 86, 39],
      [1550, 4730, 83, 28],
      [1576, 4736, 44, 29],
      [1660, 4750, 41, 60],
      [1960, 4930, 33, 44],
      [2200, 4910, 23, 36],
      [2440, 4760, 9, 50],
      [2580, 4770, 1, 88],
      [2750, 4830, 0, 149],
    ],
    'slot',
  ),
  valley('Bridal Veil', '-x', 1450, [
    [0, -825, 408, 0],
    [112, -810, 408, 72],
    [182, -806, 408, 41],
    [240, -785, 388, 26],
    [270, -775, 261, 26],
    [327, -755, 252, 55],
    [485, -602, 184, 30],
    [575, -586, 165, 30],
    [595, -583, 98, 30],
    [665, -595, 92, 51],
    [856, -626, 28, 37],
    [981, -672, 2, 61],
    [1140, -651, 0, 115],
  ]),
  valley('Mirror Tarn', '-z', -7350, [
    [0, -693, 306, 0],
    [100, -656, 306, 96],
    [210, -620, 306, 110],
    [298, -599, 306, 32],
    [344, -583, 292, 23],
    [370, -581, 162, 26],
    [452, -583, 154, 63],
    [630, -729, 88, 31],
    [779, -714, 38, 44],
    [918, -618, 2, 66],
    [1090, -627, 0, 132],
  ]),
  valley('Kingfisher River', '-z', 5110, [
    [0, 5150, 239, 0],
    [88, 5120, 239, 62],
    [174, 5115, 239, 26],
    [262, 5190, 218, 23],
    [290, 5205, 115, 26],
    [345, 5220, 110, 59],
    [530, 5134, 51, 35],
    [680, 5173, 14, 49],
    [785, 5236, 2, 76],
    [942, 5251, 0, 142],
  ]),
  valley(
    'Glass Fjord',
    '-x',
    -7120,
    [
      [0, -945, 286, 0],
      [122, -963, 286, 79],
      [202, -971, 286, 36],
      [279, -988, 260, 28],
      [316, -990, 8, 34],
      [372, -992, 0, 83],
      [560, -1050, 0, 109],
      [826, -918, 0, 82],
      [1010, -867, 0, 112],
      [1210, -943, 0, 158],
      [1410, -940, 0, 225],
    ],
    'fjord',
  ),
  valley(
    'Blue Ice Sound',
    '-z',
    -7420,
    [
      [0, -5760, 112, 0],
      [161, -5770, 112, 113],
      [245, -5752, 112, 64],
      [334, -5660, 78, 38],
      [360, -5650, 18, 33],
      [476, -5615, 0, 87],
      [715, -5715, 0, 61],
      [1008, -5580, 0, 176],
    ],
    'ice',
  ),
]

// Where each steep run flattens out, spray and sound share a source.
export const plungePools = valleys.flatMap(({ sections }) =>
  sections.filter((s, i) => i > 0 && sections[i - 1].y > 0 && sections[i - 1].slope >= 0.75 && s.slope < 0.75),
)

// The hot loop samples only one section. Interpolate its height as a
// continuous surface, including on the steepest drop.
export function reach(x, z, margin = 0) {
  for (const v of valleys) {
    const across = v.alongX ? z : x
    if (across < v.lo || across > v.hi) continue
    const d = ((v.alongX ? x : z) - v.origin) * v.sign
    if (d < -margin || d > v.length + margin) continue
    const k = Math.floor(Math.max(0, Math.min(v.length - 2, d)) / 2)
    const a = v.sections[k],
      b = v.sections[k + 1],
      t = saturate(d / 2 - k)
    const offset = across - a.center - (b.center - a.center) * t
    const width = a.width + (b.width - a.width) * t
    const bank = Math.abs(offset) - width
    if (bank <= margin)
      return { v, d, offset, width, bank, y: a.y + (b.y - a.y) * t, slope: a.slope + (b.slope - a.slope) * t }
  }
}
export function carve(x, z, h) {
  const section = reach(x, z, 345)
  if (!section) return h
  const { v, d, bank, width, y, slope } = section
  const q = Math.max(bank, -d * 0.74, d - v.length)
  const slot = v.profile === 'slot',
    fjord = v.profile === 'fjord'
  // Continue the resistant sandstone beds across the saddle between the
  // two mesas. The outer shelf fades into the old relief on both sides.
  if (slot) {
    const span = smooth((d + 120) / 500) * smooth((v.length - d - 30) / 510)
    const ridge = 223 + 42 * Math.sin(x / 78) + 28 * Math.sin(z / 47) + 36 * Math.cos(x / 146 + z / 87)
    h = Math.max(h, -110 + span * smooth((330 - q) / 224) * (ridge + 110))
  }
  const scar = Math.sin(z / 33 + x / 51) + 0.46 * Math.cos(z / 17 - x / 19)
  const terrace = slot ? 22 + 11 * scar : fjord ? 12 : 37 + 14 * scar
  const depth = 9 + 0.13 * width + Math.min(52, 13 * slope)
  const bed = y - depth * saturate(-q / Math.max(10, width * 0.54))
  const shelf = bed + Math.max(0, q) * (slot ? 0.48 : fjord ? 0.92 : 0.35)
  const ramp = slot ? 52 + 13 * scar : fjord ? 49 + 12 * scar : 117
  // Retain a lip all the way to the sea so an elevated reach can never
  // spill sideways through a low shoulder.
  const side = Math.max(h, y + Math.min(42, Math.max(0, q) * 0.68) * smooth(y / 21))
  const wall = shelf + (side - shelf) * smooth((q - terrace) / ramp)
  const estuary = smooth((d - v.length + 280) / 240)
  const blend = smooth((310 - q) / 130) * smooth((d + 174) / 160) * smooth((v.length + 55 - d) / 96)
  return h + blend * (wall - h) * (1 - estuary * 0.6 * smooth((q - 21) / 58))
}

export const volcano = { x: 2650, z: 2930, level: 467 }
export function caldera(x, z, h) {
  const u = x - volcano.x,
    w = z - volcano.z
  if (Math.abs(u) > 1130 || Math.abs(w) > 1130) return h
  const a = Math.atan2(w, u),
    r = Math.hypot(u, w)
  const flutes =
    0.5 * Math.cos(13 * a + r / 226) + 0.29 * Math.sin(21 * a) + 0.18 * Math.cos(35 * a + r / 128)
  const radial = r * (1 + 0.056 * Math.sin(a * 4) + 0.036 * Math.cos(a * 7) + 0.046 * flutes)
  const rim = 764 + 31 * Math.cos(5 * a) + 26 * flutes - 197 * smooth((Math.sin(a + 0.27) - 0.8) * 5)
  const wall = volcano.level - 26 + smooth((radial - 118) / 144) * (rim - volcano.level + 26)
  const cone = rim - 1.36 * Math.max(0, radial - 250) + Math.max(0, radial - 561) * 0.65
  const peak = Math.max(Math.min(wall, cone), 145 - 0.32 * Math.max(0, radial - 540) + 18 * flutes)
  return Math.max(h, -110 + (peak + 110) * smooth((1130 - r) / 260))
}
