import { clamp, mix, turn, TAU, flightSurface } from './world.js'
import { fleet } from './planes.js'
import { windExposure, verticalWind, noise } from './weather.js'
import { cloudAir } from './cloudBanks.js'

const gravity = 9.81

// A sailplane polar. Sink is least a little above the stall and grows
// with the square of the extra speed, so slowing down in rising air and
// running fast between climbs both matter.
export const minSink = 0.9
export const glideSink = (speed, bank = 0) =>
  minSink / verticalLift(bank) ** 1.5 + 0.002 * (speed - 32) ** 2

// Sample terrain along the actual wind vector. The lee has a descending
// mean flow and alternating eddies. High above a ridge both fade away.
export function airMotion(s, sky, clearance) {
  const wind = sky?.speed || 0
  const exposure = windExposure(s, clearance)
  const clouds = sky && !s.run && exposure ? cloudAir(s, sky) : null
  // Two scales of turbulent flow frozen into the moving air mass. Tilt
  // the sampling planes so climbing through a layer changes the gust too.
  const x = s.x - (sky?.driftX ?? 0), z = s.z - (sky?.driftZ ?? 0)
  const strength = (sky?.turbulence ?? 0) * (1 + (clouds?.turbulence ?? 0))
  const eddy = wind ? noise((x + 0.5 * s.y) / 38, z / 38) : 0
  const pulse = strength ? noise(x / 95, (z - s.y) / 95) : 0
  const gust = (sky?.gust ?? 0) + 0.55 * strength * pulse
  // Narrow cores of descending rain below the heaviest cloud banks.
  const cell = clouds?.cell ?? 0
  const plunge = 7 * cell ** 6
  const down = 6 * cell ** 2 + plunge
  const draft = (sky?.draft ?? 0) + 0.42 * strength * eddy - down
  let rise = 0,
    rough = 0
  if (exposure && wind && clearance < 430) {
    const dx = (90 * sky.windX) / wind,
      dz = (90 * sky.windZ) / wind
    const slope = (flightSurface(s.x + dx, s.z + dz) - flightSurface(s.x - dx, s.z - dz)) / 180
    const flow = wind * clamp(slope, -1, 1) * clamp((430 - clearance) / 300)
    rough = Math.max(0, -flow)
    rise = flow > 0 ? flow : flow * 0.4 + rough * 0.65 * eddy
  }
  // Preserve the existing low-altitude thermal fade, including in Clear.
  const convection = (clouds?.lift ?? 0) * (clamp((clearance - 12) / 85) * clamp(1 - s.shield / 3))
  return {
    gust,
    draft,
    cell,
    // The narrow pulse translates the whole wing. Keep the original
    // Manual pitch kick and absorb most of it in Assisted.
    pitchDraft: draft + plunge + (s.manual ? 0 : 5 * cell ** 2),
    eddy: strength * eddy,
    exposure: wind ? exposure : 0,
    x: wind ? sky.windX * exposure : 0,
    z: wind ? sky.windZ * exposure : 0,
    y: convection + exposure * (wind ? verticalWind(rise + draft, clearance) : 0),
    rough: exposure * rough,
  }
}

// A narrow wake behind the Pursuit leader. Crossing its track or flying
// alongside it gives no benefit.
export function slipstream(s, lead) {
  if (!lead) return 0
  const dx = lead.x - s.x,
    dz = lead.z - s.z
  const sin = Math.sin(lead.heading),
    cos = Math.cos(lead.heading)
  const behind = dx * sin - dz * cos
  if (behind < 12 || behind > 165) return 0
  const offset = Math.hypot(dx * cos + dz * sin, lead.y - s.y - behind * Math.tan(lead.pitch))
  return (
    clamp((165 - behind) / 80) * clamp(1 - offset / 24) * clamp(2 * Math.cos(s.heading - lead.heading) - 1)
  )
}

