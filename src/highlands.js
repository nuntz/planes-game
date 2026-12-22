import { millRelief } from './cascades.js'
import { clamp, mix } from './math.js'

// Local building levels stay relative to the original summit. The chart,
// terrain tiles and altimeter all see the same cut and fill beneath them.
// Each bench specifies east, level, south, flat radius and shoulder width.
export function highlands(sample) {
  const sites = {}
  const cells = new Map()
  const key = (x, z) => Math.floor(x / 512) * 64 + Math.floor(z / 512)
  function add(id, x, z, benches, road = []) {
    const site = { x, z, base: sample(x, z), benches, road }
    sites[id] = site
    for (const [dx, , dz, r, width] of benches) {
      const extent = r + width * 1.5 + 16
      for (let i = x + dx - extent; i <= x + dx + extent + 512; i += 512)
        for (let j = z + dz - extent; j <= z + dz + extent + 512; j += 512)
          cells.set(key(i, j), site)
    }
  }
  add('temple', 5550, 7300, [[0, 11, 0, 101, 161], [209, -36, 5, 35, 64]], [
    [62, 11.5, 6], [111, 11.5, 7], [151, -4, 8], [186, -26, 6], [209, -35, 5],
  ])
  add('rocket', -5900, 5900, [[0, 11, 0, 89, 144], [-58, -27, 195, 51, 74]], [
    [0, 14, 58], [-17, 12, 103], [-45, -9, 127], [-60, -26, 174],
  ])
  add('mill', -6100, 0, [[16, 14, -7, 29, 52], [193, -7, 76, 27, 47]], [
    [16, 15, 2], [22, 15, 27], [70, 15, 25], [121, -3, 39], [193, -6, 76],
  ])
  const station = Math.max(sample(419, -5920), sample(419, -5880)) + 6
  add('castle', 0, -5900, [[0, 10, 0, 66, 186], [470, station - sample(0, -5900), 0, 39, 78]])
  add('stars', 6000, -6000, [[0, 13, 0, 51, 109], [210, -29, 20, 40, 64]], [
    [38, 13.4, 4], [97, 13.6, 6], [154, -10, 18], [183, -25, 26], [211, -28, 28],
  ])

  function grade(x, z, ground) {
    const site = cells.get(key(x, z))
    if (!site) return ground
    const { base, benches, road } = site
    x -= site.x
    z -= site.z
    let h = ground - base
    const [sx, , sz, r] = benches[0]
    // Keep the lower shoulder out of the upper foundation.
    const clearance = clamp((Math.hypot(x - sx, z - sz) - r - 5) / 23)
    for (const bench of benches) {
      const [cx, level, cz, radius, width] = bench
      const u = x - cx, v = z - cz
      const d = Math.sqrt(u * u + v * v) - radius
      if (d > width * 1.5 + 16) continue
      const a = Math.atan2(v, u)
      const spur = 0.21 * Math.sin(5 * a + v / 71) + 0.16 * Math.cos(9 * a + u / 81)
      const folds = Math.sin(x / 22 + z / 30) * Math.cos(z / 13 - x / 39)
      // The eastern couloir has to fall away under the castle's cables.
      const span = site === sites.castle && bench === benches[0]
        ? mix(width, 104, clamp(u / 68) * clamp(1 - Math.abs(v) / 84))
        : width
      const t = clamp((d - 6 - 11 * spur - 3 * folds) / (span * (1 + spur + 0.12 * folds)))
      const weight = 1 - t * t * (3 - 2 * t)
      h = mix(h, level, bench === benches[0] ? weight : weight * clearance)
    }
    if (site === sites.mill) h = millRelief(x, z, h)
    // Cut through any ridge crossing the service road. Keep ravines
    // below the trestles open and ease the cut into both verges.
    for (let i = 1; i < road.length; i++) {
      const [ax, ay, az] = road[i - 1], [bx, by, bz] = road[i]
      const u = bx - ax, v = bz - az
      const t = clamp(((x - ax) * u + (z - az) * v) / (u * u + v * v))
      const d = Math.sqrt((x - ax - t * u) ** 2 + (z - az - t * v) ** 2)
      h = Math.min(h, mix(ay, by, t) - 0.4 + 0.06 * Math.max(0, d - 6) ** 2)
    }
    if (site === sites.castle && x > 400) {
      // The cabin floor comes level with the recessed boarding deck.
      h -= 1.5 * clamp((24 - Math.abs(z)) / 10) * clamp((39 - Math.abs(x - 447)) / 18)
    }
    return base + h
  }
  return { sites, grade }
}
