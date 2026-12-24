import { bearing, clamp, dist, fields, mix, turn } from './world.js'
import { pose } from './explore.js'

const range = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const point = ({ x, y, z }) => ({ x, y, z })

// Keep a bounded polyline, even if the pilot spends hours sightseeing.
// Thin the whole line so that both ends and the order of turns survive.
export function markRoute(s, finish = false) {
  if (!finish && dist(s.path.at(-1), s) < 36) return
  if (s.path.length >= 512) s.path = s.path.filter((_, i) => !(i % 2))
  s.path.push(point(s))
}

export function validPath(path) {
  return Array.isArray(path) && path.length > 0 && path.length <= 512 &&
    path.every(p => p && Math.abs(p.x) <= 9800 && Math.abs(p.z) <= 9800 && p.y >= 0 && p.y <= 2500 &&
      [p.x, p.y, p.z].every(Number.isFinite))
}

// Only the renderer reads the finished survey. The convoy is scenery,
// never a source of collisions, slipstream, steering or scoring.
export function supplyLine(m, saved) {
  const end = m.route[0]
  const path = validPath(saved) && saved.length > 1 ? saved : [m.start,
    ...[-288, 330, -310].map((offset, i) => ({
      x: mix(m.start.x, end.x, (i + 1) / 4), y: 190, z: m.start.z + offset,
    })), end]
  let length = 0
  const route = path.slice(1).map((p, i) => {
    length += dist(path[i], p)
    return { ...p, along: length, heading: bearing(path[i], p) }
  }).filter((p, i, all) => p.along > (all[i - 1]?.along ?? 0))
  if (!length) return supplyLine(m)
  return { start: path[0], route, length }
}

export function fogBanks(s, m) {
  const end = m.route[0]
  const wind = s.courseWind ?? {}
  return [0.24, 0.5, 0.76].map((fraction, i) => ({
    x: mix(m.start.x, end.x, fraction) + 95 * Math.sin((wind.driftX || 0) / 95),
    y: m.start.y,
    z: m.start.z + (i === 1 ? -75 : 75) + 95 * Math.sin((wind.driftZ || 0) / 95),
    radius: 238,
  }))
}

export function destinationStep(s, m, dt, previousZ) {
  const g = m.route[m.lights ? s.progress : 0]
  if (m.lights) {
    if (range(s, g) < m.radius && Math.abs(s.y - g.y) < 175) {
      s.progress++
      return 'light'
    }
    return
  }
  const d = range(s, g)
  s.progress = Math.max(s.progress, Math.min(99, Math.floor(100 * (1 - d / m.length))))
  if (m.survey) {
    const fog = fogBanks(s, m).some(p => range(s, p) < p.radius)
    s.miss = fog ? 'In fog' : ''
    if (fog) s.penalty += dt * 2
    markRoute(s, d < m.radius)
    if (d < m.radius) s.progress = 100
  } else {
    // The ice has a 93 m inner radius and a lower, elliptical crown.
    const inside = Math.hypot(s.x - g.x, (s.y + 7) / .85) < 88 && s.y > 6
    if ((s.z - g.z) * (previousZ - g.z) <= 0 && inside) s.progress = 100
    s.miss = d < 240 && !inside ? 'Line up with the arch' : ''
  }
}

export const boatCourse = phase => ({ radius: 188, aspect: .72, rate: .046, phase })
export function dropSite(m, i, time) {
  const site = m.route[i]
  if (!m.boats) return { ...site, i }
  const p = pose(boatCourse(i), time)
  return { ...site, x: site.x + p.x, z: site.z + p.z, yaw: p.yaw, i }
}

export function remaining(s, m) {
  return m.route.flatMap((_, i) => s.drops.some(d => d.i === i) ? [] : [dropSite(m, i, s.time)])
}

export function dropAim(s, m) {
  const sites = remaining(s, m)
  if (m.boats) {
    const next = sites[0]
    return dropSite(m, next.i, s.time + Math.min(5, range(s, next) / Math.max(s.speed, 30)))
  }
  // Prefer a site in front without locking the player to it. All unserved
  // sites remain active, even if the pilot changes course at the last moment.
  const cost = p => range(s, p) + 950 * (1 - Math.cos(bearing(s, p) - s.heading))
  return m.anyOrder ? sites.sort((a, b) => cost(a) - cost(b))[0] : sites[0]
}

// A small drag chute arrests forward motion. Predict touchdown against
// the same boat clock as the renderer, including wind under the canopy.
export function release(s, m, level, sky, site) {
  const targets = site == null ? remaining(s, m) : [dropSite(m, site, s.time)]
  const p = m.anyOrder ? targets.sort((a, b) => range(s, a) - range(s, b))[0] : targets[0]
  const d = range(s, p)
  s.miss = ''
  if (d > 145) return
  if (s.y > 125) s.miss = 'Too high'
  else if (!level || Math.abs(s.pitch) > .36) s.miss = 'Level your wings'
  const along = Math.cos(bearing(s, p) - s.heading) * d
  const carry = s.speed * .56
  if (s.miss || d > 88 || along > carry || along < -10) return
  const duration = Math.sqrt(s.y / 5) + .4
  const end = {
    x: s.x + carry * Math.sin(s.heading) + (sky?.windX || 0) * duration,
    z: s.z - carry * Math.cos(s.heading) + (sky?.windZ || 0) * duration,
    y: m.boats ? 4 : 2,
  }
  const error = range(end, dropSite(m, p.i, s.time + duration))
  s.drops.push({ i: p.i, time: s.time, start: point(s), duration, end, error })
  s.penalty += Math.max(0, error - 6) / 4
  s.progress++
  return 'drop'
}

export function approachFix(s) {
  const f = fields[s.field]
  return { x: f.x, z: f.z + 1840, y: 265 }
}

// A lead point a little beyond the desired position gives the pilot
// something steady to steer towards even when exactly on station.
export function wingStation(s, leader, wing = 1) {
  const sin = Math.sin(leader.heading), cos = Math.cos(leader.heading)
  const x = leader.x + wing * 21 * cos - 12 * sin, z = leader.z + wing * 21 * sin + 12 * cos
  const behind = (x - s.x) * sin - (z - s.z) * cos
  const side = (s.x - x) * cos + (s.z - z) * sin
  const aligned = Math.abs(turn(leader.heading - s.heading)) < .55
  const held = aligned && Math.abs(behind) < 29 && Math.abs(side) < 16 &&
    Math.abs(leader.y - s.y) < 18 && !s.arc && !s.spin
  return { behind, side, held, x, y: leader.y, z,
    aim: { x: x + 88 * sin, y: leader.y, z: z - 88 * cos } }
}

export function wingSpeed(s, leader) {
  const { behind } = wingStation(s, leader)
  return 51 - clamp(behind * .22, -19, 21)
}
