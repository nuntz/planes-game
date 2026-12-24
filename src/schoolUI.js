import { completed, figures, lessons, syllabus } from './drills.js'
import { sweetSpot } from './racing.js'
import { ringGlyph } from './ringSymbols.js'
import { tr, coins, language, decimal } from './i18n.js'
import { crossing, crossingSpeed, lessonCue, lessonOffer } from './school.js'
import { fleet } from './planes.js'
import { regions, training } from './world.js'
import { livery, rank } from './deliveries.js'

// The postcard doubles as the route ticket and the stamped receipt.
function ticket(arrived, id = 'delivery') {
  const { from, to } = lessonOffer
  return `<div class="ticket">
    <svg viewBox="0 0 440 130" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <defs><linearGradient id="morning" x2="0" y2="1">
        <stop stop-color="#51c6fc"/><stop offset="1" stop-color="#ffe7ac"/>
      </linearGradient></defs>
      <path fill="url(#morning)" d="M0 0H440V130H0z"/>
      <circle fill="#fff2ac" cx="343" cy="47" r="29"/>
      <path fill="#effaff" d="M-20 40q10-17 29-13q14-28 42-5q10-1 16 7q16-3 27 11zm260 11q10-14 21-10q15-24 32-3q14-3 21 13z"/>
      <path fill="#6ba3c4" d="M220 97l78-31 15 4 48-30 28 20 51-28v65z"/>
      <path fill="#8067b5" d="M251 101l61-21 26 2 42-23 18 3 42-23v62z"/>
      <path fill="#ba8fd7" d="M305 99l62-20 35 6 38-17v31z"/>
      <path fill="#10a7c5" d="M0 96h440v34H0z"/>
      <path fill="#73ded8" d="M0 96h440v4H0zm85 9h90v2H85zm143 6h64v2h-64z"/>
      <path fill="#ffd17e" d="M0 68l85 17 37 13-5 6H0z"/>
      <path fill="#249889" d="M0 52l46 13 62 30H0z"/>
      <path fill="#075567" d="M24 89l8-32-12 7q1-7 10-10H16q9-8 16-4l-7-10q10 2 11 9l11-6-6 8q11 0 14 9l-16-4 7 11-10-9-5 31z"/>
      ${id === 'delivery' ? `
      <path d="M85 84Q173 -30 355 78" stroke="#074769" stroke-width="3" fill="none" stroke-linecap="round" stroke-dasharray="4 8"/>
      <g stroke="#fff" stroke-width="3" fill="#093457"><circle cx="85" cy="84" r="6"/><circle cx="355" cy="78" r="6"/></g>
      <path transform="translate(208 28) rotate(91)" fill="#fff" stroke="#133e66" stroke-linejoin="round" stroke-width="2.4" d="M-4 -7Q0 -29 4 -7L5 -2 22 7V12L4 7 2 17 7 21V24L0 22-7 24V21L-2 17-4 7-22 12V7L-5 -2Z"/>` : diagram(id)}
    </svg>
    ${id === 'delivery' ? `<div><strong>${tr(regions[from].name)}</strong><span>${arrived ? '✓' : lessonOffer.distance / 1000 + ' km'}</span><strong>${tr(regions[to].name)}</strong></div>` : ''}
  </div>`
}

// The same four symbols appear in the air, on the card and at debrief.
function diagram(id) {
  const gates = training[id]?.route
  const path = {
    show: 'M34 71H207a29 29 0 1 0 -29 -29Q178 71 230 71H400',
    final: 'M36 23Q170 29 292 77H407',
    stall: 'M35 76L130 24Q150 14 163 29Q264 117 398 33',
  }
  const points = gates?.map((g, i) => [99 + 90 * i, 60 - (id === 'turns' ? g.x : g.y - gates[0].y) * 0.27])
  const line = path[id] ?? 'M30 60L' + points.join(' ')
  return `<path d="${line}" fill="none" stroke="#083257" stroke-width="3" stroke-dasharray="5 5"/>
    ${points?.map(([x, y], i) => {
      const action = gates[i].action
      const color = action === 'boost' ? '#4aefff' : action === 'roll' ? '#ff5a9c' : '#ffcf32'
      return `<g transform="translate(${x} ${y})" stroke="#092341">
        <circle r="20" fill="${color}" stroke-width="3"/>
        <g transform="translate(-12 -12)" color="#092341">${ringGlyph(action || 'ring')}</g></g>`
    }).join('') ?? ''}`
}

