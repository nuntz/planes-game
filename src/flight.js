import {
  fields,
  runwaySize,
  runwayIndex,
  runwayApproach,
  courseFor,
  missions,
  dist,
  clamp,
  bearing,
  waterLevel,
  flightSurface,
  mix,
  turn,
} from './world.js'
import { displayStep, grade, gradeStars, handover, joinPose, pullOut, trackFormation } from './display.js'
import { approachFix, destinationStep, dropAim, release, wingSpeed, wingStation } from './navigation.js'
import { guidePose, mirrorStep, inAsh, revealDuration, linePoint, skim, beginPhase, crossingPlane, finalAim, guideFinal, guideHeight } from './objectives.js'
import { inbound, flybyScore, cleared } from './flyby.js'
import { windExposure, turbulence } from './weather.js'
import { lowPassGate, updateCargo } from './contracts.js'
import { dispatch } from './deliveries.js'
import { floatGear, floatHeight, openWater, runwayFinal, waterDrag } from './floats.js'
import { fleet, poweredPlane, thermalPlane } from './planes.js'
import { playerGear } from './gear.js'
import { surfaceContact } from './clearance.js'
import { checkpoint, modelFor, trackModel, goldSplit, goldTime, silverTime, ringCourse } from './racing.js'
import { flyStep, resetStall } from './dynamics.js'

export { goldTime }

// Fleet-wide bound for course length and audio normalization.
export const topSpeed = Math.max(...fleet.map((p) => p.topSpeed))

export function launch(id, plane = 0, courseVersion = missions[id]?.courseVersion) {
  if (id >= 0) plane = poweredPlane(plane)
  const mission = courseFor({ id, courseVersion }) || missions[0]
  return {
    ...mission.start,
    ...(mission.style && mission.escorts && !mission.runway && { formation: { elapsed: 0, held: 0, drift: 0 } }),
    ...(mission.finale && { drops: [], beats: 0 }),
    ...(mission.judged && { marks: [] }),
    ...(mission.climb && { liftGain: 0 }),
    ...(mission.lowPass && mission.style && { pullout: 0 }),
    ...(mission.survey && { path: [mission.start] }),
    ...(mission.drops && { drops: [] }),
    ...(mission.wing && { held: 0 }),
    ...(mission.corridor && { lowMetres: 0 }),
    ...(mission.figures && { matches: [], cueStart: 0 }),
    ...(mission.flyby && { flybys: [] }),
    ...(mission.courseVersion && { courseVersion: mission.courseVersion }),
    model: modelFor(false),
    plane,
    id,
    heading: mission.hd,
    speed: mission.runway ? 0 : fleet[plane].speed,
    ...(mission.runway && { parked: true, field: mission.region.id }),
    pitch: 0,
    bank: 0,
    charge: 1,
    boost: false,
    roll: 0,
    spin: 0,
    rollReady: 0,
    progress: 0,
    time: 0,
    penalty: 0,
    done: false,
    crashes: 0,
    shield: 0,
    nearMisses: 0,
    near: false,
    leg: 0,
    fraction: 0,
    miss: '',
    failed: false,
  }
}
// Round off the corners of both open race routes and closed pursuit routes.
// The mission target, guidance and collision hull use the same position and tangent.
function coursePose(prevPoint, a, b, nextPoint, along) {
  const length = dist(a, b)
  const fraction = along / length
  const radius = 110
  if ((!prevPoint || along >= radius) && (!nextPoint || length - along >= radius)) {
    return {
      x: mix(a.x, b.x, fraction),
      y: mix(a.y, b.y, fraction),
      z: mix(a.z, b.z, fraction),
      heading: bearing(a, b),
      pitch: Math.asin((b.y - a.y) / length),
      bank: 0,
    }
  }
  // A quadratic Bezier joins the inbound and outbound straight legs.
  const atStart = along < radius
  const prev = atStart ? prevPoint : a,
    corner = atStart ? a : b,
    next = atStart ? b : nextPoint
  const t = 0.5 + (atStart ? along : along - length) / (2 * radius),
    u = 1 - t
  const inbound = radius / dist(prev, corner),
    outbound = radius / dist(corner, next)
  const point = (axis) =>
    corner[axis] +
    u * u * inbound * (prev[axis] - corner[axis]) +
    t * t * outbound * (next[axis] - corner[axis])
  const tangent = (axis) =>
    u * inbound * (corner[axis] - prev[axis]) + t * outbound * (next[axis] - corner[axis])
  const dx = tangent('x'),
    dz = tangent('z')
  return {
    x: point('x'),
    y: point('y'),
    z: point('z'),
    heading: Math.atan2(dx, -dz),
    pitch: Math.atan2(tangent('y'), Math.hypot(dx, dz)),
    bank: turn(bearing(prev, corner) - bearing(corner, next)) * 4 * t * u,
  }
}
export const levelWings = s => Math.abs(s.bank) < 0.55 && !s.spin && !s.arc && Math.cos(s.pitch) > 0

