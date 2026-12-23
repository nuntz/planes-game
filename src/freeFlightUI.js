import { tr } from './i18n.js'
import { regions, regionAt, islands, height, waterLevel } from './world.js'
import { fleet } from './planes.js'
import { conditions, forecast, times, weatherPresets } from './weather.js'
import { solarHeating, surfaceHeating } from './cloudBanks.js'
import { exploring, landmarks, visitors, postcards } from './explore.js'
import { profile } from './home.js'
import { $, icon } from './hud.js'

// Keep the precise clocks, including an ongoing front, until a preset is chosen.
export function setupFlight(s, { dayTime, weatherTime, resumeWind }) {
  return { plane: s.plane, region: regionAt(s.x, s.z).id, here: false, dayTime, weatherTime, resumeWind }
}

// Sample the island centres, not the sea between them. This describes potential
// lift over land, before the local cloud's altitude and activity are known.
export function thermalHint(region, sky) {
  const heating = solarHeating(sky)
  if (!heating) return 'None at night'
  const sites = islands.filter(([x, z]) => regionAt(x, z).id === region)
  const surface = sites.reduce((sum, [x, z]) => {
    const y = height(x, z)
    return sum + surfaceHeating(x, y, z, waterLevel(x, z, y))
  }, 0) / sites.length
  const strength = heating * surface
  return strength >= 0.65 ? 'Strong over sunlit land' : strength >= 0.3 ? 'Moderate over land'
    : surface < 0.3 ? 'Weak over snow' : 'Weak over land'
}

function discoveries(id, save) {
  const card = landmarks[id]
  const missing = visitors.filter(p => !save.cards.includes(p.id))
  const skies = new Map()
  for (const p of missing) {
    const sky = { fair: 'Fair skies', dark: 'Night', wet: 'Daytime rain' }[p.when] ?? 'Any sky'
    skies.set(sky, (skies.get(sky) ?? 0) + 1)
  }
  const row = (name, done, status, clue = '') =>
    `<div><span>${tr(name)}</span>${status && `<b class="${done ? 'found' : ''}">${status}</b>`}${clue && '<small>' + clue + '</small>'}</div>`
  const visited = save.visited.includes(id)
  const collected = save.cards.includes(card.id)
  const landed = save.logbook.nights.includes(id)
  return `<h2>${tr(regions[id].name)}</h2>
    ${row('Runway', visited, visited ? tr('Visited · Plane earned') : '', visited ? '' : tr('Fly over a runway below 110 m to earn a plane'))}
    ${row('Landmark postcard', collected, collected ? tr('Collected') : '', collected ? '' : tr(card.hint))}
    ${row('Chance encounters', !missing.length, tr('{count} / {total} collected', { count: visitors.length - missing.length, total: visitors.length }),
      [...skies].map(([name, n]) => tr(name) + ' ×' + n).join(' · '))}
    ${row('Night landing', landed, tr(landed ? 'Done' : 'Not yet'))}`
}

function group(label, key, options) {
  return `<div class="conditions">${tr(label)}<div role="group" aria-label="${tr(label)}">
    ${options.map(([value, name]) => `<button data-${key}="${value}">${tr(name)}</button>`).join('')}
  </div></div>`
}

export function footer(mode = 'free', shortcut = false) {
  const move = mode === 'tour' ? 'Choose chapter' : mode === 'challenges' ? 'Choose flight' : 'Move focus'
  const keys = (select, back) =>
    (mode === 'tour' ? '' : `<kbd>← →</kbd>${tr(mode === 'free' ? 'Change option' : 'Region')}`) +
    `<kbd>↑ ↓</kbd>${tr(move)}<kbd>${select}</kbd>${tr(mode === 'free' ? 'Fly · Select' : 'Start flight')}
    <kbd>${back}</kbd>${tr(shortcut ? 'Back' : 'Main menu')}`
  return `<footer>
    <span class="keyboardHint">${keys(tr('Enter'), tr('Esc'))}</span>
    <span class="padHint">${keys('A / ×', 'B / ○')}</span>
    <span class="mouseHint">${tr('Click to select')}</span>
    <span class="touchHint">${tr('Tap to select')}</span>
  </footer>`
}

export function modeHeader(save, title, progress) {
  return `<header>
    <button class="backMain" data-panel="main">${icon('arrow')}${tr('Main menu')}</button>
    <h1>${tr(title)}</h1><span>${progress}</span>
    ${profile(save, title === 'Tour' ? null : undefined)}
  </header>`
}

export function skyOptions() {
  return group('Time of day', 'hour', Object.entries(times).map(([name, hour]) => [hour, name])) +
    group('Weather', 'weather', weatherPresets)
}

export function freePanel(draft, s, save, chart) {
  const plane = fleet[draft.plane]
  const counts = tr('{count} / {total} postcards', { count: save.cards.length, total: postcards.length }) +
    ' · ' + save.visited.length + ' / ' + regions.length + ' ' + tr('runways')
  return `${modeHeader(save, 'Free flight', counts)}
  <div class="freeColumns">
    <article class="where">${chart}<div><h2 id="destination"></h2>${tr('Choose where to start')}</div></article>
    <article>
      <div class="planeChoice"><div id="aircraft"></div>
        <div><label>${tr(plane.type)} · ${tr('No.')} ${plane.number}</label><h2>${plane.name}</h2>
        <button class="secondary" data-panel="hangar">${tr('Change plane')}</button></div>
      </div>
      ${group('Start', 'here', [[0, 'Fly there'], [1, 'Where I am']])}
      ${skyOptions()}
      <div class="lift">${tr('Thermals')} <b id="thermal" aria-live="polite"></b></div>
    </article>
    <article>
      <label>${tr('To discover')}</label><div id="discover" aria-live="polite"></div>
      <p>${tr(exploring(s) ? 'Follow the turquoise diamonds to collect postcards.' : 'Starting replaces your current flight.')}</p>
      <button class="primary" data-fly>${tr('Fly')} ${icon('arrow')}</button>
      <button class="secondary" data-panel="album">${tr('Postcard album')}</button>
    </article>
  </div>${footer()}`
}

// Leave the canvas, aircraft and focused control mounted between selections.
export function refreshSetup(draft, save) {
  const { region, here } = draft
  const sky = conditions(draft)
  const root = $('overlay')
  if ($('destination')) root.querySelector('[data-here="0"]').textContent = tr(save.visited.includes(region) ? 'On the runway' : 'Fly there')
  for (const button of root.querySelectorAll('[role=group] button')) {
    const data = button.dataset
    const active = 'region' in data ? +data.region === region : 'here' in data ? (data.here === '1') === here
      : 'hour' in data ? +data.hour === times[sky.phase] : forecast[data.weather].name === sky.name
    button.setAttribute('aria-pressed', String(active))
  }
  if (!$('destination')) return
  $('destination').textContent = tr(regions[region].name)
  $('thermal').textContent = tr(thermalHint(region, sky))
  $('discover').innerHTML = discoveries(region, save)
}
