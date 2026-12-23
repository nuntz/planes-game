import { collected } from './logbook.js'
import { tr, language, coins } from './i18n.js'
import { fleet, fleetSize, flybyGoal } from './planes.js'
import { regionAt, missions, regions } from './world.js'
import { postcards } from './explore.js'
import { instructions } from './courierMenus.js'
import { times, forecast, conditions } from './weather.js'
import { ringCourse, flybyKey } from './racing.js'
import { icon } from './hud.js'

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

function flight(s, save, sky, camera) {
  const mission = missions[s.id]
  const job = s.delivery
  const title = s.unloading
    ? 'Delivered'
    : s.lesson
      ? 'Flight school'
      : job
        ? 'Delivery'
        : s.run
          ? 'Flyby Run'
          : mission?.name || 'Free flight'
  const region = job ? regions[job.to] : regionAt(s.x, s.z)
  const hint = s.unloading
    ? tr('Braking · Unloading cargo')
    : s.lesson
      ? tr('You fly takeoff and landing. Your instructor keeps you lined up and waits for your inputs.')
      : job
        ? instructions(job)
        : s.run
          ? tr(
              'Pass within 10 m to refill half your boost. Chain close passes for up to ×5. Five near misses unlock Sundog.',
            )
          : mission
            ? tr(mission.description) + (ringCourse(mission) ? ' ' + tr('Follow the arrow through the arcs to recharge boost.') : '')
            : s.field >= 0
              ? tr('Fly over a runway below 110 m to earn a plane')
              : tr('Follow the turquoise diamonds to collect postcards.')
  const flybyProgress =
    save.nearMisses >= flybyGoal
      ? save[flybyKey(save)]
        ? tr('Best') + ' · ' + save[flybyKey(save)] + ' pts'
        : tr('{count} near misses', { count: save.nearMisses })
      : tr('{progress} for Sundog', { progress: save.nearMisses + '/' + flybyGoal })
  const progress = mission ? Math.floor(s.progress) + ' / ' + mission.goal : ''
  const retry = s.lesson
    ? `<button data-lesson>${tr('Restart lesson')}</button><button data-leave>${tr('Leave lesson')}</button>`
    : mission
      ? `<button data-retry>${tr('Retry leg · +4 s')}</button><button data-launch="${s.id}">${tr('Restart flight')}</button>`
      : `<button data-retry>${tr(s.run ? 'Restart run' : job?.id ? 'Recover · +4 s' : 'Recover')}</button>`
  const link = (panel, glyph, title, detail) => `<button data-panel="${panel}">
    <i>${icon(glyph)}</i><span>${tr(title)}</span><small>${detail}</small>${icon('chevron')}</button>`
  const wallet = save.courier
  return `<div class="flightHome${s.lesson ? ' training' : ''}">
    <div class="currentFlight">
      <div class="flightArt">${horizon(sky.phase)}<div id="aircraft" aria-hidden="true"></div>
        <span>${icon('pin')}${tr(region.name)}</span>
      </div>
      <h2>${tr(title)} <small>${fleet[s.plane].name}</small>${progress ? `<b>${progress}</b>` : ''}</h2>
      <p>${hint}</p>
      ${resume(s)}
      <div class="retryActions cameraActions">
        <button data-camera>${icon('eye')}${tr(camera)}</button>
        <button data-photo>${icon('camera')}${tr('Photo mode')}</button>
      </div>
      ${s.unloading || (!s.lesson && job && !job.departed) ? '' : `<div class="retryActions">${retry}</div>`}
    </div>
    ${
      s.lesson
        ? ''
        : `<div class="destinations">
      ${link('map', 'map', 'Flight map', Object.keys(save.records).length + ' / ' + missions.length)}
      ${link('deliveries', 'parcel', job ? 'Current delivery' : 'Deliveries', coins(wallet.coins))}
      ${link('hangar', 'plane', 'Hangar', fleetSize(save) + ' / ' + fleet.length)}
      ${s.run ? '' : link('album', 'postcard', 'Postcards', save.cards.length + ' / ' + postcards.length)}
      ${link('logbook', 'book', 'Logbook', collected(save) ? '★ ' + tr('Credits') : (save.logbook?.landings ?? 0) + ' ' + tr('Landings'))}
      ${link('replays', 'film', 'Replays', tr('Watch'))}
      ${s.unloading ? '' : link('school', 'school', 'Flight school', tr('1 min'))}
    </div>`
    }
  </div>
  ${
    s.lesson || s.unloading
      ? ''
      : `<div class="otherFlights">
    ${s.run || job || mission || s.field >= 0 || s.guide != null ? `<button data-free="-1">${icon('compass')}${tr('Free flight')}</button>` : ''}
    ${s.run ? '' : `<button data-run>${icon('roll')}${tr('Flyby Run')}<small>${flybyProgress}</small></button>`}
  </div>`
  }`
}

const symbols = { Clear: 'sun', Breeze: 'breeze', Showers: 'rain', Mist: 'mist', Squall: 'storm' }
function weather(s, sky, contract) {
  const locked = contract?.id ? 'disabled' : ''
  return `<div class="skyChoices">
    ${locked ? `<p class="lockNote">${icon('lock')}${tr('Contract weather')} · ${tr(contract.condition)}</p>` : ''}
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
      ${forecast
        .map(({ name }, i) =>
          forecast.findIndex((w) => w.name === name) === i
            ? `<button ${locked} data-weather="${i}" aria-pressed="${sky.name === name}">${icon(symbols[name])}${tr(name)}</button>`
            : '',
        )
        .join('')}
    </div></div>
    ${resume(s)}
  </div>`
}

