import { conditions, dayLength, weatherLength, forecast } from './weather.js'
import { bearing, clamp, dist, fields, height, hillSites, courseFor, random, regions, settlements, turn } from './world.js'

// The navigation point is above the model so following a clue always
// leads to an aerial view, including at the two mountain summits.
export const landmarks = [
  ['pier', 'Carousel Pier', 170, 'Look for a wheel turning over the bay.', -218, -175],
  ['ship', 'The Scarlet Gull', 160, 'Red sails lie off the northeast coast.', 2020, -1320],
  ['temple', 'Temple of the Sun', 185, 'A golden crown rises above the southern hills.'],
  ['turtle', 'Turtle Lagoon', 115, 'A family swims in the middle of the atoll.', 260, 0],
  ['rocket', 'Canyon Launchpad', 220, 'Watch for a plume over the central mesa.'],
  ['mill', 'Cloudmill Falls', 195, 'Trace the waterfall up to the windmill.'],
  ['ice', 'Penguin Passage', 210, 'Look for an icy arch in the southern channel.', -330, 1050],
  ['castle', 'Highwind Castle', 235, 'A flag flies above the tallest peak.'],
  ['stars', 'Moonwatch Dome', 205, 'A telescope sweeps the heart of the cape.'],
].map(([id, name, above, hint, dx, dz], region) => {
  const { x, z, base } = hillSites[id] ?? { x: regions[region].x + dx, z: regions[region].z + dz, base: 0 }
  return { id, name, region, x, z, base, y: base + above, hint }
})

export const gullCourse = { radius: 171, phase: -0.65, rate: 0.021, aspect: 0.84 }
export function pose(course, time) {
  const { phase, rate, radius, aspect } = course,
    a = phase + time * rate
  const x = Math.sin(a),
    z = Math.cos(a)
  return {
    x: x * radius,
    z: z * radius * aspect,
    yaw: Math.atan2(x * aspect, z),
    speed: radius * rate * Math.hypot(z, x * aspect),
  }
}

// Keep the radar, the collection radius and the rendered location together.
export function discoveryPosition(p, time) {
  if (p.id === 'ship') {
    const vessel = pose(gullCourse, time)
    return { ...p, x: p.x + vessel.x, z: p.z + vessel.z }
  }
  if (p.circle) {
    const { radius, speed } = p.circle
    const a = ((time - p.born) * speed) / radius
    const direction = p.heading - (p.id === 'manta' ? Math.PI / 2 : 0)
    return {
      ...p,
      x: p.x + radius * (Math.sin(direction - a) - Math.sin(direction)),
      z: p.z + radius * (Math.cos(direction) - Math.cos(direction - a)),
      heading: p.heading - a,
    }
  }
  if (!p.drift) return p
  const age = 180 * Math.tanh(Math.max(0, time - p.born) / 180)
  return { ...p, x: p.x + age * p.drift.x, z: p.z + age * p.drift.z, y: p.y + age * p.drift.y }
}

export const visitors = [
  ['balloons', 'Balloon Jubilee', 'Look above villages in fair weather.', 'fair'],
  ['whale', 'Cloud Whales', 'Look for a spout among the clouds.'],
  ['kites', 'Koi Parade', 'Long tails flutter above the rooftops.'],
  ['blimp', 'The Bumblebee', 'An airship circles a village.'],
  ['saucers', 'Little Green Visitors', 'Watch the stars for strange lights.', 'dark'],
  ['lanterns', 'Lantern Festival', 'Golden lights rise from a village at dusk.', 'dark'],
  ['rainbow', 'Double Rainbow', 'Search the showers for a splash of color.', 'wet'],
  ['manta', 'Sky Mantas', 'Broad wings ride the gusts.'],
  ['fireworks', 'Starburst Show', 'Watch the sky over villages at night.', 'dark'],
].map(([id, name, hint, when]) => ({ id, name, hint, when }))
const villageEvents = new Set(['balloons', 'kites', 'blimp', 'lanterns', 'fireworks'])
export const postcards = [...landmarks, ...visitors]
export const exploring = (s) => s.id === -1 && !s.lesson && !s.run && !s.thermal && !s.delivery

// The seed and active sightings travel with the flight. Opening a menu,
// reloading or resuming from a save cannot reroll a sighting.
// After launch, encounters start outside the band in which they become visible.
// Use the same band on departure, including if the player doubles back.
const horizon = 4600
export function encounterVisibility(distance) {
  const u = clamp((horizon - distance) / 2050)
  return u * u * (3 - 2 * u)
}