const plans = {
  delivery: ['takeoff', 'marker', 'descend', 'brake'],
  turns: ['right', 'straight', 'left', 'aim'],
  pitch: ['up', 'straight', 'down', 'aim'],
  timing: ['charge', 'blue', 'pink', 'roll'],
  show: figures,
  stall: ['break', 'unload', 'power', 'recover'],
  final: ['glide', 'slow', 'flare', 'landed'],
  solo: ['solo', 'blue', 'aim', 'roll'],
}
const brief = {
  turns: 'I’ll hold altitude. Bank through four rings. I’ll pause for the first two releases.',
  pitch: 'I’ll hold the heading. Climb and dive through four rings.',
  timing: 'I’ll line us up. Watch the first pair, then time the next two yourself.',
  show: 'Roll, loop, reverse course and roll again above Emerald Reach.',
  stall: 'I’ll cut power. Feel the stall, then recover above Copper Canyon.',
  final: 'I’ll hold the centerline. You fly the glide and brake for Lavender Cape.',
  solo: 'You have the controls. Fly four rings at sunset with no pauses.',
}

export function graduateBadge(save, icon) {
  return completed(save) === syllabus.length
    ? `<div class="wings">${icon('school')} ${tr('Flight school graduate')}</div>` : ''
}

export function schoolProgress(save) {
  return tr('{count} / {total} lessons', { count: completed(save), total: syllabus.length })
}

export function briefing(save, icon, fromMain, id = 'delivery') {
  const wallet = save.courier
  const delivery = id === 'delivery'
  const best = save.school?.[id]
  const rows = syllabus.map((key, i) =>
    `<button class="contractRow" data-study="${key}" ${id === key ? 'aria-current="true"' : ''}>
      <em>${i + 1}</em>${tr(lessons[key])}${save.school?.[key] != null ? icon('check') + `<span class="unseen">${tr('Done')}</span>` : ''}
    </button>`).join('')
  const steps = plans[id].map(key => {
    const [, title, tip, action] = cues[key]
    const keys = action ? ['keyboard', 'gamepad', 'mouse', 'touch'].map(mode =>
      `<kbd class="${mode === 'gamepad' ? 'pad' : mode}Hint">${lessonKey(action, mode, save)}</kbd>`).join('') : ''
    return `<li><div>${tr(title)}${keys}</div><small>${tr(tip)}</small></li>`
  })
  const name = delivery ? wallet.completed ? 'Landing practice' : 'Your first delivery' : lessons[id]
  const button = delivery ? wallet.completed ? 'Practise without pay' : 'Accept guided contract' : 'Start lesson'
  return `<div class="campaign">
    <div class="chapters" role="group" aria-label="${tr('Lessons')}">${rows}</div>
    <article>
      <div>
        <h2>${tr(name)}</h2>
        ${training[id] ? `<div class="flightType">${tr(training[id].region.name)}</div>` : ''}
        <p>${tr(delivery ? wallet.completed ? 'Practice keeps your coins, records and streak intact.'
          : 'Fly fresh peaches to Lavender Cape. Beat the 1:48 par time to earn full pay for perishable cargo.' : brief[id])}</p>
        ${ticket(false, id)}${graduateBadge(save, icon)}
        ${best != null && training[id] ? `<p>${tr('Best')} · ${tr('Perfect')} ${best} / 4</p>` : ''}
        ${save.lesson ? `<p>${tr('Starting replaces your current lesson.')}</p>` : ''}
        <button class="primary" data-lesson="${id}">${tr(button)} ${icon('arrow')}</button>
        ${fromMain ? `<button class="secondary" data-panel="">${tr(save.lesson ? 'Resume lesson' : 'Back to my flight')}</button>` : ''}
      </div>
      <div class="lessonSteps">
        <h3>${tr('Controls')} · ${fleet[0].name}</h3>
        <ol>${steps.join('')}</ol>
      </div>
    </article>
  </div>`
}

