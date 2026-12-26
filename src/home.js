import { tr, language, languageNames, coins } from './i18n.js'
import { regions, courseFor, missions, regionAt, types } from './world.js'
import { rank, today, liveries } from './deliveries.js'
import { fleet, fleetSize } from './planes.js'
import { chapterOpening } from './openings.js'
import { nextFlight, starCount } from './tour.js'
import { phaseCall } from './objectives.js'
import { flybyKey } from './racing.js'
import { exploring, postcards } from './explore.js'
import { schoolProgress } from './schoolUI.js'
import { lessonName, completed, syllabus } from './drills.js'
import { launch, flightClock } from './flight.js'
import { conditions, dayLength, pinnedSky } from './weather.js'
import { brand, icon, fmt, ringHint } from './hud.js'

// The third column introduces each mode, on screen and to screen readers.
const entries = [
  ['continue', 'Continue'],
  ['tour', 'Tour', 'Follow the club’s story through nine chapters. Earn a plane on each flight.'],
  ['deliveries', 'Courier', 'Carry cargo between islands for coins and promotions.'],
  ['challenges', 'Challenges', 'Race a friend or try Flyby Run and Thermal climb.'],
  ['school', 'Flight school', 'Master turns, landings and aerobatics. Try the solo circuit.'],
  ['free', 'Free flight', 'Choose your starting point, plane and sky.'],
  ['hangar', 'Hangar', 'Compare aircraft and choose your paint and wing trails.'],
  ['logbook', 'Pilot', 'Check your logbook, browse postcards and watch replays.'],
  ['settings', 'Settings', 'Set your language, graphics and sound. Back up your progress.'],
]

export function flightName(s) {
  return s.lesson ? 'Flight school' : s.unloading ? 'Delivered' : s.delivery ? 'Delivery'
    : s.thermal ? 'Thermal climb' : s.run ? 'Flyby Run' : courseFor(s)?.name ?? 'Free flight'
}

function locationLine(s) {
  const job = s.delivery
  return job ? tr(regions[job.from].name) + ' → ' + tr(regions[job.to].name) : tr(regionAt(s.x, s.z).name)
}

// Free flight has nothing to lose, and a finished flight is already recorded.
export const inProgress = (s) => !s.done && !exploring(s) && (s.time > 0 || !!s.targetTime || !!s.delivery || !!courseFor(s)?.runway)
export const replaces = (s) => inProgress(s) ? `<p class="replaces">${tr('Starting replaces your current flight.')} <strong>${detail(s)}</strong></p>` : ''
export const powerNotice = substitute => substitute
  ? `<p class="minor">${tr('Gliders have no engine. You’ll fly Bluebird.')}</p>` : ''
export function progress(s) {
  const m = courseFor(s)
  if (s.phase === 'final') return tr('Landing')
  if (m.corridor || m.survey || m.arch) return Math.floor(s.progress) + '%'
  if (s.phase === 'chase') return Math.min(10, Math.floor(s.follow)) + ' / 10 s'
  return Math.floor(s.progress) + ' / ' + (m.event === 'final' || m.event === 'cargo' || m.event === 'regroup' ? (m.at ?? m.route.length) : m.goal)
}
const unit = s => s.phase === 'chase' ? 'Seconds' : s.phase === 'final' ? 'Runway' : courseFor(s).unit
const detail = (s) => tr(flightName(s)) + ' · ' +
  (courseFor(s) ? tr(unit(s)) + ' ' + progress(s) : locationLine(s))
export const skyLabel = (sky) => fmt(sky.hour * 60).padStart(5, '0') + ' · ' + tr(sky.name)

// The display flight has its own clock, traffic and sky. Never advance a
// saved race, burn a delivery's time or write scenery poses into its replay.
export function titleFlight() {
  const plane = launch(0)
  const light = (hour) => conditions({ dayTime: dayLength * hour / 24, weatherTime: 0 })
  const day = light(10), dusk = light(18)
  let time = 0
  return (view, dt, main) => {
    if (!view.reducedMotion.matches) time += dt
    const sweep = Math.sin(time * 0.14)
    plane.z = 1100 - 26 * sweep
    plane.time = 0.18 * (1 + sweep)
    view.render(plane, time, dt, main ? dusk : day, 'factory', {
      ready: true, orbit: 0.065 * sweep, lookHeight: 0.025 * Math.sin(time * 0.23),
    })
  }
}

export function hints(pause = false) {
  const keys = (move, select, back, resume) =>
    `<kbd>${move}</kbd>${tr('Move focus')}<kbd>${select}</kbd>${tr('Select')}` +
    (pause ? `<kbd>${resume}</kbd>${tr('Resume')}` : '') +
    `<kbd>${back}</kbd>${tr(pause ? 'Back' : 'Title screen')}`
  return `<footer>
    <span class="keyboardHint">${keys('↑ ↓', tr('Enter'), tr('Esc'), 'P')}</span>
    <span class="padHint">${keys('↕', 'A / ×', 'B / ○', tr('Menu'))}</span>
    ${pause ? '' : '<span id="offline"></span>'}
  </footer>`
}

