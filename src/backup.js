import { validPath } from './navigation.js'
import { syllabus } from './drills.js'
import { languages } from './i18n.js'
import { courseFor, missions, fields } from './world.js'
import { fleet } from './planes.js'
import { postcards, visitors } from './explore.js'
import { route, smoke, liveries } from './deliveries.js'
import { cargoRules, premiums } from './contracts.js'
import { defaults } from './controls.js'
import { dayLength, forecast, weatherLength, skyVersion } from './weather.js'
import { modelFor, ghostKey, loadGhost, replayRecord, hasRings, ringCourse, validFrames } from './racing.js'
import { services, closePass } from './traffic.js'
import { thermalDuration, thermalStart } from './flight.js'
import { lanes } from './flyby.js'

export const storageKey = 'planes.airclub.v1'
export const maxBackupSize = 12 * 1024 * 1024

function recordings(records, storage, current = false) {
  const ghosts = {}
  for (const { id } of missions) {
    const record = records[id]
    if (current && !record?.previous) continue
    const frames = loadGhost(id, current ? record : replayRecord(record), storage)
    if (frames) ghosts[id] = frames
  }
  return ghosts
}

export function exportBackup(save, storage) {
  const ghosts = recordings(save.records, storage)
  const manualGhosts = save.manualRecords && recordings(save.manualRecords, storage)
  // The original fields still hold the legacy replays. On a revised
  // Sprint both the previous and the current chart can have recordings.
  const current = recordings(save.records, storage, true)
  const manualCurrent = save.manualRecords && recordings(save.manualRecords, storage, true)
  return JSON.stringify({ format: 'planes.airclub', version: 1, save, ghosts, manualGhosts, current, manualCurrent })
}

const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const count = (v) => Number.isSafeInteger(v) && v >= 0
const index = (v, items) => count(v) && v < items.length
const numbers = (v, keys) => keys.every((key) => Number.isFinite(v[key]))
const unique = (list, valid) => Array.isArray(list) && new Set(list).size === list.length && list.every(valid)
const rating = (r) => object(r) && Number.isFinite(r.time) && r.time >= 0 && [1, 2, 3].includes(r.stars)
function check(ok) {
  if (!ok) throw new Error('Invalid Azure Air Club backup')
}

function version(id, v) {
  return v === undefined || Number.isInteger(v) && v >= 2 && v <= missions[id]?.courseVersion
}

function checkTarget(target) {
  if (target != null) check(count(target) && target > 0 && target < 100000000)
}

function checkJob(job, receipt = false) {
  check(object(job) && route(job.from, job.to))
  checkTarget(job.targetTime)
  if (job.targetTime) check(job.day != null)
  if (job.day != null) check(count(job.day) && job.day < 100000 && job.id)
  check(numbers(job, ['flown', 'recoveries', 'stops']))
  if (!job.id) {
    check(!job.leg)
    return
  }
  check(typeof job.id === 'string' && object(job.tier) && typeof job.tier.name === 'string')
  check(typeof job.cargo === 'string' && typeof job.condition === 'string')
  check(Object.hasOwn(cargoRules, job.cargo) && Object.hasOwn(premiums, job.condition))
  check(numbers(job, ['par', 'base', 'distance', 'elapsed', 'smoothness']) && object(job.wind))
  check([0, 1, 2].includes(job.gate))
  if (job.leg) {
    const { markers, ceiling, name } = job.leg
    check(typeof name === 'string' && Number.isFinite(ceiling))
    check(Array.isArray(markers) && markers.length === 2 && markers.every((p) => numbers(p, ['x', 'y', 'z'])))
  }
  if (receipt) check([1, 2, 3].includes(job.stars) && Number.isFinite(job.multiplier))
}

