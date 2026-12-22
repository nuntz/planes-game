import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { paintGeometry, fleet, fixedGear, axleHeight, tailDown } from './planes.js'
import { clamp, fields, runwaySize, mix, turn } from './world.js'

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
export function playerGear(s) {
  const time = s.time + (s.parkedTime || 0)
  if (!s.gear || s.gear.plane !== s.plane) {
    const down = !!(s.parked || s.takeoff || approach(s, false))
    s.gear = { plane: s.plane, time, travel: Number(down), down }
  }
  const g = s.gear
  const dt = Math.max(0, time - g.time)
  g.time = time
  if (s.parked) {
    g.departing = false
    g.down = true
    g.travel = 1
  } else {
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
  groundPose(s, g, fleet[s.plane])
  return g
}

// The model's pitch and the direction of travel can differ close to the
// surface. Start rounding out before the assist captures a steep descent.
function finalPitch(pitch, altitude, water) {
  const low = water ? 2 : 31
  const flare = 1 - ease(altitude, low, water ? 16 : 73)
  return mix(pitch, Math.max(pitch, water ? 0.075 : -0.07), flare)
}

function groundPose(s, g, spec) {
  const { frame } = spec
  const fixed = fixedGear(spec)
  const water = s.afloat
  g.altitude = s.y
  g.pitch = s.pitch
  g.bank = s.bank + s.roll
  g.heading = s.heading
  if (!s.parked && !s.takeoff) {
    if (!s.boost && !s.spin && s.pitch <= 0) {
      if (g.down && Math.abs(Math.sin(s.heading)) < 0.38) {
        if (!s.manual) g.pitch = finalPitch(s.pitch, s.y, false)
      } else if (frame === 6 && s.speed <= 44) g.pitch = finalPitch(s.pitch, s.y, true)
    }
    return
  }

  // Unload the struts first, then lift off. On a taildragger the tail
  // rises during the run, while the mains stay on the pavement.
  const speed = s.speed
  const rotate = ease(speed, 18, 36)
  const climb = ease(speed, 32, 50)
  if (water) {
    const onStep = ease(speed, 4, 23)
    g.pitch = 0.087 * onStep * (1 - climb) + s.pitch
    g.altitude += 0.11 * onStep * (1 - climb)
  } else if (s.takeoff) {
    const tail = fixed ? tailDown * (1 - ease(speed, 5, 22)) : 0
    g.pitch = tail + (s.manual ? 0 : 0.14 * rotate * (1 - climb)) + s.pitch
    if (!s.manual && !fixed && frame !== 6) g.altitude += 0.13 * rotate * (1 - climb)
  } else if (fixed) {
    g.pitch = mix(tailDown, 0.066, ease(speed, 5, 24))
  }

  const l = s.landing
  if (l) {
    const age = g.time - l.start
    const t = age - l.duration
    const weight = l.power === undefined ? 1 : 1 - ease(g.time - l.power, 0, 0.5)
    const align = weight * (1 - ease(age, 0, l.duration))
    g.bank = l.bank * align
    g.heading += turn(l.heading - s.heading) * align
    const entry = finalPitch(l.pitch, (water ? 1.85 : 20.6) + l.drop, water)
    const nose = mix(entry, water ? 0.091 : 0.11, ease(age, 0, 0.65 * l.duration))
    g.pitch = mix(g.pitch, nose, weight * (1 - ease(t, 0.1, water ? 0.62 : 1.02)))
    if (t < 0) {
      // Match the incoming sink rate and arrive with just enough vertical
      // speed to compress the gear. Limit tangents for very shallow passes.
      const contact = water ? 0.11 : fixed ? 0 : 0.13
      const h = Math.max(0, l.drop - contact)
      const u = age / l.duration
      const sink = clamp(-Math.sin(l.pitch) * l.speed * l.duration, 0, 2 * h)
      const end = Math.min(h, l.duration * 1.35)
      const rise = (1 - u) * ((1 - u) * (h * (1 + 2 * u) - sink * u) + end * u * u)
      // Adding power during the flare starts a climb underneath the
      // remaining descent. Carry that height through the contact time.
      g.altitude = mix(g.altitude, s.y + contact, weight) + rise
    } else if (!fixed) {
      // A brief compression and damped return, with a softer response on floats.
      const compression = water
        ? -0.09 * Math.exp(-3 * t) * Math.sin(9 * t)
        : 0.13 * Math.exp(-7 * t) * (Math.cos(13 * t) - 0.25 * Math.sin(13 * t))
      if (water) g.altitude += compression * weight
      else g.altitude = mix(g.altitude, s.y + compression, weight)
    }
  }
  // Keep a rigid axle on the ground during the roll and taper the
  // offset away once clear, so handing control back cannot move the plane.
  const grounded = 1 - ease(g.altitude - 20.6, 0, 3)
  if (fixed) g.altitude += (axleHeight(g.pitch) - 1.92) * grounded
  if (frame === 6 && !water) g.altitude += 0.08 * grounded
}

// A scheduled flight has known touchdown and liftoff times. Evaluate the
// stroke directly so coming into view halfway through a cycle is seamless.
export function trafficGear(trip, time) {
  const inbound = trip.missed ? 0 : clamp((time - trip.end + 15) / extend)
  const outbound = trip.overfly ? 0 : clamp(1 - (time - trip.depart - 1.6) / retract)
  return Math.max(inbound, outbound)
}

const material = new T.MeshPhongMaterial({ vertexColors: true, shininess: 24 })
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
  if (spec.frame === 6 || fixedGear(spec)) return null
  const group = new T.Group()
  group.name = 'landing gear'
  const mount = new T.Mesh(saddle, material)
  // Bridge the gear pivots to the local wing height on gull wings, and keep
  // both inside the wing where it dips below them.
  const top = plane.userData.gearY, hinge = Math.min(-0.095, top - 0.03)
  mount.scale.y = (top - hinge + 0.135) / 0.23
  mount.position.y = top
  group.add(mount)
  plane.add(group)
  if (!doors.has(spec.paint)) doors.set(spec.paint, part(doorShape.clone(), spec.paint))
  const legs = [-1, 1, 0].map((side) => {
    const front = side === 0
    const kit = front ? nose : main
    const pivot = new T.Mesh(upper, material)
    pivot.name = 'strut'
    const z = front ? (spec.frame === 7 ? -3.38 : spec.frame === 10 ? -1.93 : -2.62) : 0.12
    pivot.position.set(side * 1.65, front ? -0.28 : hinge, z)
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
      door.position.set(side * 1.91, hinge - 0.135, z)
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