// Show exactly where the plane crossed each ring, viewed from behind.
function accuracy(hits, radius) {
  const scale = 32 / radius
  return `<div class="accuracy"><label>${tr('Distance from center')}</label>
    <div>${hits.map(({ dx, dy }, i) => {
      const d = Math.hypot(dx, dy)
      const perfect = d <= sweetSpot * radius
      return `<div class="${perfect ? 'bullseye' : ''}">
        <svg viewBox="-40 -40 80 80" aria-hidden="true" fill="none" stroke="currentColor">
          <circle r="32" fill="#041b37" stroke-width="3"/>
          <path d="M-37 0H37M0 -37V37" opacity=".4"/>
          <circle r="${32 * sweetSpot}" stroke-dasharray="3 2"/>
          <circle cx="${dx * scale}" cy="${-dy * scale}" r="4.5" stroke="#041b37" fill="white"/>
        </svg>
        <span class="unseen">${tr('Rings')} ${i + 1}</span>${perfect ? '★ ' : ''}${decimal(d, 1)} m</div>`
    }).join('')}</div></div>`
}

export function debrief(save, result, icon) {
  const { id, perfect, retries, hits, bill, time, speed } = result
  const at = syllabus.indexOf(id) + 1
  const next = [...syllabus.slice(at), ...syllabus.slice(0, at)].find(key => save.school[key] == null)
  const buttons = `${next ? `<button class="primary" data-study="${next}">${tr('Next lesson')} · ${tr(lessons[next])} ${icon('arrow')}</button>` : ''}
    <div class="pair"><button class="secondary" data-lesson="${id}">${tr('Retry')}</button>
    <button class="secondary" data-study="${id}">${tr('Flight school')}</button></div>`
  const award = graduateBadge(save, icon)
  if (bill) return award + graduation(bill, save.courier, icon, buttons)
  return `${training[id] ? accuracy(hits, training[id].radius) : ticket(true, id)}${award}<h2>${tr(lessons[id])} ✓</h2>
    <div class="scorecard">
      ${training[id] ? `<div>${tr('Perfect')}<strong>${perfect} / 4</strong></div>` : ''}
      ${speed ? `<div>${tr('Landing')}<strong>${Math.round(speed * 3.6)} km/h</strong></div>` : ''}
      <div>${tr('Time')}<strong>${decimal(time, 1)} s</strong></div>
      <div>${tr('Retries')}<strong>${retries}</strong></div>
    </div>
    <p>${tr(training[id] ? perfect === 4 ? retries ? 'All four centered. Now try one clean run.' : 'Perfect flight' : 'Aim for the center. Perfect rings refill boost.'
      : id === 'final' ? 'On a solo approach, line up north or south, descend and hold the brake. Aim between the green bars.'
      : id === 'stall' ? 'Regain speed before pulling up.' : 'An Immelmann turns you around.')}</p>
    ${buttons}
    ${result.replay ? `<button class="secondary" data-replay="recent">${icon('film')}${tr('Instant replay')}</button>` : ''}
    <button class="${next ? 'secondary' : 'primary'}" data-panel="">${tr('Back to my flight')}</button>`
}

