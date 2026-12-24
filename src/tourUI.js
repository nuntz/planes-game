import { grade } from './display.js'
import { flybyScore } from './flyby.js'
import { stars } from './stars.js'
import { tr, decimal } from './i18n.js'
import { courseFor, missions, regions, fields } from './world.js'
import { fleet, thermalPlane } from './planes.js'
import { atlas, icon } from './hud.js'
import { conditions, courseSky } from './weather.js'
import { modeHeader, modeFooter, skyLabel, inProgress, replaces, powerNotice, progress as rings } from './home.js'
import { skyOptions } from './freeFlightUI.js'
import { shareButton } from './challenge.js'
import { racePlace, thermalKey, flybyKey, goldTime, raceTime, modelFor, recordsFor, ringCourse, loadGhost, replayRecord } from './racing.js'
import { openings } from './openings.js'
import { chapters, chapterState, chapterFlights, closings, ending, nextFlight, starCount, tourPosition } from './tour.js'

const number = i => String(i + 1).padStart(2, '0')
const chapterLabel = i => tr('Chapter {n}', { n: i + 1 }) + ' · ' + tr(regions[i].name)
const time = record => record?.grade != null ? record.grade + '%' : record?.matched != null ? String(record.matched) + ' ✓' : record?.time == null ? '—' : raceTime(record.time)
const call = m => tr(chapters[m.region.id][2 + m.id % 6])
const caption = text => `<p class="storyCaption">${text}</p>`
const title = i => tr(chapters[i][0])
const start = id => `<button class="primary" data-launch="${id}">${tr('Start flight')} ${icon('arrow')}</button>`

// Offer the saved checkpoint first. A different plane or sky needs a new start.
function tourStart(id, s, draft) {
  if (s.id !== id || !inProgress(s)) return replaces(s) + start(id)
  const previous = s.courseVersion !== missions[id].courseVersion ? tr('Previous course') + ' · ' : ''
  const resume = (kind, mark = '') =>
    `<button class="${kind}" data-panel="">${tr('Resume flight')} · ${previous}${rings(s)} ${mark}</button>`
  if (draft.changed) return replaces(s) + start(id) + resume('secondary')
  return resume('primary', icon('arrow')) + `<button class="secondary" data-launch="${id}">${tr('Restart flight')}</button>`
}

export function storyPage(index, final) {
  if (final) return `<p class="storyCaption glass">${tr(ending)}</p><button class="primary" data-ending>${tr('Continue')} ${icon('arrow')}</button>`
  return `<label>${chapterLabel(index)}</label>
    <h1>${title(index)}</h1>${caption(tr(chapters[index][1]))}
    <button class="primary" data-intro>${tr('Continue')} ${icon('arrow')}</button>`
}

export function objectiveResult(s) {
  const m = courseFor(s)
  if (m?.team && m.rival) return '<p>' + tr('Race position') + ' · ' + racePlace(s, m) + '</p>'
  if (m?.style) {
    const marks = s.marks ? '<p>' + s.marks.map((v, i) => tr(['Roll','Loop','Immelmann'][i]) + ' ' + Math.round(100 * v) + '%').join(' · ') + '</p>' : ''
    const f = s.formation
    const held = f ? ' · ' + tr('In formation') + ' ' + Math.round(100 * f.held / (f.elapsed || 1)) + '%' : ''
    return tr('Style') + ' · ' + grade(s, m) + '%' + held + marks
  }
  if (s.drops) return tr('Landing error') + ' · ' + s.drops.map(d => Math.round(d.error) + ' m').join(' / ')
  if (s.held != null) return tr('In formation') + ' · ' + Math.floor(s.held) + ' s'
  if (s.matches) return tr('Figures matched') + ' · ' + s.matches.filter(Boolean).length + ' / ' + s.matches.length
  if (s.flybys) return flybyScore(s.flybys).points + ' pts'
  if (s.lowMetres != null) return tr(missions[s.id].guide ? 'On course' : 'Low flight') + ' · ' + Math.round(s.lowMetres) + ' m'
  return ''
}

