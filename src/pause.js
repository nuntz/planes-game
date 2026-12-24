import { tr, language, languageNames } from './i18n.js'
import { fleet } from './planes.js'
import { courseFor, regions, regionAt } from './world.js'
import { times, weatherPresets, conditions, pinnedSky } from './weather.js'
import { flightClock } from './flight.js'
import { ringCourse } from './racing.js'
import { icon, fmt } from './hud.js'
import { flightName, menuHint, hints, skyLabel, progress as flightProgress } from './home.js'

const sections = [
  ['flight', 'Flight', 'plane'],
  ['weather', 'Weather', 'sun'],
  ['tuning', 'Controls', 'pad'],
  ['settings', 'Settings', 'settings'],
]

const devices = [
  ['keyboard', 'Keyboard'],
  ['mouse', 'Mouse'],
  ['gamepad', 'Controller'],
  ['touch', 'Touch'],
]

const skies = {
  Dawn: ['#7764bc', '#ffb783', '#ffedd2', '#755f9d', '#4e477e', '#ef998c', 43],
  Day: ['#278de7', '#96eaff', '#fff2ad', '#4194be', '#158386', '#30beda', 23],
  Sunset: ['#b35595', '#ffa363', '#ffe38c', '#b1546d', '#6c3e66', '#ef805e', 45],
  Night: ['#122356', '#516ab1', '#edfbff', '#394784', '#232c63', '#334f96', 25],
}

// Reuse the island horizon for the current plane and the four time presets.
function horizon(phase) {
  const [top, bottom, light, far, near, sea, y] = skies[phase]
  const night = phase === 'Night'
  const sun = y > 40 ? '33%' : '49%'
  const glow = y > 40 ? '52%' : '77%'
  return `<svg class="horizon" viewBox="0 0 160 80" preserveAspectRatio="none" aria-hidden="true"
    style="background:radial-gradient(circle closest-side at 70% ${y * 1.25}%, ${light} ${sun}, ${light}30 ${sun} ${glow}, transparent ${glow}),linear-gradient(${top},${bottom} 78%)">
    ${night ? '<path stroke="#fff" stroke-width="2" d="M14 25h1m10-15h1m18 12h1m22 7h1m6-15h1m61-4h1m10 17h1"/>' : ''}
    <path fill="#fff" opacity="${night ? 0.1 : 0.8}" d="M-3 31q6-7 14-6q7-14 19-6q6-2 11 6q8-1 14 6zm129 8q5-7 11-5q7-13 17-5q6-2 13 10z"/>
    <path fill="${far}" d="M0 50l34-13 14 6 14-6 37 21 29-13 12 2 20-13v31H0z"/>
    <path fill="${sea}" d="M0 60h160v20H0z"/>
    <path fill="${light}" opacity=".7" d="M85 61h53v1H85zm11 4h26v1H96zm7 5h15v1h-15zm7 5h12v1h-12z"/>
    <path fill="${near}" d="M0 33l22 7 15 12 18 2 24 12H0zm160 17-29 12h29z"/>
    <path fill="#08274d" opacity=".45" d="M0 53l29 7 19 12H0zm160 9-12 4-14 14h26z"/>
  </svg>`
}

function resume(s) {
  return `<button class="primary" data-panel="">${icon('play')}${tr(s.lesson ? 'Resume lesson' : 'Resume flight')}</button>`
}

export const inputLabel = input => tr(devices.find(([key]) => key === input)?.[1] ?? 'Keyboard')

function flight(s, sky, camera, input) {
  const mission = courseFor(s)
  const job = s.delivery
  const region = job ? regions[job.to] : regionAt(s.x, s.z)
  const progress = mission ? flightProgress(s) : s.thermal ? s.thermal.gain + ' m' : ''
  const retry = s.lesson
    ? `<button data-lesson>${tr('Restart lesson')}</button><button data-leave>${tr('Leave lesson')}</button>`
    : mission
      ? `<button data-retry>${tr('Retry leg · +4 s')}</button><button data-launch="${s.id}">${tr('Restart flight')}</button>`
      : `<button data-retry>${tr(s.run || s.thermal ? 'Restart run' : job?.id ? 'Recover · +4 s' : 'Recover')}</button>`
  const row = (key, label, value) => `<button class="item" data-section="${key}">${tr(label)}
    <small>${value}</small>${icon('chevron')}</button>`
  return `<header><div><label>${tr(region.name)}${mission ? ' · ' + tr(mission.type) : ''}</label>
    <h1>${tr('Paused')}</h1></div><b>${fmt(flightClock(s))}</b></header>
    <div class="currentFlight">
      <div class="flightArt"><div id="aircraft" aria-hidden="true"></div>
        <div><h2>${tr(flightName(s))}</h2><small>${fleet[s.plane].name} · ${menuHint(s, input, true)}</small></div><b>${progress}</b>
      </div>
      ${resume(s)}
      ${s.unloading || (!s.lesson && job && !job.departed) ? '' : `<div class="retryActions">${retry}</div>`}
      <div class="retryActions">
        <button data-camera>${tr('Camera')} · <span>${tr(camera)}</span></button>
        <button data-photo>${tr('Photo mode')}</button>
      </div>
      <div class="routes">
        ${row('weather', 'Weather', skyLabel(sky))}
        ${row('tuning', 'Controls', inputLabel(input))}
        ${row('settings', 'Settings', [tr('Graphics'), tr('Sound'), tr('Language')].join(' · '))}
      </div>
      <button class="secondary" data-panel="main" aria-describedby="saveHint">${icon('arrow')}${tr('Quit to main menu')}</button>
      <small id="saveHint" role="status">${tr('Your flight is saved. Pick it up again with Continue.')}</small>
    </div>${hints(true)}`
}

