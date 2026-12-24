import { courseFor, clamp, mix, TAU } from './world.js'

// Fraction of the forecast wind at wing height. Surface friction leaves
// 40% at ground level, 55% at 10 m and full strength around 140 m.
export function windProfile(clearance) {
  const h = Math.max(0, clearance)
  return 0.4 + (0.78 * h) / (42 + h)
}

export function windExposure(s, clearance) {
  return windProfile(clearance) * clamp(1 - s.shield / 3) * (s.run ? 0.35 : 1)
}

// One envelope for airframe sound and controller vibration. Square the load so light
// gusts barely register. Lee roughness already includes exposure.
export function turbulence(air) {
  const load = air.exposure * Math.hypot(air.gust, 1.3 * air.draft, 0.65 * air.eddy) + air.rough
  return clamp(load / 7) ** 2
}

export function weatherVibration(s, reduced) {
  const load = s.turbulence ?? 0
  if (reduced || s.parked || s.takeoff || load < 0.12) return 0
  return 0.04 + 0.12 * load
}

// Vertical flow turns parallel to the ground near the surface.
export const verticalWind = (draft, clearance) => draft * clamp(clearance / 40)

export const dayLength = 16 * 60
export const times = { Dawn: 6, Day: 10, Sunset: 18, Night: 0 }
export const weatherLength = 72
const transition = 16
const clear = { name: 'Clear', speed: 0, gust: 0, cloud: 0, rain: 0, mist: 0 }
const breeze = { name: 'Breeze', speed: 4, gust: 1.5, cloud: 0.25, rain: 0, mist: 0 }
const showers = { name: 'Showers', speed: 7, gust: 3.6, cloud: 0.78, rain: 0.62, mist: 0.58 }
const mist = { name: 'Mist', speed: 1.5, gust: 0.5, cloud: 0.47, rain: 0, mist: 1 }
const squall = { name: 'Squall', speed: 11, gust: 5.5, cloud: 1, rain: 1, mist: 0.82 }

// Each front gets a long stretch of fair flying on either side.
const fair = [clear, breeze, clear, clear, breeze, clear, clear, breeze]
const previousForecast = [
  ...fair, showers,
  ...fair, clear, mist,
  ...fair, clear, breeze, squall,
]
// Trim only fair slots. Keep the original wind clock of each system,
// including its approach, so pinned contract gusts keep their pacing.
const systems = [0, 1, 2, 6, 7, 8, 9, 10, 11, 15, 16, 17, 18, 19, 20, 27, 28, 29]
export const forecast = systems.map((slot) => previousForecast[slot])
// Pause and Free flight use the first slot of each named front as a preset.
export const weatherPresets = forecast.flatMap(({ name }, i) =>
  forecast.findIndex(w => w.name === name) === i ? [[i, name]] : [])
export const skyVersion = 3
export const missionWeather = { 1: 'Breeze', 6: 'Breeze', 12: 'Showers', 13: 'Showers', 17: 'Showers', 18: 'Squall', 21: 'Squall',
  24: 'Breeze', 30: 'Mist', 32: 'Mist', 35: 'Mist', 36: 'Clear', 42: 'Clear', 48: 'Clear' }

// Bearings point downwind. Adjacent wet and breezy slots belong to
// the same system. A change of prevailing wind happens in calm air.
function bearing(i, legacy) {
  const front = previousForecast[i - 1] === breeze ? i - 1 : i
  return !legacy && previousForecast[front + 1] === showers ? 1.05 : 1.3 + (front - 1) * 2.35
}
const oldShowers = { ...showers, speed: 5, gust: 2 }

export const weatherStart = (name) => weatherLength * forecast.findIndex((w) => w.name === name)

