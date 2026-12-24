import { clamp, height, turn } from './world.js'
import { turnRate } from './dynamics.js'
import { fleet } from './planes.js'
import { inboundSpeed } from './flyby.js'

// Fly from the tag point toward a slot in the V, with limited turn rate and
// acceleration so a sharp player turn cannot swing an escort sideways.
export function escortPath(plane, s, index, restored, formation) {
  const frame = fleet[plane.userData.id]
  const row = 1 + Math.floor(index / 2)
  const offset = (index % 2 ? 1 : -1) * (formation ? 19 * row : 32 + row * 16)
  const behind = formation ? row * 6 : 18 + row * 18
  const p = plane.position
  // A low target passes underneath before climbing into its assigned slot.
  const passBelow = !restored && p.y < s.y
  const joined = s.time
  let last = joined,
    speed = 25
  return (pilot) => {
    const dt = pilot.time - last
    const sin = Math.sin(pilot.heading),
      cos = Math.cos(pilot.heading)
    const x = pilot.x + offset * cos - behind * sin
    const z = pilot.z + offset * sin + behind * cos
    const join = passBelow ? clamp((pilot.time - joined - 1.65) / 2.5) : 1
    const y = formation ? pilot.y + row * 1.5 : pilot.y - 24 + (42 + row * 5) * join
    if (restored || dt < 0 || dt > 0.25) {
      p.set(x, Math.max(y, height(x, z) + 55), z)
      plane.rotation.set(pilot.pitch, -pilot.heading, -pilot.bank, 'YXZ')
      speed = pilot.speed
      restored = false
    } else if (dt > 0) {
      const forward = pilot.speed * Math.cos(pilot.pitch)
      const vx = forward * sin + (x - p.x) * 0.7
      const vz = -forward * cos + (z - p.z) * 0.7
      const heading = -plane.rotation.y
      const error = turn(Math.atan2(vx, -vz) - heading)
      const limitRate = turnRate(frame, Math.max(speed, frame.stall + 6), 1.02, 1)
      const rate = clamp(2 * error, -limitRate, limitRate)
      const next = heading + rate * dt
      const desired = clamp(Math.hypot(vx, vz), frame.stall + 4, frame.topSpeed)
      speed += clamp(desired - speed, -28 * dt, frame.acceleration * dt)
      const dx = Math.sin(next),
        dz = -Math.cos(next)
      p.x += dx * speed * dt
      p.z += dz * speed * dt
      // Shorter lookahead for a turning escort, with an emergency floor if
      // the player steers the formation sharply toward a cliff.
      const ground = height(p.x, p.z)
      let goal = Math.max(y, ground + 55)
      for (let d = 40; d <= 480; d += 40) {
        const ridge = height(p.x + d * dx, p.z + d * dz)
        goal = Math.max(goal, ridge + 55 - 0.38 * d)
      }
      const before = p.y
      const limit = speed * 0.7 * dt
      p.y = Math.max(ground + 14, p.y + clamp((goal - p.y) * (1 - Math.exp(-3 * dt)), -limit, limit))
      const pitch = Math.atan2(p.y - before, dt * speed)
      const bank = -Math.atan((speed * rate) / 25)
      const blend = 1 - Math.exp(-5.58 * dt / frame.rollTime)
      plane.rotation.set(
        plane.rotation.x + (pitch - plane.rotation.x) * blend,
        -next,
        plane.rotation.z + (bank - plane.rotation.z) * blend,
        'YXZ',
      )
    }
    last = pilot.time
  }
}

// Align each inbound aircraft before even a boosted player can reach its
// lane. Position, side speed and acceleration all settle to zero together.
export function flybyApproach(plane, lane, index, time, start) {
  const duration = Math.min(22, 2 + index * 4)
  const t = clamp(time / duration),
    u = 1 - t
  const offset = u * u * u * (1 + 3 * t + 6 * t * t)
  const velocity = (-30 * t * t * u * u) / duration
  const acceleration = (60 * t * u * (2 * t - 1)) / (duration * duration)
  const width = (index % 2 ? -1 : 1) * duration * 6
  const drop = index ? duration * 4 : 0
  const vx = width * velocity
  plane.position.set(
    (start?.x ?? 0) + lane[0] + width * offset,
    (start?.y ?? 1440) + lane[1] + drop * offset,
    (start?.z ?? 1100) - 500 - 740 * index + time * inboundSpeed,
  )
  plane.rotation.set(
    Math.atan2(drop * velocity, Math.hypot(vx, inboundSpeed)),
    Math.PI + Math.atan2(vx, inboundSpeed),
    Math.atan((width * acceleration) / 12),
    'YXZ',
  )
}