export function graduation(bill, wallet, icon, buttons = '') {
  const paint = livery('lagoon')
  return `${ticket(true)}
    <h2>${tr('Peaches delivered!')}</h2>
    <p>${tr('On a solo approach, line up north or south, descend and hold the brake. Aim between the green bars.')}</p>
    ${
      bill.practice
        ? ''
        : `<div class="scorecard">
      <div>${tr('Landing')}<strong>+${bill.touchdown}</strong></div>
      <div>${tr('Short field')}<strong>+${bill.shortField}</strong></div>
      <div>${tr('Earnings')}<strong>${coins(bill.total)}</strong></div>
    </div>`
    }
    <p><b>${tr(rank(wallet).name)}</b> · ${tr('{count} delivered', { count: wallet.completed })}. ${!bill.practice ? tr('One more delivery earns Island courier and opens regional routes.') : tr('Practice keeps your coins, records and streak intact.')}</p>
    ${buttons}<button class="${buttons ? 'secondary' : 'primary'}" data-panel="">${tr('Back to my flight')} ${icon('arrow')}</button>
    ${!wallet.owned.includes(paint.id) && wallet.coins >= paint.price ? `<button class="secondary" data-preview="lagoon"><i class="paintDot"></i>${tr('Preview livery · {paint} · {coins}', { paint: tr(paint.name), coins: coins(paint.price) })}</button>` : ''}
    <button class="secondary" data-panel="deliveries">${tr('Browse contracts')}</button>`
}

const cues = {
  right: [0, 'Bank right', 'Release just before you line up.', 'right'],
  left: [0, 'Bank left', 'Release just before you line up.', 'left'],
  straight: [0, 'Release to level out', 'Center the stick and coast through.'],
  aim: [0, 'Aim for the center', 'Perfect rings refill boost.'],
  up: [0, 'Climb', 'Level out just below the ring.', 'up'],
  down: [0, 'Dive', 'Level out just above the ring.', 'down'],
  blue: [0, 'Boost', 'Hold boost through the blue ring.', 'boost'],
  charge: [0, 'Blue ahead', 'Save boost until the last 100 m.'],
  pink: [0, 'Pink ahead', 'Release boost. Roll at 60 m.'],
  through: [0, 'Rolled', 'Release the controls.'],
  roll: [0, 'Roll', 'One tap spins you all the way around.', 'roll'],
  loop: [0, 'Loop', 'Watch the horizon come back around.', 'loop'],
  immelmann: [0, 'Immelmann', 'An Immelmann turns you around.', 'immelmann'],
  watch: [0, 'Release', 'Watch the horizon come back around.'],
  break: [0, 'Hold a steep climb', 'Watch the speed drop and feel the shudder.', 'up'],
  unload: [0, 'Stall · Release', 'Let the nose drop. Release the brake.'],
  power: [0, 'Boost', 'Regain speed before pulling up.', 'boost'],
  recover: [0, 'Ease up', 'Release boost and climb gently.', 'up'],
  glide: [0, 'Hold to descend', 'Aim for the green bars.', 'down'],
  slow: [0, 'Hold the brake', 'Keep descending as you slow down.', 'brake'],
  flare: [0, 'Level out', 'Let go of the dive control. Brake until touchdown.', 'brake'],
  solo: [0, 'Your turn', 'Steer to start. Watch the ring symbols.'],

  takeoff: [1, 'Hold to take off', 'I’ll keep us on the centerline.', 'up'],
  climb: [1, 'Keep climbing', 'Hold until you reach 245 m.', 'up'],
  level: [2, 'Release to level out', 'Center the stick or release the climb key.'],
  marker: [2, 'Follow the gold marker', 'The distance counts down to Lavender Cape.'],
  boost: [2, 'Try a burst of boost', 'Hold for speed. Release to recharge.', 'boost'],
  recharge: [2, 'Nice burst!', 'Release boost. Watch the yellow bar refill.'],
  cargo: [2, 'Check the cargo rules', 'These peaches need speed. Fragile loads need gentle turns.'],
  postcards: [2, 'Look for turquoise diamonds', 'Fly within 300 m to collect a postcard.'],
  lineup: [3, 'Runway straight ahead', 'Line up with the centerline before descending.'],
  approach: [3, 'Get ready to descend', 'Release boost. Aim for the green bars.'],
  descend: [3, 'Hold to descend', 'I’ll steady the glide. Keep the wings level.', 'down'],
  brake: [4, 'Hold the brake', 'Let go of the dive control. Brake until touchdown.', 'brake'],
  landed: [4, 'Wheels down!', 'Release the controls. We’ll roll to a stop.'],
}

