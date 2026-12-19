import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { paintGeometry } from './planes.js'
import { clamp, fields, runwaySize } from './world.js'

const extend = 2.6,
  retract = 2.2
const ease = (t, start, end) => {
  const u = clamp((t - start) / (end - start))
  return u * u * (3 - 2 * u)
}

// Lower on either final, before the threshold. The wider release corridor
// prevents repeated cycling as the pilot corrects a crosswind approach.
function approach(s, holding) {
  if (s.y > (holding ? 185 : 155)) return false
  const forward = Math.cos(s.heading)
  return fields.some((field) => {
    const offset = Math.abs(s.x - field.x),
      along = s.z - field.z
    if (holding) return offset < 210 && Math.abs(along) < 1100
    if (offset < 90 && Math.abs(along) < runwaySize.length / 2 + 45) return true
    return offset < 145 && Math.abs(along) < 920 && along * forward > 0 && Math.abs(forward) > 0.85
  })
}

// Track actuator travel on flight time so a pause, a second render, or a
// reload cannot advance the mechanism. Reversals start at the current stroke.
export function playerGear(s, ready = false) {
  const time = s.time + (s.parkedTime || 0)
  if (!s.gear || s.gear.plane !== s.plane) {
    const down = !!(s.parked || s.takeoff || approach(s, false))
    s.gear = { plane: s.plane, time, travel: Number(down), down, parked: !!s.parked }
  }
  const g = s.gear
  const dt = Math.max(0, time - g.time)
  g.time = time
  if (s.parked) {
    if (ready) delete g.touch
    else if (!g.parked) {
      g.touch = time
      g.drop = clamp(g.altitude - s.y, 0, 14)
      g.sink = g.pitch
    }
    g.departing = false
    g.down = true
    g.travel = 1
  } else {
    delete g.touch
    if (s.takeoff || (s.pitch > 0.12 && s.y > 53)) g.departing = true
    else if (s.pitch < -0.045 || !approach(s, true)) g.departing = false
    if (g.departing) g.down = !!s.takeoff && s.y < 31
    else g.down = approach(s, g.down)
    // A steep late approach has less time before the landing assist takes over.
    const sink = Math.max(0, -Math.sin(s.pitch) * s.speed)
    const seconds = sink > 0 ? Math.max(0.1, (s.y - 31) / sink) : Infinity
    const rate = Math.max(1 / extend, (1 - g.travel) / seconds)
    g.travel = clamp(g.travel + dt * (g.down ? rate : -1 / retract))
  }
  g.altitude = s.y
  g.pitch = s.pitch
  g.parked = !!s.parked
  if (g.touch !== undefined) settle(g)
  return g
}

// The arcade landing assist accepts a touchdown several metres above the
// pavement. Finish the flare visually, then let the mains take the weight
// before the nose settles. The actual landing and stopping distances stay put.
function settle(g) {
  const age = g.time - g.touch
  const flare = clamp(g.drop / 18, 0.2, 0.58)
  const t = age - flare
  if (t > 1.6) {
    delete g.touch
    return
  }
  g.pitch = g.sink + (0.076 - g.sink) * ease(age, 0, flare) - 0.076 * ease(t, 0, 0.58)
  if (t < 0) g.altitude += 0.12 + (g.drop - 0.12) * (1 - age / flare) ** 2
  else g.altitude += 0.12 * Math.exp(-7 * t) * Math.cos(15 * t)
}

// A scheduled flight has known touchdown and liftoff times. Evaluate the
// stroke directly so coming into view halfway through a cycle is seamless.
export function trafficGear(trip, time) {
  const inbound = trip.missed ? 0 : clamp((time - trip.end + 15) / extend)
  const outbound = trip.overfly ? 0 : clamp(1 - (time - trip.depart - 1.6) / retract)
  return Math.max(inbound, outbound)
}

const material = new T.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 24 })
const rubber = 0x1d2637,
  alloy = 0xb3c2cd,
  steel = 0x465675,
  chrome = 0xe6f1f5
const part = (geometry, color) => paintGeometry(geometry, color)
function rod(radius, length, y, color) {
  return part(new T.CylinderGeometry(radius, radius, length, 10).translate(0, y, 0), color)
}
function axle(radius, width, color) {
  return part(new T.CylinderGeometry(radius, radius, width, 16).rotateZ(Math.PI / 2), color)
}