export function target(s, index = s.progress) {
  const m = courseFor(s)
  if (!m || s.done) return
  if (s.phase === 'final') return s.joining ? approachFix(s) : finalAim(s)
  if (m.runway && m.drops && !s.departed) return { x: m.start.x, z: m.start.z + 1400, y: 188 }
  if (s.phase === 'regroup' || s.phase === 'cargo') return m.route.at(-1)
  if (m.drops) return dropAim(s, m)
  if (m.survey) return m.route[0]
  if (m.arch) {
    const g = m.route[0]
    return s.z > g.z + 3150 ? { ...g, y: 650 } : g
  }
  if (s.phase === 'pass') return m.lowPass.markers[s.progress - m.route.length]
  if (m.judged) return
  if (m.figures || s.phase === 'farewell') return guidePose(s, m)
  if (s.phase === 'chase') return crossingPlane(s, m)
  if (m.corridor) return linePoint(m, m.length * s.progress / 100 + m.corridor * 1.65)
  if (m.flyby) return inbound(m, s.time, Math.min(s.flybys.length, m.goal - 1))
  if (m.kind === 3) {
    const n = m.route.length
    const point = (offset) => m.route[(s.leg + offset + n) % n]
    const a = point(0),
      b = point(1)
    const pose = coursePose(point(-1), a, b, point(2), s.fraction * dist(a, b))
    if (m.event === 'dive') {
      const descent = clamp((s.time - (s.phaseStart ?? s.time)) / 10)
      pose.y += 180 * (1 - descent * descent * (3 - 2 * descent))
      pose.pitch -= 108 * descent * (1 - descent) / 51
    }
    return pose
  }
  const g = m.route[index]
  if (!g || m.kind !== 1 && !g.contact) return g
  // Circle the rendezvous point in a shallow climbing and descending turn.
  const radius = 54,
    rate = 0.47
  const angle = s.time * rate + index + g.heading
  return {
    contact: g.contact,
    x: g.x + Math.cos(angle) * radius,
    z: g.z + Math.sin(angle) * radius,
    y: g.y + 10 * Math.sin(angle),
    heading: angle + Math.PI,
    pitch: Math.atan((10 * Math.cos(angle)) / radius),
    bank: -Math.atan((radius * rate * rate) / 9.81),
  }
}
export function resetLeg(s) {
  if (s.unloading || s.phase === 'cargo') return
  if (s.delivery) {
    if (!s.delivery.departed) return
    s.delivery.recoveries++
    if (s.delivery.id) s.delivery.elapsed += 4
  }
  delete s.arc
  delete s.stick
  delete s.cellFloor
  s.crab = s.cell = s.turbulence = s.gustPitch = 0
  delete s.verticalSpeed
  resetStall(s)
  s.drafting = false
  delete s.gear
  delete s.waterLevel
  delete s.condensedAt
  delete s.landing
  const m = courseFor(s)
  Object.assign(s, {
    afloat: false,
    parked: false,
    takeoff: false,
    shield: 3,
    roll: 0,
    spin: 0,
    rollReady: 0,
    boost: false,
    bank: 0,
    pitch: 0,
    speed: fleet[s.plane].speed,
  })
  if (s.run) {
    Object.assign(s, { x: 0, y: 1440, heading: 0 })
    return
  }
  if (!m || s.done) {
    Object.assign(s, {
      y: Math.min(2450, Math.max(s.y + 100, flightSurface(s.x, s.z) + 250)),
      heading: turn(s.heading + Math.PI),
    })
    return
  }
  let p = s.progress && m.kind !== 3 ? m.route[s.progress - 1] : m.start
  if (m.kind === 3) {
    s.fraction = 0
    p = m.route[(s.leg + m.route.length - 1) % m.route.length]
  }
  if (m.survey) {
    p = s.path.at(-1)
    if (p.y < flightSurface(p.x, p.z) + 65) p = { ...p, y: flightSurface(p.x, p.z) + 130 }
  }
  if (m.arch) {
    const remaining = Math.max(940, (m.start.z - m.route[0].z) * (1 - s.progress / 100))
    p = { ...m.route[0], z: m.route[0].z + remaining, y: 36 + .18 * remaining }
  }
  if (m.drops && s.progress) p = { ...s.drops.at(-1).start, y: 110 }
  if (m.corridor) p = linePoint(m, m.length * s.progress / 100)
  if (m.figures) {
    p = m.judged ? m.start : { ...m.start, x: m.start.x + s.progress * 680 }
    s.cueStart = s.time
    delete s.copy
  }
  if (s.phase === 'pass') {
    s.progress = m.route.length
    p = m.route.at(-1)
  }
  if (s.phase === 'chase') {
    s.phaseStart = s.time
    s.follow = 0
  }
  if (s.phase === 'final') {
    delete s.joining
    p = { ...fields[s.field], y: 175, z: fields[s.field].z + 1250 }
  }
  if (s.phase === 'regroup') p = m.route.at(-2)
  if (m.flyby) p = { ...m.start, z: s.z }
  if (m.rival && !s.phase) s.rivalTime = s.progress ? goldSplit(m, s.progress - 1) : 0
  const g = target(s)
  if (m.event === 'dive') p = { x: g.x - 130 * Math.sin(g.heading), y: g.y, z: g.z + 130 * Math.cos(g.heading) }
  Object.assign(s, {
    x: p.x,
    y: p.y,
    z: p.z,
    heading: m.flyby ? 0 : m.figures ? m.hd : !s.phase && m.guide ? (p.heading ?? m.hd) : bearing(p, g),
    charge: 1,
    miss: '',
    failed: false,
    near: false,
    streak: 0,
  })
  if (m.runway && !s.progress) Object.assign(s, { parked: true, speed: 0, heading: m.hd, departed: false })
  s.penalty += 4
}
export function score(s) {
  const m = courseFor(s),
    time = s.time + s.penalty,
    style = m.style && grade(s, m),
    matched = s.matches?.filter(Boolean).length
  return {
    time,
    model: s.model,
    courseVersion: s.courseVersion,
    splits: s.splits,
    ...(m.style ? { grade: style } : m.figures && { matched }),
    stars: m.style ? gradeStars(style) : m.figures ? 1 + Math.floor(2 * matched / m.goal)
      : time < goldTime(m) ? 3 : time < silverTime(m) ? 2 : 1,
  }
}
export function park(s, field) {
  return {
    ...freeFlight(s, field),
    afloat: false,
    waterLevel: undefined,
    gear: undefined,
    ...fields[field],
    takeoff: false,
    pitch: 0,
    z: fields[field].z + 344,
    y: 20.6,
    speed: 0,
    heading: 0,
    parked: true,
  }
}
export function planeRestriction(plane, s, draft) {
  const glider = fleet[plane].glider
  if (draft?.mode === 'free') return
  if (draft || (!s.done && s.id >= 0) || s.run || s.delivery || s.unloading) {
    if (glider) return 'An engine is required. Fly gliders in Free flight or Thermal climb.'
    if (!draft && s.delivery && !canCarry(plane, s.delivery)) return 'Heavy cargo exceeds the floatplane payload limit.'
  } else if (s.thermal && !glider) return 'Thermal climb is for gliders.'
}