// Integrate constant angular speed with short ramps at both ends.
function rollAngle(t) {
  const ramp = 0.13
  const edge = Math.min(t, 1 - t)
  const distance = edge < ramp ? (edge * edge) / (2 * ramp) : edge - ramp / 2
  const angle = (TAU * distance) / (1 - ramp)
  return t < 0.5 ? angle : TAU - angle
}

function aerobatics(s, p, input, dt) {
  const { roll, loop, immelmann } = input
  if (!s.spin && !s.arc && !s.stalled && !s.unload) {
    if ((loop || immelmann) && s.speed >= Math.max(43, p.stall + 12) && s.y < 2280) {
      // Parameterize the arc by distance, so losing airspeed at the top
      // slows the rotation too. Reserve kinetic energy to clear the crest.
      const radius = Math.min(75, (s.speed ** 2 - (p.stall + 3) ** 2) / (5 * gravity))
      s.arc = { radius, angle: 0, half: !!immelmann, pitch: s.pitch }
    } else if (roll) {
      s.spin = roll
      s.rollStart = s.time - dt
    }
  }
  s.rollReady = Math.max(0, s.rollReady - dt)
  if (s.spin) {
    if (s.rollStart == null) s.roll += (dt * TAU * s.spin) / p.rollTime
    else s.roll = rollAngle(clamp((s.time - s.rollStart) / p.rollTime)) * s.spin
    s.rollReady = 1.15
    if (Math.abs(s.roll) >= TAU) s.roll = s.spin = 0
  }
  const arc = s.arc
  if (!arc) return false
  s.bank *= Math.exp(-6 * dt)
  if (s.gustPitch) s.gustPitch *= Math.exp(-5 * dt)
  s.rollReady = 1.15
  const end = arc.half ? Math.PI : TAU
  arc.angle = Math.min(end, arc.angle + (s.speed * dt) / arc.radius)
  s.pitch = arc.angle + arc.pitch * clamp(1 - arc.angle)
  if (arc.angle === end) {
    if (arc.half) {
      arc.twist = clamp((arc.twist || 0) + (dt * 2) / p.rollTime)
      s.roll = rollAngle(arc.twist) / 2
      if (arc.twist < 1) return true
      s.heading = turn(s.heading + Math.PI)
    }
    s.roll = s.pitch = 0
    delete s.arc
  }
  return true
}

// Compress coordinated turn radii for the island scale. No instantaneous
// steering term in Manual: the roll response determines turn entry.
const turnScale = 1.8
export function turnRate(p, speed, bank, steer, manual = false) {
  if (manual) return turnScale * gravity * Math.tan(bank) / Math.max(speed, 1)
  // Arcade lift scale, with a finite rate as control authority fades near stall.
  const authority = clamp((speed - p.stall * 0.65) / (p.stall * 0.45))
  return (0.7 * bank + 0.26 * steer) * p.handling * clamp(62 / speed, 0.5, 1.48) * authority
}

export function resetStall(s) {
  s.stalled = s.unload = false
  s.liftRatio = s.buffet = s.separation = 0
}

const verticalLift = (bank) => Math.max(0.45, Math.cos(bank))

// Fraction of maximum lift coefficient required to follow the controls.
// The hangar speed is for one g. Banking tilts lift away from vertical,
// and pulling the nose above the current path asks for extra normal
// acceleration. Scale the latter to the game's fast pitch response.
function updateStall(s, p, pitch, lift, dt, headGust) {
  const weight = s.delivery?.cargo === 'Heavy' ? 1.2 : 1
  const pull = clamp(1.6 * (pitch - s.pitch), -0.8, 1.2)
  // The manual polar uses a 1 g reference for steady flight. A pull
  // increases both the requested lift coefficient and induced drag.
  const up = verticalLift(s.bank)
  const load = s.manual
    ? 1 + pull + (1 / up - 1) * clamp(lift / 0.18)
    : (Math.cos(s.pitch) + pull) / up
  // The wing sees a change in dynamic pressure before the aircraft
  // accelerates with the air mass. Never add the prevailing headwind.
  const flow = Math.max(s.speed + headGust, 1)
  const demand = weight * Math.max(0, load) * (p.stall / flow) ** 2
  // The wing takes time to load up, separate and reattach. A quick tap
  // near the limit should feel different from a sustained pull.
  s.liftRatio = mix(s.liftRatio ?? 0, demand, 1 - Math.exp(-9 * dt))
  if (s.liftRatio > 1) s.stalled = true
  if (s.liftRatio < 0.84 && s.pitch <= 0) s.stalled = false
  s.buffet = clamp((s.liftRatio - 0.78) / 0.22)
  s.separation = mix(s.separation ?? 0, s.stalled ? 1 : 0, 1 - Math.exp(-4 * dt))
  return weight * load
}

