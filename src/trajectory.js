import { clamp, height, turn } from './world.js'

const step = 20
const grade = 0.32 // About 18 degrees up or down.
const stride = 5 // Smooth the profile through knots every 100 m.
const margin = 4600 / step // Enough room to climb over even the highest island.
const block = 32 * stride

// Scan a corridor around a straight flight path. Both passes propagate each
// ridge's required clearance out to the point where cruise altitude suffices.
function plan(samples, x, z, heading, width, cruise) {
  const dx = Math.sin(heading),
    dz = -Math.cos(heading)
  const drop = step * grade
  for (let i = 0; i < samples.length; i++) {
    const distance = (i - margin - stride) * step
    const px = x + dx * distance,
      pz = z + dz * distance
    const ground = Math.max(
      height(px, pz),
      height(px - dz * width, pz + dx * width),
      height(px + dz * width, pz - dx * width),
    )
    // Allow for the wingtips and rounding the top of a peak between samples.
    samples[i] = Math.max(cruise, ground + 100, i ? samples[i - 1] - drop : 0)
  }
  for (let i = samples.length - 2; i >= 0; i--) samples[i] = Math.max(samples[i], samples[i + 1] - drop)
}

export function ridgePath(id) {
  const samples = new Float64Array(block + 2 * margin + 3 * stride + 1)
  let anchorX, anchorZ, lastHeading, lastCruise, start
  return (plane, distance, heading, cruise, x, z) => {
    // Stagger replanning across the fleet. The overlapping margins ensure
    // continuous curves at block boundaries, even after a time skip.
    const along = distance / step
    const phase = (id * stride) % block
    const first = Math.floor((along + phase) / block) * block - phase
    const ax = x - Math.sin(heading) * (along - first) * step
    const az = z + Math.cos(heading) * (along - first) * step
    // A distant route can also wrap to another island as the player flies.
    if (
      first !== start ||
      Math.abs(ax - anchorX) > 0.01 ||
      Math.abs(az - anchorZ) > 0.01 ||
      heading !== lastHeading ||
      cruise !== lastCruise
    ) {
      start = first
      anchorX = ax
      anchorZ = az
      lastHeading = heading
      lastCruise = cruise
      plan(samples, ax, az, heading, plane.userData.span * plane.scale.x, cruise)
    }
    // Uniform cubic B-spline and its derivative. The nose follows the same
    // curve as the collision hull, independent of physics and render rates.
    const segment = (along - first) / stride
    const i = margin + Math.floor(segment) * stride
    const a = samples[i],
      b = samples[i + stride],
      c = samples[i + 2 * stride],
      d = samples[i + 3 * stride]
    const t = segment - Math.floor(segment),
      u = 1 - t
    plane.position.y =
      (u ** 3 * a + (4 - 6 * t * t + 3 * t ** 3) * b + (4 - 6 * u * u + 3 * u ** 3) * c + t ** 3 * d) / 6
    return (u * u * (b - a) + (1 + 2 * t * u) * (c - b) + t * t * (d - c)) / (2 * stride * step)
  }
}

// Fly from the tag point toward a slot in the V, with limited turn rate and
// acceleration so a sharp player turn cannot swing an escort sideways.
export function escortPath(plane, s, index, restored) {
  const row = 1 + Math.floor(index / 2)
  const offset = (index % 2 ? 1 : -1) * (32 + row * 16)
  const behind = 18 + row * 18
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
    const y = pilot.y - 24 + (42 + row * 5) * join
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
      const rate = clamp(2 * error, -1.05, 1.05)
      const next = heading + rate * dt
      const desired = clamp(Math.hypot(vx, vz), 26, 120)
      speed += clamp(desired - speed, -28 * dt, 24 * dt)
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
      const blend = 1 - Math.exp(-6 * dt)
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
export function flybyApproach(plane, lane, index, time) {
  const duration = Math.min(22, 2 + index * 4)
  const t = clamp(time / duration),
    u = 1 - t
  const offset = u * u * u * (1 + 3 * t + 6 * t * t)
  const velocity = (-30 * t * t * u * u) / duration
  const acceleration = (60 * t * u * (2 * t - 1)) / (duration * duration)
  const width = (index % 2 ? -1 : 1) * duration * 6
  const drop = index ? duration * 4 : 0
  const vx = width * velocity
  plane.position.set(lane[0] + width * offset, 1440 + lane[1] + drop * offset, 600 - 740 * index + time * 49)
  plane.rotation.set(
    Math.atan2(drop * velocity, Math.hypot(vx, 49)),
    Math.PI + Math.atan2(vx, 49),
    Math.atan((width * acceleration) / 12),
    'YXZ',
  )
}