export function canCarry(plane, delivery) {
  return !fleet[plane].glider && (fleet[plane].frame !== 6 || delivery?.cargo !== 'Heavy')
}

export function startDelivery(s, account, from, to, selection) {
  const plane = poweredPlane(s.plane)
  const delivery = dispatch(account, from, to, selection)
  if (!delivery || !canCarry(plane, delivery)) return
  return { ...park({ ...s, plane }, from), delivery, deliveryField: from, field: to }
}

// Runways lie along Z. Resolve the wind at wheel contact (wing height
// 2.6 m above pavement), independent of any crab angle on final.
const runwayWind = (s, sky) => (sky?.windZ ?? 0) * windExposure(s, 2.6) * Math.sign(Math.cos(s.heading))
const braking = (sky) => mix(18, 12, clamp(sky?.wetness ?? 0))

function rollout(s, sky) {
  const speed = Math.max(0, s.speed - runwayWind(s, sky))
  const brake = braking(sky)
  const spare = runwayRemaining(s) - 5 - speed ** 2 / (2 * brake)
  return { speed, brake, spare }
}

function runwayRemaining(s) {
  const half = runwaySize.length / 2
  const field = fields[runwayIndex(s)]
  if (!field) return null
  return half + (s.z - field.z) * Math.sign(Math.cos(s.heading))
}

export function toggleWheels(s) {
  if (!s.manual || fleet[s.plane].frame !== 6 || s.parked || s.takeoff || s.done) return
  const g = floatGear(s)
  g.down = !g.down
  return true
}

// The HUD and flight physics must agree on clearance at both ends of the strip.
export function landingStatus(s, sky) {
  if (s.parked || s.takeoff) return 'ground'
  const floats = fleet[s.plane].frame === 6
  if (!floats && s.y >= 90) return
  const remaining = runwayRemaining(s)
  if (s.arc || s.spin) return remaining === null || s.y >= 90 ? undefined : 'wings'
  const needsWheels = floats && s.manual && (s.gear?.travel !== 1 || !s.gear.down)
  if (remaining === null) {
    if (!floats) return
    if (s.pitch <= 0 && runwayFinal(s)) return needsWheels ? 'wheelsDown' : undefined
    const level = waterLevel(s.x, s.z)
    if (level === undefined || s.y - level >= 90) return
    if (s.manual && (s.gear?.travel > 0 || s.gear?.down)) return 'wheelsUp'
    if (Math.abs(s.bank) > 0.28) return 'level'
    if (s.boost || s.speed > 44) return 'waterBrake'
    return openWater(s, level) ? 'water' : 'shore'
  }
  if (needsWheels && s.y < 155 && s.pitch <= 0) return 'wheelsDown'
  if (s.y >= 90 || needsWheels) return
  if (Math.abs(Math.sin(s.heading)) >= 0.38) return 'align'
  if (s.manual && Math.abs(s.bank) > 0.22) return 'wings'
  // Allow the speed picked up on final, but still require room to stop.
  if (s.boost || s.speed > fleet[s.plane].speed + 6) return 'brake'
  if (rollout(s, sky).spare < 0) return 'short'
  if (s.manual && sky?.windX && Math.abs(sideSpeed(s, sky)) > 2.5) return 'drift'
  return s.manual ? 'flare' : 'clear'
}
function checkContact(s, traffic, sky, obstacles, ground, splashLevel) {
  const obstacle = ground || s.shield ? undefined : obstacles?.check(s, sky)
  const encounter = ground || obstacle ? undefined : traffic?.check(s, sky)
  if (ground || obstacle || encounter === 'collision') {
    s.crashes++
    if (traffic) traffic.impact = { ...s, obstacle, splashLevel: ground ? splashLevel : undefined }
    if (!s.thermal) {
      resetLeg(s)
      traffic?.reset(s)
    }
    return encounter === 'collision' ? 'collision' : 'crash'
  }
  if (encounter === 'nearMiss') {
    s.charge = clamp(s.charge + 0.5)
    s.failed = false
    s.nearMisses = (s.nearMisses || 0) + 1
  }
}

// A crab into wind can keep the tyres tracking straight along the strip.
function sideSpeed(s, sky) {
  return s.speed * Math.cos(s.pitch) * Math.sin(s.heading) + (sky?.windX ?? 0) * windExposure(s, 2.6)
}