function checkFlight(s, lesson) {
  if (s == null) return
  check(object(s) && (!s.done || s.ending === true) && index(s.plane, fleet) && (s.id === -1 || index(s.id, missions)))
  check(
    numbers(s, [
      'x',
      'y',
      'z',
      'heading',
      'pitch',
      'bank',
      'speed',
      'charge',
      'roll',
      'spin',
      'rollReady',
      'progress',
      'time',
      'penalty',
      'shield',
      'fraction',
    ]),
  )
  checkTarget(s.targetTime)
  if (s.attack !== undefined) check(typeof s.attack === 'boolean')
  check(version(s.id, s.courseVersion))
  const m = courseFor(s)
  check(s.time >= 0 && s.time < 1e8 && s.progress >= 0 && s.progress < (m?.goal ?? 1) + Number(!!s.ending))
  check(m?.kind === 3 ? index(s.leg, m.route) : m?.corridor || count(s.progress))
  if (s.ending != null) check(s.ending === true && m?.finale && s.done && s.parked && !s.speed && s.progress === m.goal)
  const escort = m?.rescue && s.progress > m.radioAt
  if (m?.rescue) check(!!s.formation === escort)
  if (m?.style && m.escorts && !m.runway || s.phase === 'lead' || escort) {
    const f = s.formation
    check(object(f) && numbers(f, ['elapsed', 'held', 'drift']) && f.held >= 0 && f.held <= f.elapsed + .001 &&
      f.elapsed <= s.time + .001 && f.drift >= 0 && f.drift <= 1)
  }
  if (m?.climb) check(Number.isFinite(s.liftGain) && s.liftGain >= 0)
  if (m?.relief && s.progress >= 3 || escort) check(Number.isFinite(s.swapTime) && s.swapTime >= 0 && s.swapTime <= s.time)
  if (s.phase === 'lead' || escort) check(object(s.swap) && numbers(s.swap, ['side','ahead','rise','yaw','pitch','bank']))
  if (m?.judged) {
    check(Array.isArray(s.marks) && s.marks.length === s.progress && s.marks.every(v => Number.isFinite(v) && v >= 0 && v <= 1))
    if (s.copy) check(Number.isFinite(s.entry))
  }
  if (m?.finale) check(count(s.beats) && s.beats <= s.progress)
  if (m?.survey) check(validPath(s.path))
  if (s.supplyPath != null) check(m?.convoy && validPath(s.supplyPath))
  if (s.courseWind != null) check(object(s.courseWind) && ['driftX', 'driftZ', 'windTravel'].every(k =>
    s.courseWind[k] === undefined || Number.isFinite(s.courseWind[k])))
  if (m?.wing) check(s.held === s.progress)
  if (m?.drops || m?.finale) {
    check(Array.isArray(s.drops) && (m.finale ? s.drops.length <= 1 : s.drops.length === s.progress) && s.drops.every(object))
    check(unique(s.drops.map(p => p.i), i => index(i, m.route)))
    for (const p of s.drops) check(numbers(p, ['time', 'duration', 'error']) && p.duration > 0 && p.error >= 0 &&
      object(p.start) && numbers(p.start, ['x', 'y', 'z']) && object(p.end) && numbers(p.end, ['x', 'y', 'z']))
  }
  if (s.phase != null || (m?.event && s.progress >= (m.at ?? m.route.length))) {
    check(m?.event === s.phase && s.progress >= (m.at ?? m.route.length))
    check(Number.isFinite(s.phaseStart) && s.phaseStart >= 0 && s.phaseStart <= s.time)
    if (s.phase === 'chase') check(Number.isFinite(s.follow) && s.follow >= 0 && s.follow < 13)
    if (s.phase === 'final') check(s.field === m.region.id)
  }
  if (s.phase === 'eruption') check(Number.isFinite(s.reveal) && s.reveal >= 0 && s.reveal < 6)
  if (m?.figures) {
    check(Array.isArray(s.matches) && s.matches.length === s.progress && s.matches.every(v => typeof v === 'boolean'))
    check(Number.isFinite(s.cueStart) && s.cueStart >= 0 && s.cueStart <= s.time)
    if (s.copy != null) check(['roll', 'loop', 'immelmann'].includes(s.copy))
  }
  if (s.lowMetres != null) check(m?.corridor && Number.isFinite(s.lowMetres) && s.lowMetres >= 0 && s.lowMetres <= m.length + 1)
  if (m?.flyby) check(Array.isArray(s.flybys))
  if (s.rivalTime != null) check(m?.rival && Number.isFinite(s.rivalTime) && s.rivalTime >= 0)
  if (s.guide != null) check(index(s.guide, fields))
  if (s.field != null) check(s.field === -1 || index(s.field, fields))
  if (s.arc != null) {
    check(object(s.arc) && numbers(s.arc, ['angle', 'pitch', 'radius']) && typeof s.arc.half === 'boolean')
    check(s.arc.radius > 0 && s.arc.radius <= 75 && s.arc.angle >= 0 && s.arc.angle <= 2 * Math.PI)
    if (s.arc.twist != null) check(Number.isFinite(s.arc.twist) && s.arc.twist >= 0 && s.arc.twist <= 1)
  }
  if (s.stick != null) {
    check(object(s.stick) && numbers(s.stick, ['steer', 'lift']))
    for (const value of [s.stick.boost, s.stick.brake])
      check(typeof value === 'boolean' || Number.isFinite(value))
  }
  for (const angle of [s.crab, s.landing?.crab])
    if (angle != null) check(Number.isFinite(angle) && Math.abs(angle) <= 0.2)
  if (s.landing?.skid != null) check(Number.isFinite(s.landing.skid) && Math.abs(s.landing.skid) <= 1)
  if (s.cellFloor != null) check(Number.isFinite(s.cellFloor))
  if (s.gustPitch != null) check(Number.isFinite(s.gustPitch))
  if (s.verticalSpeed != null) check(Number.isFinite(s.verticalSpeed))
  if (s.liftRatio != null) check(Number.isFinite(s.liftRatio) && s.liftRatio >= 0)
  for (const value of [s.buffet, s.separation, s.turbulence, s.cell])
    if (value != null) check(Number.isFinite(value) && value >= 0 && value <= 1)
  if (s.rollStart != null) check(Number.isFinite(s.rollStart) && s.rollStart <= s.time)
  if (s.centers != null) check(hasRings(m) && unique(s.centers, (i) => count(i) && i < s.progress))
  if (s.thermal != null) {
    check(object(s.thermal) && count(s.thermal.gain) && s.thermal.gain <= 2450 - thermalStart.y)
    check(s.id === -1 && fleet[s.plane].glider && s.time < thermalDuration)
    check(!lesson && !s.run && !s.delivery && !s.unloading && !s.parked && !s.takeoff && !s.crashes)
  }
  if (s.flybys != null) {
    check((s.run || m?.flyby) && Array.isArray(s.flybys) && s.flybys.length <= lanes.length)
    for (const p of s.flybys) {
      if (p === null) continue
      check(object(p) && Number.isFinite(p.gap) && p.gap > 0 && p.gap < closePass)
      check(typeof p.boost === 'boolean')
    }
  }
  if (s.splits != null)
    check(Array.isArray(s.splits) && s.splits.every((n) => n === null || Number.isFinite(n)))
  if (s.trace) check(validFrames(s.trace.frames) && count(s.trace.step) && s.trace.step > 0)
  if (s.delivery) checkJob(s.delivery)
  if (lesson && s.lesson?.drill != null) {
    const { drill, leg, retries } = s.lesson
    check(syllabus.indexOf(drill) > 0 && count(leg) && leg < 4 && count(retries))
    check(s.id === -1 && s.plane === 0 && !s.run && !s.unloading && !s.delivery)
    check(m ? s.progress === leg : !s.progress)
    const hits = s.lesson.hits
    check(Array.isArray(hits) && hits.length === s.progress &&
      hits.every(p => object(p) && numbers(p, ['dx', 'dy']) && Math.hypot(p.dx, p.dy) <= m.radius))
    if (s.perfect != null) check(s.perfect === s.centers?.length && s.perfect <= s.progress)
    check(!s.parked || (drill === 'final' && s.landing))
    if (drill === 'final') check(s.field === 8)
  } else if (lesson) {
    check(['climb', 'level', 'cruise', 'descend', 'brake'].includes(s.lesson.leg))
    if (s.unloading) checkJob(s.lesson.bill, true)
    else check(s.delivery?.id)
  } else check(!s.lesson)
  if (s.explore) {
    const { events, recent } = s.explore
    check(Array.isArray(events) && (!recent || Array.isArray(recent)))
    for (const e of events) {
      check(visitors.some((v) => v.id === e.id) && numbers(e, ['x', 'y', 'z', 'born', 'heading']))
    }
  }
  if (s.gear) check(numbers(s.gear, ['time', 'travel']))
  if (s.landing) check(numbers(s.landing, ['start', 'duration', 'speed', 'pitch', 'heading', 'bank']))
  if (s.landing?.brake != null) check(Number.isFinite(s.landing.brake) && s.landing.brake >= (s.landing.skid ? 9 : 12) && s.landing.brake <= 18)
  const clock = s.time + (s.parkedTime ?? 0)
  check(Number.isFinite(clock) && clock >= 0 && clock < 1e8)
  if (s.itineraries != null) {
    check(Array.isArray(s.itineraries) && s.itineraries.length === services.length)
    for (const trip of s.itineraries) {
      check(
        route(trip.from, trip.to) && numbers(trip, ['start', 'depart', 'end', 'cruise', 'altitude', 'seed']),
      )
      check(trip.cruise > 0 && trip.start <= trip.depart && trip.depart < trip.end && trip.end >= clock - 1)
    }
  }
}

