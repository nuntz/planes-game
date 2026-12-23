import { springRelief } from './cascades.js'

// Landforms use the same metre coordinates as the height field, so chart,
// autopilots and the player all see the same ridges and water depths.
const fade = (v) => Math.min(1, Math.max(0, v))
const towers = [
  // Limestone towers in the northern strait of Emerald Reach.
  // Centre, half-widths at the foot and summit elevation.
  [5740, 5150, 225, 195, 390],
  [6000, 5030, 146, 154, 264],
  [6100, 5290, 176, 156, 345],
  [6380, 5110, 128, 132, 228],
  [6580, 5230, 186, 205, 431],
  [6500, 5500, 127, 131, 177],
  [7260, 4980, 182, 167, 298],
  [7450, 5160, 136, 120, 217],
]

// Shared by the airborne snow effects and heating at the surface.
function smooth(value, low, high) {
  const t = fade((value - low) / (high - low))
  return t * t * (3 - 2 * t)
}

export function snowCover({ x, y, z }) {
  const north = smooth(-z, 2760, 3240)
  const polar = smooth(-x, 2720, 3280)
  const alpine = (1 - smooth(x, 2650, 3050)) * smooth(y, 235, 505)
  return north * Math.max(polar, alpine)
}

export function dunes(x, z) {
  return fade(Math.min((x - 3250) / 500, (5520 - x) / 440, (1770 - Math.abs(z)) / 540))
}

// A sheltered salt pond tucked between the parallel dune ridges.
export function oasis(x, z) {
  const u = (x - 4540) / 128
  const v = (z - 70 + 37 * Math.sin(3 * u)) / 201
  return Math.sqrt(u * u + v * v) + 0.06 * Math.cos(x / 24 + z / 40)
}

export function farmland(x, z) {
  return fade(Math.max(Math.abs(z + 6000) - 550, Math.abs(x - 6000) - 1070) / 300)
}

export const lakeLevel = 388
export function basin(x, z) {
  const u = (x + 1350) / 309
  const v = (z + 5810 + 34 * Math.sin(4 * u)) / 143
  return Math.sqrt(u * u + v * v) + 0.06 * Math.sin(z * 0.046 + x * 0.022)
}

export function relief(x, z, h) {
  h = springRelief(x, z, h)
  // Submerged contours colour the water right up to the structures.
  // A sand spit falls away under the boardwalk at Carousel Pier.
  if (Math.abs(x + 428) < 350 && Math.abs(z + 175) < 216) {
    const across = z + 175 + 12 * Math.sin((x + 428) / 43)
    const r = Math.hypot((x + 428) / 94, across / 56)
    h = Math.max(h, 10 - 35 * r + 3 * Math.sin(z / 11 + x / 23))
  }
  // The tall ship circles in deep water just off the outer sandbars.
  if (Math.abs(x - 8020) < 650 && Math.abs(z + 1320) < 660) {
    const u = x - 8020, v = z + 1320
    const bar = u + 181 + 48 * Math.sin(v / 97) + 16 * Math.sin(v / 47)
    h = Math.max(h, -25 - 0.37 * Math.abs(bar) - 0.00025 * (v + 51) ** 2 + 7 * Math.sin(v / 52))
  }
  // Ground the glacier on two submerged spurs either side of the sound.
  if (Math.abs(x + 6330) < 540 && Math.abs(z + 4950) < 465) {
    const v = z + 4950
    const u = Math.abs(x + 6330 + 27 * Math.sin(v / 57)) - 165
    h = Math.max(h, -8 - 0.0014 * u * u - 0.00074 * v * v + 4 * Math.sin(x / 37 + z / 19))
  }
  // Broad moraine below the castle and a saddle joining the cape's two
  // orchards. Both are dry land all the way to the foot of the hill.
  if (z < -5000) {
    const spur = (cx, cz, width, depth, top) => top * (1 - ((x - cx) / width) ** 2 - ((z - cz) / depth) ** 2)
    if (x > 400 && x < 1000) h = Math.max(h, spur(715, -5454, 355, 161, 24))
    if (x > 5900 && x < 6650) h = Math.max(h, spur(6290, -6450, 282, 358, 99))
  }
  if (x > 3250 && x < 5520 && Math.abs(z) < 1770 && h > 0) {
    // Sweeping dune crests with a long windward face and a steep slip face.
    const wave = x / 286 + 0.35 * Math.sin(z / 224 + x / 520) + 0.07 * Math.cos(z / 83)
    const t = wave - Math.floor(wave)
    const crest = Math.min(t / 0.72, (1 - t) / 0.28)
    h += dunes(x, z) * fade(h / 60) * (99 * crest - h * 0.56)
    const r = oasis(x, z)
    // A broad grassy bench between the water and the steep slip faces.
    const pond = Math.min(17, (r - 1) * 64) + Math.max(0, r - 1.33) * 88
    return h + (pond - h) * fade((2.09 - r) / 0.67)
  }
  if (x > 5500 && x < 7600 && z > 4800 && z < 5700) {
    for (const [cx, cz, w, d, top] of towers) {
      const dx = (x - cx) / w,
        dz = (z - cz) / d
      const r = dx * dx + dz * dz
      if (r >= 1) continue
      const flutes = Math.sin(x / 26 + z / 48) + Math.cos(z / 19 - x / 39)
      const wall = fade(1.44 - 1.76 * r + flutes * 0.096)
      const crown = top - 102 * r + 17 * flutes
      const skirt = 81 - 210 * r + 9 * flutes
      h = Math.max(h, skirt, -110 + wall * (crown + 110))
    }
  } else if (Math.abs(x) < 880 && Math.abs(z - 6000) < 1000) {
    // An annular reef rises to just below the surface around a deep blue hole.
    const u = x + 94,
      v = z - 5840
    const r = Math.sqrt(u * u + v * v) + 12 * Math.sin(x / 51) + 9 * Math.sin(z / 35)
    const shelf = Math.max(0, r - 366) * 0.36 + Math.max(0, 228 - r) * 1.75
    h = Math.max(h, -9 - shelf - 5 * Math.sin(x / 39) * Math.cos(z / 27))
    // A sheltered channel for the turtles, with fingers of shallow
    // coral extending from the reef along its outer edge.
    const pool = Math.hypot(x - 260, z - 6000)
    const spur = pool + 14 * Math.sin(z / 23 + x / 47) + 7 * Math.cos(x / 16)
    h = Math.max(h, -9 - Math.abs(spur - 102) * 0.73 - Math.max(0, z - 6020) * 0.2)
    h -= 22 * fade((90 - pool) / 48)
    // A broken crescent of sand cays on the windward rim.
    const cay = 12 - Math.abs(r - 361) * 0.36 - Math.max(0, 321 - r) * 1.4 + 4 * Math.sin(x / 38 + z / 63)
    h = Math.max(h, Math.min(cay, (-v - 212) * 0.38, (Math.abs(x + 15) - 46) * 0.5))
  } else if (x < -3000 && z > 3000 && h > 110) {
    // Differential erosion leaves benches at the resistant sandstone beds.
    const bed = (h - 110) / 138
    const t = bed - Math.floor(bed)
    const shelf = Math.floor(bed) + fade((t - 0.28) / 0.39)
    h += (shelf - bed) * 112
    // Flatten the crowns of the two highest buttes.
    if (h > 630) h = 630 + (h - 630) * 0.12
  } else if (Math.abs(x + 1350) < 760 && Math.abs(z + 5810) < 390) {
    // A hanging lake in a glacial bowl, with a scalloped, snow-lined rim.
    const r = basin(x, z)
    const ridge = Math.abs(Math.sin(x / 84 + Math.cos(z / 61))) ** 3
    const rim = 511 + 156 * ridge + 39 * Math.cos(z / 33) - (z + 5810) * 0.73
    const bowl = lakeLevel + Math.max(0, r - 1) * 94 + Math.max(0, r - 1.2) * (281 + ridge * 295)
    const shore = Math.max(lakeLevel + 14, rim, h * 0.91)
    h += (Math.min(bowl, shore) - h) * fade((2.31 - r) / 1.02)
  }
  return h
}

