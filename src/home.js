import { tr, language, decimal, coins } from './i18n.js'
import { regions, missions, regionAt } from './world.js'
import { rank, today, liveries } from './deliveries.js'
import { fleet, fleetSize } from './planes.js'
import { lanes } from './flyby.js'
import { flybyKey } from './racing.js'
import { postcards } from './explore.js'
import { lessonOffer } from './school.js'
import { launch } from './flight.js'
import { conditions, dayLength } from './weather.js'
import { brand, icon, fmt } from './hud.js'

const entries = [
  ['continue', 'Continue'],
  ['map', 'Tour'],
  ['deliveries', 'Courier'],
  ['run', 'Challenges'],
  ['school', 'Flight school'],
  ['free', 'Free flight'],
  ['hangar', 'Hangar'],
  ['logbook', 'Pilot'],
  ['settings', 'Settings'],
]

export function flightName(s) {
  return s.lesson ? 'Flight school' : s.unloading ? 'Delivered' : s.delivery ? 'Delivery'
    : s.run ? 'Flyby Run' : missions[s.id]?.name ?? 'Free flight'
}

function locationLine(s) {
  const job = s.delivery
  return job ? tr(regions[job.from].name) + ' → ' + tr(regions[job.to].name) : tr(regionAt(s.x, s.z).name)
}