// Capture the entry to the assisted flare on the physics tick. A slow
// renderer or a save between frames must start at the same height and attitude.
function land(s, altitude, sky, level) {
  const water = level !== undefined
  const y = water ? level + floatHeight : 20.6
  const drop = Math.max(0, altitude - y)
  const duration = water ? 0.12 : s.manual ? 0.02 : clamp(Math.sqrt(drop) * 0.31, 0.24, 1)
  // Use aerodynamic drag until the wheels load up, reserving enough
  // pavement for full braking even on a late assisted landing.
  // Lock the braking estimate for this roll, even if the contract sky
  // clears on delivery. Keep entry airspeed for scoring the approach.
  const roll = water ? null : rollout(s, sky)
  // Bleed speed more gently while straightening. Only spend pavement
  // left after reserving the full coast and the usual five-metre margin.
  const cross = water || s.manual ? 0 : (sky?.windX ?? 0) * windExposure(s, 2.6)
  const drift = cross ? sideSpeed(s, sky) : 0
  const skid = Math.sign(cross * Math.cos(s.heading)) * clamp((Math.abs(cross) + Math.abs(drift)) / 9)
  if (skid) {
    const room = Math.max(0, roll.spare - roll.speed * (duration + 0.3))
    const stopping = roll.speed ** 2 / (2 * roll.brake)
    roll.brake /= 1 + Math.min(0.32 * Math.abs(skid), room / Math.max(1, stopping))
  }
  s.landing = {
    skid,
    start: s.time + (s.parkedTime || 0),
    duration,
    coast: water ? 0 : clamp(roll.spare / (Math.max(roll.speed, 1) * (duration + 0.3))),
    brake: roll?.brake,
    drop,
    speed: s.speed,
    pitch: s.pitch,
    bank: turn(s.bank + s.roll),
    heading: s.heading,
    crab: s.crab,
  }
  resetStall(s)
  s.drafting = false
  delete s.cellFloor
  s.crab = s.cell = s.turbulence = s.gustPitch = 0
  delete s.verticalSpeed
  s.afloat = water
  if (water) {
    s.shield = 0
    s.waterLevel = level
  } else {
    s.heading = Math.cos(s.heading) > 0 ? 0 : Math.PI
    s.speed = roll.speed
  }
  s.y = y
  s.parked = true
  if (fleet[s.plane].frame === 6) floatGear(s)
  s.bank = s.pitch = s.roll = s.spin = 0
  s.boost = false
  return 'landed'
}

// The mission clock stops during rollout, but the airfield clock keeps running.
export function touchdownAge(s) {
  const l = s.landing
  return l ? s.time + (s.parkedTime || 0) - l.start - l.duration : Infinity
}

// The wheels and speed readout use ground speed until liftoff.
export function rotationSpeed(s, sky) {
  const airspeed = Math.max(27, fleet[s.plane].stall + 8) + (s.delivery?.cargo === 'Heavy' ? 4 : 0)
  return airspeed - runwayWind(s, sky)
}

const groundAcceleration = (s) => fleet[s.plane].acceleration * (s.delivery?.cargo === 'Heavy' ? 0.4 : 0.62)

// Throttle starts the ground roll. The pilot steers until rotation, then
// takes over pitch and bank as soon as the wheels are clear.
function groundRoll(s, input, dt, sky) {
  const { steer = 0, lift = 0, brake = 0 } = input
  const p = fleet[s.plane]
  const acceleration = groundAcceleration(s)
  s.speed = clamp(s.speed + dt * mix(acceleration, -braking(sky), +brake), 0, p.speed)
  s.heading = turn(s.heading + steer * dt * 0.48 * clamp(s.speed / 12))
  const rotation = rotationSpeed(s, sky)
  const rotate = s.speed >= rotation && lift > 0
  s.pitch = mix(s.pitch, rotate ? lift * 0.32 : 0, 1 - Math.exp(-5 * dt))
  const drift = windExposure(s, 2.6) * clamp(s.speed / rotation) * mix(0.35, 1, clamp((s.y - 20.6) / 0.6))
  s.x += dt * (s.speed * Math.sin(s.heading) + (sky?.windX ?? 0) * drift)
  s.z -= dt * s.speed * Math.cos(s.heading)
  const airspeed = s.speed + runwayWind(s, sky)
  s.y += dt * airspeed * Math.sin(s.pitch)
  if (!s.speed) {
    s.takeoff = false
    s.parked = true
    s.pitch = 0
    s.heading = Math.cos(s.heading) > 0 ? 0 : Math.PI
  } else if (s.y >= 21.2) {
    s.speed = airspeed
    s.takeoff = false
    if (s.delivery) s.delivery.departed = true
  }
}

export function advance(s, input, dt, traffic, sky, obstacles) {
  if (s.done) return
  if (!s.thermal) return stepFlight(s, input, dt, traffic, sky, obstacles)
  const event = stepFlight(s, input, Math.min(dt, thermalDuration - s.time), traffic, sky, obstacles)
  s.thermal.gain = Math.max(s.thermal.gain, Math.round(s.y - thermalStart.y))
  s.done = !!(s.crashes || s.parked || s.time >= thermalDuration - 1e-8)
  return event
}

