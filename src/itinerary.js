import { fields, turnout, clamp, height, mix, turn, TAU, random } from './world.js'

// Sheltered north/south runs, away from the regattas and the island approaches.
export const harbors = [
  [200, 1500],
  [3900, 1800],
  [3800, 6500],
  [-2400, 4600],
  [-3600, 5300],
  [-3800, -1900],
  [-8000, -5000],
  [2200, -7000],
  [8200, -6000],
].map(([x, z]) => ({ x, z }))

const radius = 540,
  lead = 2050,
  contact = 244,
  straight = lead - contact
const positive = (a) => ((a % TAU) + TAU) % TAU

// Join the two extended runway centerlines with a common tangent to a
// departure and arrival turn. Both ends are due north. Pick the shortest
// of the four left/right combinations, including routes to the south.
function corridor(a, b) {
  // Alpine Peaks has a high ridge directly off the north threshold.
  // Follow the valley west of it before turning onto the outbound leg.
  const offset = a === fields[7] ? -670 : 0
  const bend = (670 * Math.PI) / 3
  const run = offset ? 740 + 2 * bend : straight
  const exit = { x: a.x + offset, z: a.z - contact - (offset ? 740 + 670 * Math.sqrt(3) : straight) }
  let best
  for (const left of [-1, 1])
    for (const right of [-1, 1]) {
      const x = b.x - exit.x + (right - left) * radius
      const z = b.z - exit.z + lead
      const r = (right - left) * radius
      const d = Math.hypot(x, z)
      if (d <= Math.abs(r)) continue
      const hd = turn(Math.atan2(x, -z) - Math.asin(r / d))
      const first = radius * positive(left * hd)
      const last = radius * positive(-right * hd)
      const center = Math.sqrt(d * d - r * r)
      const length = run + straight + first + last + center
      if (!best || length < best.length) best = { length, first, last, center, hd, left, right }
    }
  const { length, first, last, center, hd, left, right } = best
  function point(distance) {
    let t = distance - run
    if (t < 0) {
      if (!offset || distance < 740) return { x: a.x, z: a.z - contact - distance }
      const firstHalf = distance < 740 + bend
      const u = (firstHalf ? distance - 740 : run - distance) / 670
      const dx = 670 * (1 - Math.cos(u)),
        dz = 670 * Math.sin(u)
      return firstHalf ? { x: a.x - dx, z: a.z - contact - 740 - dz } : { x: exit.x + dx, z: exit.z + dz }
    }
    if (t < first) {
      const h = t / radius
      return { x: exit.x + left * radius * (1 - Math.cos(h)), z: exit.z - radius * Math.sin(h) }
    }
    t -= first
    if (t < center)
      return {
        x: exit.x + left * radius * (1 - Math.cos(hd)) + Math.sin(hd) * t,
        z: exit.z - left * radius * Math.sin(hd) - Math.cos(hd) * t,
      }
    const rem = last + center - t
    if (rem > 0) {
      const h = rem / radius
      return { x: b.x + right * radius * (1 - Math.cos(h)), z: b.z + lead + radius * Math.sin(h) }
    }
    return { x: b.x, z: b.z + contact + length - distance }
  }
  return { length, point }
}

const paths = new Map()
function route(water, from, to) {
  const id = (water ? 100 : 0) + 10 * from + to
  if (!paths.has(id)) {
    const ports = water ? harbors : fields
    paths.set(id, corridor(ports[from], ports[to]))
  }
  return paths.get(id)
}