const symbols = { Clear: 'sun', Breeze: 'breeze', Showers: 'rain', Mist: 'mist', Squall: 'storm' }
function weather(s, sky, contract) {
  const locked = contract?.id ? 'disabled' : ''
  return `<div class="skyChoices">
    ${locked ? `<p class="lockNote">${icon('lock')}${tr(contract.id === 'tour' ? 'Tour' : s.lesson ? 'Flight school' : s.thermal ? 'Thermal climb' : 'Contract weather')} · ${tr(contract.condition)}</p>` : ''}
    <h2>${tr('Time of day')}</h2>
    <div class="conditions"><div role="group" aria-label="${tr('Time of day')}">
      ${Object.entries(times)
        .map(
          ([name, hour]) => `<button ${locked} data-hour="${hour}" aria-pressed="${sky.phase === name}">
        ${horizon(name)}${tr(name)}</button>`,
        )
        .join('')}
    </div></div>
    <h2>${tr('Weather')}</h2>
    <div class="conditions"><div role="group" aria-label="${tr('Weather')}">
      ${weatherPresets
        .map(([i, name]) => `<button ${locked} data-weather="${i}" aria-pressed="${sky.name === name}">${icon(symbols[name])}${tr(name)}</button>`)
        .join('')}
    </div></div>
    ${resume(s)}
  </div>`
}

const toggle = [
  ['on', 'On'],
  ['off', 'Off'],
]
function row(key, title, value, choices, tag = 'span') {
  const isLanguage = key === 'language'
  return `<div class="conditions pitch${choices === toggle ? ' toggle' : ''}">
    <${tag} id="${key}Label">${tr(title)}</${tag}>
    <div role="group" aria-labelledby="${key}Label">
      ${choices.map(([id, label]) => `<button data-${key}="${id}" ${isLanguage ? `lang="${id}"` : ''} aria-pressed="${id === value}">${isLanguage ? label : tr(label)}</button>`).join('')}
    </div></div>`
}

