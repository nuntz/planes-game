import { displayPose, joinPose } from './display.js'
import { guidePose } from './objectives.js'
import { windProfile } from './weather.js'
import * as T from 'three'
import { airplane, fleet, fixedGear, axleHeight, tailDown } from './planes.js'
import { clamp, courseFor, missions, fields, dist } from './world.js'
import { advanceSchedule, flightPose, timetable, yieldToPilot } from './itinerary.js'
import { escortPath, flybyApproach } from './trajectory.js'
import { target, racePose } from './flight.js'
import { inboundSpeed, lanes, resolveFlyby } from './flyby.js'
import { fieldClock, predictFlight } from './racing.js'
import { runwayOffset } from './gear.js'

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
  radiusAt(i) {
    return this.hull[i][3] * this.scale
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
      best = Math.min(best, d - a.radiusAt(i) - b.radiusAt(j))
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
  check(player, traffic, protectedFlight = false, boost = false) {
    this.pass = undefined
    if (protectedFlight) {
      this.reset()
      return
    }
    if (!this.player || this.player.hull !== player.userData.hull) {
      this.reset()
      this.player = new Trace(player)
    }
    let sampled = false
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
      if (gap < closePass && (!track.close || gap < track.close.gap))
        track.close = { plane, gap, boost }
      if (track.close && !track.scored && gap > closePass + 2) {
        track.scored = true
        this.pass = track.close
      }
    }
    if (!sampled) this.player.valid = false
    if (this.pass) return 'nearMiss'
  }
}

// Two scheduled land aircraft and one floatplane per island. The aircraft
// keep their identity and size for every leg, including while out of sight.
export const services = [
  0, 7, 2, 3, 9, 11, 12, 5, 8, 14, 15, 20, 21, 23, 26, 31, 35, 41, 6, 19, 32, 45, 58, 6, 19, 32, 45,
].map((id) => ({
  id,
  water: fleet[id].frame === 6,
  speed: fleet[id].speed,
}))