// Fit a terrain envelope to the whole route, then use the same cubic spline
// for position, pitch and bank. Cache the knots shared by flights between the same islands.
function profile(path) {
  const n = Math.ceil(path.length / 115),
    step = path.length / n
  const points = []
  for (let i = -1; i <= n + 1; i++) {
    const p = path.point(i * step)
    let floor = 0
    for (let k = -2; k <= 2; k++) {
      const { x, z } = path.point((i + k / 5) * step)
      floor = Math.max(
        floor,
        height(x, z),
        height(x - 42, z),
        height(x + 42, z),
        height(x, z - 42),
        height(x, z + 42),
      )
    }
    const edge = Math.min(i, n - i) * step
    p.floor = edge < 1250 ? 0 : floor + 139
    points.push(p)
  }
  const drop = 0.29 * step
  for (let i = 1; i < points.length; i++)
    points[i].floor = Math.max(points[i].floor, points[i - 1].floor - drop)
  for (let i = points.length - 2; i >= 0; i--)
    points[i].floor = Math.max(points[i].floor, points[i + 1].floor - drop)
  return { points, step, n }
}
function airborne(p, path, d, speed, altitude, ground, overfly) {
  const { points, step, n } = (path.profile ??= profile(path))
  const i = Math.min(n - 1, Math.floor(d / step)),
    t = d / step - i,
    u = 1 - t
  let x = 0,
    y = 0,
    z = 0,
    vx = 0,
    vy = 0,
    vz = 0,
    ax = 0,
    az = 0
  const weights = [u ** 3, 4 - 6 * t * t + 3 * t ** 3, 4 - 6 * u * u + 3 * u ** 3, t ** 3]
  const tangent = [-u * u, 3 * t * t - 4 * t, -3 * u * u + 4 * u, t * t]
  const curvatureWeights = [u, 3 * t - 2, 3 * u - 2, t]
  for (let j = 0; j < 4; j++) {
    const k = i + j,
      q = points[k]
    const edge = Math.min(k - 1, n + 1 - k) * step
    const h = Math.max(q.floor, Math.min(altitude, ground + 0.18 * edge))
    const w = weights[j] / 6
    const v = tangent[j] / 2
    const a = curvatureWeights[j]
    x += q.x * w
    z += q.z * w
    y += h * w
    vx += q.x * v
    vz += q.z * v
    vy += h * v
    ax += q.x * a
    az += q.z * a
  }
  const along = Math.hypot(vx, vz)
  const curvature = (vx * az - vz * ax) / along ** 3
  const edge = Math.min(d, path.length - d)
  // Round out the flare at ground level; the wheels and floats meet the
  // surface with zero vertical velocity. Pitch up slightly on rotation.
  if (edge < 190) {
    const f = edge / 190
    y = ground + 0.18 * edge * f * (2 - f)
    vy = (d < path.length / 2 ? 1 : -1) * 0.18 * f * (4 - 3 * f) * along
  }
  if (overfly && edge < 900) {
    // Raise the planned profile instead of replacing it. Both the offset
    // and its slope join smoothly, even over a ridge on short final.
    const u = edge / 900
    y += 81 * (1 - u) ** 2 * (1 + 2 * u)
    vy -= (d < path.length / 2 ? 1 : -1) * 0.54 * u * (1 - u) * step
  }
  const lift = overfly ? 0 : clamp(1 - edge / 115)
  // Round out before reaching the threshold and hold the nose through
  // wheel contact. Match the slope of the climb farther from the strip.
  const flare = lift * lift * (3 - 2 * lift)
  p.x = x
  p.z = z
  p.y = y
  p.heading = Math.atan2(vx, -vz)
  p.pitch = mix(Math.atan2(vy, along), 0.11, flare)
  p.bank = -Math.atan((curvature * speed * speed) / 9.81)
  p.phase = d < path.length / 2 ? (edge < 1800 ? 'climb' : 'cruise') : edge < 1800 ? 'approach' : 'cruise'
  if (overfly && edge < 900) p.phase = 'go-around'
  p.speed = speed
}

const rotate = 34,
  ramp = 960,
  taxi = 9,
  rollTime = (2 * 150) / (rotate + taxi),
  taxiTime = (94 * Math.PI) / (2 * taxi)
const parking = rollTime + taxiTime

const flyTime = (path, v) => (path.length - 2 * ramp) / v + (4 * ramp) / (rotate + v)
function fly(p, trip, water, t, ground) {
  const path = route(water, trip.from, trip.to)
  const v = trip.cruise
  const remaining = trip.end - t
  const age = t - trip.depart
  const dt = Math.min(age, remaining)
  const duration = (2 * ramp) / (rotate + v)
  const speed = mix(rotate, v, clamp(dt / duration))
  const distance = dt < duration ? (dt * (rotate + speed)) / 2 : ramp + v * (dt - duration)
  airborne(
    p,
    path,
    age < remaining ? distance : path.length - distance,
    speed,
    trip.altitude,
    ground,
    age < remaining ? trip.overfly : trip.missed,
  )
}

function turnaround(p, trip, port, t, ground) {
  const elapsed = t - trip.start
  const arriving = elapsed < trip.depart - t
  const dt = Math.min(elapsed, trip.depart - t)
  const sign = arriving ? 1 : -1
  p.y = ground
  p.bank = 0
  p.pitch = 0
  p.heading = 0
  p.x = port.x
  if (trip.overfly) {
    p.y += 81
    p.speed = rotate
    p.z = port.z + contact - elapsed * rotate
    p.phase = 'go-around'
  } else if (dt < rollTime) {
    p.speed = mix(rotate, taxi, dt / rollTime)
    p.z = port.z + sign * (contact - dt * (rotate + p.speed) * 0.5)
    const u = clamp(1 - dt / (arriving ? 1.5 : 2.3))
    p.pitch = 0.11 * u * u * (3 - 2 * u)
    p.phase = arriving ? 'rollout' : 'takeoff'
  } else {
    const angle = clamp((dt - rollTime) / taxiTime) * Math.PI * 0.5
    const { x, z, slope } = turnout(Math.sin(angle))
    p.x += x
    p.z = port.z + sign * z
    p.heading = sign * Math.atan(slope)
    p.speed = taxi * Math.cos(angle) * Math.hypot(1, slope)
    p.phase = dt >= parking ? 'parked' : 'taxi'
  }
}

export function flightPose(p, trip, water, t) {
  const ground = water ? 1.85 : 18.68 + 1.81
  const port = (water ? harbors : fields)[trip.from]
  if (t < trip.depart) turnaround(p, trip, port, t, ground)
  else fly(p, trip, water, t, ground)
  return p
}