export function parseBackup(text) {
  check(text.length <= maxBackupSize)
  const data = JSON.parse(text, (key, value) => {
    // Saved labels can reach HTML menus. Game identifiers contain no markup.
    check(!['__proto__', 'constructor', 'prototype'].includes(key))
    if (typeof value === 'string') check(!/[<>&"']/.test(value))
    if (typeof value === 'number') check(Number.isFinite(value))
    return value
  })
  const { format, version, save, ghosts } = data
  check(format === 'planes.airclub' && version === 1 && object(save) && object(ghosts))
  check(index(save.plane, fleet) && object(save.records) && count(save.nearMisses))
  if (save.supplyPath != null) check(validPath(save.supplyPath))
  if (save.tourIntros !== undefined) check(unique(save.tourIntros, id => index(id, fields)))
  if (save.thermalBest !== undefined) check(count(save.thermalBest))
  if (save.manualThermalBest !== undefined) check(count(save.manualThermalBest))
  if (save.flybyBestStreak !== undefined) check(count(save.flybyBestStreak))
  if (save.manualFlybyBestStreak !== undefined) check(count(save.manualFlybyBestStreak))
  if (save.manualFlybyBest != null) check(count(save.manualFlybyBest))
  if (save.flybyBest != null) check(count(save.flybyBest))
  const log = save.logbook
  if (log !== undefined) {
    check(object(log) && numbers(log, ['seconds', 'metres']) && log.seconds >= 0 && log.metres >= 0)
    check(count(log.landings) && typeof log.fragile === 'boolean')
    check(unique(log.regions, (id) => index(id, fields)))
    check(unique(log.nights, (id) => index(id, fields)) && log.nights.length <= log.landings)
  }
  check(unique(save.visited, (v) => index(v, fields)))
  check(unique(save.cards, (id) => postcards.some((card) => card.id === id)))
  check(['low', 'auto', 'high'].includes(save.quality) && ['gold', 'best', 'off'].includes(save.pace))
  check(['W', 'S'].includes(save.climbKey) && (save.language === undefined || languages.includes(save.language)))
  for (const key of ['manual', 'edgeBlur', 'flightPath', 'vario'])
    check(save[key] === undefined || typeof save[key] === 'boolean')
  check(typeof save.audio === 'boolean' && typeof save.music === 'boolean')
  check([undefined, 2, skyVersion].includes(save.skyVersion))
  check(numbers(save, ['dayTime', 'weatherTime']) && save.dayTime >= 0 && save.weatherTime >= 0)
  check(save.dayTime < (save.skyVersion ? dayLength : 480))
  const slots = save.skyVersion === skyVersion ? forecast.length : save.skyVersion ? 30 : 6
  check(save.weatherTime < weatherLength * slots)
  if (save.resumeWind != null) {
    const slot = Math.floor(save.weatherTime / weatherLength) + save.resumeWind
    check(save.skyVersion === skyVersion && count(slot) && slot < 30)
  }
  check(object(save.controls))
  for (const [key, value] of Object.entries(defaults)) check(typeof save.controls[key] === typeof value)
  check(['drag', 'toggle', 'look'].includes(save.controls.mouseMode))
  check(save.controls.mouseRange > 0 && save.controls.deadZone >= 0 && save.controls.deadZone < 1)
  const wallet = save.courier
  check(object(wallet) && count(wallet.coins) && count(wallet.completed) && count(wallet.refreshes ?? 0))
  check(
    unique(wallet.owned, (id) => liveries.some((l) => l.id === id)) && wallet.owned.includes(wallet.equipped),
  )
  if (wallet.smoke != null) check(unique(wallet.smoke, (id) => smoke.some((item) => item.id === id && item.price)))
  if (wallet.trail != null) check(wallet.trail === 'standard' || wallet.smoke?.includes(wallet.trail))
  if (save.flight?.unloading) check(wallet.last)
  for (const scores of [wallet, wallet.manualBests ?? {}]) {
    check(object(scores))
    if (scores.daily != null) check(rating(scores.daily) && count(scores.daily.day) && scores.daily.day < 100000)
    if (scores.bests) check(object(scores.bests) && Object.values(scores.bests).every(rating))
  }
  if (wallet.last) checkJob(wallet.last, true)
  checkRecords(save.records, ghosts, false, save, data.current)
  checkRecords(save.manualRecords ?? {}, data.manualGhosts ?? {}, true, save, data.manualCurrent)
  checkFlight(save.flight, false)
  checkFlight(save.lesson, true)
  if (save.school != null) {
    check(object(save.school))
    for (const [id, score] of Object.entries(save.school))
      check(syllabus.includes(id) && count(score) && score <= 4)
  }
  return data
}

function checkRecords(records, ghosts, manual, save, current = {}) {
  check(object(current))
  for (const [id, frames] of Object.entries(current))
    check(records[id]?.previous && ringCourse(missions[id]) && validFrames(frames) && frames.length >= 2)
  check(object(records) && object(ghosts))
  for (const [id, record] of Object.entries(records)) {
    check(missions[id]?.id === Number(id) && (rating(record) ||
      (!manual && object(record) && record.time === undefined && record.model === undefined && [1, 2, 3].includes(record.stars))))
    check(version(id, record.courseVersion))
    if (record.grade != null) check(record.courseVersion === 3 && missions[id].style && count(record.grade) && record.grade <= 100)
    if (record.matched != null)
      check(record.courseVersion === 3 && count(record.matched) && record.matched <= missions[id].figures?.length)
    for (let newer = record; newer.previous != null; newer = newer.previous) {
      const old = newer.previous
      check(newer.courseVersion >= 3 && rating(old) && version(id, old.courseVersion) &&
        (old.courseVersion ?? 1) < newer.courseVersion)
      if (old.splits) check(Array.isArray(old.splits) && old.splits.every(v => v === null || Number.isFinite(v)))
    }
    const manualModel = record.model === 6 || record.model === modelFor(true)
    check(manualModel === manual && (!manual || Object.hasOwn(save.records, id)))
    if (record.splits)
      check(Array.isArray(record.splits) && record.splits.every((v) => v === null || Number.isFinite(v)))
  }
  for (const [id, frames] of Object.entries(ghosts)) {
    check(
      Object.hasOwn(records, id) &&
        ringCourse(courseFor({ id, courseVersion: replayRecord(records[id]).courseVersion })) &&
        validFrames(frames) &&
        frames.length >= 2,
    )
  }
}

// Replace only this game's keys. Free space occupied by old recordings first,
// then commit the checkpoint last so a failed write leaves it untouched.
export function restoreBackup({ save, ghosts, manualGhosts = {}, current = {}, manualCurrent = {} }, storage) {
  const previous = new Map()
  const pending = new Map()
  for (const manual of [false, true]) {
    const model = modelFor(manual)
    const records = manual ? save.manualRecords : save.records
    for (const { id } of missions) {
      const best = records?.[id]
      for (const version of [2, 3]) {
        const key = ghostKey(id, model, version)
        const old = storage.getItem(key)
        const extra = version === 3 && best?.previous
        const record = extra ? best : replayRecord(best)
        const frames = extra ? (manual ? manualCurrent : current)[id] : (manual ? manualGhosts : ghosts)[id]
        const selected = frames && record?.model === model && (record.courseVersion === 3) === (version === 3)
        if (old !== null || selected) previous.set(key, old)
        if (selected) pending.set(key, JSON.stringify({ time: record.time, frames }))
      }
    }
  }
  try {
    for (const key of previous.keys()) storage.removeItem(key)
    for (const [key, value] of pending) storage.setItem(key, value)
    storage.setItem(storageKey, JSON.stringify(save))
  } catch (error) {
    for (const key of previous.keys()) storage.removeItem(key)
    for (const [key, old] of previous) if (old !== null) storage.setItem(key, old)
    throw error
  }
}
