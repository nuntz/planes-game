import * as T from 'three'
import { airplane, fleet, flybyPrize } from './planes.js'
import { clamp, missions, TAU, random } from './world.js'
import { ridgePath, escortPath, flybyApproach } from './trajectory.js'
import { target } from './flight.js'

export const closePass = 10
const range = 66

// Transform the airframe's collision spheres at both ends of a physics step.
// Only aircraft near the player need these point buffers.
export class Trace {
  constructor(mesh) {
    this.hull = mesh.userData.hull
    this.start = this.hull.map(() => new T.Vector3())
    this.end = this.hull.map(() => new T.Vector3())
    this.valid = false
  }
  sample(mesh) {
    const swap = this.start
    this.start = this.end
    this.end = swap
    this.scale = mesh.scale.x
    mesh.updateMatrix()
    for (let i = 0; i < this.hull.length; i++) {
      this.end[i].fromArray(this.hull[i]).applyMatrix4(mesh.matrix)
      if (!this.valid) this.start[i].copy(this.end[i])
    }
    this.valid = true
  }
}

// Closest separation in relative motion, including contacts between samples.
function clearance(a, b) {
  let best = Infinity
  for (let i = 0; i < a.start.length; i++) {
    const p = a.start[i],
      q = a.end[i]
    for (let j = 0; j < b.start.length; j++) {
      const r = b.start[j],
        s = b.end[j]
      const x = p.x - r.x,
        y = p.y - r.y,
        z = p.z - r.z
      const dx = q.x - s.x - x,
        dy = q.y - s.y - y,
        dz = q.z - s.z - z
      const vv = dx * dx + dy * dy + dz * dz
      const t = vv ? clamp(-(x * dx + y * dy + z * dz) / vv) : 0
      const d = Math.sqrt((x + t * dx) ** 2 + (y + t * dy) ** 2 + (z + t * dz) ** 2)
      best = Math.min(best, d - a.hull[i][3] * a.scale - b.hull[j][3] * b.scale)
      if (best <= 0) return best
    }
  }
  return best
}

export class Encounters {
  nearby = new Map()
  reset() {
    this.nearby.clear()
    this.player = null
  }
  check(player, traffic, protectedFlight = false) {
    if (protectedFlight) {
      this.reset()
      return
    }
    if (!this.player || this.player.hull !== player.userData.hull) {
      this.reset()
      this.player = new Trace(player)
    }
    let sampled = false,
      missed = false
    for (const plane of traffic) {
      const distance = plane.position.distanceToSquared(player.position)
      if (!plane.visible || plane.userData.ghost || distance > range * range) {
        this.nearby.delete(plane)
        continue
      }
      if (!sampled) {
        this.player.sample(player)
        sampled = true
      }
      let track = this.nearby.get(plane)
      if (!track) {
        track = new Trace(plane)
        this.nearby.set(plane, track)
      }
      track.sample(plane)
      const gap = clearance(this.player, track)
      if (gap <= 0) {
        this.reset()
        this.hit = plane
        return 'collision'
      }
      // Credit a pass once, only after separating safely. Holding formation
      // or impacting the other plane on the way in earns nothing.
      if (gap < closePass) track.close = true
      if (track.close && !track.scored && gap > closePass + 2) {
        track.scored = true
        missed = true
      }
    }
    if (!sampled) this.player.valid = false
    if (missed) return 'nearMiss'
  }
}

const crossing = [
  [-480, 431, 140, 1.78],
  [697, 472, -90, -1.76],
  [-200, 515, -580, 1.45],
  [230, 590, 240, -1.53],
  [345, 325, -960, -2.8],
]
const lanes = [
  [18, 0],
  [0, 0],
  [-14, 8],
  [21, -19],
  [-7, 0],
  [11, 7],
  [0, 0],
  [-20, -16],
  [21, 17],
]
const wrap = (k, p) => k - Math.round((k - p) / 5700) * 5700

