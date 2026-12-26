import { courseFor, missions, regions } from './world.js'
import { dailyContract, dateLabel, today } from './deliveries.js'
import { raceTime } from './racing.js'
import { tr } from './i18n.js'

// Links contain only a course number or UTC day and an integer clock reading.
// Resolve the whole route locally. Never accept a payout, save or label from a URL.
export function parseChallenge(hash) {
  const match = /^#challenge=(flight|daily)-(\d{1,5})-(\d{1,8})(-manual)?(?:-v([234]))?$/.exec(hash)
  if (!match || !+match[3]) return
  const [, type, id, target] = match
  if (type === 'flight' ? !missions[+id] : +id > today()) return
  if (match[5] && (type !== 'flight' || +match[5] > (missions[+id].courseVersion ?? 1))) return
  return { type, id: +id, target: +target, ...(match[5] && { courseVersion: +match[5] }), ...(match[4] && { manual: true }) }
}

export function parseChallengeLink(text) {
  if (text.startsWith('#')) return parseChallenge(text)
  try {
    const url = new URL(text)
    if (['https:', 'http:', 'file:'].includes(url.protocol)) return parseChallenge(url.hash)
  } catch {
    // Incomplete or invalid pasted URL.
  }
}

export function shareButton(type, id, time, manual = false, courseVersion = type === 'flight' && missions[id]?.courseVersion) {
  const hash = '#challenge=' + type + '-' + id + '-' + Math.round(time * 100) + (manual ? '-manual' : '') + (courseVersion > 1 ? '-v' + courseVersion : '')
  return parseChallenge(hash)
    ? `<button class="secondary" data-share="${hash}">${tr('Copy challenge link')}</button>`
    : ''
}

export async function copyChallenge(button) {
  const url = new URL(location.protocol === 'file:' ? 'https://azureair.club/' : location.href)
  url.search = ''
  url.hash = button.dataset.share
  try {
    await navigator.clipboard.writeText(url.href)
    button.textContent = tr('Link copied')
  } catch {
    window.prompt(tr('Copy challenge link'), url.href)
  }
}

export function briefing({ type, id, target, manual, courseVersion }, records = {}) {
  const m = type === 'flight' && courseFor({ id, courseVersion })
  const hidden = m && id >= 42 && !records[id]
  const job = !m && dailyContract(id)
  return `<div class="reward">
    <label>${m ? tr(m.region.name) : tr('Daily contract') + ' · ' + dateLabel(id) + ' UTC'}</label>
    <h2>${hidden ? tr('Challenge') : m ? tr(m.name) : tr(regions[job.from].name) + ' → ' + tr(regions[job.to].name)}</h2>
    <p>${hidden ? '' : m ? tr(m.description) : tr(job.cargo) + ' · ' + tr(job.condition) + (job.leg ? ' · ' + tr(job.leg.name) : '')}</p>
    <h2>${tr('Beat {time}', { time: raceTime(target / 100) })}</h2>
    <p>${tr('Starting replaces your current flight.')}</p>
    <button class="primary" data-accept>${tr('Start challenge')} · ${tr(manual ? 'Manual' : 'Assisted')}</button>
    <button class="secondary" data-panel="">${tr('Resume flight')}</button>
  </div>`
}

export function verdict(target, time) {
  if (!target) return ''
  const ticks = Math.round(time * 100)
  const result = ticks < target ? 'Challenge won' : ticks === target ? 'Tie' : 'Try again'
  return `<p class="verdict">★ ${tr(result)} · ${tr('Target')} ${raceTime(target / 100)}</p>`
}
