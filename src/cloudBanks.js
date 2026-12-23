import { clamp, random, TAU } from './math.js'
import { extent } from './cloudShapes.js'

export const wrap = (x) => x - 16000 * Math.round(x / 16000)

// Generate the same cumulus bases for rendering and soaring. Keep the
// small fragments and valley fog out of the thermal field.
function layout() {
  const rng = random(4032)
  const banks = []
  function add(x, y, z, shape, scale, rise, yaw, fog = false) {
    const depth = scale * (0.73 + rng() * 0.44)
    const position = { x, y: y + (extent.y / 2 - 5) * scale * rise, z }
    banks.push({ position, base: y, shape, scale, rise, yaw, depth, fog })
  }
  // Frame the first flight with two taller banks and a gap out to sea.
  add(-1560, 865, -2680, 6, 16, 1.08, -0.24)
  add(1780, 848, -2260, 4, 14, 1, 0.31)
  add(-1689, 938, -4117, 5, 15, 1, 0.11)
  add(480, 1070, -3980, 1, 12, 0.77, 0.24)
  add(-530, 790, -3100, 0, 7.8, 0.63, -0.2)
  for (let i = 0; i < 360 && banks.length < 117; i++) {
    const x = (rng() - 0.5) * 16000,
      z = (rng() - 0.5) * 16000
    const y = 820 + rng() ** 2 * 1610
    if (Math.hypot(x, z) < 2500 || (Math.abs(x) < 2200 && z < 0 && z > -4900)) continue
    if (banks.some(({ position: p }) => wrap(p.x - x) ** 2 + wrap(p.z - z) ** 2 < 1090 ** 2)) continue
    const shape = Math.floor(rng() * 8)
    add(x, y, z, shape, 11 + rng() * 8, 0.71 + rng() * 0.64, rng() * TAU)
  }
  const cumulus = banks.slice()
  // Fragments peeling off the edges give the eye smaller landmarks for speed.
  for (const { position: p } of banks.slice(0, 75)) {
    const a = rng() * TAU
    add(
      p.x + 840 * Math.cos(a),
      p.y - 295,
      p.z + 840 * Math.sin(a),
      Math.floor(rng() * 3),
      4 + rng() * 5,
      0.52 + rng() * 0.4,
      a,
    )
  }
  for (const [x, y, z] of [
    [-7870, 241, -980],
    [-6820, 335, 75],
    [-480, 486, -7520],
    [-920, 582, -6030],
    [5220, 375, 5020],
    [-5480, 332, -7380],
  ])
    add(x, y, z, 0, 17, 0.18, 0.1, true)
  return { banks, cumulus }
}

const { banks, cumulus } = layout()
export { banks }

// Thermals need the sun on the ground. They weaken through twilight and
// stop at night, when only slope lift is left.
export function thermal(s, sky) {
  const { driftX = 0, driftZ = 0, rain = 0, night = 0 } = sky
  if (night >= 1) return 0
  const x = s.x - driftX,
    z = s.z - driftZ
  for (const bank of cumulus) {
    const ceiling = bank.base - 105 * rain
    if (s.y >= ceiling) continue
    const radius = 29 * bank.scale
    const dx = wrap(bank.position.x - x)
    if (Math.abs(dx) >= radius) continue
    const dz = wrap(bank.position.z - z)
    const core = 1 - (dx * dx + dz * dz) / (radius * radius)
    if (core > 0) return 6 * core ** 2 * clamp((ceiling - s.y) / 130) * (1 - 0.8 * rain) * (1 - night)
  }
  return 0
}
