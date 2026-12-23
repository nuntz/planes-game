import { clamp, random, TAU } from './math.js'
import { height, regionAt, waterLevel } from './world.js'
import { dunes, oasis, snowCover } from './relief.js'
import { windProfile } from './weather.js'
import { extent, origin, cloudShapes } from './cloudShapes.js'

export const wrap = (x) => x - 16000 * Math.round(x / 16000)

// Generate the same cumulus bases for rendering and soaring. Keep the
// small fragments and valley fog out of the thermal field.
function layout() {
  const rng = random(4032)
  const banks = []
  function add(x, y, z, shape, scale, rise, yaw, fog = false) {
    const depth = scale * (0.73 + rng() * 0.44)
    const position = { x, y: y + (extent.y / 2 - 5) * scale * rise, z }
    banks.push({ position, base: y, shape, scale, rise, yaw, depth, fog, offset: origin(shape) })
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
  // Stagger neighbouring banks without consuming any layout randomness.
  cumulus.forEach((bank, i) => {
    bank.phase = (i * 0.61803398875) % 1
  })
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
export { banks, cumulus }

export const cellRadius = (bank) => 29 * bank.scale
export const cellStrength = (rain) => clamp((rain - 0.65) / 0.35)

export function surfaceHeating(x, y, z, water) {
  // Even at sea a well-centred, slow glider can just climb in fair weather.
  if (water != null) return 0.27
  const dry = regionAt(x, z).id === 4 ? 1 : dunes(x, z) * clamp((oasis(x, z) - 1.5) / 0.5)
  return (1 + 0.15 * dry) * (1 - 0.88 * snowCover({ x, y, z }))
}

// Thermals need the sun on the ground. They weaken through twilight and
// stop at night, when only slope lift is left.
export function solarHeating(sky) {
  const { rain = 0, night = 0, cloud = 0, mist = 0 } = sky
  // Rain, overcast and mist describe the same front. Use the strongest
  // limit on heating so Showers still leave some climbable air.
  const shade = Math.max(0.8 * rain, 0.65 * clamp((cloud - 0.5) / 0.5), 0.88 * mist ** 3)
  // Ground heating lags the sun by an hour. Keep a generous shoulder
  // on either side of the peak for morning and late-day soaring.
  const hour = sky.hour ?? 13
  const sun = 0.52 + 0.48 * Math.cos(((hour - 13) * TAU) / 24)
  return sun * (1 - shade) * (1 - night)
}

// dx and dz locate the wrapped bank relative to the observer. Keep the
// axis relative too, so physics never loses precision adding world coords.
export function thermalColumn(bank, sky, s, dx, dz, heating, range = 0) {
  const { windX = 0, windZ = 0, speed = 0, rain = 0 } = sky
  const ceiling = bank.base - 105 * rain
  if (!heating) return
  const radius = cellRadius(bank)
  const wind = clamp(speed / 10)
  // Approximate the mean wind halfway up the column. Limit the lean
  // to about one radius so the cloud remains a useful landmark.
  const lean = radius * windProfile(ceiling / 2) * 0.1 * (speed > 8 ? 8 / speed : 1)
  const width = radius * (1 - 0.3 * wind)
  if (dx * dx + dz * dz > ((range || Math.SQRT2 * width) + speed * lean) ** 2) return

  // A short lull centred on mid-cycle, with about 26 seconds
  // of decay and rebuilding on either side of it.
  const phase = ((sky.thermalPhase ?? 0) + bank.phase) % 1
  const active = clamp((Math.abs(phase - 0.5) - 0.04) / 0.12)
  if (!active) return

  // Project once per nearby bank, in the same wrapped copy as the
  // aircraft. Every altitude in the column shares that ground source.
  const footX = s.x + dx - windX * lean, footZ = s.z + dz - windZ * lean
  const floor = height(footX, footZ)
  const water = waterLevel(footX, footZ, floor)
  const ground = water ?? floor
  if (ground >= ceiling) return
  const surface = surfaceHeating(footX, floor, footZ, water)
  return { dx, dz, lean, ground, ceiling, width, heating, active, surface }
}

export function axisAt(column, sky, y) {
  const { dx, dz, lean, ground, ceiling, width, heating, active, surface } = column
  const depth = ceiling - y
  const offset = lean * clamp(depth / (ceiling - ground))
  const strength = clamp(depth / 130) * heating * active * surface
  return { dx: dx - (sky.windX ?? 0) * offset, dz: dz - (sky.windZ ?? 0) * offset, width, strength }
}

export function thermalCore(bank, sky, s, dx, dz, heating = solarHeating(sky)) {
  if (s.y >= bank.base - 105 * (sky.rain ?? 0)) return
  const column = thermalColumn(bank, sky, s, dx, dz, heating)
  if (column) return axisAt(column, sky, s.y)
}

export const coreFraction = (axis, distance2) => 1 - distance2 / axis.width ** 2
export const coreLift = (axis, core) => 6 * core ** 2 * axis.strength

export function cloudAir(s, sky) {
  const { driftX = 0, driftZ = 0, rain = 0, speed = 0 } = sky
  const heating = solarHeating(sky)
  const wind = clamp(speed / 10)
  const x = s.x - driftX,
    z = s.z - driftZ
  const air = { lift: 0, turbulence: 0, cell: 0 }
  const spread = 1 + 0.47 * rain
  for (const bank of cumulus) {
    const ceiling = bank.base - 105 * rain
    const dx = wrap(bank.position.x - x)
    if (Math.abs(dx) > 60 * bank.scale * spread) continue
    const dz = wrap(bank.position.z - z)
    if (Math.abs(dz) > 60 * bank.scale * spread) continue
    const depth = ceiling - s.y
    if (depth > 0) {
      // Rain falls under the bank even when the rising column leans away.
      if (rain > 0.65) {
        const radius = cellRadius(bank)
        const cell = clamp(1 - (dx * dx + dz * dz) / radius ** 2)
        air.cell = Math.max(air.cell, cell * clamp(depth / 100) * cellStrength(rain))
        air.turbulence = Math.max(air.turbulence, air.cell)
      }
      const axis = thermalCore(bank, sky, s, dx, dz, heating)
      if (!axis) continue
      const { strength } = axis
      const core = coreFraction(axis, axis.dx ** 2 + axis.dz ** 2)
      if (core <= -1) continue
      // A soft sink ring from 1 to √2 radii. Overlapping rings never
      // stack or cancel a neighbouring climb.
      if (core < 0) {
        const ring = -4 * core * (1 + core)
        if (air.lift <= 0) air.lift = Math.min(air.lift, -1.2 * ring ** 2 * strength)
        continue
      }
      air.lift = Math.max(air.lift, coreLift(axis, core))
      const edge = clamp(1 - Math.abs(core - 0.4) / 0.4) * strength * (1 + 0.8 * wind)
      air.turbulence = Math.max(air.turbulence, edge)
    } else if (sky.turbulence) {
      // Sample the renderer's density in bank space, including rain
      // spread, lowered bases and wrapping across the island map.
      const cos = Math.cos(bank.yaw), sin = Math.sin(bank.yaw)
      const density = cloudShapes().sample(
        bank.offset,
        extent.x / 2 + (dz * sin - dx * cos) / (spread * bank.scale),
        extent.y / 2 + (s.y - bank.position.y + 105 * rain) / (bank.scale * bank.rise),
        extent.z / 2 - (dx * sin + dz * cos) / (spread * bank.depth),
      )
      air.turbulence = Math.max(air.turbulence, clamp((density + 2) / 6))
    }
  }
  return air
}