function stepFlight(s, input, dt, traffic, sky, obstacles) {
  const m = courseFor(s),
    p = fleet[s.plane]
  // The cutaway uses simulation ticks, but costs no flight time or distance.
  if (s.phase === 'eruption' && s.reveal < revealDuration) {
    s.reveal += dt
    return
  }
  // Keep the player clear of terrain while the camera follows the
  // departing guide. A resume picks up the same wing wave.
  if (s.phase === 'farewell') {
    s.time += dt
    if (s.time - s.phaseStart >= 5) return complete(s, m)
    return
  }
  if (s.phase === 'cargo') {
    // Let the last canopy reach the deck before awarding the flight.
    const last = s.drops.at(-1)
    s.time += dt
    s.x += dt * s.speed * Math.sin(s.heading)
    s.z -= dt * s.speed * Math.cos(s.heading)
    if (s.time - last.time >= last.duration + .45) return complete(s, m)
    return
  }
  const heavy = s.delivery?.cargo === 'Heavy'
  if (input.manual !== undefined) s.manual = input.manual
  if (m || s.run || s.thermal || s.delivery) trackModel(s)
  if (p.frame === 6) floatGear(s, dt)
  const manual = s.manual && !s.afloat
  const arrived = s.phase === 'final' && s.parked && !s.afloat && runwayIndex(s) === s.field
  if (!manual && !s.parked && !s.takeoff) {
    if (m?.judged && (input.loop || input.immelmann) && !s.arc)
      s.speed = Math.max(s.speed, 44, p.stall + 13)
    if (s.phase === 'final' && !s.joining) input = guideFinal(s, input, sky)
    if (((m?.sites || m?.lake || m?.rescue) && s.phase !== 'final') || s.joining) {
      const g = target(s)
      const distance = dist(s, g)
      if (!s.arc && !s.spin && Math.abs(input.lift || 0) < .16 &&
          Math.abs(turn(bearing(s, g) - s.heading)) < .85) {
        const aim = m.arch ? g.y + Math.max(0, distance - 600) * .09 : g.y
        input = { ...input, lift: clamp(2 * (aim - s.y) / Math.max(125, distance), -.55, m.rescue ? .8 : .55) }
      }
    }
    if (m?.wing && !s.arc && !s.spin && !input.boost) {
      const leader = target(s)
      const station = wingStation(s, leader)
      // Damp small errors as the pilot settles in. A deliberate turn
      // or climb always overrides the correction.
      if (dist(s, leader) < 145 && Math.abs(turn(leader.heading - s.heading)) < .65) {
        const angle = turn(bearing(s, station.aim) - s.heading)
        input = { ...input,
          steer: Math.abs(input.steer || 0) < .12 ? clamp(angle * 1.6, -.28, .28) : input.steer,
          lift: Math.abs(input.lift || 0) < .12 ? clamp((leader.y - s.y) / 56, -.3, .3) : input.lift }
      }
    }
    if (m?.corridor && !s.phase) input = guideHeight(s, m, input)
  }
  const { steer = 0, lift = 0, boost = false, brake = false } = input
  const departing = manual ? boost && !brake : lift > 0 || boost
  if (s.delivery?.id && (s.delivery.departed || s.takeoff || departing)) s.delivery.elapsed += dt
  if (s.landing && (!s.parked || !s.speed) && touchdownAge(s) > 1.6) delete s.landing
  if (s.parked) {
    // A late touchdown may leave enough room to stop but not accelerate again.
    const required = manual
      ? rotationSpeed(s, sky) ** 2 / (2 * groundAcceleration(s)) + 55
      : (heavy ? 155 : 100) * (1 - runwayWind(s, sky) / 50) ** 2
    const turnAround = !s.afloat && runwayRemaining(s) < required
    const unloading = s.unloading || (s.delivery && touchdownAge(s) < 0)
    if (!arrived && !unloading && departing && (!turnAround || s.speed === 0)) {
      if (turnAround) s.heading = s.heading === 0 ? Math.PI : 0
      if (s.landing) s.landing.power = s.time + (s.parkedTime || 0)
      s.parked = false
      s.takeoff = true
    } else {
      if (s.afloat && !s.shield) obstacles?.begin(s)
      // Keep island traffic and boats moving without charging mission time.
      if (m) s.parkedTime = (s.parkedTime || 0) + dt
      else s.time += dt
      const coasting = (s.landing?.coast || 0) * clamp(1 - touchdownAge(s) / 0.3)
      const drag = s.afloat ? waterDrag : mix(s.landing?.brake ?? braking(sky), 3.5, coasting)
      s.speed = Math.max(0, s.speed - dt * drag)
      s.x += s.speed * dt * Math.sin(s.heading)
      s.z -= s.speed * dt * Math.cos(s.heading)
      if (arrived && !s.speed && touchdownAge(s) >= 0) return complete(s, m)
      if (s.unloading && s.speed === 0) {
        delete s.unloading
        return 'delivered'
      }
      if (s.afloat) {
        const level = waterLevel(s.x, s.z)
        if (level === undefined) return checkContact(s, traffic, sky, obstacles, true)
        s.waterLevel = level
        s.y = level + floatHeight
        if (!s.speed) s.heading = turn(s.heading + steer * dt * 0.95)
        const hit = checkContact(s, traffic, sky, obstacles, false)
        if (hit) return hit
      }
      if (s.landing && s.landing.x === undefined && touchdownAge(s) >= 0) {
        if (s.afloat) s.landing.level = s.waterLevel
        s.landing.x = s.x
        s.landing.z = s.z
        return 'touchdown'
      }
      return
    }
  }
  s.shield = Math.max(0, (s.shield || 0) - dt)
  if ((!s.takeoff || s.afloat) && !s.shield) obstacles?.begin(s)
  // Include room for sloping ground under the outboard wing. Only build
  // and transform the contact geometry when the flight is close to terrain.
  const range = 32 * p.modelScale
  const initial = s.takeoff ? Infinity : s.y - flightSurface(s.x, s.z)
  const from = initial < range ? { ...playerGear(s), x: s.x, z: s.z } : undefined
  s.time += dt
  if (s.takeoff && manual) {
    s.crab = 0
    groundRoll(s, input, dt, sky)
    if (runwayIndex(s) < 0 && s.y < 24) {
      // A runway excursion must also reset a delivery before departure.
      if (s.delivery) s.delivery.departed = true
      return checkContact(s, traffic, sky, obstacles, true)
    }
    return
  }
  if (s.takeoff) {
    const head = s.afloat ? 0 : runwayWind(s, sky)
    s.speed = Math.min(50 - head, s.speed + dt * (s.afloat ? 16 : heavy ? 15 : 23))
    const airspeed = s.speed + head
    // Pose the nose into wind without steering the wheels off centre.
    s.crab = s.afloat ? 0 : -clamp((sky?.windX ?? 0) * Math.cos(s.heading) / 72, -0.15, 0.15)
      * clamp(s.speed / 26) * clamp((34 - s.y) / 7)
    // Flight path angle trails the nose through rotation. Build lift
    // progressively, then blend into the climb without a kink at full speed.
    const u = s.afloat ? clamp((s.speed - 26) / 16) : clamp((airspeed - 32) / 18)
    s.pitch = (heavy ? 0.24 : 0.31) * u * u * (3 - 2 * u)
    const run = s.speed * dt * Math.cos(s.pitch)
    s.x += run * Math.sin(s.heading)
    s.z -= run * Math.cos(s.heading)
    s.y += airspeed * dt * Math.sin(s.pitch)
    if (s.afloat) {
      const level = waterLevel(s.x, s.z)
      // Follow a sloping river until the floats lift free.
      const change = level - (s.waterLevel ?? 0)
      if (level !== undefined && Math.abs(change) <= 0.25 * run + 0.01) {
        if (s.speed <= 26) s.y = level + floatHeight
        else s.y = Math.max(s.y, level + floatHeight)
        s.waterLevel = level
      }
      const surface = level ?? flightSurface(s.x, s.z)
      const contact = checkContact(s, traffic, sky, obstacles, surface >= s.y - 1.8, level)
      if (contact) return contact
    }
    if (s.y >= (s.afloat ? (s.waterLevel ?? 0) + 8 : 34)) {
      s.speed = airspeed
      s.takeoff = s.afloat = false
      delete s.waterLevel
      if (s.delivery) s.delivery.departed = true
    }
    return
  }
  const x0 = s.x,
    y0 = s.y,
    z0 = s.z
  const floats = p.frame === 6
  const approach = floats && (!boost || brake) && initial < 31 && landingStatus(s, sky) === 'water'
  const leader = m?.kind === 3 && s.phase !== 'lead' || s.phase === 'chase' ? target(s) : undefined
  s.stick = { steer, lift, boost: p.glider ? false : boost, brake }
  // Ease off before overtaking a low leader in its slipstream.
  if (leader && m.event && !manual && !boost && !brake && s.speed > 41) {
    const margin = dist(s, leader)
    if (margin < 110) input = { ...input, brake: clamp((110 - margin) / 75) }
  }
  const before = s.formation && { pitch: s.pitch, heading: s.heading, arc: !!s.arc }
  const air = flyStep(s, input, dt, sky, leader, approach, initial)
  if (before) trackFormation(s, m, before, dt)
  if (m?.climb) s.liftGain += Math.max(0, air.y) * dt
  if (m?.rival && !s.phase) {
    // The champion races at club pace and eases up for a straggler.
    const end = goldSplit(m, s.progress), start = s.progress ? goldSplit(m, s.progress - 1) : 0
    const estimate = Math.max(start, end - dist(s, m.route[s.progress]) / 76)
    const clock = s.rivalTime || 0
    s.rivalTime = clock + dt * clamp(0.88 + (estimate - clock) * 0.35, 0.4, 1.25)
  }
  // Show only the correction left for the assist if the pilot already
  // points into wind. The captured pose continues smoothly into the flare.
  s.crab = 0
  if (!manual && sky?.windX && s.y < 110 && s.pitch < 0.05 && !s.spin && !s.arc &&
      Math.abs(Math.sin(s.heading)) < 0.38 && runwayApproach(s)) {
    const cross = sky.windX * windExposure(s, s.y - 18)
    const remaining = cross ? clamp(1 + s.speed * Math.sin(s.heading) / cross) : 0
    s.crab = -clamp(cross / s.speed, -0.2, 0.2) * Math.cos(s.heading) * remaining * clamp((110 - s.y) / 55)
  }
  s.cell = air.cell
  s.turbulence = turbulence(air)
  if (p.propulsion === 'jet') {
    if (!s.boost || boost < 0.97) s.condensedAt = undefined
    else if (s.speed >= 99) s.condensedAt ??= s.time
  }
  if (s.delivery?.id) updateCargo(s, dt, air)
  if (s.delivery) s.delivery.flown += Math.hypot(s.x - x0, s.z - z0)
  if (Math.max(Math.abs(s.x), Math.abs(s.z)) > 9750) {
    s.heading = bearing(s, { x: 0, z: 0 })
    s.bank = 0
  }
  const clearance = s.y - flightSurface(s.x, s.z)
  const onStrip = s.y < 31 && runwayIndex(s) >= 0
  const status = onStrip && landingStatus(s, sky)
  // Keep the assisted flare window independent of physical contact. A
  // rejected approach can still pass low or climb away without touching.
  if (!manual && status === 'clear' && (clearance < 6 || s.speed <= 49) && s.pitch < 0.05)
    return land(s, y0, sky)
  let ground
  if (from || clearance < range) ground = surfaceContact(s, obstacles?.terrain, from)
  else if (s.y <= 185 || s.gear?.travel) playerGear(s)
  if (ground?.runwayWheel && (status === 'flare' || status === 'drift') && s.verticalSpeed > -12) {
    if (status === 'flare' && s.verticalSpeed >= -3.5) return land(s, 20.6, sky)
    const side = status === 'drift' ? Math.min(9, Math.abs(sideSpeed(s, sky)) + 1) : 0
    const impact = Math.max(-s.verticalSpeed, side)
    // Return part of the impact speed. A pilot can ease off, settle,
    // or add power and climb out without recording a delivery.
    s.y += ground.depth + 0.01
    s.pitch = Math.atan2(0.58 * impact, s.speed)
    s.speed *= 0.93
    if (s.delivery?.cargo === 'Fragile') {
      s.delivery.smoothness = Math.max(0, s.delivery.smoothness - 2 * impact)
      if (!s.delivery.smoothness) s.delivery.damaged = true
    }
    return 'bounce'
  }
  const level = floats && clearance < 6 ? waterLevel(s.x, s.z) : undefined
  const waterHit = ground?.level !== undefined
  const flip = floats && waterHit && s.gear.travel > 0
  const alighting = level !== undefined && (!boost || brake) && landingStatus(s, sky) === 'water'
  const strike = waterHit && alighting && !flip ? undefined : ground
  const contact = checkContact(s, traffic, sky, obstacles, !!strike, strike?.level)
  if (flip && traffic) traffic.impact.flipLevel = ground.level
  if (contact) return contact
  if (alighting && clearance <= floatHeight + 0.1) return land(s, y0, sky, level)
  if (!m) return
  if (s.phase === 'final') {
    if (s.joining && (dist(s, approachFix(s)) < (s.manual ? 290 : 115) || runwayApproach(s))) s.joining = false
    return
  }
  if (m.sites) {
    if (m.runway && m.drops && !s.departed && (s.z > m.start.z + 1290 || s.y > 185)) s.departed = true
    const event = m.style ? displayStep(s, m, sky, levelWings(s))
      : m.drops ? release(s, m, levelWings(s), sky) : destinationStep(s, m, dt, z0)
    if (beginPhase(s, m)) {
      if (s.phase === 'final' && !m.finale) s.joining = true
      return 'phase'
    }
    return s.progress === m.goal ? complete(s, m) : event
  }
  if (m.figures) {
    if (mirrorStep(s, m)) return s.progress === m.goal ? complete(s, m) : 'figure'
    return
  }
  if (s.phase === 'pass') {
    const before = s.progress - m.route.length
    const gate = lowPassGate(s, m.lowPass, before)
    s.miss = s.y > m.lowPass.ceiling ? 'Too high' : ''
    s.progress = m.route.length + gate
    if (m.lake && s.progress === m.goal) pullOut(s, m.lowPass)
    if (s.progress === m.goal) return complete(s, m)
    return
  }
  if (s.phase === 'regroup') {
    if (s.time - s.phaseStart >= 5) return complete(s, m)
    return
  }
  if (m.corridor) {
    skim(s, m)
    if (m.postcard && s.progress >= 100 - 1e-8 && dist(s, m.route.at(-1)) > 195) {
      s.progress = 99.99
      s.miss = 'Back to the line'
      return
    }
    if (m.guide === 'scout' && inAsh(s, m, input.reducedMotion)) {
      s.miss = 'In ash'
      s.penalty += dt * 2
    }
    if (s.progress >= 100 - 1e-8 && m.event) {
      s.progress = 100
      return beginPhase(s, m)
    }
    if (s.progress >= 100 - 1e-8) return complete(s, m)
    return
  }
  if (m.flyby) {
    // A headless flight without traffic can miss but cannot score a pass.
    while (s.flybys.length < m.goal && cleared(s, { position: inbound(m, s.time, s.flybys.length) }))
      s.flybys.push(null)
    if (s.flybys.length === m.goal) {
      const { count, points } = flybyScore(s.flybys)
      s.penalty += 2 * (m.goal - count) + Math.max(0, 12 - points / 400)
      return complete(s, m)
    }
    s.progress = s.flybys.length
    return
  }
  if (s.phase === 'chase') {
    s.near = dist(s, target(s)) < 265
    if (s.near || s.follow >= 10) s.follow += dt
    if (s.follow >= 13) return complete(s, m)
    return
  }
  if (m.kind === 3) {
    let a = m.route[s.leg],
      b = m.route[(s.leg + 1) % m.route.length]
    const pace = s.phase === 'lead' ? clamp(s.speed + .45 * (160 - dist(s, target(s))), 0, 110)
      : m.wing ? wingSpeed(s, leader) : 51
    s.fraction += (dt * pace) / dist(a, b)
    if (s.fraction >= 1) {
      s.leg = (s.leg + 1) % m.route.length
      const next = m.route[(s.leg + 1) % m.route.length]
      s.fraction = ((s.fraction - 1) * dist(a, b)) / dist(b, next)
    }
  }
  const g = target(s),
    d = dist(s, g)
  if (m.wing) {
    const station = wingStation(s, g)
    s.near = d < 135
    if (station.held) {
      s.held += dt
      s.progress = Math.min(m.goal, s.held)
    }
    if (s.progress >= m.goal) return complete(s, m)
    return
  }
  let passed = false
  const rendezvous = m.kind === 1 || g.contact
  if (m.kind === 3) {
    s.near = d < 180 && (s.phase !== 'dive' || s.y < g.y + 60)
    if (s.phase === 'lead' && s.time - s.phaseStart >= 6) {
      s.near = wingStation(joinPose(s, m), s, -1).held
      if (!s.near || s.formation.drift >= .33 || d > 290) s.penalty += dt
    }
    if (s.near || s.phase === 'lead') s.progress += dt
    if (m.exchange && !s.phase && s.progress >= m.at) handover(s, g)
  } else if (rendezvous ? d < m.radius : d < m.radius + s.speed * dt + 1) {
    // Measure precision exactly at the ring plane, even during a fast dive.
    const side = (x, z) => (x - g.x) * Math.sin(g.heading) - (z - g.z) * Math.cos(g.heading)
    const from = side(x0, z0),
      to = side(s.x, s.z)
    if (!rendezvous && (from * to > 0 || from === to)) return
    const t = rendezvous ? 1 : from / (from - to)
    const dx = mix(x0, s.x, t) - g.x, dy = mix(y0, s.y, t) - g.y
    const offset = Math.hypot(dx, dy, mix(z0, s.z, t) - g.z)
    if (offset >= m.radius) return
    if (g.action === 'parcel' && !levelWings(s)) s.miss = 'Level your wings'
    else if (g.action === 'roll' && !s.rollReady) s.miss = 'Roll required'
    else if (g.action === 'boost' && !s.boost) s.miss = 'Boost required'
    else {
      if (g.contact) {
        handover(s, g)
        s.swapTime = s.time
      }
      if (s.lesson?.drill) s.lesson.hits.push({ dx, dy })
      checkpoint(s, offset)
      passed = true
      s.progress++
      s.miss = ''
    }
  }
  if (beginPhase(s, m)) return 'phase'
  if (s.progress >= m.goal) return complete(s, m)
  if (passed) return 'pass'
}