// Screen new routes against the flights already in progress. With relative
// speeds under 180 m/s, distant pairs can safely skip most of a leg.
function conflicts(a, first, b, second) {
  let t = Math.max(a.depart, b.start)
  const end = Math.min(a.end, b.end)
  if (b.start === undefined || t >= end) return false
  const p = {},
    q = {}
  while (t < end) {
    flightPose(p, a, first.water, t)
    flightPose(q, b, second.water, t)
    const separation = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)
    if (separation < 60) return true
    t += (separation - 40) / 180
  }
  return false
}

// Reserve arrival times before dispatch. The stop, taxi and acceleration
// together take less than 68 s. Leave a further gap on final and allow
// the next pilot to pick a different destination if the runway is busy.
const spacing = 95
function dispatch(planes, slots, i, release) {
  const slot = slots[i],
    plane = planes[i]
  const rng = random(slot.seed)
  const rebooking = release !== undefined
  const from = rebooking ? slot.from : slot.to,
    start = rebooking ? slot.start : slot.end
  const overfly = rebooking ? false : slot.missed
  const depart = rebooking
    ? release + parking
    : start + (overfly ? (2 * contact) / rotate : 2 * parking + 8 + 12 * rng())
  const altitude = 430 + Math.round(rng() * 10) * 47
  const speed = plane.speed * (0.91 + 0.12 * rng())
  const choices = fields.map((_, j) => j).filter((j) => j !== from)
  // Prefer a fresh leg over an immediate return to the last port.
  const last = rebooking ? -1 : choices.indexOf(slot.from)
  if (last >= 0) choices.unshift(...choices.splice(last, 1))
  for (let k = choices.length - 1; k > (last >= 0 ? 1 : 0); k--) {
    const j = (last >= 0 ? 1 : 0) + Math.floor(rng() * (last >= 0 ? k : k + 1))
    ;[choices[k], choices[j]] = [choices[j], choices[k]]
  }
  // Try other destinations and cruise speeds before holding on the apron.
  for (let attempt = 0; ; attempt++) {
    const cruise = speed / (1 + 0.05 * (overfly ? attempt : attempt % 6))
    const departure = depart + (overfly ? 0 : 12 * Math.floor(attempt / 6))
    for (let k = choices.length - 1; k >= 0; k--) {
      const to = choices[k]
      const end = departure + flightDuration(plane.water, from, to, cruise)
      if (
        slots.some(
          (other, j) =>
            j !== i &&
            planes[j].water === plane.water &&
            other.to === to &&
            Math.abs(other.end - end) < spacing,
        )
      )
        continue
      const next = { from, to, start, depart: departure, cruise, altitude, overfly, end }
      if (
        (!overfly || attempt < 6) &&
        slots.some((other, j) => j !== i && conflicts(next, plane, other, planes[j]))
      )
        continue
      next.seed = Math.floor(rng() * 4294967296)
      slots[i] = next
      return
    }
  }
}

export function timetable(planes, seed) {
  const slots = planes.map((plane, i) => ({
    to: i % fields.length,
    end: -(plane.water
      ? 8 + (((i - 2 * fields.length) * 29) % 170)
      : 57 + ((i * 13) % 52) + 110 * Math.floor(i / fields.length)),
    seed: (seed + Math.imul(i, 2654435761)) >>> 0,
  }))
  advanceSchedule(planes, slots, 0)
  return slots
}
export function advanceSchedule(planes, slots, t) {
  // Process arrivals in chronological order even across a save or time skip.
  while (true) {
    let next = -1
    for (let i = 0; i < slots.length; i++) {
      if (slots[i].end <= t && (next < 0 || slots[i].end < slots[next].end)) next = i
    }
    if (next < 0) return
    dispatch(planes, slots, next)
  }
}

// The pilot can sit and watch traffic without being run over. Commit to a
// missed approach before the flare and fly through to the next island.
export function yieldToPilot(s, slots, planes, t) {
  if (s.y > 95 && !slots.some((f) => f.held)) return
  for (let i = 0; i < slots.length; i++) {
    const f = slots[i]
    // If the pilot stops ahead, hold on the apron. Rebook the outgoing
    // slot when the runway clears, retaining the aircraft's ground position.
    const ports = planes[i].water ? harbors : fields
    if (!f.overfly && t >= f.start + parking && t <= f.depart - parking + 0.5) {
      const port = ports[f.from]
      if (Math.abs(s.x - port.x) < 34 && s.z > port.z - 600 && s.z < port.z + 55 && s.y < 45) {
        if (t >= f.depart - parking - 1) {
          f.held = true
          f.depart += 3
          f.end += 3
        }
      } else if (f.held) dispatch(planes, slots, i, t)
    }
    if (s.y > 95 || f.end - t < 21 || f.end - t > 39) continue
    const port = ports[f.to]
    if (Math.abs(s.x - port.x) < 60 && Math.abs(s.z - port.z) < 920) f.missed = true
  }
}
export function flightDuration(water, from, to, speed) {
  return flyTime(route(water, from, to), speed)
}