export function tourResult(s, save, result) {
  const m = missions[s.id], i = m.region.id
  const { finished, complete } = chapterState(save.records, i)
  const next = nextFlight(save.records)
  return `<div class="reward">
    <label>${chapterLabel(i)} · ${finished} / ${chapterFlights[i].length} ${tr('flights')}</label>
    <h1>${tr(complete ? 'Chapter complete' : 'Flight complete')}</h1>
    <div id="showroom"></div><h2>${tr('Unlocked · {plane}', { plane: fleet[s.id + 3].name })}</h2>
    <p>${tr(m.name)} · ${stars(result.stars)}${m.figures || m.style ? '' : ' · ' + raceTime(result.time)}${s.unranked ? ' · ' + tr('Unranked') : ''}</p>
    ${objectiveResult(s)}
    ${complete ? caption(tr(closings[i])) : next.region === m.region ? caption(`${tr(next.type)} · “${call(next)}”`) : ''}
    ${powerNotice(fleet[s.id + 3].glider)}
    <button class="primary" data-next>${complete ? tr('Continue') : tr('Next flight') + ' · ' + tr(next.name)} ${icon('arrow')}</button>
    <div class="pair">${complete ? '' : `<button class="secondary" data-panel="tour">${tr('Tour')}</button>`}
    <button class="secondary" data-attack="${m.id}">${tr('Challenges')}</button></div>
    ${s.trace?.frames.length > 1 ? `<button class="secondary" data-replay="finish">${icon('film')}${tr('Watch replay')}</button>` : ''}
  </div>`
}

function option(name, value, action) {
  return `<button class="item" ${action}><small>${tr(name)}</small><span>${value}</span>${icon('chevron')}</button>`
}

function flightChoices(draft, m) {
  const fixed = courseSky(m)
  const plane = fleet[draft.plane]
  return powerNotice(draft.substitute) + option('Aircraft', plane.name + ' · ' + tr(plane.type), 'data-panel="hangar"') +
    (fixed ? option('Sky', skyLabel(conditions(draft, {}, fixed)) + ' · ' + tr('Locked'), 'disabled')
      : option('Sky', skyLabel(conditions(draft)), 'data-panel="flightSky"'))
}

export function skyPanel(draft) {
  return `<article><h1>${tr('Sky')}</h1>${skyOptions()}
    <button class="primary" data-panel="${draft.mode}">${tr('Back')} ${icon('arrow')}</button></article>`
}

// Crop the same terrain chart as the radar. Frame the entire flight,
// including departures from outside the destination region.
export function drawCourse(canvas) {
  if (!canvas) return
  const m = missions[canvas.dataset.course]
  const points = [m.start, ...m.route]
  if (m.kind === 3) points.push(m.route[0])
  if (m.event === 'final' && !m.diversion) points.push(fields[m.region.id])
  const bounds = axis => {
    const values = points.map(p => p[axis])
    return [Math.min(...values), Math.max(...values)]
  }
  const [west, east] = bounds('x'), [north, south] = bounds('z')
  const scale = 174 / Math.max(east - west, south - north)
  const x = p => 100 + (p.x - (west + east) / 2) * scale
  const y = p => 100 + (p.z - (north + south) / 2) * scale
  const c = canvas.getContext('2d')
  c.drawImage(atlas(), x({ x: -10000 }), y({ z: -10000 }), 20000 * scale, 20000 * scale)
  c.lineJoin = 'round'
  c.beginPath()
  if (!m.radio && !m.anyOrder && !m.survey && !m.arch) for (const p of points) c.lineTo(x(p), y(p))
  for (const [width, color] of [[10, '#12324f'], [5, '#ffdc46']]) {
    c.lineWidth = width
    c.strokeStyle = color
    c.stroke()
  }
  c.strokeStyle = '#12324f'
  c.lineWidth = 3
  for (const p of points) {
    if (p !== m.start && !p.action && !m.sites) continue
    c.fillStyle = p === m.start ? '#fff' : m.sites ? '#ffcf32' : { roll: '#ff70ba', boost: '#45edff', parcel: '#46ffa9' }[p.action]
    c.beginPath()
    c.arc(x(p), y(p), p === m.start ? 10 : 6, 0, 7)
    c.fill()
    c.stroke()
  }
}

