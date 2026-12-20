import { fields, runwaySize, runwayIndex, clamp } from './world.js'

// Each destination is a permanent route. Use runway coordinates, not the
// regional map labels, for the posted fare and distance band.
export const tiers = [
  { name: 'Local', limit: 7000, required: 0 },
  { name: 'Regional', limit: 10000, required: 2 },
  { name: 'Long haul', limit: Infinity, required: 5 },
]

export function route(from, to) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from === to || !fields[from] || !fields[to]) return
  const distance = Math.hypot(fields[from].x - fields[to].x, fields[from].z - fields[to].z)
  const tier = tiers.find((t) => distance <= t.limit)
  return { from, to, distance, tier, base: Math.round(distance / 100) }
}

export function dispatch(account, from, to) {
  const offer = route(from, to)
  if (!offer || account.completed < offer.tier.required) return
  return { from, to, departed: false, flown: 0, recoveries: 0, stops: 0 }
}

export const liveries = [
  { id: 'factory', name: 'Factory paint', price: 0 },
  { id: 'lagoon', name: 'Lagoon Express', price: 45, paint: '#00a89e', trim: '#ffdf63' },
  { id: 'mango', name: 'Mango Tango', price: 130, paint: '#ff871c', trim: '#85214e' },
  { id: 'glacier', name: 'Glacier Mail', price: 250, paint: '#e3faff', trim: '#0061cc' },
  { id: 'midnight', name: 'Midnight Star', price: 460, paint: '#37237b', trim: '#ff72c3' },
]

// Extend the existing save in place. Campaign and ghost data never move.
export function migrateCourier(save) {
  save.courier ??= {}
  const account = save.courier
  account.completed ??= 0
  account.coins ??= 0
  account.owned ??= ['factory']
  account.equipped ??= 'factory'
  return account
}

export function buyLivery(account, id) {
  const option = liveries.find((l) => l.id === id)
  if (!option || account.owned.includes(id) || account.coins < option.price) return false
  account.coins -= option.price
  account.owned.push(id)
  return true
}

export function equipLivery(account, id) {
  if (!account.owned.includes(id) || !liveries.some((l) => l.id === id)) return false
  account.equipped = id
  return true
}

// Score the approach recorded before the landing assist straightens the
// aircraft. A perfect flight and a perfect landing each add half the fare.
export function payout(job, landing) {
  const { distance, base } = route(job.from, job.to)
  const extra = Math.max(0, job.flown / distance - 1.1)
  const flight = clamp(1 - extra - job.recoveries * 0.4 - job.stops * 0.2)
  const sink = Math.max(0, -Math.sin(landing.pitch) * landing.speed)
  const alignment = Math.abs(Math.sin(landing.heading))
  const offset = Math.abs(landing.x - fields[job.to].x)
  const approach = (
    clamp(1 - Math.max(0, sink - 2) / 14) +
    clamp(1 - Math.abs(landing.bank) / 0.42) +
    clamp(1 - alignment / 0.38) +
    clamp(1 - offset / (runwaySize.width / 2))
  ) / 4
  const flying = Math.round(base * flight / 2)
  const touchdown = Math.round(base * approach / 2)
  return { base, flying, touchdown, total: base + flying + touchdown }
}

// Called on wheel contact, never on entry to the flare or mere proximity.
// Keeping the receipt and removing the job in the same save prevents a
// reload during rollout from paying a second time.
export function deliver(s, account) {
  const job = s.delivery
  const landing = s.landing
  if (!job?.departed || !s.parked || !landing || landing.x === undefined) return
  const offer = route(job.from, job.to)
  if (!offer || offer.tier.required > account.completed) return
  if (s.afloat || runwayIndex(landing) !== job.to) {
    job.stops++
    return
  }
  const result = payout(job, landing)
  account.coins += result.total
  account.completed++
  account.last = { ...job, ...result }
  delete s.delivery
  s.field = -1
  s.deliveryField = job.to
  s.unloading = true
  return account.last
}

export function offersFrom(from) {
  return fields.map((_, to) => route(from, to)).filter(Boolean).sort((a, b) => a.distance - b.distance)
}

export function nextTier(account) {
  return tiers.find((t) => t.required > account.completed)
}

export function livery(id) {
  return liveries.find((option) => option.id === id) ?? liveries[0]
}