function attitude(s, p, steer, lift, dt, sky, air, clearance) {
  let bank = steer * 1.02
  let pitch = lift * (lift > 0 && s.delivery?.cargo === 'Heavy' ? 0.45 : 0.68)
  // Reserve the end of the stick for zoom climbs. The faster types
  // need more than 45 degrees nose-up to reach their best climb.
  if (s.manual && lift > 0 && s.delivery?.cargo !== 'Heavy') pitch += 0.38 * lift ** 3
  // With the lift vector tilted, the nose falls unless the pilot
  // supplies back-pressure. The extra load also feeds the drag polar.
  if (s.manual) pitch -= 0.16 * (1 - verticalLift(s.bank))
  let headGust = 0, gustPitch = 0
  if (air.exposure) {
    const sin = Math.sin(s.heading),
      cos = Math.cos(s.heading)
    const cross = sky.windX * cos + sky.windZ * sin
    const head = sky.windZ * cos - sky.windX * sin
    const t = s.time - dt
    const gust = air.gust / sky.speed
    headGust = head * gust * air.exposure
    const response =
      air.exposure *
      mix(s.manual ? 0.55 : 0.38, 1, clamp(clearance / 90)) *
      clamp(t) *
      clamp(62 / s.speed, 0.6, 1.2) *
      (p.propulsion === 'glider' ? 1.25 : p.propulsion === 'jet' ? 0.8 : 1)
    bank += response * (cross * gust * 0.021 + air.eddy * 0.016) + air.rough * air.eddy * 0.005
    gustPitch = response * (head * gust * 0.014 + air.pitchDraft * 0.028)
    pitch += gustPitch
  }
  // Back pressure keeps the wing loaded through the break, but the
  // elevator can no longer command a full pull. Once flying again,
  // hold level until the pilot eases off to prevent repeated zoom climbs.
  if (lift < 0.45) s.unload = false
  const limit = s.stalled ? 0.18 : s.unload ? 0 : Infinity
  const load = updateStall(s, p, Math.min(pitch, limit), lift, dt, headGust)
  if (s.stalled) {
    s.unload = lift >= 0.45
    pitch = Math.min(pitch, -0.12 - 0.16 * s.separation)
  } else if (s.unload) pitch = Math.min(pitch, 0)
  const authority = 1 - 0.75 * s.separation
  bank *= 1 - 0.09 * s.buffet
  bank += s.buffet * (0.052 * Math.sin(32 * s.time) + 0.035 * Math.sin(49 * s.time))
  s.bank = mix(s.bank, bank * authority, 1 - Math.exp((-5.58 * authority * dt) / p.rollTime))
  const pitchResponse = 1 - Math.exp(-(s.stalled ? 2.8 : 5) * dt)
  s.pitch = mix(s.pitch, pitch, pitchResponse)
  // Track the wind's share separately for the outside cameras. Keep the
  // full stall break and recovery visible when they override the elevator.
  s.gustPitch = mix(s.gustPitch ?? 0, s.stalled || s.unload ? 0 : gustPitch, pitchResponse)
  s.heading = turn(s.heading + dt * authority * turnRate(p, s.speed, s.bank, steer, s.manual))
  return load
}