function complete(s, m) {
  s.done = true
  s.progress = m.goal
  return 'complete'
}

// Outside a course, the pilot can visit the nine airstrips in any order.
export function freeFlight(s, field = -1) {
  const f = launch(-1, s.plane)
  const next = { ...f, x: s.x, y: s.y, z: s.z, heading: s.heading, field }
  if (s.phase === 'final' && s.parked) Object.assign(next, { parked: true, speed: s.speed })
  if (s.deliveryField !== undefined) next.deliveryField = s.deliveryField
  // Keep the ship, launch sequence and visitors in place when leaving a course.
  if (s.explore) Object.assign(next, { explore: s.explore, time: s.time })
  if (s.itineraries)
    Object.assign(next, { itineraries: s.itineraries, parkedTime: s.time - next.time + (s.parkedTime || 0) })
  if (fleet[s.plane].frame === 6 && s.gear) next.gear = { ...s.gear }
  if (s.afloat)
    Object.assign(next, {
      afloat: true,
      waterLevel: s.waterLevel,
      parked: s.parked,
      takeoff: s.takeoff,
      speed: s.speed,
      pitch: s.pitch,
    })
  return next
}
export function flybyRun(s) {
  return { ...launch(-1, poweredPlane(s.plane)), x: 0, y: 1440, z: 1100, heading: 0, run: true, flybys: [] }
}
// Start just south of the circling birds, with room for a right turn.
export const thermalDuration = 180
export const flightClock = s => s.thermal
  ? Math.ceil(thermalDuration - s.time - 1e-8)
  : s.delivery?.elapsed ?? s.time + s.penalty