export function createTraffic() {
  const seed = random(139)
  const routes = Array.from({ length: 52 }, (_, i) => {
    const size = i < 2 ? 1.16 : i < 7 ? 3.5 : 2.2 + seed() * 2.35
    const route = [seed() * 5700 - 2850, 80 + seed() * 740, seed() * 5700 - 2850, seed() * TAU]
    const [x, y, z, hd] = crossing[i - 2] || route
    return { size, x, y, z, hd, path: ridgePath(i) }
  })
  const planes = routes.map((_, i) => airplane((i * 5 + 1) % flybyPrize, true))
  const roundup = Array.from({ length: missions.find((m) => m.kind === 1).goal }, (_, i) =>
    airplane([3, 7, 9][i % 3], true),
  )
  const leader = airplane(3, true)
  const course = lanes.map((_, i) => airplane([0, 2, 3, 7, 1, 5, 8, 9, 11][i], true))
  const all = [...planes, ...roundup, leader, ...course]
  const encounters = new Encounters()
  const escorts = []
  let player, current, origin
  function reset(s) {
    escorts.length = 0
    current = s
    origin = { ...s }
    encounters.reset()
    player = airplane(s.plane, true)
    player.userData.id = s.plane
  }

  function place(s) {
    if (current !== s) reset(s)
    const t = s.time,
      m = missions[s.id]
    const breakaway = clamp((75 - origin.y) / 52)
    planes.forEach((p, i) => {
      const { size, x, y, z, hd, path } = routes[i]
      p.visible = !s.run || i >= 2
      p.scale.setScalar(size)
      if (i < 2) {
        // The launch pair keep their original course. Start wider and higher
        // by a runway so descending or taking off cannot drag them sideways.
        const a = origin.heading
        const speed = fleet[origin.plane].speed * 0.78
        const distance = 37 + 6 * Math.cos(origin.time * 0.43 + i) + (t - origin.time) * speed
        const side = i ? 1 : -1
        const offset = side * (26 + 94 * breakaway)
        const px = origin.x + offset * Math.cos(a) + distance * Math.sin(a)
        const pz = origin.z + offset * Math.sin(a) - distance * Math.cos(a)
        const phase = 0.63 * t + i
        const sway = side * 3 * Math.sin(phase)
        p.position.set(px + sway * Math.cos(a), origin.y, pz + sway * Math.sin(a))
        if (p.position.distanceToSquared(s) > 5500 ** 2) p.visible = false
        if (!p.visible) return
        const slope = path(p, distance, a, origin.y + 5 + 80 * breakaway, px, pz)
        const yaw = Math.atan((side * 3 * 0.63 * Math.cos(phase)) / speed)
        p.rotation.set(Math.atan(slope * Math.cos(yaw)), -a - yaw, sway * 0.04, 'YXZ')
      } else {
        const distance = t * (i < 7 ? 61 : 65)
        const px = wrap(x + Math.sin(hd) * distance, s.x)
        const pz = wrap(z - Math.cos(hd) * distance, s.z)
        p.position.set(px, y, pz)
        const slope = path(p, distance, hd, y, px, pz)
        p.rotation.set(Math.atan(slope), -hd, 0, 'YXZ')
      }
    })
    function pose(p, g) {
      p.position.copy(g)
      p.rotation.set(g.pitch, -g.heading, g.bank, 'YXZ')
    }
    leader.visible = m?.kind === 3 && !s.done
    if (leader.visible) {
      leader.scale.setScalar(1.86)
      pose(leader, target(s))
    }
    roundup.forEach((p, i) => {
      p.visible = m?.kind === 1 && !s.done
      if (!p.visible) return
      p.scale.setScalar(1.55)
      if (i < s.progress) {
        const follow = (escorts[i] ??= escortPath(p, s, i, i < origin.progress))
        follow(s)
      } else pose(p, target(s, i))
    })
    course.forEach((p, i) => {
      p.visible = !!s.run
      if (s.run) {
        p.scale.setScalar(1.55)
        flybyApproach(p, lanes[i], i, t)
      }
    })
  }

  function check(s) {
    place(s)
    if (player.userData.id !== s.plane) {
      player = airplane(s.plane, true)
      player.userData.id = s.plane
    }
    player.position.copy(s)
    player.rotation.set(s.pitch, -s.heading, -s.bank - s.roll, 'YXZ')
    const result = encounters.check(player, all, s.shield > 0)
    // Both aircraft disappear during the impact animation.
    if (result === 'collision') encounters.hit.visible = false
    return result
  }
  return { planes, roundup, course, all, place, check, reset }
}
