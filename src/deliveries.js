import { fields, runwaySize, runwayIndex, clamp } from './world.js'
import { contractBoard, scoreContract } from './contracts.js'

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

export function contracts(from, account) {
  return contractBoard(offersFrom(from), account)
}

// UTC day number also identifies the route in a shared link. Only local
// routes enter this draw, so a brand-new pilot gets the same board as a veteran.
export const today = () => Math.floor(Date.now() / 86400000)
export const dateLabel = (day) => new Date(day * 86400000).toISOString().slice(0, 10)

export function dailyContract(day = today()) {
  let seed = day
  const pick = (n) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 4294967296) * n)
  }
  const from = day % fields.length
  const offers = contracts(from, { completed: 0, refreshes: pick(4096) })
  return { ...offers[pick(4)], day }
}

export function dispatch(account, from, to, selection) {
  const offer = route(from, to)
  if (!offer || account.completed < offer.tier.required) return
  const job = { from, to, departed: false, flown: 0, recoveries: 0, stops: 0 }
  if (!selection) return job
  const contract = selection.day == null ? contracts(from, account)[selection.slot] : dailyContract(selection.day)
  if (!contract || contract.id !== selection.id || contract.to !== to) return
  return { ...job, ...contract, elapsed: 0, smoothness: 100, gate: 0, wind: {} }
}

export const ranks = [
  { name: 'Cadet', required: 0 },
  { name: 'Island courier', required: 2 },
  { name: 'Air captain', required: 5 },
  { name: 'Trailblazer', required: 10 },
  { name: 'Sky ace', required: 20 },
  { name: 'Fleet legend', required: 35 },
]
export const rank = (account) => ranks.findLast((r) => account.completed >= r.required)

export const liveries = [
  { id: 'factory', name: 'Factory paint', price: 0 },
  { id: 'lagoon', name: 'Lagoon Express', price: 45, paint: '#00a89e', trim: '#ffdf63' },
  { id: 'mango', name: 'Mango Tango', price: 130, paint: '#ff871c', trim: '#85214e' },
  { id: 'glacier', name: 'Glacier Mail', price: 250, paint: '#e3faff', trim: '#0061cc' },
  { id: 'midnight', name: 'Midnight Star', price: 460, paint: '#37237b', trim: '#ff72c3' },
  { id: 'copper', name: 'Copper Comet', price: 1200, paint: '#cb4926', trim: '#ffdf91', required: 10 },
  { id: 'aurora', name: 'Aurora Air', price: 2400, paint: '#113453', trim: '#55ffba', required: 20 },
  { id: 'crown', name: 'Golden Wings', price: 4800, paint: '#ffc128', trim: '#211641', required: 35 },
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
  if (
    !option ||
    account.completed < (option.required ?? 0) ||
    account.owned.includes(id) ||
    account.coins < option.price
  )
    return false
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
export function payout(job, landing, priorStreak = 0) {
  const { distance, base } = job.id ? job : route(job.from, job.to)
  const extra = Math.max(0, job.flown / distance - 1.1)
  const flight = clamp(1 - extra - job.recoveries * 0.4 - job.stops * 0.2)
  const sink = Math.max(0, -Math.sin(landing.pitch) * landing.speed)
  const alignment = Math.abs(Math.sin(landing.heading))
  const offset = Math.abs(landing.x - fields[job.to].x)
  const approach =
    (clamp(1 - Math.max(0, sink - 2) / 14) +
      clamp(1 - Math.abs(landing.bank) / 0.42) +
      clamp(1 - alignment / 0.38) +
      clamp(1 - offset / (runwaySize.width / 2))) /
    4
  const flying = Math.round((base * flight) / 2)
  const touchdown = Math.round((base * approach) / 2)
  const fare = { base, flying, touchdown, total: base + flying + touchdown }
  return job.id ? scoreContract(job, landing, fare, priorStreak) : fare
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
  if (s.afloat || runwayIndex(landing) !== job.to || (job.leg && job.gate < 2)) {
    job.stops++
    return
  }
  const result = payout(job, landing, account.streak)
  // A first guided landing earns a fare and counts toward promotion.
  // Assisted times never compete with solo records or change a streak.
  const practice = s.lesson && account.completed > 0
  if (job.id && !s.lesson) {
    account.streak = result.streak
  }
  if (job.id && !s.lesson && !s.unranked) {
    const scores = s.manual ? (account.manualBests ??= {}) : account
    scores.bests ??= {}
    if (job.day != null && !(scores.daily?.day > job.day)) {
      const prior = scores.daily?.day === job.day ? scores.daily : null
      scores.daily = {
        day: job.day,
        time: Math.min(job.elapsed, prior?.time ?? Infinity),
        stars: Math.max(result.stars, prior?.stars ?? 0),
      }
    }
    const best = scores.bests[job.id]
    scores.bests[job.id] = {
      time: Math.min(job.elapsed, best?.time ?? Infinity),
      stars: Math.max(result.stars, best?.stars ?? 0),
    }
  }
  const bill = { ...job, ...result }
  if (s.manual) bill.manual = true
  if (s.unranked) bill.unranked = true
  if (practice) {
    bill.practice = true
    bill.total = 0
  }
  if (s.lesson) s.lesson.bill = bill
  if (!practice) {
    account.coins += result.total
    account.completed++
    account.last = bill
  }
  delete s.delivery
  s.field = -1
  s.deliveryField = job.to
  s.unloading = true
  return bill
}

export function offersFrom(from) {
  return fields
    .map((_, to) => route(from, to))
    .filter(Boolean)
    .sort((a, b) => a.distance - b.distance)
}

export function nextTier(account) {
  return tiers.find((t) => t.required > account.completed)
}

export function livery(id) {
  return liveries.find((option) => option.id === id) ?? liveries[0]
}

export const smoke = [
  { id: 'standard', name: 'Standard', price: 0 },
  { id: 'rose', name: 'Wild rose', price: 100, color: '#ff3279' },
  { id: 'lime', name: 'Lime zest', price: 350, color: '#97ff16' },
  { id: 'gold', name: 'Sunburst', price: 750, color: '#ffad10' },
]

export function applySmoke(account, id) {
  const item = smoke.find((item) => item.id === id)
  if (!item) return false
  if (item.price && !account.smoke?.includes(id)) {
    if (account.coins < item.price) return false
    account.coins -= item.price
    account.smoke ??= []
    account.smoke.push(id)
  }
  account.trail = id
  return true
}