function movement(id, sky, rng) {
  if (id === 'whale' || id === 'blimp' || id === 'manta') {
    // A broad turn across the flight path, with the nose along the tangent.
    return { circle: { radius: 310 + 100 * rng(), speed: id === 'blimp' ? 9 : 6 } }
  }
  if (id === 'balloons' || id === 'lanterns') {
    // Keep the display within 180 m of the launch site even in strong wind.
    const { windX = 0, windZ = 0 } = sky
    const scale = Math.min(0.42, 1 / Math.hypot(windX, windZ))
    return {
      drift: {
        x: windX * scale,
        z: windZ * scale,
        y: id === 'lanterns' ? 1.5 : 0.63,
      },
    }
  }
  return {}
}

// Reserve the entire course, including the approach and the closing leg of
// a pursuit. Allow for wide groups, motion between samples and formation turns.
function nearCourse(p, mission) {
  let a = mission.start
  const { route, kind } = mission
  for (let i = 0; i < route.length + (kind === 3 ? 1 : 0); i++) {
    const b = route[i % route.length]
    const dx = b.x - a.x,
      dz = b.z - a.z
    const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz))
    if ((p.x - a.x - t * dx) ** 2 + (p.z - a.z - t * dz) ** 2 < 650 ** 2) return true
    a = b
  }
  return false
}

// Check the whole flight path of the group, not just its arrival point.
function clearance(p, mission) {
  const radius = p.id === 'rainbow' ? 310 : 230
  const footprint = p.id === 'kites' || p.id === 'lanterns' ? 125 : radius
  let floor = 0
  const steps = p.circle ? 24 : p.drift ? 9 : 1
  for (let i = 0; i < steps; i++) {
    const duration = p.circle ? (2 * Math.PI * p.circle.radius) / p.circle.speed : 540
    const c = discoveryPosition(p, p.born + (duration * i) / steps)
    if (
      Math.max(Math.abs(c.x), Math.abs(c.z)) > 9460 ||
      (mission && nearCourse(c, mission)) ||
      fields.some((f) => Math.abs(f.x - c.x) < radius + 90 && Math.abs(f.z - c.z) < radius + 540) ||
      landmarks.some((l) => Math.hypot(l.x - c.x, l.z - c.z) < radius + 340)
    )
      return Infinity
    for (const dx of [-footprint, 0, footprint])
      for (const dz of [-footprint, 0, footprint]) floor = Math.max(floor, height(c.x + dx, c.z + dz))
  }
  return floor + 205
}

function spawn(s, save, sky) {
  const log = s.explore,
    rng = random(log.seed)
  // A circuit can fit entirely inside the horizon. Put the first group
  // in view beside the outbound leg before the player starts flying.
  const mission = courseFor(s)
  const outbound = mission && !s.time
  const eta = outbound ? 2000 / s.speed : clamp(4300 / s.speed, 40, 120)
  const predict = (seconds) =>
    Number.isFinite(save.dayTime + save.weatherTime)
      ? conditions({
          dayTime: (save.dayTime + seconds) % dayLength,
          weatherTime: (save.weatherTime + seconds) % (weatherLength * forecast.length),
        })
      : sky
  const arrival = predict(eta),
    approach = predict(eta * 0.55)
  const eligible = visitors.filter(
    (v) =>
      !log.events.some((e) => e.id === v.id) &&
      (!v.when ||
        (v.when === 'dark' && arrival.night > 0.4 && approach.night > 0.25) ||
        (v.when === 'wet' && arrival.rain > 0.25 && arrival.night < 0.25 && approach.rain > 0.18) ||
        (v.when === 'fair' && arrival.cloud < 0.6)),
  )
  while (eligible.length) {
    const varied = eligible.filter((v) => !log.recent?.includes(v.id))
    const pool = varied.length ? varied : eligible
    const fresh = pool.filter((v) => !save.cards.includes(v.id))
    const choices = fresh.length ? fresh : pool
    const special = choices.filter((v) => v.when && v.when !== 'fair')
    const list = special.length && rng() < 0.7 ? special : choices
    const kind = list[Math.floor(rng() * list.length)]
    const event = place(s, mission, outbound, kind.id, arrival, rng)
    if (event) {
      log.events.push({ ...event, when: kind.when ?? null, seed: Math.floor(rng() * 4294967296) })
      log.recent = [kind.id, ...(log.recent || []).slice(0, 2)]
      break
    }
    // If no village is in reach, try another visitor that fits the sky.
    eligible.splice(eligible.indexOf(kind), 1)
  }
  log.next = s.time + (log.events.length ? 120 + rng() * 65 : 12)
  log.seed = Math.floor(rng() * 4294967296)
}

function skySites(s, outbound, ahead, rng) {
  const side = rng() < 0.5 ? -1 : 1
  const offset = 0.08 + 0.19 * rng()
  const angles = [
    side * offset,
    -side * offset,
    side * 0.39,
    -side * 0.46,
    ...(outbound ? [0.55, -0.55] : []),
    side * 0.72,
    -side * 0.81,
    1.24,
    -1.24,
    2,
    -2,
    Math.PI,
  ]
  return angles.map((angle) => ({
    x: s.x + ahead * Math.sin(s.heading + angle),
    z: s.z - ahead * Math.cos(s.heading + angle),
  }))
}

