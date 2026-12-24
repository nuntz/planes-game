import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { paintGeometry, fleet, fixedGear, axleHeight, tailDown, aircraftColors } from './planes.js'
import { mainZ, mainRadius, axleDrop, spring, gliderDepth, tailDrop, tailRadius } from './glider.js'
import { footprint } from './contactShadows.js'
import { floatGear, floatHeight, foldAngle, wheelDepth } from './floats.js'
import { clamp, mix, turn, waterLevel, fields, runwaySize, runwayIndex, runwayApproach } from './world.js'

const extend = 2.6,
  retract = 2.2
const ease = (t, start, end) => {
  const u = clamp((t - start) / (end - start))
  return u * u * (3 - 2 * u)
}

// Flight paths use a common reference height of 20.6 m on the runway.
// Blend the actual gear height back into the flight path by retraction.
export function runwayOffset(s, altitude = s.y) {
  const { modelScale, glider } = fleet[s.plane]
  if ((!glider && modelScale === 1) || altitude >= 31) return 0
  const depth = glider ? gliderDepth(0, 0) : modelScale * 1.92
  // Start lifting the long tail clear as soon as the monowheel unloads.
  const airborne = glider ? ease(altitude, 20.7, 23.6) : ease(altitude, 21, 31)
  const lift = (depth - 1.92) * (1 - airborne)
  if (s.parked || s.takeoff) return lift
  // A low pass across the threshold should also enter the offset smoothly.
  for (const field of fields) {
    const edge = Math.max(Math.abs(s.x - field.x) - runwaySize.width / 2, Math.abs(s.z - field.z) - runwaySize.length / 2)
    if (edge < 45) return lift * (1 - ease(edge, 0, 45))
  }
  return 0
}

