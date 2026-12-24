import { fields, clamp } from './world.js'
import { valleys, volcano } from './watersheds.js'

export const cargoRules = {
  Perishable: 'Beat par or earn half pay.',
  Fragile: 'Hard turns, boost and gusts drain smoothness. Empty means half pay.',
  Heavy: 'Allow extra runway and climb time.',
  Livestock: 'No rolls or dives steeper than 30° or you earn half pay.',
}
export const premiums = { Clear: 1, 'Night mail': 1.2, Crosswind: 1.35, Squall: 1.55 }
const cargoes = Object.keys(cargoRules)
const skies = Object.keys(premiums)

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
// Fly a short reach of a real river in either direction. Both markers use
// the same ceiling above sea level. Copper Narrows bends around a ridge
// after the halfway mark, so finish that leg before the bend.
const passes = valleys.map(({ name, sections }) => {
  const points = [0.38, name === 'Copper Narrows' ? 0.53 : 0.74].map(
    (f) => sections[Math.floor(f * sections.length)],
  )
  return { name, points, ceiling: Math.ceil(Math.max(...points.map((p) => p.y)) / 10) * 10 + 160 }
})
passes.push({
  name: 'Caldera',
  ceiling: 740,
  points: [-165, 165].map((z) => ({ x: volcano.x, z: volcano.z + z })),
})

function scenicLeg(from, to) {
  let best
  for (const { name, points, ceiling } of passes) {
    for (const [a, b] of [points, [...points].reverse()]) {
      const length = distance(from, a) + distance(a, b) + distance(b, to)
      if (!best || length < best.distance) {
        const markers = [a, b].map(({ x, z }) => ({ x, z, y: ceiling - 65 }))
        best = { name, markers, ceiling, distance: length }
      }
    }
  }
  return best
}

// Rotation is saved, independent of the system clock. Each board includes
// every cargo and forecast. Skip low passes that would double the trip.
export function contractBoard(routes, account) {
  const available = routes.filter((r) => r.tier.required <= account.completed)
  const round = account.completed + (account.refreshes ?? 0)
  const cycle = Math.floor(round / available.length)
  const offset = round % available.length
  return cargoes.map((_, slot) => {
    const route = available[(round + slot + 1) % available.length]
    const { from, to } = route
    const cargo = cargoes[(slot + offset * 2 + cycle) % 4]
    const condition = skies[(slot + 3 * offset + cycle + Math.floor(cycle / 4)) % 4]
    const pass = slot >= 2 ? scenicLeg(fields[from], fields[to]) : undefined
    const leg = pass?.distance < route.distance * 1.85 ? pass : undefined
    const distance = leg?.distance ?? route.distance
    // Leave time for a runway turn where the destination isn't straight
    // ahead. Whole four-second increments keep both star cutoffs exact.
    const allowance = fields[to].z < fields[from].z && fields[to].x === fields[from].x ? 10 : 20
    const par = 4 * Math.ceil((distance / 62 + allowance + (cargo === 'Heavy' ? 8 : 0) + (leg ? 18 : 0)) / 4)
    const path = [from, to, leg?.name ?? 'direct'].join('/')
    const id = [path, cargo, condition].join('/')
    return {
      ...route,
      slot,
      path,
      id,
      cargo,
      condition,
      leg,
      distance,
      base: Math.round(distance / 100),
      par,
    }
  })
}

export function updateCargo(s, dt, air) {
  const job = s.delivery
  if (job.cargo === 'Fragile') {
    const strain = 6 * clamp((Math.abs(s.bank) - 0.5) / 0.5) + (s.spin || s.arc ? 15 : 0)
    // Charge for the gust at the wing. Leave room for course corrections
    // on long storm contracts, even with a sustained headwind.
    const gust = air ? air.exposure * Math.hypot(air.gust, air.draft) * 0.045 : 0
    job.smoothness = Math.max(0, job.smoothness - dt * (strain + (s.boost ? 4 : 0) + gust))
    if (!job.smoothness) job.damaged = true
  }
  if (job.cargo === 'Livestock' && (s.spin || s.arc || s.pitch < -Math.PI / 6)) job.damaged = true
  if (job.leg) job.gate = lowPassGate(s, job.leg, job.gate)
}

export function lowPassGate(s, leg, gate) {
  if (gate === leg.markers.length) return gate
  if (s.y > leg.ceiling) return 0
  return gate + Number(distance(s, leg.markers[gate]) < 110)
}

// Keep direct and low-level records separate even with the same endpoints.
export function routeBest(account, path) {
  let best
  for (const [id, record] of Object.entries(account.bests ?? {})) {
    if (!id.startsWith(path + '/')) continue
    best = {
      time: Math.min(best?.time ?? Infinity, record.time),
      stars: Math.max(best?.stars ?? 0, record.stars),
    }
  }
  return best
}

export const zone = { near: 220, far: 380 }
export function streakFactor(streak) {
  return 1 + Math.min(5, streak) / 10
}

export function scoreContract(job, landing, fare, priorStreak = 0) {
  const late = job.elapsed > job.par
  const half = !!job.damaged || (late && job.cargo === 'Perishable')
  const streak = late || job.crashed || job.damaged ? 0 : priorStreak + 1
  const stars = half || job.crashed ? 1 : !late ? 3 : job.elapsed <= job.par * 1.25 ? 2 : 1
  const along = (landing.z - fields[job.to].z) * Math.sign(Math.cos(landing.heading))
  const shortField = along >= zone.near && along <= zone.far ? 25 : 0
  const speed = stars === 3 ? Math.round(fare.base * 0.25) : stars === 2 ? Math.round(fare.base * 0.1) : 0
  const multiplier = premiums[job.condition] * streakFactor(streak ? priorStreak : 0)
  const gross = Math.round((fare.total + shortField + speed) * multiplier)
  return {
    ...fare,
    late,
    half,
    streak,
    stars,
    shortField,
    speed,
    multiplier,
    total: half ? Math.floor(gross / 2) : gross,
  }
}
