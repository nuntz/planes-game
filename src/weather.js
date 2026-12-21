import { clamp, mix, TAU } from './world.js'

// Wind eases in above the surface and as the respawn shield wears off.
export function windExposure(s, clearance) {
  return clamp((clearance - 12) / 85) * clamp(1 - s.shield / 3) * (s.run ? 0.35 : 1)
}

export const verticalWind = (sky, clearance) => (sky.draft ?? 0) * clamp((clearance - 35) / 45)

export const dayLength = 480
export const times = { Dawn: 6, Day: 10, Sunset: 18, Night: 0 }
export const weatherLength = 72
const clear = { name: 'Clear', speed: 0, gust: 0, cloud: 0, rain: 0, mist: 0 }
export const forecast = [
  clear,
  { name: 'Breeze', speed: 4, gust: 1.5, cloud: 0.25, rain: 0, mist: 0 },
  { name: 'Showers', speed: 5, gust: 2, cloud: 0.78, rain: 0.62, mist: 0.58 },
  clear,
  { name: 'Mist', speed: 1.5, gust: 0.5, cloud: 0.47, rain: 0, mist: 1 },
  { name: 'Squall', speed: 7, gust: 3.5, cloud: 1, rain: 1, mist: 0.82 },
]
const smooth = (n) => clamp(n) ** 2 * (3 - 2 * clamp(n))

// Separate clocks let the same route see different weather each night.
export function daylight(dayTime, out = {}) {
  const hour = (dayTime * 24) / dayLength
  out.dayTime = dayTime
  out.hour = hour
  out.angle = ((hour - 6) * TAU) / 24
  const altitude = Math.sin(out.angle)
  out.night = smooth((0.12 - altitude) / 0.38)
  out.twilight = 1 - smooth(Math.abs(altitude) / 0.51)
  out.phase = hour < 5 || hour >= 19 ? 'Night' : hour < 8 ? 'Dawn' : hour < 16 ? 'Day' : 'Sunset'
  return out
}

// Contracts hold the sun and forecast in place while gusts and clouds
// keep moving. Free flight resumes with its own untouched weather clocks.
export function conditions(save, out = {}, job) {
  const { windTravel = 0, driftX = 0, driftZ = 0 } = job?.wind ?? save
  let { dayTime, weatherTime } = save
  const crosswind = job?.condition === 'Crosswind'
  if (job?.wind) {
    dayTime = (dayLength * (job.condition === 'Night mail' ? times.Night : times.Day)) / 24
    weatherTime = weatherLength * (crosswind ? 1 : job.condition === 'Squall' ? 5 : 0)
  }
  daylight(dayTime, out)
  const slot = Math.floor(weatherTime / weatherLength)
  const a = forecast[slot],
    b = forecast[(slot + 1) % forecast.length]
  const blend = smooth(((weatherTime % weatherLength) - (weatherLength - 16)) / 16)
  out.name = blend < 0.5 ? a.name : b.name
  out.cloud = mix(a.cloud, b.cloud, blend)
  out.rain = mix(a.rain, b.rain, blend)
  // Keep the pavement wet as a front passes and into the next clear spell.
  const wet = !job?.wind && Number.isFinite(save.wetness) ? clamp(save.wetness) : 0
  out.wetness = Math.max(wet, smooth(out.rain * 3))
  out.mist = mix(a.mist, b.mist, blend)
  const angle = ((weatherTime + (job?.elapsed ?? 0)) * TAU) / (forecast.length * weatherLength)
  const gust = mix(a.gust, b.gust, blend)
  const direction = angle * 3 - 2.1 + 0.28 * Math.sin(angle * 63) + 0.12 * Math.sin(angle * 123)
  out.surge = 0.66 * Math.sin(angle * 52) + 0.34 * Math.sin(angle * 114)
  out.speed = mix(a.speed, b.speed, blend) + gust * out.surge
  out.windX = out.speed * Math.sin(direction)
  out.windZ = -out.speed * Math.cos(direction)
  if (crosswind) {
    out.name = 'Crosswind'
    out.windX = out.speed = 6 + gust * out.surge
    out.windZ = 0
  }
  out.windTravel = windTravel
  out.driftX = driftX
  out.driftZ = driftZ
  out.draft = gust * (0.38 * Math.sin(angle * 91) + 0.14 * Math.sin(angle * 196))
  return out
}

export function tickWeather(save, dt, out, job) {
  if (!job?.wind) {
    save.wetness = Math.max(0, (out?.wetness ?? save.wetness ?? 0) - dt / 37)
    save.dayTime = (save.dayTime + dt) % dayLength
    save.weatherTime = (save.weatherTime + dt) % (forecast.length * weatherLength)
  }
  // Accumulate motion so changing the forecast never moves a blade or a
  // cloud retroactively. The same values drive drawing and collision tests.
  const sky = conditions(save, out, job)
  if (!job?.wind) save.wetness = sky.wetness
  const motion = job?.wind ?? save
  motion.windTravel = sky.windTravel += sky.speed * dt
  motion.driftX = sky.driftX += sky.windX * dt
  motion.driftZ = sky.driftZ += sky.windZ * dt
  return sky
}