// Track actuator travel on flight time so a pause, a second render, or a
// reload cannot advance the mechanism. Reversals start at the current stroke.
export function playerGear(s) {
  const spec = fleet[s.plane]
  if (spec.frame === 6) {
    const g = floatGear(s)
    groundPose(s, g, spec)
    // The bottoms of the floats must clear the pavement even at full load.
    if (!s.afloat && g.travel && (s.parked || s.takeoff || runwayIndex(s) >= 0))
      g.altitude += (wheelDepth - 1.92) * g.travel * (1 - ease(g.altitude - 20.6, 0, 3))
    return g
  }
  const time = s.time + (s.parkedTime || 0)
  if (!s.gear || s.gear.plane !== s.plane) {
    const down = !!(s.parked || s.takeoff || runwayApproach(s, false))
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
    else if (s.pitch < -0.045 || !runwayApproach(s, true)) g.departing = false
    if (g.departing) g.down = !!s.takeoff && s.y < 31
    else g.down = runwayApproach(s, g.down)
    // A steep late approach has less time before the landing assist takes over.
    const sink = Math.max(0, -Math.sin(s.pitch) * s.speed)
    const seconds = sink > 0 ? Math.max(0.1, (s.y - 31) / sink) : Infinity
    const rate = Math.max(1 / extend, (1 - g.travel) / seconds)
    g.travel = clamp(g.travel + dt * (g.down ? rate : -1 / retract))
  }
  groundPose(s, g, spec)
  g.altitude += runwayOffset(s, g.altitude)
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
  const { frame, glider } = spec
  const fixed = fixedGear(spec)
  const water = s.afloat
  g.altitude = s.y
  g.pitch = s.pitch
  g.bank = s.bank + s.roll
  g.course = s.heading
  g.heading = g.course + (s.crab || 0)
  if (!s.parked && !s.takeoff) {
    if (!s.boost && !s.spin && s.pitch <= 0) {
      if (g.down && Math.abs(Math.sin(s.heading)) < 0.38) {
        if (!s.manual) g.pitch = finalPitch(s.pitch, s.y, false)
      } else if (frame === 6 && s.speed <= 44) {
        const level = waterLevel(s.x, s.z)
        if (level !== undefined) g.pitch = finalPitch(s.pitch, s.y - level, true)
      }
    }
    return
  }

  // Unload the struts first, then lift off. On a taildragger the tail
  // rises during the run, while the mains stay on the pavement.
  const speed = s.speed
  const rotate = ease(speed, 18, 36)
  const climb = water ? ease(speed, 26, 42) : ease(speed, 32, 50)
  const stroke = glider ? spring : fixed ? 0 : 0.13 * spec.modelScale
  if (glider) {
    // Level the wings, then balance on the main wheel. Keep enough
    // clearance under the tail as the tow lifts the nose.
    g.pitch = mix(glider.pitch, 0.03, ease(speed, 10, 23))
    if (s.takeoff) {
      const airborne = ease(s.y, 20.6, 21.2)
      g.pitch = mix(g.pitch + (s.manual ? 0 : 0.06 * rotate), s.pitch, airborne)
      g.altitude += stroke * rotate * (1 - airborne)
    }
  } else if (water) {
    const onStep = ease(speed, 4, 23)
    g.pitch = 0.087 * onStep * (1 - climb) + s.pitch
    g.altitude += 0.11 * onStep * (1 - climb)
  } else if (s.takeoff) {
    const tail = fixed ? tailDown * (1 - ease(speed, 5, 22)) : 0
    g.pitch = tail + (s.manual ? 0 : 0.14 * rotate * (1 - climb)) + s.pitch
    if (!s.manual) g.altitude += stroke * rotate * (1 - climb)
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
    // Let the chase camera follow the course through the flare while
    // the nose straightens and slips independently in front of it.
    g.course += turn(l.heading - s.heading) * align
    g.heading = g.course + mix(s.crab || 0, l.crab || 0, align)
    if (l.skid && t > 0) {
      const slip = weight * l.skid * Math.exp(-4.2 * t)
      g.bank += 0.12 * slip * Math.sin(16 * t)
      g.heading += 0.09 * slip * Math.sin(11 * t)
    }
    const entry = finalPitch(l.pitch, (water ? floatHeight : 20.6) + l.drop, water)
    const nose = mix(entry, water ? 0.091 : glider ? 0.086 : 0.11, ease(age, 0, 0.65 * l.duration))
    g.pitch = mix(g.pitch, nose, weight * (1 - ease(t, 0.1, water ? 0.62 : 1.02)))
    if (t < 0) {
      // Match the incoming sink rate and arrive with just enough vertical
      // speed to compress the gear. Limit tangents for very shallow passes.
      const contact = water ? 0.11 : stroke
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
        : stroke * Math.exp(-7 * t) * (Math.cos(13 * t) - 0.25 * Math.sin(13 * t))
      if (water) g.altitude += compression * weight
      else g.altitude = mix(g.altitude, s.y + compression, weight)
    }
  }
  // Keep a rigid axle on the ground during the roll and taper the
  // offset away once clear, so handing control back cannot move the plane.
  const grounded = 1 - ease(g.altitude - 20.6, 0, 3)
  if (fixed) g.altitude += (axleHeight(g.pitch) - 1.92) * grounded
  if (glider) {
    g.bank += glider.bank * (1 - ease(speed, 0, 10)) * grounded
    g.altitude += (gliderDepth(g.pitch, g.bank) - gliderDepth(0, 0)) * (1 - ease(g.altitude, 20.7, 21.2))
  }
}

