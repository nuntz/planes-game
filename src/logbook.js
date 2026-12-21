import { fields, regions, regionAt, runwayIndex } from './world.js'
import { fleet, fleetSize } from './planes.js'
import { postcards } from './explore.js'

export function pilotLog(save) {
  // Old saves prove visits via runway flyovers, but don't contain flight times.
  save.logbook ??= {
    seconds: 0,
    metres: 0,
    landings: 0,
    regions: [...save.visited],
    nights: [],
    // A damaged load or crash caps an existing record at one star.
    fragile: Object.entries(save.courier?.bests ?? {}).some(
      ([id, best]) => id.endsWith('/Fragile/Squall') && best.stars >= 2,
    ),
  }
  return save.logbook
}

// Sample just the physics step. Restarts, checkpoint jumps and replay poses
// must never become distance, and a flare isn't a touchdown.
export function logStep(log, s, event, sky, dt, x, z) {
  if (s.lesson || event === 'crash' || event === 'collision') return
  if (event === 'touchdown') {
    log.landings++
    const id = runwayIndex(s.landing)
    if (!s.afloat && id >= 0 && sky.phase === 'Night' && !log.nights.includes(id)) log.nights.push(id)
  }
  if ((s.parked && event !== 'landed') || s.takeoff) return
  log.seconds += dt
  log.metres += Math.hypot(s.x - x, s.z - z)
  if (Math.max(Math.abs(s.x), Math.abs(s.z)) <= 9000) {
    const id = regionAt(s.x, s.z).id
    if (!log.regions.includes(id)) log.regions.push(id)
  }
}

export function logDelivery(log, bill) {
  if (bill.cargo === 'Fragile' && bill.condition === 'Squall' && !bill.half && !bill.crashed)
    log.fragile = true
}

export const collected = (save) => fleetSize(save) === fleet.length && save.cards.length === postcards.length

export function achievements(save) {
  const log = pilotLog(save)
  return [
    ['Island hopper', 'Fly over every region', log.regions.length, regions.length],
    ['Long distance', 'Fly 100 km', Math.floor(log.metres / 1000), 100],
    ['Frequent flyer', 'Log an hour in the air', Math.floor(log.seconds / 60), 60],
    ['Touch and go', 'Make 25 landings', log.landings, 25],
    ['Night shift', 'Land at every runway at night', log.nights.length, fields.length],
    ['Steady hands', 'Deliver fragile cargo in a squall without damage or crashes', +log.fragile, 1],
    ['Full collection', 'Collect every plane and postcard', fleetSize(save) + save.cards.length, fleet.length + postcards.length],
  ].map(([name, goal, count, target]) => ({ name, goal, count: Math.min(count, target), target, earned: count >= target }))
}