// Old checkpoints and imported backups used an eight-minute day and six
// weather slots. Keep the local hour and resume within the same front.
export function migrateSky(save) {
  if (!save || save.skyVersion === skyVersion) return
  const recent = save.skyVersion === 2
  if (!recent && Number.isFinite(save.dayTime)) save.dayTime *= 2
  const old = recent ? previousForecast : [clear, breeze, showers, clear, mist, squall]
  const slot = Math.floor(save.weatherTime / weatherLength)
  if (old[slot]) {
    const offset = save.weatherTime % weatherLength
    const next = old[(slot + 1) % old.length]
    // Retain the exact system if it survived. For a removed fair spell
    // match both sides of the blend, even before the name switches.
    const retained = recent ? systems.indexOf(slot) : -1
    const match = retained >= 0 ? retained : forecast.findIndex(
      (w, i) => w === old[slot] && forecast[(i + 1) % forecast.length] === next,
    )
    // Mist no longer leads directly into a squall. Keep the displayed
    // weather if the checkpoint falls partway through that transition.
    let start = match >= 0 ? match * weatherLength : weatherStart(old[slot].name)
    if (match < 0 && offset >= weatherLength - transition / 2) start = weatherStart(next.name) - weatherLength
    // The HUD shows the wind as well as the sky. Finish an active v2
    // system on its original bearing, including a removed Breeze slot.
    if (recent && (old[slot].speed || (next.speed && offset > weatherLength - transition)))
      save.resumeWind = slot - match
    save.weatherTime = start + offset
  }
  save.skyVersion = skyVersion
}

export function selectWeather(save, time) {
  delete save.resumeWind
  save.weatherTime = time
}

const smooth = (n) => clamp(n) ** 2 * (3 - 2 * clamp(n))

// Smooth value noise. Integer lattice samples depend only on position,
// so a sight trace can visit the same patches in any order.
function sample(i, j) {
  let n = Math.imul(i, 374761393) + Math.imul(j, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return (n ^ (n >>> 16)) / 2147483648
}

export function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z)
  const u = smooth(x - i)
  return mix(
    mix(sample(i, j), sample(i + 1, j), u),
    mix(sample(i, j + 1), sample(i + 1, j + 1), u),
    smooth(z - j),
  )
}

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

// Keep a separate wind clock for routes with a fixed sky.
export function courseSky(m, s) {
  if (m?.hour == null) return
  return { id: 'tour', hour: m.hour, condition: m.weather ?? missionWeather[m.id] ?? 'Clear',
    elapsed: s?.time ?? 0, wind: s ? (s.courseWind ??= {}) : {} }
}

export function pinnedSky(s, save) {
  const fixed = courseSky(courseFor(s), s)
  if (fixed) return fixed
  // Hold the story front while it is selected. Keep the sun moving and
  // respect a different forecast chosen in the sky picker or Pause.
  if (s.courseVersion === 3 && missionWeather[s.id] && save.weatherTime === weatherStart(missionWeather[s.id]))
    return { hold: true, elapsed: s.time }
  if (s.lesson?.drill) return {
    id: 'school', condition: 'Clear', wind: {}, elapsed: s.time,
    hour: ({ turns: 10, pitch: 13, timing: 16, show: 17, stall: 12, final: 10, solo: 17.5 })[s.lesson.drill],
  }
  if (s.thermal) return { id: 'thermal', condition: 'Clear', hour: 13, wind: {}, elapsed: s.time }
  // Keep the approach sky through rollout, even on a saved touchdown.
  return s.unloading ? (s.lesson?.bill ?? save.courier.last) : s.delivery
}