function preview(m) {
  if (m.sites || m.hour != null || m.figures || m.diversion || m.lowPass || m.event === 'chase') return tr(m.description)
  const distance = decimal(m.length / 1000, 1) + ' km'
  if (m.corridor) return distance
  const count = tr(m.unit) + ' · ' + (m.event === 'final' || m.event === 'regroup' ? m.route.length : m.goal)
  return m.kind === 3 || m.flyby ? count : count + ' · ' + distance
}

function statusIcon(status) {
  return `<span role="img" aria-label="${tr(status)}">${icon(status === 'Locked' ? 'lock' : 'check')}</span>`
}

function chapterDetails(s, save, draft, next) {
  const i = draft.region
  const { reached, complete, flights } = chapterState(save.records, i)
  const active = i === next?.region.id
  const story = reached ? tr(chapters[i][1]) : tr('Finish chapter {n} to open this part of the story.', { n: i })
  return `<article class="chapterStory">
    <h2>${reached ? title(i) : tr(regions[i].name)}</h2>
    ${reached ? caption(story) : `<p>${story}</p>`}
    ${reached && openings[i] ? `<button class="secondary" data-watch>${icon('film')}${tr('Watch intro')}</button>` : ''}
    ${reached && complete ? caption(tr(closings[i])) : ''}
    <div class="flightRows">${flights.map((m, j) => {
      const done = !!save.records[m.id]
      if ((!reached || i >= 7 && next && m.id > next.id) && !done) return ''
      return `<div class="flightRow ${m === next ? 'chosen' : done ? 'cleared' : 'locked'}">
        <em>${number(j)}</em><strong>${tr(m.name)}</strong><small>${tr(m.type)}</small>
        <b>${m === next ? tr('Next') : statusIcon(done ? 'Done' : 'Locked')}</b></div>`
    }).join('')}</div>
  </article>
  <article class="flightDetail">
    ${active ? `<div class="briefing">
      <h2>${tr(next.name)}</h2>
      <div class="flightType">${tr('Next flight')} · ${tr(next.type)}</div>
      <div class="radio"><canvas width="200" height="200" data-course="${next.id}" aria-hidden="true"></canvas><b>${icon('sound')}${tr('{region} tower', { region: tr(regions[i].name) })}</b>
      ${caption(`“${call(next)}”`)}<small>${preview(next)}</small></div>
    </div>` : `<h2>${tr(!next ? 'Tour complete' : !reached ? 'Locked' : 'Chapter complete')}</h2>`}
    <div class="flightActions">
      ${active ? `${flightChoices(draft, next)}
        <p class="rewardPlane">${icon('plane')}${tr('Finish to earn {plane}', { plane: fleet[next.id + 3].name })}</p>
        ${tourStart(next.id, s, draft)}`
        : next ? `<button class="primary" data-chapter="${next.region.id}">${tr('Next flight')} · ${tr(next.name)}</button>` : ''}
      ${Object.keys(save.records).length ? `<button class="secondary" data-attack="${flights.find(m => save.records[m.id])?.id ?? ''}">${tr('Replay in Challenges')} ${icon('chevron')}</button>` : ''}
    </div>
  </article>`
}

export function tourPanel(s, save, draft) {
  const records = save.records, next = nextFlight(records)
  const progress = (next ? tr('Chapter {n} of {total}', { n: tourPosition(records) + 1, total: regions.length }) : tr('Tour complete')) +
    ' · ' + Object.keys(records).length + ' / ' + missions.length + ' ' + tr('flights')
  return `${modeHeader('Tour', progress)}
  <div class="campaign">
    <div class="chapters" role="group" aria-label="${tr('Chapters')}">
    ${chapters.map((_, i) => {
      const { reached, complete, finished, flights } = chapterState(records, i)
      const status = reached && complete ? statusIcon('Complete')
        : reached || finished ? finished + ' / ' + flights.length : statusIcon('Locked')
      return `<button class="flightRow ${!reached ? 'locked' : complete ? 'cleared' : ''}" data-chapter="${i}" ${i === draft.region ? 'aria-current="true"' : ''}>
        <em>${i + 1}</em><span>${reached ? `${title(i)}<small>${tr(regions[i].name)}</small>` : tr(regions[i].name)}</span><b>${!reached && finished ? tr('Locked') + ' · ' : ''}${status}</b>
      </button>`
    }).join('')}
    ${next && next.region.id < chapters.length - 1 ? `<button class="secondary" data-chapters aria-expanded="${!!draft.expanded}">${tr('Locked chapters')} ${icon('chevron')}</button>` : ''}</div>
    ${chapterDetails(s, save, draft, next)}
  </div>${modeFooter(draft.mode, draft.shortcut)}`
}