// A failed save fills this in once the menu is on screen.
const saveError = '<p id="saveError" role="alert"></p>'

// Startup saves the initial position even before a new pilot takes control.
const firstFlight = (s, save) => s.id === 0 && !Object.keys(save.records).length && !!chapterOpening(s, save)

export function titleScreen(s, save) {
  return `<div role="heading" aria-level="1">${brand}</div><div class="titleActions">
    <button class="primary" data-continue>
      <kbd class="keyboardHint">${tr('Enter')}</kbd><kbd class="padHint">A / ×</kbd>
      <span class="mouseHint touchHint">${icon('play')}</span>
      <span>${firstFlight(s, save) ? tr('Start flight') : tr('Continue') + ' · ' + detail(s)}</span>
    </button>
    <button class="secondary" data-panel="main">
      <span>${tr('Main menu')}</span>
      <small class="keyboardHint">${tr('Any other key')}</small>
      <small class="padHint">${tr('Any other button')}</small>
    </button></div>
    ${saveError}
    <footer><div class="languages" role="group" aria-label="${tr('Language')}">${languageNames.map(([id, name]) =>
      `<button data-language="${id}" lang="${id}" aria-pressed="${id === language}">${name}</button>`).join('')}</div>
    <span id="offline"></span></footer>`
}

// Keep keyboard-specific course descriptions out of touch and controller menus.
export function menuHint(s, input, paused = false) {
  const mission = courseFor(s)
  const showCall = paused || (s.phase !== 'eruption' && s.phase !== 'farewell')
  const call = s.phase === 'pass' && mission?.lake ? mission.call : showCall && phaseCall[s.phase]
  if (call) return tr(call)
  if (mission) {
    if (mission.rescue && !s.done) return tr(mission.route[s.progress].hint)
    const action = mission.kind === 2 ? 'roll' : mission.kind === 4 ? 'boost' : ''
    if (action && mission.description === types[mission.kind][1])
      return `<span data-ring-hint="${action}">${ringHint(action, input || 'keyboard')}</span>`
    return tr(mission.description)
  }
  if (s.lesson) return tr(lessonName(s))
  if (s.delivery) return tr(s.delivery.cargo)
  if (s.thermal) return tr('Circle with the birds to climb.')
  if (s.run) return tr('Near misses')
  return tr(paused ? 'Free flight' : 'Follow the turquoise diamonds to collect postcards.')
}

export function summary(key, s, save, input) {
  const { courier, logbook, records } = save
  const plane = ['Aircraft', fleet[s.plane].name]
  const mode = ['Flight mode', tr(save.manual ? 'Manual' : 'Assisted')]
  const cards = ['Postcards', save.cards.length + ' / ' + postcards.length]
  const runways = ['Runways', save.visited.length + ' / ' + regions.length]
  const planes = ['Planes', fleetSize(save) + ' / ' + fleet.length]
  const flights = ['Flights', Object.keys(records).length + ' / ' + missions.length]
  const mission = courseFor(s)
  const modeName = mission && !s.lesson ? tr(s.targetTime || records[s.id] ? 'Challenge' : 'Tour') : ''
  const sky = conditions(save, {}, pinnedSky(s, save))
  const next = nextFlight(records)
  const about = tr(entries.find(([id]) => id === key)[2] ?? '')
  const firstVisit = firstFlight(s, save)
  const pages = {
    continue: [flightName(s), [modeName, locationLine(s), mission && plane[1]].filter(Boolean).join(' · '),
      menuHint(s, input),
      [mission && !firstVisit ? [unit(s), progress(s)] : plane,
        ['Time', fmt(flightClock(s))], ['Sky', skyLabel(sky)]], firstVisit ? 'Start flight' : s.lesson ? 'Resume lesson' : 'Resume flight'],
    tour: ['Tour', about,
      next ? tr(next.region.name) + ' · ' + tr(next.name) : tr('Tour complete'),
      [flights, ['Regions', regions.length], planes], 'Tour'],
    deliveries: ['Courier', about, tr('Daily contract'),
      [['Deliveries', courier.completed], ['Streak', courier.streak ?? 0], ['Rank', tr(rank(courier).name)]], 'Deliveries'],
    challenges: ['Challenges', about, '',
      [flights, ['Stars', starCount(records)], ['Flyby Run', save[flybyKey(save)] ?? 0]], 'Challenges'],
    school: ['Flight school', about, '',
      [['Aircraft', fleet[0].name], ['Lessons', completed(save) + ' / ' + syllabus.length], ['Flight mode', tr('Assisted')]], 'Flight school'],
    free: ['Free flight', about, tr('Follow the turquoise diamonds to collect postcards.'),
      [runways, cards, ['Weather', tr(s.thermal ? conditions(save).name : sky.name)]], 'Set up flight'],
    hangar: ['Hangar', about, '',
      [plane, planes, ['Liveries', courier.owned.length + ' / ' + liveries.length]], 'Hangar'],
    logbook: ['Pilot', about, '',
      [['Air time', fmt(logbook.seconds)], ['Landings', logbook.landings], cards], 'Logbook'],
    settings: ['Settings', about, '',
      [['Language', language.toUpperCase()], mode, ['Sound', tr(save.audio ? 'On' : 'Off')]], 'Settings'],
  }
  const [title, first, second, stats, button] = pages[key]
  return `<h2>${tr(title)}</h2>
    <p>${first} ${second && '<br>' + second}</p><div class="scorecard">${stats.map(([label, value]) =>
      `<div>${tr(label)}<strong>${value}</strong></div>`).join('')}</div>
    <button class="primary" data-open="${key}">${tr(button)} ${icon('arrow')}</button>`
}