const toggle = [
  ['on', 'On'],
  ['off', 'Off'],
]
function row(key, title, value, choices) {
  const isLanguage = key === 'language'
  return `<div class="conditions pitch">
    <span id="${key}Label">${tr(title)}</span>
    <div role="group" aria-labelledby="${key}Label">
      ${choices.map(([id, label]) => `<button data-${key}="${id}" ${isLanguage ? `lang="${id}"` : ''} aria-pressed="${id === value}">${isLanguage ? label : tr(label)}</button>`).join('')}
    </div></div>`
}

function settings(s, save, hasGhost) {
  return `<div class="preferences">
    ${row('language', 'Language', language, [
      ['en', 'English'],
      ['fr', 'Français'],
      ['es', 'Español'],
    ])}
    ${row('quality', 'Graphics', save.quality, [
      ['auto', 'Auto'],
      ['low', 'Light'],
      ['high', 'High'],
    ])}
    ${row('edgeblur', 'Edge blur', save.edgeBlur === false ? 'off' : 'on', toggle)}
    ${row('flightpath', 'Flight path marker', save.flightPath === false ? 'off' : 'on', toggle)}
    ${row('runway', 'Flight mode', save.manual ? 'manual' : 'assist', [['assist', 'Assisted'], ['manual', 'Manual']])}
    ${row('audio', 'Sound', save.audio ? 'on' : 'off', toggle)}
    ${row('vario', 'Audio variometer', save.vario === false ? 'off' : 'on', toggle)}
    ${row('music', 'Music', save.music ? 'on' : 'off', toggle)}
    ${ringCourse(missions[s.id]) ? row('pace', 'Ghost plane', save.pace === 'best' && !hasGhost ? 'gold' : save.pace, [['gold', 'Gold pace'], ...(hasGhost ? [['best', 'My best']] : []), ['off', 'Off']]) : ''}
    <div class="conditions pitch platform" id="displayOptions" hidden>
      <span>${tr('Display')}</span><div>
        <button id="fullscreen" hidden></button>
        <button id="install" hidden>${icon('download')}${tr('Install app')}</button>
      </div>
    </div>
    <div class="conditions pitch platform">
      <span>${tr('Backup')}</span><div>
        <button id="exportSave">${icon('download')}${tr('Export save')}</button>
        <button id="importSave">${icon('upload')}${tr('Import save')}</button>
        <input id="backupFile" type="file" accept=".json,application/json" hidden>
      </div>
    </div>
    <div id="backupStatus" role="status">${tr('Export a file before clearing browser data or changing devices.')}</div>
    <button id="recoverSave" class="secondary" hidden>${icon('upload')}${tr('Import from planes-game.ca')}</button>
    ${resume(s)}
    <button id="reviewUpdate" class="secondary" hidden>${icon('download')}${tr('Update available')}</button>
    <div id="offline" role="status"></div>
    <a class="repo" href="https://github.com/nuntz/planes-game" target="_blank" rel="noopener noreferrer" aria-label="${tr('View on GitHub (opens in a new tab)')}">
      ${icon('github')} ${tr('View on GitHub')} ${icon('external')}
    </a>
  </div>`
}

function bindings(pairs) {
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
function tuning(s, save, device) {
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
          s.lesson ? 'Restart lesson' : s.run ? 'Restart run' : s.id === -1 ? 'Recover' : 'Retry leg +4s',
        ],
        ...(s.lesson
          ? []
          : [
              ...(missions[s.id] ? [['Shift + R', 'Restart flight']] : []),
              ['M / H', 'Map · Hangar'],
              ...(s.run ? [] : [['J', 'Postcards']]),
            ]),
        ['F', 'Sound'],
        ['P / Esc', 'Pause · Resume'],
      ])}
      ${language === 'fr' ? '<p>Sur clavier AZERTY, utilisez ZQSD pour piloter, A et E pour les tonneaux et la virgule pour la carte.</p>' : ''}`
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
        ['X / □', 'Retry leg'],
        ['Y / △', 'Camera'],
        ['← / →', 'Map · Hangar'],
        ['↑', 'Postcards'],
        ['↓', 'Floatplane wheels (Manual)'],
        ['Menu', 'Pause · Resume'],
        ['D-pad', 'Move focus'],
      ])}
`
  }
  return `<div class="controlsPage">${tabs}${content()}${resume(s)}</div>`
}

export function pauseMenu(s, save, active, device, hasGhost, camera = 'Chase') {
  const contract = s.delivery ?? (s.unloading ? (s.lesson?.bill ?? save.courier.last) : null)
  const sky = conditions(save, {}, contract)
  const content =
    active === 'tuning'
      ? tuning(s, save, device)
      : active === 'weather'
        ? weather(s, sky, contract)
        : active === 'settings'
          ? settings(s, save, hasGhost)
          : flight(s, save, sky, camera)
  return `<div class="pauseTabs" role="group" aria-label="${tr('Pause menu')}">
    ${sections.map(([name, label, glyph]) => `<button data-section="${name}" aria-pressed="${name === active}">${icon(glyph)}${tr(label)}</button>`).join('')}
  </div>
  <p id="padLost" role="status" hidden>${tr('Controller disconnected. Reconnect it or resume with another input.')}</p>
  ${content}`
}
