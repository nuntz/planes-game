import {
  fields,
  runwaySize,
  runwayIndex,
  missions,
  dist,
  clamp,
  bearing,
  height,
  flightSurface,
  mix,
  turn,
  TAU,
} from './world.js'
import { updateCargo } from './contracts.js'
import { dispatch } from './deliveries.js'
import { reach } from './watersheds.js'
import { fleet } from './planes.js'
import { checkpoint, goldSpeed, ringCourse } from './racing.js'
import { windExposure, verticalWind } from './weather.js'

export const topSpeed = 112
const minimumSpeed = 30
const rollDuration = 0.93

// Integrate a constant roll rate with short ramps at both ends. The hull,
// cockpit and recorded bank all use the same angle, even after a reload.
function rollAngle(t) {
  const ramp = 0.13
  const edge = Math.min(t, 1 - t)
  const distance = edge < ramp ? edge * edge / (2 * ramp) : edge - ramp / 2
  const angle = TAU * distance / (1 - ramp)
  return t < 0.5 ? angle : TAU - angle
}

export function launch(id, plane = 0) {
  const mission = missions[id] || missions[0]
  return {
    ...mission.start,
    plane,
    id,
    heading: mission.hd,
    speed: fleet[plane].speed,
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
export function target(s, index = s.progress) {
  const m = missions[s.id]
  if (!m || s.done) return
  if (m.kind === 3) {
    const n = m.route.length
    const point = (offset) => m.route[(s.leg + offset + n) % n]
    const a = point(0),
      b = point(1)
    return coursePose(point(-1), a, b, point(2), s.fraction * dist(a, b))
  }
  const g = m.route[index]
  if (m.kind !== 1 || !g) return g
  // Circle the rendezvous point in a shallow climbing and descending turn.
  const radius = 54,
    rate = 0.47
  const angle = s.time * rate + index + g.heading
  return {
    x: g.x + Math.cos(angle) * radius,
    z: g.z + Math.sin(angle) * radius,
    y: g.y + 10 * Math.sin(angle),
    heading: angle + Math.PI,
    pitch: Math.atan((10 * Math.cos(angle)) / radius),
    bank: -Math.atan((radius * rate * rate) / 9.81),
  }
}
export function resetLeg(s) {
  if (s.unloading) return
  if (s.delivery) {
    if (!s.delivery.departed) return
    s.delivery.recoveries++
    if (s.delivery.id) s.delivery.elapsed += 4
  }
  delete s.gear
  delete s.condensedAt
  delete s.landing
  const m = missions[s.id]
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
  const g = target(s)
  Object.assign(s, {
    x: p.x,
    y: p.y,
    z: p.z,
    heading: bearing(p, g),
    charge: 1,
    miss: '',
    failed: false,
    near: false,
    streak: 0,
  })
  s.penalty += 4
}
export function goldTime(m) {
  return m.kind === 3 ? m.goal * 1.18 + 5 : m.length / goldSpeed
}
export function score(s) {
  const m = missions[s.id],
    time = s.time + s.penalty
  return {
    time,
    splits: s.splits,
    stars: time < goldTime(m) ? 3 : time < (m.kind === 3 ? m.goal * 1.6 + 10 : m.length / 49) ? 2 : 1,
  }
}
export function park(s, field) {
  return {
    ...freeFlight(s, field),
    afloat: false,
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
export function startDelivery(s, account, from, to, selection) {
  const delivery = dispatch(account, from, to, selection)
  if (!delivery) return
  return { ...park(s, from), delivery, deliveryField: from, field: to }
}

const rolloutDeceleration = 18
function runwayRemaining(s) {
  const half = runwaySize.length / 2
  const field = fields[runwayIndex(s)]
  if (!field) return null
  return half + (s.z - field.z) * Math.sign(Math.cos(s.heading))
}

// Check both pontoons and leave enough water ahead for the entire stop
// and subsequent takeoff run, in whatever direction the pilot picked.
function openWater(s) {
  const dx = Math.sin(s.heading),
    dz = -Math.cos(s.heading)
  for (let d = 0; d <= 280; d += 20)
    for (const side of [-7, 7]) {
      const x = s.x + dx * d + dz * side,
        z = s.z + dz * d - dx * side
      if (height(x, z) > -12 || reach(x, z)?.y > 0) return false
    }
  return true
}

// The HUD and flight physics must agree on clearance at both ends of the strip.
export function landingStatus(s) {
  if (s.y >= 90) return
  const remaining = runwayRemaining(s)
  if (s.parked || s.takeoff) return 'ground'
  if (remaining === null) {
    if (fleet[s.plane].frame !== 6 || height(s.x, s.z) >= -12) return
    if (!openWater(s)) return 'shore'
    if (Math.abs(s.bank) > 0.28 || s.spin) return 'level'
    if (s.boost || s.speed > 44) return 'waterBrake'
    return 'water'
  }
  if (Math.abs(Math.sin(s.heading)) >= 0.38) return 'align'
  // Allow the speed picked up on final, but still require room to stop.
  if (s.boost || s.speed > fleet[s.plane].speed + 6) return 'brake'
  const stoppingDistance = s.speed ** 2 / (2 * rolloutDeceleration)
  if (remaining < stoppingDistance + 5) return 'short'
  return 'clear'
}
function checkContact(s, traffic, sky, obstacles, ground) {
  const obstacle = ground || s.shield ? undefined : obstacles?.check(s, sky)
  const encounter = ground || obstacle ? undefined : traffic?.check(s, sky)
  if (ground || obstacle || encounter === 'collision') {
    s.crashes++
    if (traffic) traffic.impact = { ...s, obstacle }
    resetLeg(s)
    traffic?.reset(s)
    return encounter === 'collision' ? 'collision' : 'crash'
  }
  if (encounter === 'nearMiss') {
    s.charge = clamp(s.charge + 0.5)
    s.failed = false
    s.nearMisses = (s.nearMisses || 0) + 1
  }
}

// Resolve gusts in aircraft axes. A gust across the wings rolls the
// aircraft, while air arriving head-on and rising air lift the nose.
// Feed the disturbances through the normal controls so they change the
// flight path and the pilot can bank or pitch against them.
function attitude(s, p, steer, lift, dt, sky, clearance) {
  let bank = steer * 1.02,
    pitch = lift * (lift > 0 && s.delivery?.cargo === 'Heavy' ? 0.45 : 0.68),
    exposure = 0
  if (sky?.speed) {
    exposure = windExposure(s, clearance)
    const sin = Math.sin(s.heading),
      cos = Math.cos(s.heading)
    const cross = sky.windX * cos + sky.windZ * sin
    const head = sky.windZ * cos - sky.windX * sin
    const t = s.time - dt
    const gust = 0.58 * (sky.surge ?? 0) + 0.42 * Math.sin(5.1 * t)
    const eddy = 0.63 * Math.sin(3.7 * t) + 0.37 * Math.sin(7.9 * t)
    const response =
      exposure *
      clamp((clearance - 32) / 65) *
      clamp(t) *
      clamp(62 / s.speed, 0.6, 1.2) *
      (p.propulsion === 'glider' ? 1.25 : p.propulsion === 'jet' ? 0.8 : 1)
    bank += response * (cross * gust * 0.024 + sky.speed * eddy * 0.009)
    pitch += response * (head * gust * 0.008 + sky.draft * 0.034 + sky.speed * eddy * 0.003)
  }
  s.bank = mix(s.bank, bank, 1 - Math.exp(-6 * dt))
  s.pitch = mix(s.pitch, pitch, 1 - Math.exp(-5 * dt))
  return exposure
}

// Capture the entry to the assisted flare on the physics tick. A slow
// renderer or a save between frames must start at the same height and attitude.
function land(s, altitude, water) {
  const y = water ? 1.85 : 20.6
  const drop = Math.max(0, altitude - y)
  const duration = water ? 0.12 : clamp(Math.sqrt(drop) * 0.31, 0.24, 1)
  // Use aerodynamic drag until the wheels load up, reserving enough
  // pavement for full braking even on a late assisted landing.
  const spare = water ? 0 : runwayRemaining(s) - 5 - s.speed ** 2 / (2 * rolloutDeceleration)
  s.landing = {
    start: s.time + (s.parkedTime || 0),
    duration,
    coast: clamp(spare / (Math.max(s.speed, 1) * (duration + 0.3))),
    drop,
    speed: s.speed,
    pitch: s.pitch,
    bank: turn(s.bank + s.roll),
    heading: s.heading,
  }
  s.afloat = water
  if (water) s.shield = 0
  else s.heading = Math.cos(s.heading) > 0 ? 0 : Math.PI
  s.y = y
  s.parked = true
  s.bank = s.pitch = s.roll = s.spin = 0
  s.boost = false
  return 'landed'
}

// The mission clock stops during rollout, but the airfield clock keeps running.
export function touchdownAge(s) {
  const l = s.landing
  return l ? s.time + (s.parkedTime || 0) - l.start - l.duration : Infinity
}

export function advance(s, input, dt, traffic, sky, obstacles) {
  if (s.done) return
  const m = missions[s.id],
    p = fleet[s.plane]
  const { steer = 0, lift = 0, boost = false, brake = false, roll = 0 } = input
  const heavy = s.delivery?.cargo === 'Heavy'
  if (s.delivery?.id && (s.delivery.departed || s.takeoff || lift > 0 || boost)) s.delivery.elapsed += dt
  if (s.landing && touchdownAge(s) > 1.6) delete s.landing
  if (s.parked) {
    // A late touchdown may leave enough room to stop but not accelerate again.
    const turnAround = !s.afloat && runwayRemaining(s) < (heavy ? 155 : 100)
    const unloading = s.unloading || (s.delivery && touchdownAge(s) < 0)
    if (!unloading && (lift > 0 || boost) && (!turnAround || s.speed === 0)) {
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
      const drag = s.afloat ? 10 : mix(rolloutDeceleration, 3.5, coasting)
      s.speed = Math.max(0, s.speed - dt * drag)
      s.x += s.speed * dt * Math.sin(s.heading)
      s.z -= s.speed * dt * Math.cos(s.heading)
      if (s.unloading && s.speed === 0) {
        delete s.unloading
        return 'delivered'
      }
      if (s.afloat) {
        const hit = checkContact(s, traffic, sky, obstacles, false)
        if (hit) return hit
      }
      if (s.landing && s.landing.x === undefined && touchdownAge(s) >= 0) {
        s.landing.x = s.x
        s.landing.z = s.z
        return 'touchdown'
      }
      return
    }
  }
  s.shield = Math.max(0, (s.shield || 0) - dt)
  if ((!s.takeoff || s.afloat) && !s.shield) obstacles?.begin(s)
  s.time += dt
  if (s.takeoff) {
    s.speed = Math.min(50, s.speed + dt * (s.afloat ? 12 : heavy ? 15 : 23))
    // Flight path angle trails the nose through rotation. Build lift
    // progressively, then blend into the climb without a kink at full speed.
    const u = clamp((s.speed - 32) / 18)
    s.pitch = (heavy ? 0.24 : 0.31) * u * u * (3 - 2 * u)
    const run = s.speed * dt * Math.cos(s.pitch)
    s.x += run * Math.sin(s.heading)
    s.z -= run * Math.cos(s.heading)
    s.y += s.speed * dt * Math.sin(s.pitch)
    if (s.afloat) {
      const contact = checkContact(s, traffic, sky, obstacles, height(s.x, s.z) >= s.y - 1.8)
      if (contact) return contact
    }
    if (s.y >= 34) {
      s.takeoff = s.afloat = false
      if (s.delivery) s.delivery.departed = true
    }
    return
  }
  // Triggers vary throttle and fuel use together. A key or mouse button
  // still requests full power, and braking always cuts boost.
  s.boost = !!boost && !brake && s.charge > 0.002 && !s.failed
  if (p.propulsion === 'jet') {
    if (!s.boost || boost < 0.97) s.condensedAt = undefined
    else if (s.speed >= 99) s.condensedAt ??= s.time
  }
  if (!boost) s.failed = false
  s.charge = clamp(s.charge + dt * (s.boost ? -boost / p.boost : 0.102))
  if (s.charge < 0.003) s.failed = true
  const cruise = m?.kind === 3 && s.near ? 51 : p.speed
  const targetSpeed = brake ? mix(cruise, minimumSpeed, +brake) : s.boost ? mix(cruise, topSpeed, +boost) : cruise
  // Carry momentum through level-off. Only respond faster when the trigger
  // acts in the requested direction, so a little boost can't slow a dive.
  const powered = brake ? s.speed > targetSpeed : s.boost && s.speed < targetSpeed
  const response = powered ? 2.2 : 0.65
  s.speed = mix(s.speed, targetSpeed, 1 - Math.exp(-response * dt))
  const factor = p.handling * (brake ? 1 + 0.2 * brake : s.boost ? 1 - 0.15 * boost : 1)
  const clearance = sky?.speed ? s.y - flightSurface(s.x, s.z) : 0
  const exposure = attitude(s, p, steer, lift, dt, sky, clearance)
  s.heading = turn(s.heading + dt * (0.7 * s.bank + 0.26 * steer) * factor)
  if (s.spin === 0 && roll) {
    s.spin = roll
    s.rollStart = s.time - dt
  }
  if (s.spin) {
    // Complete an old save's linear roll without jumping to a different angle.
    if (s.rollStart == null) s.roll += (dt * TAU * s.spin) / rollDuration
    else s.roll = rollAngle(clamp((s.time - s.rollStart) / rollDuration)) * s.spin
    s.rollReady = 1.15
    if (Math.abs(s.roll) >= TAU) s.roll = s.spin = 0
  }
  s.rollReady = Math.max(0, s.rollReady - dt)
  // Ease a slow descent into a flare instead of snapping to sea level.
  const alighting = p.frame === 6 && s.y < 31 && landingStatus(s) === 'water'
  if (alighting) s.pitch = Math.max(s.pitch, -0.055 - 0.022 * Math.max(0, s.y - 2))
  const x0 = s.x,
    y0 = s.y,
    z0 = s.z,
    v = s.speed * dt
  s.x += v * Math.cos(s.pitch) * Math.sin(s.heading)
  s.z -= v * Math.cos(s.pitch) * Math.cos(s.heading)
  s.y = Math.min(2450, s.y + v * Math.sin(s.pitch))
  // Trade kinetic energy for height along the flight path, before wind drift.
  const speedSquared = s.speed ** 2 - 2 * 9.81 * (s.y - y0)
  s.speed = Math.sqrt(clamp(speedSquared, minimumSpeed ** 2, topSpeed ** 2))
  if (exposure) {
    const drift = dt * exposure
    s.x += sky.windX * drift
    s.z += sky.windZ * drift
    s.y = Math.min(2450, s.y + verticalWind(sky, clearance) * drift)
  }
  if (s.delivery?.id) updateCargo(s, dt, exposure, sky)
  if (s.delivery) s.delivery.flown += Math.hypot(s.x - x0, s.z - z0)
  if (Math.max(Math.abs(s.x), Math.abs(s.z)) > 9750) {
    s.heading = bearing(s, { x: 0, z: 0 })
    s.bank = 0
  }
  const surface = flightSurface(s.x, s.z)
  const ground = s.y < surface + 6
  // Preserve the gentle braking assist. At normal cruise, leave low passes
  // alone until the step that would otherwise register a terrain strike.
  if ((ground || (s.y < 31 && s.speed <= 49)) && s.pitch < 0.05 && landingStatus(s) === 'clear')
    return land(s, y0, false)
  const climbingOffWater = p.frame === 6 && s.pitch > 0 && s.y > 2 && s.y < 6 && height(s.x, s.z) < -12
  const contact = checkContact(
    s,
    traffic,
    sky,
    obstacles,
    ground && (surface > 0 || (!alighting && !climbingOffWater)),
  )
  if (contact) return contact
  if (alighting && s.pitch <= 0 && s.y <= 1.95) return land(s, y0, true)
  if (!m) return
  if (m.kind === 3) {
    let a = m.route[s.leg],
      b = m.route[(s.leg + 1) % m.route.length]
    s.fraction += (dt * 51) / dist(a, b)
    if (s.fraction >= 1) {
      s.leg = (s.leg + 1) % m.route.length
      const next = m.route[(s.leg + 1) % m.route.length]
      s.fraction = ((s.fraction - 1) * dist(a, b)) / dist(b, next)
    }
  }
  const g = target(s),
    d = dist(s, g)
  let passed = false
  if (m.kind === 3) {
    s.near = d < 180
    if (s.near) s.progress += dt
  } else if (m.kind === 1 ? d < m.radius : d < m.radius + v + 1) {
    // Measure precision exactly at the ring plane, even during a fast dive.
    const side = (x, z) => (x - g.x) * Math.sin(g.heading) - (z - g.z) * Math.cos(g.heading)
    const from = side(x0, z0),
      to = side(s.x, s.z)
    if (m.kind !== 1 && (from * to > 0 || from === to)) return
    const t = m.kind === 1 ? 1 : from / (from - to)
    const offset = Math.hypot(mix(x0, s.x, t) - g.x, mix(y0, s.y, t) - g.y, mix(z0, s.z, t) - g.z)
    if (offset >= m.radius) return
    if (g.action === 'roll' && !s.rollReady) s.miss = 'Roll required'
    else if (g.action === 'boost' && !s.boost) s.miss = 'Boost required'
    else {
      checkpoint(s, offset)
      passed = true
      s.progress++
      s.miss = ''
    }
  }
  if (s.progress >= m.goal) {
    s.done = true
    s.progress = m.goal
    return 'complete'
  }
  if (passed) return 'pass'
}

// Outside a course, the pilot can visit the nine airstrips in any order.
export function freeFlight(s, field = -1) {
  const f = launch(-1, s.plane)
  const next = { ...f, x: s.x, y: s.y, z: s.z, heading: s.heading, field }
  if (s.deliveryField !== undefined) next.deliveryField = s.deliveryField
  // Keep the ship, launch sequence and visitors in place when leaving a course.
  if (s.explore) Object.assign(next, { explore: s.explore, time: s.time })
  if (s.itineraries)
    Object.assign(next, { itineraries: s.itineraries, parkedTime: s.time - next.time + (s.parkedTime || 0) })
  if (s.afloat)
    Object.assign(next, {
      afloat: true,
      parked: s.parked,
      takeoff: s.takeoff,
      speed: s.speed,
      pitch: s.pitch,
    })
  return next
}
export function flybyRun(s) {
  return { ...launch(-1, s.plane), x: 0, y: 1440, z: 1100, heading: 0, run: true, flybys: [] }
}
export function flyby(s, visited) {
  // A delivery can place a pilot on an unvisited runway. Require a
  // subsequent free-flight pass before awarding its aircraft.
  if (s.deliveryField !== undefined) {
    if (runwayIndex(s) === s.deliveryField) return
    delete s.deliveryField
  }
  if (s.id !== -1 || s.run || s.delivery) return
  for (const [id, p] of fields.entries()) {
    if (!visited.includes(id) && Math.abs(s.x - p.x) < 74 && Math.abs(s.z - p.z) < 402 && s.y < 110) {
      visited.push(id)
      s.field = -1
      return id
    }
  }
}
export function runway(s, visited) {
  if (s.delivery?.leg && s.delivery.gate < 2) return s.delivery.leg.markers[s.delivery.gate]
  let id = s.delivery?.to ?? s.field
  if (id < 0 || id === undefined) {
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
  const m = missions[s.id]
  if (!ringCourse(m) || s.done) return
  let distance = (s.time + s.penalty) * goldSpeed
  let prev,
    a = m.start
  for (const [i, b] of m.route.entries()) {
    const len = dist(a, b)
    if (distance <= len) {
      const pose = coursePose(prev, a, b, m.route[i + 1], distance)
      pose.y += 3
      return pose
    }
    distance -= len
    prev = a
    a = b
  }
}