export function raceRegions(records) {
  return regions.filter(r => chapterFlights[r.id].some(m => records[m.id]))
}

export function selectRace(draft, records, region, id) {
  const flights = chapterFlights[region]
  draft.region = region
  draft.id = id ?? (flights.find(m => records[m.id]) ?? flights[0]).id
}

const stat = (name, value) => `<div>${tr(name)}<strong>${value}</strong></div>`
function events(draft) {
  const choice = (id, title) => `<button class="contractRow" data-event="${id}" ${draft.event === id ? 'aria-current="true"' : ''}>
    ${tr(title)}${icon('chevron')}</button>`
  return `<div class="events">
    <label>${tr('Score attack')}</label>
    ${choice('run', 'Flyby Run')}${choice('thermal', 'Thermal climb')}
    <label>${tr('With friends')}</label>
    <button class="contractRow" data-paste>${tr('Paste a challenge link')}${icon('chevron')}</button>
  </div>`
}

function challengeDetail(briefing, actions) {
  return `<div class="briefing">${briefing}</div><div class="flightActions">${actions}</div>`
}

function scoreDetail(s, save, event) {
  if (event === 'run') return challengeDetail(`<h2>${tr('Flyby Run')}</h2>
    <p>${tr('Fly close to oncoming planes. Chain near misses to multiply your score.')}</p>
    <div class="scorecard">${stat('Best', (save[flybyKey(save)] ?? 0) + ' pts')}
      ${stat('Longest streak', '×' + (save[flybyKey(save) + 'Streak'] ?? 0))}</div>`,
    `${powerNotice(fleet[s.plane].glider)}${replaces(s)}<button class="primary" data-run>${tr('Start run')} ${icon('arrow')}</button>`)
  return challengeDetail(`<h2>${tr('Thermal climb')}</h2>
    <p>${tr('Circle in thermals over {region}. How high can you climb in 3 minutes?', { region: tr('Copper Canyon') })}</p>
    <div class="scorecard">${stat('Best', (save[thermalKey(save)] ?? 0) + ' m')}
      ${stat('Glider', fleet[thermalPlane(s.plane, save)].name)}</div>`,
    `${replaces(s)}<button class="primary" data-thermal>${tr('Start climb')} ${icon('arrow')}</button>`)
}

export function pastePanel() {
  return `<h1>${tr('Challenge link')}</h1><label for="challengeLink">${tr('Paste a challenge link')}</label>
    <input id="challengeLink" type="text" inputmode="url" aria-describedby="linkError" autocomplete="off" spellcheck="false">
    <p role="alert" id="linkError"></p>
    <button class="primary" data-check-link>${tr('Open challenge')}</button>
    <button class="secondary" data-panel="challenges">${tr('Back')}</button>`
}