const progress = (s) => Math.floor(s.progress) + ' / ' + missions[s.id].goal
const detail = (s) => tr(flightName(s)) + ' · ' +
  (missions[s.id] ? tr(missions[s.id].unit) + ' ' + progress(s) : locationLine(s))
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
    ${pause ? '' : `<span class="mouseHint">${tr('Point to preview · Click to select')}</span>
      <span class="touchHint">${tr('Tap to preview · Tap again to select')}</span><span id="offline"></span>`}
  </footer>`
}

export function titleScreen(s) {
  return `${brand}<div class="titleActions">
    <button class="primary" data-continue>
      <kbd class="keyboardHint">${tr('Enter')}</kbd><kbd class="padHint">A / ×</kbd>
      <span class="mouseHint touchHint">${icon('play')}</span>
      <span>${tr('Continue')} · ${detail(s)}</span>
    </button>
    <button class="secondary" data-panel="main">
      <span>${tr('Main menu')}</span>
      <small class="keyboardHint">${tr('Any other key')}</small>
      <small class="padHint">${tr('Any other button')}</small>
    </button></div>
    <footer>English · Français · Español<span id="offline"></span></footer>`
}

export function summary(key, s, save) {
  const { courier, logbook, records } = save
  const plane = ['Aircraft', fleet[s.plane].name]
  const mode = ['Flight mode', tr(save.manual ? 'Manual' : 'Assisted')]
  const cards = ['Postcards', save.cards.length + ' / ' + postcards.length]
  const runways = ['Runways', save.visited.length + ' / ' + regions.length]
  const planes = ['Planes', fleetSize(save) + ' / ' + fleet.length]
  const flights = ['Flights', Object.keys(records).length + ' / ' + missions.length]
  const mission = missions[s.id]
  const sky = conditions(save, {}, s.delivery ?? (s.unloading && (s.lesson?.bill ?? courier.last)))
  const next = missions.find((m) => !records[m.id])
  const pages = {
    continue: [flightName(s), locationLine(s) + ' · ' + plane[1],
      tr(mission?.description ?? (s.lesson ? 'Takeoff & landing' : s.delivery?.cargo ?? (s.run ? 'Near misses' : 'Follow the turquoise diamonds to collect postcards.'))),
      [mission ? [mission.unit, progress(s)] : plane,
        ['Time', fmt(s.delivery?.elapsed ?? s.time + s.penalty)], ['Sky', skyLabel(sky)]], s.lesson ? 'Resume lesson' : 'Resume flight'],
    map: ['Tour', tr('Fly across the islands and earn a plane on each flight.'),
      next ? tr(next.region.name) + ' · ' + tr(next.name) : tr('Tour complete'),
      [flights, ['Regions', regions.length], planes], 'Flight map'],
    deliveries: ['Courier', tr('Carry cargo between islands for coins and promotions.'), tr('Daily contract'),
      [['Deliveries', courier.completed], ['Streak', courier.streak ?? 0], ['Rank', tr(rank(courier).name)]], 'Deliveries'],
    run: ['Flyby Run', tr('Fly close to oncoming planes. Chain near misses to multiply your score.'),
      tr('Starting replaces your current flight.'), [['Best', save[flybyKey(save)] ?? 0], ['Near misses', save.nearMisses], ['Planes', lanes.length]], 'Start flight'],
    school: ['Flight school', tr('You fly takeoff and landing. Your instructor keeps you lined up and waits for your inputs.'), '',
      [['Aircraft', fleet[0].name], ['Distance', decimal(lessonOffer.distance / 1000, 1) + ' km'], ['Par', fmt(lessonOffer.par)]], 'Flight school'],
    free: ['Free flight', tr('Choose your starting point, plane and sky.'), tr('Follow the turquoise diamonds to collect postcards.'),
      [runways, cards, ['Weather', tr(sky.name)]], 'Set up flight'],
    hangar: ['Hangar', tr('Compare aircraft and choose your paint and wing trails.'), '',
      [plane, planes, ['Liveries', courier.owned.length + ' / ' + liveries.length]], 'Hangar'],
    logbook: ['Pilot', tr('Check your logbook, browse postcards and watch replays.'), '',
      [['Air time', fmt(logbook.seconds)], ['Landings', logbook.landings], cards], 'Logbook'],
    settings: ['Settings', tr('Set your language, graphics and sound. Back up your progress.'), '',
      [['Language', language.toUpperCase()], mode, ['Sound', tr(save.audio ? 'On' : 'Off')]], 'Settings'],
  }
  const [title, first, second, stats, button] = pages[key]
  const section = key === 'continue' ? 'Continue' : key === 'run' ? 'Challenges' : 'Main menu'
  const modeName = mission ? (s.targetTime || records[s.id] ? 'Challenge' : 'Tour') : flightName(s)
  return `<label>${tr(section)}${key === 'continue' ? ' · ' + tr(modeName) : ''}</label><h2>${tr(title)}</h2>
    <p>${first} ${second && '<br>' + second}</p><div class="scorecard">${stats.map(([label, value]) =>
      `<div>${tr(label)}<strong>${value}</strong></div>`).join('')}</div>
    <button class="primary" data-open="${key}">${tr(button)} ${icon('arrow')}</button>`
}

const ownedPlanes = save => tr('{count} / {total} planes', { count: fleetSize(save), total: fleet.length })

export function profile(save, stars) {
  const { courier } = save
  return `<div class="profile"><span>${icon('school')}${tr(rank(courier).name)}</span><span>${coins(courier.coins)}</span>
    <span>${ownedPlanes(save)}</span>${stars == null ? '' : `<span aria-label="${tr('Stars')}">★ ${stars}</span>`}</div>`
}

export function mainMenu(s, save, active) {
  const { courier, records } = save
  const stars = Object.values(records).reduce((sum, r) => sum + (r.stars ?? 0), 0)
  const day = today()
  const fresh = courier.playedDay !== day && ![courier.daily, courier.manualBests?.daily, courier.last, s.delivery, save.flight?.delivery]
    .some((job) => job?.day === day)
  const next = missions.find((m) => !records[m.id])
  const owned = ownedPlanes(save)
  const details = [
    detail(s), next ? tr('Chapter {n} of {total}', { n: next.region.id + 1, total: regions.length }) : tr('Tour complete'),
    tr(s.delivery && !s.lesson ? 'Current delivery' : fresh ? 'Daily contract ready' : 'Deliveries'),
    '★ ' + stars + ' / ' + missions.length * 3, tr('1 lesson') + ' · ' + tr('1 min'),
    tr('{count} / {total} postcards', { count: save.cards.length, total: postcards.length }), owned,
    ['Logbook', 'Postcards', 'Replays'].map((text) => tr(text)).join(' · '),
    ['Graphics', 'Sound', 'Language'].map((text) => tr(text)).join(' · '),
  ]
  return `<div class="mast">${brand}
    ${profile(save, stars)}</div>
    <div class="choices" role="group" aria-label="${tr('Main menu')}">
    ${entries.map(([id, text], i) => `<button class="item" data-choice="${id}" aria-pressed="${id === active}">
      ${tr(text)}${id === 'deliveries' && fresh ? '<b>' + tr('New') + '</b>' : ''}<small>${details[i]}</small></button>`).join('')}
    </div>
    <article id="summary" aria-live="polite">${summary(active, s, save)}</article>
    ${hints()}`
}