// A scheduled flight has known touchdown and liftoff times. Evaluate the
// stroke directly so coming into view halfway through a cycle is seamless.
export function trafficGear(trip, time) {
  // On short final the wheels can already be down. Retract from their
  // current travel, even if the climb continues past scheduled touchdown.
  const missed = trip.missedAt ?? trip.overflyAt
  if (missed != null && time < missed + retract) {
    const touchdown = trip.missedAt != null ? trip.end : trip.start
    return clamp(clamp((missed - touchdown + 15) / extend) - (time - missed) / retract)
  }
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

function spinWheel(leg, dt, speed, scale, contact) {
  if (dt < 0 || dt > 0.5) leg.omega = 0
  if (contact) leg.omega = -speed / (leg.r * scale)
  else leg.omega *= Math.exp(-Math.max(0, dt) * 2.4)
  if (dt > 0 && dt <= 0.5) leg.spin = (leg.spin + dt * leg.omega) % (2 * Math.PI)
  leg.wheel.rotation.x = leg.spin
}

// The mains fold forward into the stepped hulls. A trailing caster on each bow
// swings aft into the float and swivels with the taxi turn when loaded.
const floatMain = hardware(0.31), caster = hardware(0.205)
function floatLeg(kit) {
  const { r } = kit
  return mergeGeometries([
    axle(0.055, r * 1.3, alloy),
    ...[-1, 1].map((side) =>
      part(new T.BoxGeometry(0.048, r + 0.08, 0.083).translate(side * r * 0.51, r / 2, 0), steel)),
    part(new T.BoxGeometry(r * 1.18, 0.068, 0.086).translate(0, r + 0.045, 0), alloy),
    rod(0.047, 0.42, r + 0.25, chrome),
    rod(0.068, 0.19, r + 0.36, steel),
  ])
}
const mainFork = floatLeg(floatMain), casterFork = floatLeg(caster)

function pontoonGear(plane, group) {
  const legs = [false, true].flatMap((front) => [-1, 1].map((side) => {
    const { r, wheel: tire } = front ? caster : floatMain
    const fork = new T.Mesh(front ? casterFork : mainFork, material)
    const wheel = new T.Mesh(tire, material)
    wheel.name = 'tire'
    wheel.userData.radius = r
    fork.name = front ? 'caster' : 'strut'
    fork.position.x = side * 1.28
    fork.add(wheel)
    group.add(fork)
    return { front, fork, wheel, r, spin: 0, omega: 0 }
  }))
  let last, yaw
  return (travel, time, speed, runway = true) => {
    const dt = last === undefined ? 0 : time - last
    const rate = dt > 0 && dt < 0.5 ? turn(plane.rotation.y - yaw) / dt : 0
    last = time
    yaw = plane.rotation.y
    group.visible = travel > 0
    const depth = runway ? (plane.position.y - 18.68) / plane.scale.x : Infinity
    const pitch = plane.rotation.x
    const angle = foldAngle(travel)
    for (const leg of legs) {
      const { front, fork, r } = leg
      const z = front ? -3.75 : 0.32
      const reach = (depth - r - Math.sin(pitch) * z) / Math.cos(pitch)
      const full = wheelDepth - r + (front ? 0.025 : 0.14)
      const contact = travel === 1 && reach <= full
      const fold = front ? -angle : angle
      const arm = clamp(reach, full - 0.25, full) - 1.6
      fork.position.z = z - arm * Math.sin(fold)
      fork.position.y = -1.6 - arm * Math.cos(fold)
      const swivel = front && contact ? clamp(Math.atan2(-z * rate, Math.max(speed, 2)), -0.55, 0.55) : 0
      fork.rotation.set(fold, swivel, 0, 'YXZ')
      spinWheel(leg, dt, speed, plane.scale.x, contact)
    }
  }
}

// Rounded shoulders, two narrow tread grooves and a recessed, bolted hub.
const tread = [
  [0.47, 0.34], [0.61, 0.38], [0.8, 0.37], [0.93, 0.3], [0.985, 0.21],
  [1, 0.135], [0.975, 0.125], [0.975, 0.09], [1, 0.08],
]
const monoTire = mergeGeometries([
  part(new T.LatheGeometry([...tread.map(([r, x]) => [r, -x]), ...tread.slice().reverse()]
    .map(([r, x]) => new T.Vector2(r * mainRadius, x * mainRadius)), 36).rotateZ(Math.PI / 2), rubber),
  axle(0.13, 0.193, alloy),
  axle(0.103, 0.195, steel),
  ...Array.from({ length: 6 }, (_, i) =>
    axle(0.011, 0.2, chrome).translate(0, 0.081 * Math.cos(i * Math.PI / 3), 0.081 * Math.sin(i * Math.PI / 3))),
])
// The short trailing fork swings aft into the belly. Keep the hub and
// both cheeks on the same pivot through retraction and spring travel.
const arm = 0.32, hingeDrop = 0.29, rise = axleDrop - hingeDrop
const monoFork = mergeGeometries([
  axle(0.055, 0.285, steel),
  axle(0.034, 0.295, chrome),
  axle(0.019, 0.3, 0xe69731),
  ...[-1, 1].map((s) =>
    part(new T.BoxGeometry(0.026, Math.hypot(arm, rise), 0.074)
      .rotateX(-Math.atan2(arm, rise)).translate(0.123 * s, rise / 2, -arm / 2), alloy)),
])
const well = part(new T.SphereGeometry(1, 24, 12).scale(0.18, 0.062, 0.49), rubber)
const covers = new Map()
function monowheel(plane, group, spec) {
  const pivot = new T.Group()
  pivot.position.set(0, -hingeDrop, mainZ - arm)
  const fork = new T.Mesh(monoFork, material)
  fork.position.set(0, -rise, arm)
  const wheel = new T.Mesh(monoTire, material)
  wheel.name = 'tire'
  wheel.userData.radius = mainRadius
  fork.add(wheel)
  pivot.add(fork)
  const bay = new T.Mesh(well, material)
  bay.position.set(0, -0.471, mainZ + 0.05)
  group.add(pivot, bay)
  const shadow = (point, width, length) => {
    const patch = new T.Object3D()
    patch.position.fromArray(point)
    footprint(patch, width, length, { pavement: 18.68 })
    group.add(patch)
  }
  shadow([0, -axleDrop - mainRadius, mainZ], 0.65, 0.98)
  shadow([0, -tailDrop - tailRadius, spec.glider.tailZ], 0.33, 0.52)
  shadow(spec.glider.skid, 0.37, 0.66)
  const { paint } = aircraftColors(spec.id, plane.userData.livery)
  if (!covers.has(paint)) {
    // Split a curved belly panel along the keel, with shorter inner edges.
    const section = new T.Shape()
    section.absarc(-0.169, 0.449, 0.48, -Math.PI / 2, -Math.PI / 2 + 0.36)
    section.absarc(-0.169, 0.449, 0.468, -Math.PI / 2 + 0.36, -Math.PI / 2, true)
    section.closePath()
    const panel = new T.ExtrudeGeometry(section, { depth: 0.79, bevelEnabled: false, curveSegments: 5 })
    const pos = panel.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const across = -pos.getX(i) / 0.169
      pos.setZ(i, (pos.getZ(i) - 0.395) * (1 - 0.39 * across ** 3))
    }
    panel.computeVertexNormals()
    covers.set(paint, part(panel, paint))
  }
  const panels = [-1, 1].map((side) => {
    const door = new T.Mesh(covers.get(paint), material)
    door.name = 'door'
    door.position.set(side * 0.169, -0.5, mainZ + 0.05)
    door.scale.x = side
    group.add(door)
    return door
  })
  const leg = { wheel, r: mainRadius, spin: 0, omega: 0 }
  let last
  return (travel, time, speed, runway = true) => {
    const dt = last === undefined ? 0 : time - last
    last = time
    group.visible = travel > 0
    const depth = runway ? (plane.position.y - 18.68) / plane.scale.x : Infinity
    const load = depth - gliderDepth(plane.rotation.x, plane.rotation.z)
    const swing = clamp(load, -0.03, spring) / arm
    pivot.rotation.x = mix(-1.28, swing, ease(travel, 0.25, 0.96))
    for (const door of panels) door.rotation.z = door.scale.x * 2.54 * ease(travel, 0, 0.28)
    spinWheel(leg, dt, speed, plane.scale.x, travel === 1 && load <= spring)
  }
}

export function attachGear(plane, spec) {
  if (fixedGear(spec)) return null
  const group = new T.Group()
  group.name = 'landing gear'
  plane.add(group)
  if (spec.glider) return monowheel(plane, group, spec)
  if (spec.frame === 6) return pontoonGear(plane, group)
  const mount = new T.Mesh(saddle, material)
  // Bridge the gear pivots to the local wing height on gull wings, and keep
  // both inside the wing where it dips below them.
  const top = plane.userData.gearY, hinge = Math.min(-0.095, top - 0.03)
  mount.scale.y = (top - hinge + 0.135) / 0.23
  mount.position.y = top
  group.add(mount)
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
    wheel.userData.radius = kit.r
    fork.add(wheel)
    pivot.add(fork)
    const door = new T.Mesh(doors.get(spec.paint), material)
    door.name = 'door'
    if (front) {
      door.position.set(0.22, spec.frame === 7 ? -0.84 : -0.61, z + 0.55)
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
      const { side, pivot, door, fork, r } = leg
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
      spinWheel(leg, dt, speed, plane.scale.x, contact)
    }
  }
}