export const ownedPlanes = save => tr('{count} / {total} planes', { count: fleetSize(save), total: fleet.length })

export function profile(save, stars = starCount(save.records)) {
  const { courier } = save
  return `<div class="profile"><span>${icon('school')}${tr(rank(courier).name)}</span><span>${coins(courier.coins)}</span>
    <span>${ownedPlanes(save)}</span><span aria-label="${tr('Stars')}">★ ${stars}</span></div>`
}

export function modeFooter(mode, shortcut = false, canChangeRegion = false) {
  const move = mode === 'tour' ? 'Choose chapter' : mode === 'challenges' ? 'Choose flight' : 'Move focus'
  const selectAction = mode === 'free' ? 'Fly · Select' : 'Select'
  const keys = (select, back) =>
    (mode === 'free' || canChangeRegion ? `<kbd>← →</kbd>${tr(mode === 'free' ? 'Change option' : 'Region')}` : '') +
    `<kbd>↑ ↓</kbd>${tr(move)}<kbd>${select}</kbd>${tr(selectAction)}
    <kbd>${back}</kbd>${tr(shortcut ? 'Back' : 'Main menu')}`
  return `<footer>
    <span class="keyboardHint">${keys(tr('Enter'), tr('Esc'))}</span>
    <span class="padHint">${keys('A / ×', 'B / ○')}</span>
  </footer>`
}

export function backButton(panel) {
  const label = { main: 'Main menu', logbook: 'Pilot', settings: 'Settings', hangar: 'Hangar', free: 'Free flight', tour: 'Tour', challenges: 'Challenges' }[panel]
  return `<button class="backMain" data-panel="${panel}">${icon('arrow')}${tr(label ?? 'Back to my flight')}</button>`
}

export function modeHeader(title, progress = '', back = 'main') {
  return `<header>
    ${backButton(back)}
    <h1>${tr(title)}</h1>${progress && `<span>${progress}</span>`}
  </header>`
}

export function mainMenu(s, save, active, input) {
  const { courier, records } = save
  const stars = starCount(records)
  const day = today()
  const fresh = courier.playedDay !== day && ![courier.daily, courier.manualBests?.daily, courier.last, s.delivery, save.flight?.delivery]
    .some((job) => job?.day === day)
  const next = nextFlight(records)
  const owned = ownedPlanes(save)
  const firstVisit = firstFlight(s, save)
  const details = [
    firstVisit ? tr(flightName(s)) : detail(s), !Object.keys(records).length ? tr('Fly the story and earn planes')
      : next ? tr('Chapter {n} of {total}', { n: next.region.id + 1, total: regions.length }) : tr('Tour complete'),
    tr(s.delivery && !s.lesson ? 'Current delivery' : fresh ? 'Daily contract ready' : 'Deliveries'),
    stars ? '★ ' + stars + ' / ' + missions.length * 3 : tr('Race friends or chase scores'), schoolProgress(save),
    save.cards.length ? tr('{count} / {total} postcards', { count: save.cards.length, total: postcards.length })
      : tr('Explore and collect postcards'), owned,
    ['Logbook', 'Postcards', 'Replays'].map((text) => tr(text)).join(' · '),
    ['Graphics', 'Sound', 'Language'].map((text) => tr(text)).join(' · '),
  ]
  return `<div class="mast"><h1 class="unseen">${tr('Main menu')}</h1>${brand}
    ${profile(save, stars)}</div>
    <div class="choices" role="group" aria-label="${tr('Main menu')}">
    ${entries.map(([id, text, about], i) => `<button class="item" data-choice="${id}" ${id === active ? 'aria-current="true"' : ''}
      ${about ? `aria-describedby="about-${id}"` : ''}>
      ${tr(id === 'continue' && firstVisit ? 'Start flight' : text)}${id === 'deliveries' && fresh ? '<b>' + tr('New') + '</b>' : ''}<small>${details[i]}</small></button>`).join('')}
    </div>
    <div hidden>${entries.filter((entry) => entry[2]).map(([id, , about]) => `<span id="about-${id}">${tr(about)}</span>`).join('')}</div>
    <article id="summary">${summary(active, s, save, input)}</article>
    ${saveError}
    ${hints()}`
}