export function canTow(s) {
  return s.id >= 0 || !!s.delivery || !!s.run
}

// Manual drag per unit mass is k(q + b n²/q), with q = (V/Vcruise)².
// Set normal thrust to clean 1 g drag at cruise. Peak excess power
// occurs at 3q² - (1+b)q - b = 0. Scale that peak to the Hangar climb.
const induced = 0.06
const polar = (q, load = 1) => q + induced * load ** 2 / q
const bestQ = (1 + induced + Math.sqrt((1 + induced) ** 2 + 12 * induced)) / 6
const peak = Math.sqrt(bestQ) * (polar(1) - polar(bestQ))

function manualAcceleration(s, p, boost, brake, load, draft) {
  const q = (s.speed / p.speed) ** 2
  // Limit induced drag when the wing runs out of lift. A separated
  // wing cannot keep pulling g, even with the stick held fully back.
  const n = Math.min(load, (s.speed / p.stall) ** 2)
  const wake = 1 - 0.6 * draft
  // Preserve formation matching only alongside the leader. A glider
  // can shed excess speed, but still needs a tow to catch up.
  const matching = s.near && !s.stalled && !s.boost && !brake
  const match = Math.max(51, 1.15 * p.stall / Math.sqrt(verticalLift(s.bank)))
  const correction = 0.65 * (match - s.speed)
  if (!p.climb) {
    // Steady gliding drag is already paid for by the sink polar.
    const tow = s.boost ? boost * p.acceleration : 0
    const braking = brake * clamp(1.8 * (p.stall + 7 - s.speed), -32, 0)
    const pullDrag = 0.18 * Math.max(0, n ** 2 - 1 / verticalLift(s.bank) ** 2) / q
    const trim = matching ? Math.min(0, correction) : 0
    return tow + braking + trim - wake * pullDrag - 1.6 * s.separation
  }
  const k = gravity * p.climb / (p.speed * peak)
  const normal = k * polar(1)
  const drag = k * mix(polar(q), polar(q, n), wake) + 1.6 * s.separation
  // Brake selects approach power. The two analogue triggers interpolate
  // either side of normal power, with full boost limited by engine rating.
  const boosted = s.boost ? +boost : 0
  // Size boost to overcome top-speed drag with a small reserve for
  // reaching the limiter before the shortest charge runs out.
  const maximum = Math.min(normal + p.acceleration, k * (polar((p.topSpeed / p.speed) ** 2) + 0.3))
  s.throttle = 1 - 0.57 * brake + boosted * (maximum / normal - 1)
  let thrust = normal * s.throttle
  if (matching) {
    thrust = clamp(drag + correction, 0, normal)
    s.throttle = thrust / normal
  }
  return thrust - drag + draft * 2.2
}

export function assistedTrim(s, p) {
  // Formation throttle can match the leader on the straight, but must
  // leave enough speed to turn and recover in high wing-loading jets.
  const cruise =
    s.near && !s.stalled ? Math.max(51, (1.15 * p.stall) / Math.sqrt(verticalLift(s.bank))) : p.speed
  // Limit excess thrust by sustained climb performance. Steep climbs
  // spend momentum even when the speed governor calls for more power.
  return Math.min(0.65 * (cruise - s.speed), (gravity * p.climb) / p.speed)
}

function power(s, p, boost, brake, dt) {
  s.boost = !!boost && !brake && s.charge > 0.002 && !s.failed && (p.climb > 0 || canTow(s))
  if (!boost) s.failed = false
  s.charge = clamp(s.charge + dt * (s.boost ? -boost / p.boost : 0.102))
  if (s.charge < 0.003) s.failed = true
  if (s.manual) return
  const trim = assistedTrim(s, p)
  const thrust = p.climb ? trim : s.near ? Math.min(0, trim) : 0
  const boostForce = (p.acceleration * (p.topSpeed - s.speed)) / (p.topSpeed - p.speed)
  const braking = clamp(1.8 * (p.stall + 7 - s.speed), -32, 0)
  if (s.boost) return mix(thrust, Math.max(thrust, Math.min(p.acceleration, boostForce)), +boost)
  if (brake && !s.stalled && !s.arc) return mix(thrust, Math.min(thrust, braking), +brake)
  return thrust
}