function raceDetail(s, save, draft, record) {
  const m = missions[draft.id]
  const visible = save.records[m.id] || chapterState(save.records, m.region.id).reached && (m.id < 42 || m === nextFlight(save.records))
  const header = visible ? `<h2>${tr(m.name)}</h2><div class="flightType">${tr(m.type)} · ${tr(m.region.name)}</div>`
    : `<h2>${tr('Locked')}</h2>`
  if (!save.records[m.id]) return challengeDetail(
    header + `<p>${tr('Finish this flight in the Tour to unlock time attack.')}</p>`,
    `<button class="primary" data-panel="tour">${tr('Tour')} ${icon('arrow')}</button>`)
  const gold = goldTime(m)
  const oldCourse = record?.time != null && record.courseVersion !== m.courseVersion
  const gap = record?.time == null || oldCourse ? '—' : (record.time <= gold ? '−' : '+') + decimal(Math.abs(record.time - gold), 2) + ' s'
  const ghost = loadGhost(m.id, replayRecord(record))
  const current = record?.previous && loadGhost(m.id, record)
  const previous = record?.time != null && record.model !== modelFor(save.manual)
  const pace = draft.pace === 'best' && (oldCourse || !(record?.previous ? current : ghost)) ? 'gold' : draft.pace
  const scores = `<div class="scorecard">${stat(oldCourse ? 'Previous course' : previous ? 'Previous model' : 'Your best', time(record))}${m.style ? stat('Style', '★ 85%') : m.figures ? stat('Figures matched', '★ ' + m.goal) : stat('Gold time', '★ ' + raceTime(gold)) + stat('To gold', gap)}</div>`
  return challengeDetail(header + scores, `${flightChoices(draft, m)}
    ${ringCourse(m) && !m.team ? option('Ghost', tr({ gold: m.pacer ? 'Pacer' : 'Gold pace', best: 'My best', off: 'Off' }[pace]), 'data-ghost') : ''}
    ${replaces(s)}${start(m.id)}
    <div class="pair">
      ${current ? `<button class="secondary" data-replay="${m.id}" data-current>${tr('Watch best run')}</button>` : ''}
      ${ghost ? `<button class="secondary" data-replay="${m.id}">${tr('Watch best run')}${record.previous ? ' · ' + tr('Previous course') : ''}</button>` : ''}
      ${m.figures || m.style || previous || oldCourse || record?.time == null ? '' : shareButton('flight', m.id, record.time, save.manual)}
    </div>`)
}

export function challengesPanel(s, save, draft) {
  const records = recordsFor(save), available = raceRegions(save.records)
  const canChangeRegion = available.length > 1
  const { reached } = chapterState(save.records, draft.region)
  const flights = chapterFlights[draft.region]
  const locked = flights.some(m => !save.records[m.id])
  const golds = missions.filter(m => !m.figures && !m.style && records[m.id]?.courseVersion === m.courseVersion && records[m.id]?.time < goldTime(m)).length
  const progress = '★ ' + starCount(save.records) + ' / ' + missions.length * 3 + ' · ' +
    golds + ' ' + tr('gold times') + ' · ' + tr(save.manual ? 'Manual' : 'Assisted')
  return `${modeHeader('Challenges', progress)}
    <div class="campaign">${events(draft)}
    <div class="timeAttack">
      <div class="raceHeading">
        <label>${tr('Time attack')}${canChangeRegion ? '' : ' · ' + tr(regions[draft.region].name)}</label>
        ${locked ? `<span id="raceUnlock">${icon('lock')}${tr('Finish in the Tour')}</span>` : ''}
      </div>
      ${canChangeRegion ? `<div class="regionTabs" role="group" aria-label="${tr('Region')}">${available.map(r =>
        `<button data-race-region="${r.id}" aria-pressed="${r.id === draft.region}">${tr(r.name)}</button>`).join('')}</div>` : ''}
      ${flights.map(m => {
        const done = save.records[m.id], record = records[m.id]
        const perfect = record?.courseVersion === m.courseVersion && record?.longest === m.goal
        const label = done || reached && (m.id < 42 || m === nextFlight(save.records)) ? `${tr(m.name)}<small>${tr(m.type)}${perfect ? ' · ' + tr('Perfect') : ''}</small>` : tr('Locked')
        return `<button class="flightRow ${done ? '' : 'locked'}" data-race="${m.id}" ${done ? '' : 'aria-describedby="raceUnlock"'} ${!draft.event && m.id === draft.id ? 'aria-current="true"' : ''}>
          <span>${label}</span>
          ${done ? `<b>${time(record)}</b>${stars(record?.stars ?? 0)}` : `<b>${icon('lock')}</b>`}
        </button>`
      }).join('')}
    </div>
    <article class="flightDetail">${draft.event ? scoreDetail(s, save, draft.event) : raceDetail(s, save, draft, records[draft.id])}</article>
  </div>${modeFooter(draft.mode, draft.shortcut, canChangeRegion)}`
}