// The champion, four jungle pilots and the scout retain their colours
// when they return to race and when the team moves over to make room.
const team = ['crown', 'lagoon', 'factory', 'midnight', 'aurora', 'copper', 'mango']
export function createTraffic(seed) {
  const planes = services.map(({ id, water }) => {
    const p = airplane(id, true)
    p.userData.water = water
    return p
  })
  const roundup = Array.from({ length: Math.max(...missions.filter(m => m.kind === 1).map(m => m.route.length)) }, (_, i) =>
    airplane([3, 8, 9][i % 3], true),
  )
  const leader = airplane(3, true)
  const finishes = { factory: leader.children[0].geometry, silver: airplane(3, true, 'silver').children[0].geometry }
  // A solo close-up borrows its team colours again after every traffic
  // update. Keep the geometry so we only build each finish once.
  const paints = roundup.map(p => ({ factory: p.children[0].geometry }))
  const course = lanes.map((_, i) => airplane([0, 2, 3, 7, 1, 5, 8, 9, 11][i], true))
  const all = [...planes, ...roundup, leader, ...course]
  const encounters = new Encounters()
  const escorts = []
  let player, current, initialProgress
  function reset(s) {
    escorts.length = 0
    current = s
    initialProgress = s.progress
    encounters.reset()
    player = airplane(s.plane, true)
    player.userData.id = s.plane
  }

  const schedule = () => timetable(services, seed ?? Math.floor(Math.random() * 4294967296))

  function paintPilot(i, paint) {
    const p = roundup[i]
    if (p.userData.livery !== paint) {
      p.userData.livery = paint
      p.children[0].geometry = paints[i][paint] ??= airplane(p.userData.id, true, paint).children[0].geometry
    }
    return p
  }
  const teamPilot = i => paintPilot(i, team[i])

  function place(s, sky) {
    const runwayStart = current !== s && (s.parked || s.takeoff) && !s.landing && !s.afloat
    if (current !== s) reset(s)
    const t = s.time,
      m = courseFor(s)
    const clock = t + (s.parkedTime || 0)
    const slots = (s.itineraries ??= schedule())
    advanceSchedule(services, slots, clock)
    yieldToPilot(s, slots, services, clock, runwayStart)
    planes.forEach((p, i) => {
      const { water } = services[i]
      const f = slots[i]
      const state = flightPose(p.userData, f, water, clock)
      p.position.copy(state)
      p.rotation.set(state.pitch, -state.heading, state.bank, 'YXZ')
      // The timetable tracks a common reference height. Seat the actual
      // undercarriage on its surface without changing the route or timing.
      if (water) {
        const onStep =
          T.MathUtils.smoothstep(state.speed, 10, 30) * (1 - T.MathUtils.smoothstep(state.y, 1.85, 4))
        p.position.y += 0.11 * onStep
        if (onStep > 0) p.rotation.x = Math.max(state.pitch, 0.074 * onStep)
      } else if (fixedGear(fleet[services[i].id])) {
        p.rotation.x += tailDown * (1 - T.MathUtils.smoothstep(state.speed, 10, 25))
        p.position.y += (axleHeight(p.rotation.x) - 1.81) * (1 - T.MathUtils.smoothstep(state.y, 20.5, 23))
      } else if (state.y < 31) {
        const load = T.MathUtils.smoothstep(state.pitch, 0, 0.11)
        const age = clock - f.start
        const compression = state.phase === 'rollout' ? 0.15 * Math.exp(-5 * age) * Math.sin(12 * age) : 0
        p.position.y += 1.81 * (p.scale.x - 1) * (1 - T.MathUtils.smoothstep(state.y, 20.5, 31))
        p.position.y += (0.24 * load - compression) * p.scale.x * (1 - T.MathUtils.smoothstep(state.y, 20.5, 23))
      }
      p.visible = p.position.distanceToSquared(s) < 6300 ** 2
      // Scheduled pilots crab into a crosswind to hold their ground track,
      // straightening out before the wheels or floats make contact.
      if (sky?.speed && p.visible) {
        const height = state.y - (water ? 4 : 23)
        const airborne = clamp(height / 12) * windProfile(height)
        const cross = sky.windX * Math.cos(state.heading) + sky.windZ * Math.sin(state.heading)
        p.rotation.y += airborne * Math.atan2(cross, Math.max(30, state.speed))
        p.rotation.z -= airborne * cross * 0.009 * (sky.surge ?? 0)
        p.rotation.x += airborne * sky.draft * 0.019
      }
    })
    function pose(p, g) {
      p.position.copy(g)
      p.rotation.set(g.pitch, -g.heading, g.bank, 'YXZ')
    }
    // The silver pilot trades the lead for the first wing position.
    const formation = m?.escorts
    let lead
    if (!s.done && (m?.kind === 3 || s.phase === 'chase')) lead = target(s)
    if (s.phase === 'lead') lead = joinPose(s, m)
    if (m?.rescue && !s.done) {
      if (s.formation) lead = joinPose(s, m)
      else if (m.route[s.progress].contact) {
        const pip = target(s)
        if (dist(s, pip) < 360) lead = pip
      }
    }
    if (!s.done && m?.relief && s.swapTime != null && t - s.swapTime < 6) lead = joinPose(s, m, true)
    if (!s.done && m?.rival && !m.team && !s.phase) {
      lead = racePose(m, s.rivalTime || 0)
      if (lead) {
        const offset = m.pacer ? 16 : 32
        lead.x += offset * Math.cos(lead.heading)
        lead.z += offset * Math.sin(lead.heading)
      }
    }
    if (m?.observer) {
      const f = fields[m.region.id], angle = t / 12
      lead = { x: f.x + 710 * Math.cos(angle), y: 610, z: f.z + 710 * Math.sin(angle),
        heading: angle + Math.PI, pitch: 0, bank: -0.48 }
    }
    if (!s.done && m?.peel) {
      const age = s.phase ? s.time - s.phaseStart : 0
      // Bank away first, then climb clear of the approach. Keep the
      // initial turn low enough to see beneath the instruments.
      const side = 17 + 3 * age ** 2, ahead = 19 + age * 9
      const rise = age < 4 ? age ** 2 : 8 * (age - 2)
      if (age < 10) lead = { x: s.x + ahead * Math.sin(s.heading) - side * Math.cos(s.heading),
        z: s.z - ahead * Math.cos(s.heading) - side * Math.sin(s.heading), y: s.y + 4 + rise,
        heading: s.heading - Math.atan(age * .35), bank: s.bank + clamp(age) * .59, pitch: s.pitch + clamp(age / 4) * .13 }
    }
    if (!s.done && s.phase !== 'final' && m?.guide !== 'lights' && (m?.guide || m?.figures && !m.judged)) lead = guidePose(s, m)
    leader.visible = !!lead
    leader.userData.ghost = !!(m?.rescue || m?.exchange || m?.relief || m?.wing || m?.peel || m?.pacer || m?.observer || m?.guide || m?.figures)
    if (leader.visible) {
      leader.userData.livery = m.rescue ? 'mango' : m.relief ? team[0] : m.region.id >= 2 && m.guide !== 'scout' ? 'silver' : 'factory'
      leader.children[0].geometry = finishes[leader.userData.livery] ??= airplane(3, true, leader.userData.livery).children[0].geometry
      pose(leader, lead)
    }
    roundup.forEach((p, i) => {
      p.visible = !s.done && (formation ? i < formation : m?.kind === 1 && i < m.route.length)
      const racing = m?.team && m.rival
      const joining = m?.relief && s.swapTime != null && !i
      const show = m?.style && formation
      if (show && s.phase === 'final') p.visible = !i || p.visible && t - s.phaseStart < 9
      if (racing) p.visible = !s.done && i < missions[43].goal
      const paint = (!i && formation && m.id === 53) || joining ? 'silver'
        : (show || m?.team) && p.visible ? team[i - Number(!!m.finale)] ?? 'factory' : 'factory'
      paintPilot(i, paint)
      // Wingmen in a display mirror the pilot and can neither cause
      // collisions nor supply an endless stream of near misses.
      p.userData.ghost = !!formation || !!racing || m?.event === 'regroup'
      if (!p.visible) return
      if (racing) {
        const rank = i >> 1
        const g = racePose(m, fieldClock(s, i))
        if (!g) return void (p.visible = false)
        const side = (i % 2 ? 1 : -1) * (21 + 18 * rank)
        g.x += side * Math.cos(g.heading)
        g.z += side * Math.sin(g.heading)
        g.y += 5 * rank
        pose(p, g)
      } else if (show) {
        pose(p, joining ? joinPose(s, m) : displayPose(s, m, i))
      } else if (formation || i < s.progress) {
        const follow = (escorts[i] ??= escortPath(p, s, i, !!formation || i < initialProgress, formation))
        follow(s)
      } else {
        const point = target(s, i)
        if (m.radio) p.visible = i === s.progress && dist(point, s) < 225
        pose(p, point)
      }
    })
    placeCourse(s)
  }

  function placeCourse(s) {
    const m = courseFor(s)
    course.forEach((p, i) => {
      p.visible = !!(s.run || m?.flyby)
      if (p.visible) flybyApproach(p, lanes[i], i, s.time, m?.flyby ? m.start : undefined)
    })
  }

  function alignPlayer(s) {
    if (player.userData.id !== s.plane) {
      player = airplane(s.plane, true)
      player.userData.id = s.plane
    }
    player.position.copy(s)
    player.position.y += runwayOffset(s)
    player.rotation.set(s.pitch, -s.heading, -s.bank - s.roll, 'YXZ')
  }

  // Predict the intercept with the same held controls as the ring
  // sight. Sweep the last few metres in the challenger's frame.
  let path, obstacle
  const approach = new T.Object3D()
  function predict(s, sky, plane) {
    if (s.shield || s.parked || s.takeoff) return
    const distance = s.z - plane.position.z
    if (distance < 0 || distance > (inboundSpeed + fleet[s.plane].topSpeed + (sky?.speed || 0)) * 3) return
    const hit = predictFlight(s, sky, 3, (p, t) => p.z - plane.position.z - inboundSpeed * t)
    if (!hit) return
    hit.z = plane.position.z
    alignPlayer(hit)
    if (path?.hull !== player.userData.hull) path = new Trace(player)
    path.valid = false
    path.sample(player)
    const sweep = 10 * Math.max(player.scale.x, plane.scale.x)
    for (let i = 0; i < path.end.length; i++) {
      path.start[i].z += sweep
      path.end[i].z -= sweep
    }
    const [x, y] = lanes[course.indexOf(plane)]
    const start = courseFor(s)?.start
    approach.position.set((start?.x ?? 0) + x, (start?.y ?? 1440) + y, plane.position.z)
    approach.rotation.y = Math.PI
    approach.scale.copy(plane.scale)
    if (obstacle?.hull !== plane.userData.hull) obstacle = new Trace(plane)
    obstacle.valid = false
    obstacle.sample(approach)
    const gap = clearance(path, obstacle)
    if (gap <= 0) return 'danger'
    if (gap < closePass) return 'close'
  }

  function check(s, sky) {
    place(s, sky)
    alignPlayer(s)
    const result = encounters.check(player, all, s.shield > 0, s.boost)
    if (s.run || courseFor(s)?.flyby) {
      const hit = result === 'collision' ? encounters.hit : null
      resolveFlyby(s, course, hit ? null : encounters.pass, hit)
    }
    // Both aircraft disappear during the impact animation.
    if (result === 'collision') encounters.hit.visible = false
    return result
  }
  return { planes, roundup, teamPilot, leader, course, all, schedule, place, placeCourse, predict, check, reset }
}