// One mesh per moving piece. All aircraft share the tires, sleeves and
// sliding forks; only the door paint depends on the livery.
function hardware(r) {
  const tire = new T.LatheGeometry(
    [
      [0.54, -0.37],
      [0.83, -0.37],
      [0.96, -0.26],
      [1, -0.13],
      [1, 0.13],
      [0.96, 0.26],
      [0.83, 0.37],
      [0.54, 0.37],
    ].map(([radius, y]) => new T.Vector2(radius * r, y * r)),
    20,
  ).rotateZ(Math.PI / 2)
  const wheel = mergeGeometries([
    part(tire, rubber),
    axle(r * 0.56, r * 0.76, alloy),
    axle(r * 0.39, r * 0.79, steel),
    axle(r * 0.2, r * 0.82, chrome),
    ...[-1, 1].map((side) =>
      part(new T.BoxGeometry(0.012, r * 0.12, r * 0.24).translate(side * r * 0.375, r * 0.72, 0), 0xffcf66),
    ),
  ])
  const lower = mergeGeometries([
    rod(0.052, 0.93, 0.78, chrome),
    rod(0.087, 0.14, 0.43, steel),
    axle(0.082, 0.42, alloy),
    ...[-1, 1].map((side) =>
      part(new T.BoxGeometry(0.065, 0.39, 0.105).translate(side * 0.17, 0.18, 0), steel),
    ),
    part(new T.BoxGeometry(0.4, 0.08, 0.125).translate(0, 0.37, 0), alloy),
  ])
  return { wheel, lower, r }
}
const main = hardware(0.365),
  nose = hardware(0.285)
const upper = mergeGeometries([
  rod(0.089, 0.85, -0.41, alloy),
  rod(0.114, 0.13, -0.79, steel),
  rod(0.116, 0.17, -0.11, steel),
  rod(0.094, 0.075, -0.59, 0xf5b12e),
])
const doorShape = new T.BoxGeometry(1.24, 0.045, 0.42).translate(-0.62, 0, 0)
const doors = new Map()
// The saddle spans the space between the wing skin and the two hinges.
const saddle = mergeGeometries(
  [-1, 1].map((side) => part(new T.BoxGeometry(0.51, 0.23, 0.43).translate(1.74 * side, -0.11, 0.12), steel)),
)

export function attachGear(plane, spec) {
  // These airframes already carry fixed wheels or pontoons in their model.
  if ([1, 6, 9].includes(spec.frame)) return null
  const group = new T.Group()
  group.name = 'landing gear'
  group.add(new T.Mesh(saddle, material))
  plane.add(group)
  if (!doors.has(spec.paint)) doors.set(spec.paint, part(doorShape.clone(), spec.paint))
  const legs = [-1, 1, 0].map((side) => {
    const front = side === 0
    const kit = front ? nose : main
    const pivot = new T.Mesh(upper, material)
    pivot.name = 'strut'
    const z = front ? (spec.frame === 7 ? -3.38 : spec.frame === 10 ? -1.93 : -2.62) : 0.12
    pivot.position.set(side * 1.65, front ? -0.28 : -0.095, z)
    const fork = new T.Mesh(kit.lower, material)
    const wheel = new T.Mesh(kit.wheel, material)
    wheel.name = 'tire'
    fork.add(wheel)
    pivot.add(fork)
    const door = new T.Mesh(doors.get(spec.paint), material)
    door.name = 'door'
    if (front) {
      door.position.set(0.22, spec.frame === 4 ? -0.43 : spec.frame === 7 ? -0.84 : -0.61, z + 0.55)
      door.scale.set(0.36, 1, 2.8)
    } else {
      door.position.set(side * 1.91, -0.23, z)
      door.scale.x = side
    }
    group.add(pivot, door)
    return { side, pivot, door, fork, wheel, r: kit.r, spin: 0, omega: 0 }
  })
  let last
  return (travel, time, speed, runway = true) => {
    const dt = last === undefined ? 0 : time - last
    last = time
    group.visible = travel > 0
    if (!group.visible) {
      for (const leg of legs) leg.omega = 0
      return
    }
    const depth = runway ? (plane.position.y - 18.68) / plane.scale.x : Infinity
    const pitch = plane.rotation.x
    for (const leg of legs) {
      const { side, pivot, door, fork, wheel, r } = leg
      const stroke = side ? ease(travel, 0.14, 0.92) : ease(travel, 0.25, 1)
      const angle = ((1 - stroke) * Math.PI) / 2
      if (side) pivot.rotation.z = -side * angle
      else pivot.rotation.x = -angle
      door.rotation.z = (side || 1) * 1.64 * ease(travel, 0, 0.22)
      // Stop the tire at the pavement. The oleo piston slides into its
      // sleeve as the fuselage settles and extends again when unloaded.
      const reach = (depth - r - Math.sin(pitch) * pivot.position.z) / Math.cos(pitch) + pivot.position.y
      // The nose leg has less free travel, so it lifts first on rotation.
      const full = (side ? 2.055 : 1.945) - r + pivot.position.y
      const contact = stroke === 1 && reach <= full
      // A short final pull on the main legs nests the tires side by side.
      const tuck = side ? 0.3 * (1 - ease(stroke, 0, 0.35)) : 0
      fork.position.y = -clamp(reach, full - 0.395, full) + tuck
      if (dt < 0 || dt > 0.5) leg.omega = 0
      if (contact) leg.omega = -speed / (r * plane.scale.x)
      else leg.omega *= Math.exp(-Math.max(0, dt) * 2.4)
      if (dt > 0 && dt <= 0.5) leg.spin = (leg.spin + dt * leg.omega) % (2 * Math.PI)
      wheel.rotation.x = leg.spin
    }
  }
}