// Shared by live physics and sight prediction. Time has already advanced.
// Only air-relative vertical travel spends energy. Moving air carries the
// whole aircraft, so a thermal can lift a glider without slowing it down.
export function flyStep(s, input, dt, sky, lead, alighting = false) {
  const p = fleet[s.plane]
  const { steer = 0, lift = 0, boost = 0, brake = 0 } = input
  const clearance = s.y - flightSurface(s.x, s.z)
  const air = airMotion(s, sky, clearance)
  const thrust = power(s, p, boost, brake, dt)
  const arc = aerobatics(s, p, input, dt)
  let load = 1
  if (arc) resetStall(s)
  else load = attitude(s, p, steer, lift, dt, sky, air, clearance)
  if (alighting && !arc) s.pitch = Math.max(s.pitch, -0.12 - 0.046 * Math.max(0, clearance - 2))
  const cushion = clamp((16 - clearance) / 14)
  const gliding = !p.climb && !s.boost
  const sink = gliding ? glideSink(s.speed, s.manual ? s.bank : 0) * (1 - 0.45 * cushion) : 0
  const draft = slipstream(s, lead)
  s.drafting = draft > 0.15
  const turnDrag = s.bank ** 2 * (gliding ? 1.3 : 7) * (1 - 0.6 * draft)
  const drag = mix(turnDrag, 1.6, s.separation)
  const acceleration = s.manual
    ? manualAcceleration(s, p, boost, brake, load, draft)
    : thrust - drag + (p.climb ? draft * 2.2 : 0)
  s.speed = clamp(s.speed + acceleration * dt, p.stall * 0.5, p.topSpeed)
  // With flow separated the aircraft falls away below the nose. Use
  // that path for the energy exchange as well as position.
  // Measure incidence relative to the trimmed cruise attitude. The
  // filtered lift demand reaches the break at about 12 degrees above
  // trim. Scripted arcs already specify their tangent and reset stall.
  const trim = (p.stall / p.speed) ** 2
  const alpha = s.manual ? 0.21 * clamp((s.liftRatio - trim) / (1 - trim)) : 0
  const path = s.pitch - alpha - 0.26 * s.separation
  const horizontal = s.speed * Math.cos(path)
  const vertical = s.speed * Math.sin(path)
  let rise = Math.min(2450 - s.y, (vertical < 0 ? vertical * (1 - 0.38 * cushion) : vertical) * dt)
  s.x += (horizontal * Math.sin(s.heading) + air.x) * dt
  s.z += (air.z - horizontal * Math.cos(s.heading)) * dt
  const y = s.y
  s.y = Math.min(2450, y + rise + (air.y - sink) * dt)
  // Budget the whole crossing, including gust-induced pitch. Ease the
  // descent out over the final six metres. A commanded dive, aerobatics
  // or a stall can still spend height. Never cash the assist in for speed.
  if (air.cell && !s.manual) {
    s.cellFloor ??= y - Math.min(32, Math.max(0, clearance - 40) * 0.4)
    if (lift < 0 || arc || s.stalled) s.cellFloor = Math.min(s.cellFloor, s.y)
    else if (s.y < y) {
      const remaining = Math.max(0, y - s.cellFloor)
      s.y = y - Math.min(remaining, (y - s.y) * clamp(remaining / 6))
      if (air.y <= sink) rise = Math.max(rise, s.y - y)
    }
  } else if (s.cellFloor != null) delete s.cellFloor
  if (dt > 1e-8) s.verticalSpeed = (s.y - y) / dt
  s.speed = Math.sqrt(clamp(s.speed ** 2 - 2 * gravity * rise, (p.stall * 0.5) ** 2, p.topSpeed ** 2))
  return air
}
