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
  if (x > 3250 && x < 5520 && Math.abs(z) < 1770 && h > 0) {
    // Sweeping dune crests with a long windward face and a steep slip face.
    const wave = x / 266 + 0.29 * Math.sin(z / 180 + x / 490) + 0.08 * Math.cos(z / 74)
    const t = wave - Math.floor(wave)
    const crest = Math.min(t / 0.72, (1 - t) / 0.28)
    return h + dunes(x, z) * fade(h / 60) * (98 * crest - h * 0.57)
  }
  if (x > 5500 && x < 7600 && z > 4800 && z < 5700) {
    for (const [cx, cz, w, d, top] of towers) {
      const dx = (x - cx) / w,
        dz = (z - cz) / d
      const r = dx * dx + dz * dz
      if (r >= 1) continue
      const flutes = Math.sin(x / 26 + z / 48) + Math.cos(z / 19 - x / 39)
      const wall = fade(1.45 - 1.7 * r + flutes * 0.067)
      h = Math.max(h, -110 + wall * (top + 110 - 83 * r + 9 * flutes))
    }
  } else if (Math.abs(x) < 880 && Math.abs(z - 6000) < 1000) {
    // An annular reef rises to just below the surface around a deep blue hole.
    const u = x + 94,
      v = z - 5840
    const r = Math.sqrt(u * u + v * v) + 12 * Math.sin(x / 51) + 9 * Math.sin(z / 35)
    const shelf = Math.max(0, r - 366) * 0.36 + Math.max(0, 228 - r) * 1.75
    h = Math.max(h, -8 - shelf - 6 * Math.sin(x / 39) * Math.cos(z / 27))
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
    const rim = 537 + 54 * Math.sin(x / 57) + 21 * Math.cos(z / 33) - (z + 5810) * 0.49
    const bowl = lakeLevel + Math.max(0, r - 1) * 298
    const shore = Math.max(lakeLevel + 14, rim, h)
    h += (Math.min(bowl, shore) - h) * fade((2.31 - r) / 1.02)
  }
  return h
}