export const thermalStart = { x: -6250, z: 5520, y: 410, heading: 0, speed: 45 }
export function thermalClimb(s, save) {
  return { ...launch(-1, thermalPlane(s.plane, save)), ...thermalStart, thermal: { gain: 0 } }
}

// Old towed attempts cannot finish under glider power. Keep the aircraft
// and location, but discard the course and any partially completed job.
export function migrateGliders(save) {
  const s = save.flight
  if (save.lesson && fleet[save.lesson.plane].glider) save.lesson.plane = 0
  if (!s || !fleet[s.plane].glider) return
  s.boost = false
  if (s.id >= 0 || s.run || s.delivery || s.unloading) {
    save.flight = freeFlight(s)
    if (s.parked || s.takeoff) resetLeg(save.flight)
  }
}

export function flyby(s, visited) {
  // A delivery can place a pilot on an unvisited runway. Require a
  // subsequent free-flight pass before awarding its aircraft.
  if (s.deliveryField !== undefined) {
    if (runwayIndex(s) === s.deliveryField) return
    delete s.deliveryField
  }
  if (s.id !== -1 || s.run || s.thermal || s.delivery) return
  for (const [id, p] of fields.entries()) {
    if (!visited.includes(id) && Math.abs(s.x - p.x) < 74 && Math.abs(s.z - p.z) < 402 && s.y < 110) {
      visited.push(id)
      s.field = -1
      return id
    }
  }
}
export function runway(s, visited) {
  if (s.thermal || (s.lesson?.drill && s.field == null)) return
  if (s.delivery?.leg && s.delivery.gate < 2) return s.delivery.leg.markers[s.delivery.gate]
  let id = s.delivery?.to ?? s.field ?? -1
  if (id < 0) {
    let distance = Infinity
    fields.forEach((p, i) => {
      let d = Math.hypot(s.x - p.x, s.z - p.z)
      if (!visited.includes(i) && d < distance) {
        distance = d
        id = i
      }
    })
  }
  if (id < 0) return
  return { ...fields[id], y: 70, field: id }
}

// The gold medal pace plane flies the same lines every run.
export function pacePlane(s) {
  const m = courseFor(s)
  if (!ringCourse(m) || s.done) return
  return racePose(m, s.time + s.penalty)
}

export function racePose(m, time) {
  let start = 0
  let prev,
    a = m.start
  for (const [i, b] of m.route.entries()) {
    const end = goldSplit(m, i)
    if (time <= end) {
      const distance = (dist(a, b) * (time - start)) / (end - start)
      const pose = coursePose(prev, a, b, m.route[i + 1], distance)
      pose.y += 3
      return pose
    }
    start = end
    prev = a
    a = b
  }
}