export function lessonKey(action, mode, save) {
  if (action === 'left' || action === 'right') {
    const left = action === 'left'
    if (mode === 'keyboard') return left ? language === 'fr' ? 'Q / ←' : 'A / ←' : 'D / →'
    if (mode === 'mouse') return save.controls.mouseMode === 'toggle'
      ? tr(left ? 'Move left' : 'Move right') : tr(left ? 'Drag left' : 'Drag right')
    return tr(left ? 'Stick left' : 'Stick right')
  }
  if (action === 'roll') return { keyboard: language === 'fr' ? 'A / E' : 'Q / E', touch: tr('Roll'), gamepad: 'LB / RB', mouse: tr('Scroll') }[mode]
  if (action === 'loop' || action === 'immelmann') {
    const loop = action === 'loop'
    return { keyboard: loop ? 'K' : 'U', touch: tr(loop ? 'Boost' : 'Brake') + ' + ' + tr('Roll'),
      gamepad: loop ? 'L3' : 'R3', mouse: 'Alt + ' + tr('Scroll') + (loop ? ' ↑' : ' ↓') }[mode]
  }
  const inverted =
    mode === 'gamepad'
      ? save.controls.padInvert
      : mode === 'mouse'
        ? save.controls.mouseInvert
        : mode === 'keyboard' && save.climbKey === 'S'
  const up = (action === 'up') !== inverted
  const pitch = {
    keyboard: up ? (language === 'fr' ? 'Z / ↑' : 'W / ↑') : 'S / ↓',
    touch: tr(up ? 'Stick up' : 'Stick down'),
    gamepad: tr(up ? 'Stick up' : 'Stick down'),
    mouse:
      save.controls.mouseMode === 'toggle'
        ? tr(up ? 'Move up' : 'Move down')
        : tr(up ? 'Drag up' : 'Drag down'),
  }
  const brake = { keyboard: tr('Space'), touch: tr('Brake'), gamepad: 'LT', mouse: tr('Middle / Space') }
  const boost = { keyboard: tr('Shift'), touch: tr('Boost'), gamepad: 'RT', mouse: tr('Right / Shift') }
  return action === 'brake' ? brake[mode] : action === 'boost' ? boost[mode] : action ? pitch[mode] : ''
}

export function lessonPrompt(s, mode, save) {
  const id = lessonCue(s)
  const { drill, leg, reason } = s.lesson
  const [stage, title, hint, action] = cues[drill && id === 'boost' ? 'blue' : id]
  const step = drill ? leg + 1 : stage
  const retryTip = reason && !s.lesson.started && !['boost', 'roll', 'through'].includes(id) && ({
    high: 'Too high. Descend sooner.', low: 'Too low. Climb sooner.',
    early: 'Level out sooner and hold the brake.', fast: 'Too fast. Brake sooner.',
    wideRight: 'Too far right. Aim farther left.', wideLeft: 'Too far left. Aim farther right.',
    'Roll required': 'Release boost. Roll at 60 m.', 'Boost required': 'Hold boost through the blue ring.',
  })[reason]
  const tip = retryTip || hint
  const key = lessonKey(action, mode, save)
  const pace = crossing(s) ? ' · ×' + decimal(crossingSpeed, 1) : ''
  return { id, step, title: tr(title), tip: tr(tip), key, pace }
}