// Contracts hold the sun and forecast in place while gusts and clouds
// keep moving. Free flight resumes with its own untouched weather clocks.
export function conditions(save, out = {}, job) {
  const { windTravel = 0, driftX = 0, driftZ = 0 } = job?.wind ?? save
  let { dayTime, weatherTime } = save
  const crosswind = job?.condition === 'Crosswind'
  if (job?.wind) {
    dayTime = (dayLength * (job.hour ?? (job.condition === 'Night mail' ? times.Night : times.Day))) / 24
    weatherTime = weatherStart(job.id === 'tour' ? job.condition : crosswind ? 'Breeze' : job.condition === 'Squall' ? 'Squall' : 'Clear')
  }
  daylight(dayTime, out)
  const slot = Math.floor(weatherTime / weatherLength)
  const resume = job?.wind ? undefined : save.resumeWind
  out.resumeWind = resume
  // An old checkpoint may be mid-shower. Keep the old profile until calm.
  let a = forecast[slot], b = forecast[(slot + 1) % forecast.length]
  if (resume != null) {
    if (a === showers) a = oldShowers
    if (b === showers) b = oldShowers
  }
  const blend = smooth(((weatherTime % weatherLength) - (weatherLength - transition)) / transition)
  out.name = blend < 0.5 ? a.name : b.name
  out.cloud = mix(a.cloud, b.cloud, blend)
  out.rain = mix(a.rain, b.rain, blend)
  // Keep the pavement wet as a front passes and into the next clear spell.
  const wet = !job?.wind && Number.isFinite(save.wetness) ? clamp(save.wetness) : 0
  out.wetness = Math.max(wet, smooth(out.rain * 3))
  out.mist = mix(a.mist, b.mist, blend)
  out.weatherTime = weatherTime
  const system = resume == null ? systems[slot] : slot + resume
  const t = system * weatherLength + (weatherTime % weatherLength) + (job?.elapsed ?? 0)
  // Six full thermal cycles per forecast, including across wraparound.
  // All cuts skip multiples of three slots, in calm air. The wind
  // oscillation retains its six-slot period within each system.
  // Pinned contracts still advance on elapsed flight time.
  out.thermalPhase = (weatherTime + (job?.elapsed ?? 0)) / (3 * weatherLength)
  const angle = (t * TAU) / (6 * weatherLength)
  const gust = mix(a.gust, b.gust, blend)
  // Even a pinned contract only veers a few degrees either side of
  // the prevailing bearing, plus a shorter ±12° gust wobble.
  const front = a.speed ? system : (system + 1) % previousForecast.length
  const base = bearing(front, resume != null)
  const prevailing = base + 0.08 * Math.sin(angle)
  const direction = prevailing + 0.14 * Math.sin(angle * 63) + 0.07 * Math.sin(angle * 123)
  // Broad surges move the whole sky. Smaller eddies travel with the
  // cloud field and are sampled separately at each aircraft.
  out.turbulence = gust
  out.surge = noise(t / 3, 17)
  out.gust = gust * out.surge
  const mean = mix(a.speed, b.speed, blend)
  out.meanX = crosswind ? 6 : mean * Math.sin(prevailing)
  out.meanZ = crosswind ? 0 : -mean * Math.cos(prevailing)
  out.speed = mean + out.gust
  out.windX = out.speed * Math.sin(direction)
  out.windZ = -out.speed * Math.cos(direction)
  if (crosswind) {
    out.name = 'Crosswind'
    out.windX = out.speed = 6 + out.gust
    out.windZ = 0
  }
  out.windTravel = windTravel
  out.driftX = driftX
  out.driftZ = driftZ
  out.draft = gust * 0.38 * noise(t / 1.8, 31)
  return out
}

export function tickWeather(save, dt, out, job) {
  if (!job?.wind) {
    save.wetness = Math.max(0, (out?.wetness ?? save.wetness ?? 0) - dt / 37)
    save.dayTime = (save.dayTime + dt) % dayLength
    const slot = Math.floor(save.weatherTime / weatherLength)
    if (!job?.hold) save.weatherTime = (save.weatherTime + dt) % (forecast.length * weatherLength)
    if (save.resumeWind != null) {
      const next = Math.floor(save.weatherTime / weatherLength)
      if (next !== slot && forecast[next] === clear) delete save.resumeWind
    }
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