// Outlying banks lie along the sea crossings, clear of the floatplane
// lanes. The same submerged shelves tint the water and appear on the map.
export const lighthouseIslets = [
  [-3550, -2900, -0.7, 87],
  [3080, -5300, 0.2, 71],
]
export const banks = [
  ...lighthouseIslets,
  [-3020, 800, 0.54, 41],
  [875, -3120, 0.18, 36],
  [-3130, 5870, 0.8, 58],
  [-5780, 2970, -0.32, 48],
  [2490, 5670, -0.6, 9],
  [6210, 3060, 0.17, 8],
  [3180, -720, -0.7, 11],
  [6300, -2870, 0.14, 32],
  [-3000, -6650, 0.66, 47],
  [-440, 2970, -0.13, 9],
].map(([x, z, a, peak]) => ({ x, z, c: Math.cos(a), s: Math.sin(a), peak }))

export function littoral(x, z, h) {
  for (const b of banks) {
    const dx = x - b.x,
      dz = z - b.z
    if (Math.abs(dx) > 840 || Math.abs(dz) > 840) continue
    const u = dx * b.c + dz * b.s,
      v = dz * b.c - dx * b.s
    const bar = b.peak < 15
    const cross = v - 64 * Math.sin(u / 177) - 13 * Math.sin(u / 48)
    const r = Math.hypot(u / 417, cross / (bar ? 108 : 146))
    const shelf = -8 - 104 * Math.max(0, r - 0.81)
    const teeth = 0.32 + 0.36 * Math.cos(u / 36 + v / 77) + 0.31 * Math.cos(v / 39 - u / 59)
    const crest = bar
      ? b.peak - 0.107 * Math.abs(cross) - 0.023 * Math.abs(u) + 4 * teeth
      : b.peak * (1 - r * r) * teeth - 0.24 * Math.abs(cross)
    h = Math.max(h, shelf, Math.min(crest, (1 - r) * 119))
  }
  // The broad leeward shelves expose flats and hooked spits. Deeper
  // scallops cut through the windward side into small pocket beaches.
  if (h > -86 && h < 86) {
    const edge = Math.max(
      Math.min(z - 3230, x - 900, 4830 - x),
      Math.min(x - 900, z - 900, 2250 - z, 2500 - x),
      Math.min(-4230 - x, 2220 - z, z - 650),
    )
    if (edge <= 0) return h
    const cut =
      Math.sin(x / 119 + z / 215) + 0.62 * Math.sin(z / 74 - x / 119) + 0.35 * Math.sin(x / 52 + z / 66)
    const blend = fade(1 - Math.abs(h) / 86) * fade(edge / 188)
    h += blend * (24 * cut - 0.52 * h)
  }
  return h
}
