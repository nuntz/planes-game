import { fields, missions, dist, clamp, bearing, height, mix, turn, TAU } from './world.js'
import { fleet } from './planes.js'

export const topSpeed = 112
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
function leader(m, s) {
  const a = m.route[s.leg],
    b = m.route[(s.leg + 1) % m.route.length],
    f = s.fraction
  return { x: mix(a.x, b.x, f), y: mix(a.y, b.y, f), z: mix(a.z, b.z, f), heading: bearing(a, b) }
}
export function target(s, index = s.progress) {
  const m = missions[s.id]
  if (!m || s.done) return
  if (m.kind === 3) return leader(m, s)
  const g = m.route[index]
  if (m.kind !== 1 || !g) return g
  const off = Math.sin(s.time * 0.57 + index) * 47
  return {
    ...g,
    x: g.x + Math.cos(g.heading) * off,
    z: g.z + Math.sin(g.heading) * off,
    y: g.y + 24 * Math.cos(s.time * 0.72 + index),
  }
}
export function resetLeg(s) {
  const m = missions[s.id]
  Object.assign(s, {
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
      parked: false,
      takeoff: false,
      y: Math.min(2450, Math.max(s.y + 100, height(s.x, s.z) + 250)),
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
  })
  s.penalty += 4
}
export function goldTime(m) {
  return m.kind === 3 ? m.goal * 1.18 + 5 : m.length / 68
}
export function score(s) {
  const m = missions[s.id],
    time = s.time + s.penalty
  return {
    time,
    stars: time < goldTime(m) ? 3 : time < (m.kind === 3 ? m.goal * 1.6 + 10 : m.length / 49) ? 2 : 1,
  }
}
export function park(s, field) {
  return {
    ...freeFlight(s, field),
    ...fields[field],
    z: fields[field].z + 344,
    y: 20.6,
    speed: 0,
    heading: 0,
    parked: true,
  }
}
export function landingZone(s) {
  if (s.id !== -1 || s.run) return -1
  return fields.findIndex((p) => Math.abs(s.x - p.x) < 26 && Math.abs(s.z - p.z) < 432)
}
export function advance(s, input, dt, traffic) {
  if (s.done) return
  const m = missions[s.id],
    p = fleet[s.plane]
  const { steer = 0, lift = 0, boost = false, brake = false, roll = 0 } = input
  if (s.parked) {
    if (lift > 0 || boost) {
      s.parked = false
      s.takeoff = true
    } else {
      s.speed = Math.max(0, s.speed - dt * 18)
      s.z -= s.speed * dt * Math.cos(s.heading)
      return
    }
  }
  s.time += dt
  s.shield = Math.max(0, (s.shield || 0) - dt)
  if (s.takeoff) {
    s.speed = Math.min(50, s.speed + dt * 23)
    s.z -= s.speed * dt * Math.cos(s.heading)
    s.pitch = clamp((s.speed - 30) / 20) * 0.31
    s.y += s.speed * dt * Math.sin(s.pitch)
    if (s.y >= 34) s.takeoff = false
    return
  }
  s.boost = boost && !brake && s.charge > 0.002 && !s.failed
  if (!boost) s.failed = false
  s.charge = clamp(s.charge + dt * (s.boost ? -1 / p.boost : 0.102))
  if (s.charge < 0.003) s.failed = true
  const cruise = m?.kind === 3 && s.near ? 51 : p.speed
  const speed = brake ? 30 : s.boost ? topSpeed : cruise
  s.speed = mix(s.speed, speed, 1 - Math.exp(-2.2 * dt))
  const factor = p.handling * (brake ? 1.2 : s.boost ? 0.85 : 1)
  s.bank = mix(s.bank, steer * 1.02, 1 - Math.exp(-6 * dt))
  s.pitch = mix(s.pitch, lift * 0.68, 1 - Math.exp(-5 * dt))
  s.heading = turn(s.heading + dt * (0.7 * s.bank + 0.26 * steer) * factor)
  if (s.spin === 0 && roll) s.spin = roll
  if (s.spin) {
    s.roll += (dt * TAU * s.spin) / 0.93
    s.rollReady = 1.15
    if (Math.abs(s.roll) >= TAU) s.roll = s.spin = 0
  }
  s.rollReady = Math.max(0, s.rollReady - dt)
  const x0 = s.x,
    z0 = s.z,
    v = s.speed * dt
  s.x += v * Math.cos(s.pitch) * Math.sin(s.heading)
  s.z -= v * Math.cos(s.pitch) * Math.cos(s.heading)
  s.y = Math.min(2450, s.y + v * Math.sin(s.pitch))
  if (Math.max(Math.abs(s.x), Math.abs(s.z)) > 9750) {
    s.heading = bearing(s, { x: 0, z: 0 })
    s.bank = 0
  }
  const field = landingZone(s)
  if (field >= 0 && s.y < 31 && s.speed <= 49 && Math.abs(Math.sin(s.heading)) < 0.38 && s.pitch < 0.05) {
    const direction = Math.sign(Math.cos(s.heading))
    if ((s.z - fields[field].z) * direction > -185) {
      Object.assign(s, {
        y: 20.6,
        parked: true,
        heading: direction > 0 ? 0 : Math.PI,
        bank: 0,
        pitch: 0,
        roll: 0,
        spin: 0,
        boost: false,
      })
      return 'landed'
    }
  }
  const ground = s.y < Math.max(0, height(s.x, s.z)) + 6
  const encounter = ground ? undefined : traffic?.check(s)
  if (ground || encounter === 'collision') {
    s.crashes++
    if (traffic) traffic.impact = { ...s }
    resetLeg(s)
    traffic?.reset(s)
    return ground ? 'crash' : 'collision'
  }
  if (encounter === 'nearMiss') {
    s.charge = clamp(s.charge + 0.5)
    s.nearMisses = (s.nearMisses || 0) + 1
  }
  if (!m) return
  if (m.kind === 3) {
    let a = m.route[s.leg],
      b = m.route[(s.leg + 1) % m.route.length]
    s.fraction += (dt * 51) / dist(a, b)
    if (s.fraction >= 1) {
      s.leg = (s.leg + 1) % m.route.length
      s.fraction = 0
    }
  }
  const g = target(s),
    d = dist(s, g)
  let passed = false
  if (m.kind === 3) {
    s.near = d < 180
    if (s.near) s.progress += dt
  } else if (d < m.radius) {
    // Require a crossing of the ring's plane. Roundup instead uses proximity.
    const side = (x, z) => (x - g.x) * Math.sin(g.heading) - (z - g.z) * Math.cos(g.heading)
    const crossed = m.kind === 1 || side(x0, z0) * side(s.x, s.z) <= 0

    if (g.action === 'roll' && !s.rollReady) s.miss = 'Roll now · Q / E'
    else if (g.action === 'boost' && !s.boost) s.miss = 'Boost now · Shift'
    else if (crossed) {
      passed = true
      s.progress++
      s.miss = ''
    }
  } else if (d > m.radius + 5) s.miss = ''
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
  return { ...f, x: s.x, y: s.y, z: s.z, heading: s.heading, field }
}
export function flybyRun(s) {
  return { ...freeFlight(s), x: 0, y: 1440, z: 1100, heading: 0, run: true }
}
export function flyby(s, visited) {
  if (s.id !== -1 || s.run) return
  for (const [id, p] of fields.entries()) {
    if (!visited.includes(id) && Math.abs(s.x - p.x) < 74 && Math.abs(s.z - p.z) < 402 && s.y < 110) {
      visited.push(id)
      s.field = -1
      return id
    }
  }
}
export function runway(s, visited) {
  let id = s.field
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
  if (!m || ![0, 4, 5].includes(m.kind) || s.done) return
  let distance = (s.time + s.penalty) * 68
  let a = m.start
  for (const b of m.route) {
    const len = dist(a, b)
    if (distance <= len) {
      const t = distance / len,
        hd = bearing(a, b)
      return {
        x: mix(a.x, b.x, t) + Math.cos(hd) * 12,
        y: mix(a.y, b.y, t) + 3,
        z: mix(a.z, b.z, t) + Math.sin(hd) * 12,
        heading: hd,
        pitch: Math.asin((b.y - a.y) / len),
        bank: turn(b.heading - hd) * t,
      }
    }
    distance -= len
    a = b
  }
}