export function settings(s, save, hasGhost, home = false) {
  const general = `
    ${row('language', 'Language', language, languageNames)}
    ${row('quality', 'Graphics', save.quality, [
      ['auto', 'Auto'],
      ['low', 'Light'],
      ['high', 'High'],
    ])}
    ${row('edgeblur', 'Edge blur', save.edgeBlur === false ? 'off' : 'on', toggle)}`
  const flightOptions = `
    ${row('flightpath', 'Flight path marker', save.flightPath === false ? 'off' : 'on', toggle)}
    ${row('runway', 'Flight mode', save.manual ? 'manual' : 'assist', [['assist', 'Assisted'], ['manual', 'Manual']])}`
  const sound = `
    ${row('audio', 'Sound', save.audio ? 'on' : 'off', toggle, home ? 'h2' : 'span')}
    <div class="soundOptions">
      <small role="status">${tr('Muted while Sound is off.')}</small>
      ${row('vario', 'Audio variometer', save.vario === false ? 'off' : 'on', toggle)}
      <small>${tr('The variometer beeps as your glider climbs.')}</small>
      ${row('music', 'Music', save.music ? 'on' : 'off', toggle)}
    </div>`
  const course = courseFor(s)
  const ghost = ringCourse(course) && !course.team
    ? row('pace', 'Ghost plane', save.pace === 'best' && !hasGhost ? 'gold' : save.pace, [
      ['gold', course.pacer ? 'Pacer' : 'Gold pace'],
      ...(hasGhost ? [['best', 'My best']] : []),
      ['off', 'Off'],
    ]) + (course.pacer ? '' : `<small>${tr('Gold pace shows a ghost flying the gold time.')}</small>`) : ''
  const display = `
    <div class="conditions pitch platform" id="displayOptions" hidden>
      ${home ? '' : `<span>${tr('Display')}</span>`}<div>
        <button id="fullscreen" hidden></button>
        <button id="install" hidden>${icon('download')}${tr('Install app')}</button>
      </div>
    </div>`
  const backupStatus = `<div id="backupStatus" role="status">${tr('Export a file before clearing browser data or changing devices.')}</div>`
  const backup = `
    ${home ? `<h2>${tr('Backup')}</h2>${backupStatus}` : ''}
    <div class="conditions pitch platform">
      ${home ? '' : `<span>${tr('Backup')}</span>`}<div>
        <button id="exportSave">${icon('download')}${tr('Export save')}</button>
        <button id="importSave">${icon('upload')}${tr('Import save')}</button>
        <input id="backupFile" type="file" accept=".json,application/json" hidden>
      </div>
    </div>
    ${home ? '' : backupStatus}
    <button id="recoverSave" class="secondary" hidden>${icon('upload')}${tr('Import from planes-game.ca')}</button>`
  const app = `
    <button id="reviewUpdate" class="secondary" hidden>${icon('download')}${tr('Update available')}</button>
    <div id="offline" role="status"></div>
    <a class="repo" href="https://github.com/nuntz/planes-game" target="_blank" rel="noopener noreferrer" aria-label="${tr('View on GitHub (opens in a new tab)')}">
      ${icon('github')} ${tr('View on GitHub')} ${icon('external')}
    </a>`

  if (!home) return `<div class="preferences">
    ${general}${flightOptions}${sound}${ghost}${display}${backup}${resume(s)}${app}
  </div>`
  return `<article class="preferences">
    <div><h2>${tr('Game')}</h2>${general}${display}</div>
    <div><h2>${tr('Flight')}</h2>${flightOptions}${ghost}
      <button class="secondary" data-panel="tuning">${tr('Controls')} ${icon('chevron')}</button></div>
    <div>${sound}</div>
    <div>${backup}</div>
  </article>
  <div class="appInfo">${app}</div>`
}

function bindingList(pairs) {
  return (
    '<div class="keys">' +
    pairs.map(([key, name]) => `<span><kbd>${tr(key)}</kbd>${tr(name)}</span>`).join('') +
    '</div>'
  )
}