function place(s, mission, outbound, id, sky, rng) {
  const motion = movement(id, sky, rng)
  const village = villageEvents.has(id)
  const ahead = outbound ? 1850 + 700 * rng() : horizon + 280 + 680 * rng()
  const sites = village ? settlements.villages : skySites(s, outbound, ahead, rng)
  const cruise = clamp(s.y + 310 * Math.sin(s.pitch), 230, 2100)
  const radius = id === 'blimp' ? motion.circle.radius : 0
  let best,
    score = Infinity
  for (const site of sites) {
    const direction = bearing(s, site)
    const angle = Math.abs(turn(direction - s.heading))
    const range = Math.hypot(site.x - s.x, site.z - s.z) - radius
    if (village) {
      // Keep the entire orbit in reach, and new arrivals outside the fade.
      const far = range + 2 * radius
      if (angle > 1.9 || (outbound ? range < 900 || far > 3600 : range < horizon + 250 || far > 7100))
        continue
    }
    // Start the sightseeing airship on the near side of its village orbit.
    const candidate = {
      id,
      x: site.x - radius * Math.sin(direction),
      z: site.z + radius * Math.cos(direction),
      y: cruise,
      heading: direction,
      born: s.time,
      ...motion,
    }
    if (motion.circle && (outbound || village)) candidate.heading += id === 'manta' ? -Math.PI / 2 : Math.PI
    // The kites stay tethered, with their tails downwind.
    if (id === 'kites' && (sky.windX || sky.windZ)) candidate.heading = Math.atan2(sky.windZ, sky.windX)
    const floor = clearance(candidate, mission)
    if (!Number.isFinite(floor)) continue
    candidate.y = village ? floor : Math.max(cruise, floor)
    if (id === 'fireworks') candidate.base = height(site.x, site.z)
    // Prefer a glimpse down an open valley over a sighting behind a peak.
    let cost = angle * (outbound ? 1800 : 690) + Math.abs(candidate.y - cruise)
    if (village) cost += Math.abs(range - ahead) * 0.65
    for (let j = 1; j < 16; j++) {
      const f = j / 16
      const ground = height(s.x + f * (candidate.x - s.x), s.z + f * (candidate.z - s.z))
      if (ground + 40 > s.y + f * (candidate.y - s.y)) cost += 120
    }
    if (cost < score) {
      best = candidate
      score = cost
    }
    if (cost < 190) break
  }
  return best
}

export function explore(s, save, sky) {
  if (s.run || s.thermal) return
  const log = (s.explore ??= {
    seed: Math.floor(Math.random() * 4294967296),
    next: 0,
    events: [],
  })
  if (s.parked || s.takeoff) return
  // A launch is one event per approach. The empty pad can be serviced
  // again once the pilot has flown well out of sight of the canyon.
  const pad = landmarks[4]
  const range = Math.hypot(s.x - pad.x, s.z - pad.z)
  if (range < 1250) log.launch ??= s.time
  else if (range > 7100) delete log.launch
  // A pilot can circle a discovery as long as they want. Retire it only
  // after flying out of view, with a margin to allow a return pass.
  for (let i = log.events.length - 1; i >= 0; i--) {
    const event = log.events[i]
    if (s.time - event.born < 100) continue
    const distance = dist(s, discoveryPosition(event, s.time))
    if (
      distance > horizon + 1000 ||
      (s.time >= log.next && (distance > horizon + 180 || event.intensity === 0))
    )
      log.events.splice(i, 1)
  }
  if ((s.y > 95 || (!s.time && courseFor(s))) && s.time >= log.next && !log.events.length)
    spawn(s, save, sky)
  for (const e of log.events) {
    if (e.when === 'wet') e.intensity = clamp(sky.rain * 2.7) * (1 - sky.night)
    if (e.when === 'dark') e.intensity = clamp(sky.night * 1.7)
  }
  // Reaching a named destination counts even just after a recovery.
  const destination = courseFor(s)?.postcard
  if (!s.time || (s.shield > 0 && !destination)) return
  for (const p of [...landmarks, ...log.events]) {
    if (s.shield > 0 && p.id !== destination) continue
    if (p.collected || p.intensity < 0.1 || dist(s, discoveryPosition(p, s.time)) > 300) continue
    if (p.region !== undefined) {
      if (s.guide === p.region) delete s.guide
      if (save.cards.includes(p.id)) continue
    } else p.collected = true
    const fresh = !save.cards.includes(p.id)
    if (fresh) save.cards.push(p.id)
    if (exploring(s)) {
      s.charge = 1
      s.failed = false
      log.rainbow = s.time + 18
    } else if (!fresh) continue
    return { fresh, card: postcards.find((c) => c.id === p.id) }
  }
}

export function guide(s) {
  return exploring(s) && landmarks[s.guide]
}
