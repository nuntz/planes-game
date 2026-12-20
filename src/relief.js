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