const mouseBindings = [
  ['Left', 'Steer'],
  ['Right', 'Boost'],
  ['Middle', 'Brake'],
  ['Wheel ↑ / ↓', 'Roll left / right'],
  ['Alt + drag', 'Look around'],
  ['Release', 'Level out'],
]
export function tuning(s, save, device, home = false) {
  const gliding = fleet[s.plane].glider && !s.parked && !s.takeoff
  const bindings = pairs => bindingList(pairs.filter(([, label]) => !gliding || label !== 'Boost'))
  const settings = save.controls
  const option = (key, title, choices) => `<div class="conditions pitch">
    <span>${tr(title)}</span><div role="group" aria-label="${tr(title)}">
    ${choices.map(([value, label]) => `<button data-setting="${key}" data-value='${JSON.stringify(value)}' aria-pressed="${settings[key] === value}">${tr(label)}</button>`).join('')}
    </div></div>`
  const pitch = [
    [false, 'Up to climb'],
    [true, 'Down to climb'],
  ]
  const tabs = `<div class="conditions devices"><div role="group" aria-label="${tr('Input settings')}">
    ${devices.map(([name, title]) => `<button data-device="${name}" aria-pressed="${name === device}">${tr(title)}</button>`).join('')}
  </div></div>`
  function content() {
    if (device === 'keyboard')
      return `
      ${row('climb', 'Keyboard pitch', save.climbKey, [
        ['W', 'W or ↑ to climb'],
        ['S', 'S or ↓ to climb'],
      ])}
      ${bindings([
        ['WASD', 'Steer'],
        ['Shift', 'Boost'],
        ['Space', 'Brake'],
        ['Q / E', 'Roll'],
        ['K', 'Loop'],
        ['U', 'Immelmann'],
        ['C', 'Camera'],
        ['G', 'Floatplane wheels (Manual)'],
        ['V', 'Photo mode'],
        ['I', 'Instant replay'],
        [
          'R',
          s.lesson ? 'Restart lesson' : s.run || s.thermal ? 'Restart run' : s.id === -1 ? 'Recover' : 'Retry leg +4s',
        ],
        ...(s.lesson
          ? []
          : [
              ...(courseFor(s) ? [['Shift + R', 'Restart flight']] : []),
              ['M / H', 'Tour · Hangar'],
              ...(s.run || s.thermal ? [] : [['J', 'Postcards']]),
            ]),
        ['F', 'Sound'],
        ['P / Esc', 'Pause · Resume'],
      ])}
      ${language === 'fr' ? '<p>Sur clavier AZERTY, utilisez ZQSD pour piloter, A et E pour les tonneaux et la virgule pour la carte.</p>' : ''}`
    if (device === 'touch' && gliding)
      return `<p>${tr('Drag the stick to steer. Tap Loop or hold Brake and tap Roll for an Immelmann.')}</p>`
    if (device === 'touch')
      return `<p>${tr('Drag the stick to steer and climb. Use the buttons on the right to brake, boost and roll.')}</p>
      <p>${tr('Hold Boost and tap Roll for a loop. Hold Brake and tap Roll for an Immelmann.')}</p>
      <div class="touchDiagram" aria-hidden="true"><i>${icon('compass')}</i>${icon('brake')}${icon('roll')}${icon('boost')}</div>
      <p>${tr('Swipe across the sky to look around. Tap the clock to change the weather.')}</p>`
    if (device === 'mouse')
      return `<p>${tr('Drag from anywhere in the sky. The farther you move, the harder you turn. Release to level out.')}</p>
      ${option('mouseMode', 'Left button', [
        ['drag', 'Hold'],
        ['toggle', 'Toggle'],
        ['look', 'Look only'],
      ])}
      ${option('mouseRange', 'Sensitivity', [
        [165, 'Fine'],
        [115, 'Balanced'],
        [75, 'Fast'],
      ])}
      ${option('mouseInvert', 'Mouse pitch', pitch)}
      <p>${tr('Toggle lets you click once to set the stick center, then click again to release it. Look only restores drag-to-look and disables mouse flight actions.')}</p>
      <p>${tr('Hold Alt and scroll up for a loop or down for an Immelmann.')}</p>
      ${bindings(mouseBindings)}
`
    return `<div class="padTest"><div><strong id="padStatus"></strong><p>${tr('Test the left stick here. Use the D-pad to change settings.')}</p></div>
        <div class="padScope"><i id="padPreview"></i></div>
      </div>
      ${option('deadZone', 'Dead zone', [
        [0.08, '8%'],
        [0.15, '15%'],
        [0.25, '25%'],
      ])}
      ${option('padCurve', 'Response', [
        [0.75, 'Fine'],
        [0.45, 'Balanced'],
        [0, 'Direct'],
      ])}
      ${option('padInvert', 'Stick pitch', pitch)}
      ${option('rumble', 'Vibration', [
        [true, 'On'],
        [false, 'Off'],
      ])}
      ${bindings([
        ['Left stick', 'Steer'],
        ['Right stick', 'Look around'],
        ['RT / R2', 'Boost'],
        ['LT / L2', 'Brake'],
        ['LB / L1', 'Roll left'],
        ['RB / R1', 'Roll right'],
        ['L3', 'Loop'],
        ['R3', 'Immelmann'],
        ['A / ×', 'Fly · Select'],
        ['B / ○', 'Back'],
        ['X / □', s.thermal || s.run ? 'Restart run' : 'Retry leg'],
        ['Y / △', 'Camera'],
        ['← / →', 'Tour · Hangar'],
        ...(s.run || s.thermal ? [] : [['↑', 'Postcards']]),
        ['↓', 'Floatplane wheels (Manual)'],
        ['Menu', 'Pause · Resume'],
        ['D-pad', 'Move focus'],
      ])}
`
  }
  return `<div class="controlsPage">${tabs}${content()}${home ? `<button class="primary" data-panel="settings">${tr('Settings')} ${icon('arrow')}</button>` : resume(s)}</div>`
}

export function pauseMenu(s, save, active, device, hasGhost, camera = 'Chase') {
  const contract = pinnedSky(s, save)
  const sky = conditions(save, {}, contract)
  const lost = `<p id="padLost" role="status" hidden>${tr('Controller disconnected. Reconnect it or resume with another input.')}</p>`
  if (active === 'flight') return lost + flight(s, sky, camera, device)
  const content =
    active === 'tuning'
      ? tuning(s, save, device)
      : active === 'weather'
        ? weather(s, sky, contract)
        : settings(s, save, hasGhost)
  return `<div class="pauseTabs" role="group" aria-label="${tr('Pause menu')}">
    ${sections.map(([name, label, glyph]) => `<button data-section="${name}" aria-pressed="${name === active}">${icon(glyph)}${tr(label)}</button>`).join('')}
  </div>
  ${lost}${content}`
}
