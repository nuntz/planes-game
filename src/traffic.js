import * as T from 'three'
import { airplane, fleet, flybyPrize } from './planes.js'
import { clamp, missions, height, TAU, random } from './world.js'
import { target } from './flight.js'

export const closePass = 10
const range = 66
const scratch = new T.Vector3()

// Transform the airframe's collision spheres at both ends of a physics step.
// Only aircraft near the player need these point buffers.
class Trace {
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
    return { size, x, y, z, hd }
  })
  const planes = routes.map((_, i) => airplane((i * 5 + 1) % flybyPrize, true))
  const quarry = [3, 7, 9].map((id) => airplane(id, true))
  const course = lanes.map((_, i) => airplane([0, 2, 3, 7, 1, 5, 8, 9, 11][i], true))
  const all = [...planes, ...quarry, ...course]
  const encounters = new Encounters()
  let player, current, origin, formed
  function reset(s) {
    current = s
    origin = { ...s }
    encounters.reset()
    player = airplane(s.plane, true)
    player.userData.id = s.plane
  }

  function place(s, visual = false) {
    if (current !== s) reset(s)
    const t = s.time,
      m = missions[s.id]
    const formation = m?.kind === 1 ? s.progress : 0
    // Roundup swaps a distant route for an escort and retargets the quarry.
    // Never sweep these new positions back to the previous planes.
    if (formed !== formation) {
      if (formation > 0) encounters.nearby.delete(planes[1 + formation])
      for (const p of quarry) encounters.nearby.delete(p)
      formed = formation
    }
    const sin = Math.sin(s.heading),
      cos = Math.cos(s.heading)
    const breakaway = clamp((75 - s.y) / 52)
    planes.forEach((p, i) => {
      const { size, x, y, z, hd } = routes[i]
      p.visible = !s.run || i >= 2
      p.scale.setScalar(size)
      if (i < 2) {
        // These two launch alongside the player but keep their own course.
        const dx = (i ? 1 : -1) * (26 + Math.sin(t * 0.63 + i) * 3)
        const dz = 37 + Math.cos(t * 0.43 + i) * 6 + (t - origin.time) * fleet[origin.plane].speed * 0.78
        const a = origin.heading
        p.position.set(
          origin.x + dx * Math.cos(a) + dz * Math.sin(a),
          origin.y + 5 + Math.sin(t * 0.8 + i) * 3,
          origin.z + dx * Math.sin(a) - dz * Math.cos(a),
        )
        p.rotation.set(0, -a, Math.sin(t * 0.77 + i * 2) * 0.28, 'YXZ')
        if (breakaway > 0 && t - origin.time < 4) {
          const phase = t * 0.32 + i * Math.PI
          p.position.lerp(
            scratch.set(s.x + 185 * Math.sin(phase), s.y + 85, s.z - 185 * Math.cos(phase)),
            breakaway * clamp(4 - t + origin.time),
          )
        }
        if (p.position.distanceToSquared(s) > 5500 ** 2) p.visible = false
      } else if (i < 2 + formation) {
        const j = i >> 1,
          dx = (i % 2 ? 1 : -1) * (26 + j * 14 + Math.sin(t * 0.63 + i) * 3),
          dz = 37 - j * 11 + Math.cos(t * 0.43 + i) * 6
        p.scale.setScalar(1.14)
        p.position.set(
          s.x + dx * cos + dz * sin,
          s.y + 5 + Math.sin(t * 0.8 + i) * 3 + j * 4,
          s.z + dx * sin - dz * cos,
        )
        p.rotation.set(s.pitch, -s.heading, -s.bank * 0.82 + Math.sin(t * 0.77 + i * 2) * 0.28, 'YXZ')
      } else {
        const speed = i < 7 ? 61 : 65
        p.position.set(wrap(x + Math.sin(hd) * t * speed, s.x), y, wrap(z - Math.cos(hd) * t * speed, s.z))
        p.rotation.set(0.035 * Math.sin(i), -hd, 0.22 * Math.sin(t * 0.55 + i), 'YXZ')
      }
      if (visual || (Math.abs(p.position.x - s.x) < range && Math.abs(p.position.z - s.z) < range)) {
        p.position.y = Math.max(
          p.position.y,
          height(p.position.x, p.position.z) + (i < 2 + formation ? 10 : 65),
        )
      }
    })
    quarry.forEach((p, i) => {
      const chase = m?.kind === 3
      const g = ((chase && i === 0) || m?.kind === 1) && target(s, s.progress + i)
      p.visible = !!g
      if (g) {
        p.scale.setScalar(chase ? 1.86 : 3.75)
        p.position.copy(g)
        p.rotation.set(0, -g.heading, 0.24 * Math.cos(t + i), 'YXZ')
      }
    })
    course.forEach((p, i) => {
      p.visible = !!s.run
      if (s.run) {
        p.scale.setScalar(1.55)
        p.position.set(lanes[i][0], 1440 + lanes[i][1], 600 - 740 * i + t * 49)
        p.rotation.set(0, Math.PI, 0.08 * Math.sin(t + i), 'YXZ')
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
  return { planes, course, all, place, check, reset }
}
