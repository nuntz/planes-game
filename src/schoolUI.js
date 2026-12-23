import { tr, coins, language, decimal } from './i18n.js'
import { crossing, crossingSpeed, lessonCue, lessonOffer } from './school.js'
import { fleet } from './planes.js'
import { regions } from './world.js'
import { livery, rank } from './deliveries.js'

// The postcard doubles as the route ticket and the stamped receipt.
function ticket(arrived) {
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
      <path d="M85 84Q173 -30 355 78" stroke="#074769" stroke-width="3" fill="none" stroke-linecap="round" stroke-dasharray="4 8"/>
      <g stroke="#fff" stroke-width="3" fill="#093457"><circle cx="85" cy="84" r="6"/><circle cx="355" cy="78" r="6"/></g>
      <path transform="translate(208 28) rotate(91)" fill="#fff" stroke="#133e66" stroke-linejoin="round" stroke-width="2.4" d="M-4 -7Q0 -29 4 -7L5 -2 22 7V12L4 7 2 17 7 21V24L0 22-7 24V21L-2 17-4 7-22 12V7L-5 -2Z"/>
    </svg>
    <div><strong>${tr(regions[from].name)}</strong><span>${arrived ? '✓' : lessonOffer.distance / 1000 + ' km'}</span><strong>${tr(regions[to].name)}</strong></div>
  </div>`
}

export function briefing(save, icon, fromMain) {
  const wallet = save.courier
  const steps = ['takeoff', 'marker', 'descend', 'brake'].map(id => {
    const [step, title, tip, action] = cues[id]
    const keys = action ? ['keyboard', 'gamepad', 'mouse', 'touch'].map(mode =>
      `<kbd class="${mode === 'gamepad' ? 'pad' : mode}Hint">${lessonKey(action, mode, save)}</kbd>`).join('') : ''
    return `<div class="flightRow"><em>${step}</em><span>${tr(title)}<small>${tr(tip)}</small></span>${keys}</div>`
  })
  return `<div class="campaign">
    <div class="chapters"><label>${tr('Takeoff and landing')}</label>${steps.join('')}</div>
    <article>
      <label>${tr('Route')}</label><h2>${tr(wallet.completed ? 'Landing practice' : 'Your first delivery')}</h2>
      <p>${tr(wallet.completed ? 'Practice keeps your coins, records and streak intact.'
        : 'Fly fresh peaches to Lavender Cape. Beat the 1:48 par time to earn full pay for perishable cargo.')}</p>
      ${ticket(false)}
    </article>
    <article class="flightDetail">
      <label>${tr('Aircraft')}</label><h2>${fleet[0].name}</h2>
      <div id="aircraft"></div>
      <p>${tr('You fly takeoff and landing. Your instructor keeps you lined up and waits for your inputs.')}</p>
      <button class="primary" data-lesson>${tr(wallet.completed ? 'Practise without pay' : 'Accept guided contract')} ${icon('arrow')}</button>
      ${fromMain ? `<button class="secondary" data-panel="">${tr('Back to my flight')}</button>` : ''}
    </article>
  </div>`
}

export function graduation(bill, wallet, icon) {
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
    <button class="primary" data-panel="">${tr('Back to my flight')} ${icon('arrow')}</button>
    ${!wallet.owned.includes(paint.id) && wallet.coins >= paint.price ? `<button class="secondary" data-preview="lagoon"><i class="paintDot"></i>${tr('Preview livery · {paint} · {coins}', { paint: tr(paint.name), coins: coins(paint.price) })}</button>` : ''}
    <button class="secondary" data-panel="deliveries">${tr('Browse contracts')}</button>`
}

const cues = {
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

function lessonKey(action, mode, save) {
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
  const [step, title, tip, action] = cues[id]
  const key = lessonKey(action, mode, save)
  const pace = crossing(s)
    ? ' · ×' + decimal(crossingSpeed, 1)
    : s.lesson.waiting
      ? ' · ' + tr('Your turn')
      : ''
  return { id, step, title: tr(title), tip: tr(tip), key, pace }
}
