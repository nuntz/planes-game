import { stars } from './stars.js'
import { canCarry } from './flight.js'
import { shareButton, verdict } from './challenge.js'
import { tr, decimal, coins } from './i18n.js'
import { regions } from './world.js'
import { fleet, poweredPlane } from './planes.js'
import { dailyContract, dateLabel, smoke, liveries, livery, nextTier, rank, ranks, contracts, route, tiers } from './deliveries.js'
import { cargoRules, premiums, routeBest, streakFactor } from './contracts.js'
import { raceTime } from './racing.js'

const time = (seconds) => raceTime(seconds).slice(0, -3)
const factor = (value) => '×' + decimal(value, 2)
const bestLine = (best) => (best ? tr('Best') + ' ' + raceTime(best.time) + ' · ' + stars(best.stars) : '')

export function instructions(job) {
  const destination = tr(regions[job.to].name)
  if (job.leg && job.gate !== 2)
    return tr('Fly both gates at {site} below {height} m, then land at {region}.', {
      site: tr(job.leg.name),
      height: job.leg.ceiling,
      region: destination,
    })
  return tr('Land at {region}. Follow the gold marker and line up north or south.', { region: destination })
}

function cargoLine(item) {
  const premium = premiums[item.condition]
  return tr(item.cargo) + ' · ' + tr(item.condition) + (premium > 1 ? ' ' + factor(premium) : '')
}

function card(item, selected) {
  return `<button class="contractRow" data-contract="${item.slot}"
      data-destination="${item.to}" ${selected ? 'aria-current="true"' : ''}>
      <span>${tr(regions[item.to].name)}${item.leg ? ' · ' + tr('Low pass') : ''}<small>${cargoLine(item)}</small></span>
      <span>${time(item.par)}</span>
    </button>`
}

export function courierProgress(account) {
  const streak = account.streak ?? 0
  const delivered = tr('{count} delivered', { count: account.completed })
  const bonus = streak ? ' · ' + tr('Streak') + ' ' + streak + ' ' + factor(streakFactor(streak)) : ''
  return tr(rank(account).name) + ' · ' + delivered + bonus + ' · ' + coins(account.coins)
}

export function board(selection, account, s, icon, chart, warning) {
  const { delivery: current, plane, manual } = s
  const scores = manual ? account.manualBests ?? {} : account
  const { from, to } = selection
  const offer = selection.id ? selection : route(from, to)
  const daily = dailyContract()
  const dailyBest = scores.daily?.day === daily.day ? scores.daily : null
  const next = nextTier(account)
  const progress = next
    ? tr('{tier} opens at {count} deliveries', { tier: tr(next.name), count: next.required })
    : tr('All 72 routes open')
  const best = scores.bests?.[offer.id]
  const record = offer.path && routeBest(scores, offer.path)
  const showBest = best && (best.time !== record?.time || best.stars !== record?.stars)
  const promotion = ranks.find((r) => r.required > account.completed)
  const departure = tr('From {region}', { region: tr(regions[from].name) })
  const offers = current ? '' : `<article>
      <h2>${departure}</h2>
      <div class="offerHeader"><button data-refresh>${icon('reset')} ${tr('New offers')}</button>
        <strong>${tr('Par')}</strong></div>
      <div class="routes">${contracts(from, account)
        .map(item => card(item, offer.day == null && item.id === offer.id)).join('')}</div>
      <button class="contractRow daily" data-daily ${offer.day === daily.day ? 'aria-current="true"' : ''}>
        <span>${tr('Daily contract')}
        <small>${tr(regions[daily.from].name)} → ${tr(regions[daily.to].name)}</small>
        <small>${cargoLine(daily)}</small>
        ${dailyBest ? '<small>✓ ' + bestLine(dailyBest) + '</small>' : ''}</span>
        <span>${time(daily.par)}</span>
      </button>
      ${dailyBest ? shareButton('daily', daily.day, dailyBest.time, manual) : ''}
    </article>`
  return `<div class="campaign mapColumns${current ? ' underway' : ''}">
    <div>
      <label>${current ? departure : tr('Pick a departure on the map')}</label>
      ${chart}
      <div class="routeProgress">${progress}
        ${!next && promotion ? ' · ' + tr('{tier} opens at {count}', { tier: tr(promotion.name), count: promotion.required }) : ''}
      </div>
    </div>
    ${offers}
    <article class="flightDetail">
      <div class="fareDetails">
        <h2>${tr(regions[to].name)}</h2>
        <div class="routeFare">
          <span>${tr(offer.tier.name)} · ${decimal(offer.distance / 1000, 1)} km</span>
          <strong>${coins(offer.base)}</strong>
        </div>
        ${offer.day != null ? `<p>${tr('Daily contract')} · ${dateLabel(offer.day)} UTC</p>` : ''}
        ${current ? `<p>${tr('Cargo aboard')} · ${instructions(current)}</p>` : ''}
        ${offer.id ? `<p class="fare">
          <strong>${cargoLine(offer)}</strong>
          <br>${tr(cargoRules[offer.cargo])}
          ${!current && (offer.leg || offer.day != null) ? '<br>' + instructions(offer) : ''}
          </p>
          <div class="parTimes">
            <span>${stars(3)} ${tr('Par')} ${time(offer.par)}</span>
            ${offer.cargo === 'Perishable' ? '' : '<span>' + stars(2) + ' ' + time(offer.par * 1.25) + '</span>'}
          </div>
          ${record ? `<p>${showBest ? bestLine(best) + '<br>' : ''}
            ${tr('Route record')} · ${raceTime(record.time)} · ${stars(record.stars)}</p>` : ''}
          <p class="prize">${tr('Touch down between the green bars for +25.')}</p>` : ''}
      </div>
      <div class="departure">${current
        ? `<button class="primary" data-panel="">${tr('Resume delivery')}</button>
          <button class="secondary" data-cancel-delivery>${tr('Cancel delivery · No payout')}</button>`
        : !canCarry(poweredPlane(plane), offer)
        ? `<p>${tr('Heavy cargo exceeds the floatplane payload limit.')}</p><button class="primary" data-panel="hangar">${tr('Hangar')}</button>`
        : `${warning}<button class="primary" data-dispatch>${tr('Deliver to {region}', { region: tr(regions[to].name) })} ${icon('arrow')}</button>`}
      </div>
      ${!current && offer.day == null && !account.completed ? `<button class="secondary learn" data-panel="school">${icon('plane')} ${tr('Try a guided delivery')}</button>` : ''}
    </article>
  </div>`
}

function contractScore(bill, account) {
  if (!bill.id) return ''
  return `<p class="contractScore"><strong>${stars(bill.stars)} · ${raceTime(bill.elapsed)}</strong> / ${time(bill.par)}<br>
    ${bill.unranked ? tr('Unranked') : bestLine((bill.manual ? account.manualBests : account)?.bests?.[bill.id])}<br>
    ${tr('Speed')} +${bill.speed} · ${tr('Short field')} +${bill.shortField}<br>
    ${tr(bill.condition)} · ${tr('Streak')} ${bill.streak} · ${factor(bill.multiplier)}
    ${bill.late ? ' · ' + tr('Late') : ''}${bill.crashed ? ' · ' + tr('Crash') : ''}
    ${bill.half ? '<br>' + tr('Half pay') + ' · ' + tr(bill.cargo) : ''}</p>`
}

export function receipt(account) {
  const bill = account.last
  const promotion = rank(account)
  const opened = tiers.find((tier) => tier.required === account.completed)
  const next = nextTier(account)
  return `<div class="reward">
    <label>${tr(regions[bill.from].name)} → ${tr(regions[bill.to].name)}</label>
    <h2>+${coins(bill.total)}</h2>
    <div class="scorecard">
      <div>${tr('Route')}<strong>${bill.base}</strong></div>
      <div>${tr('Flying')}<strong>+${bill.flying}</strong></div>
      <div>${tr('Landing')}<strong>+${bill.touchdown}</strong></div>
    </div>
    ${bill.day != null ? `<b>${tr('Daily contract')} · ${dateLabel(bill.day)} UTC</b>` : ''}
    ${verdict(bill.targetTime, bill.elapsed)}
    ${contractScore(bill, account)}
    ${bill.day != null && !bill.unranked ? shareButton('daily', bill.day, bill.elapsed, bill.manual) : ''}
    ${bill.targetTime ? `<button class="secondary" data-retry-daily>${tr('Retry')} · ${tr('Challenge')}</button>` : ''}
    <p>${tr('{distance} km flown · {recoveries} recoveries · {stops} extra stops', { distance: decimal(bill.flown / 1000, 1), recoveries: bill.recoveries, stops: bill.stops })}</p>
    ${promotion.required === account.completed ? '<strong>' + tr(promotion.name) + '</strong>' : ''}
    <p>${tr('{count} delivered', { count: account.completed })} · ${opened ? tr('{tier} routes unlocked!', { tier: tr(opened.name) }) : next ? tr('{tier} opens at {count}', { tier: tr(next.name), count: next.required }) : tr('All routes open')}</p>
    <button class="primary" data-panel="paint">${tr('Browse liveries')}</button>
    <button class="secondary" data-origin="${bill.to}">${tr('New delivery from {region}', { region: tr(regions[bill.to].name) })}</button>
    <button class="secondary" data-panel="">${tr('Stay on runway')}</button>
  </div>`
}

export function paintShop({ plane, id }, account, icon) {
  const option = livery(id)
  const owner = account.owned.includes(id)
  const applied = account.equipped === id
  const cost = option.price - account.coins
  const locked = account.completed < (option.required ?? 0)
  return `<div class="columns">
    <div class="details">
      <div id="showroom"></div>
      <label>${fleet[plane].name} · ${tr('Preview')}</label>
      <h2>${tr(option.name)}</h2>
    </div>
    <div class="info">
      <div class="routes">${liveries
        .map(
          (item) => `
        <button class="item ${item.id === id ? 'selected' : ''}" data-swatch="${item.id}" aria-pressed="${item.id === id}">
          <i style="--paint:${item.paint ?? fleet[plane].paint};--trim:${item.trim ?? '#fffbee'}"></i>
          ${tr(item.name)}
          <small>${item.id === account.equipped ? tr('Applied') : account.owned.includes(item.id) ? tr('Owned') : account.completed < item.required ? icon('lock') + ' ' + item.required : coins(item.price)}</small>
        </button>`,
        )
        .join('')}</div>
      <p>${locked ? coins(option.price) + ' · ' : ''}${tr('One purchase covers your whole fleet. Paint changes appearance only.')}</p>
      ${
        applied
          ? `<button class="primary" data-panel="">${icon('check')} ${tr('Applied · Resume')}</button>`
          : owner
            ? `<button class="primary" data-equip="${id}">${tr('Apply to fleet')}</button>`
            : locked
              ? `<button class="primary" data-panel="deliveries">${tr('{count} deliveries required', { count: option.required })} ${icon('arrow')}</button>`
              : cost > 0
                ? `<button class="primary" data-panel="deliveries">${tr('Earn {coins} more', { coins: coins(cost) })} ${icon('arrow')}</button>`
                : `<button class="primary" data-buy="${id}">${tr('Buy for {coins}', { coins: coins(option.price) })}</button>`
      }
      <div class="pair"><button class="secondary" data-select="${plane}">${tr('Hangar')}</button>
        <button class="secondary" data-panel="deliveries">${tr('Deliveries')}</button></div>
    </div>
  </div>`
}

export function smokeShop(account, icon) {
  return `<p>${tr('Buy a trail to equip it on every plane. Rainbow trails take priority.')}</p>
  <div class="routes">${smoke.map(({ id, name, color, price }) => {
    const applied = id === (account.trail ?? 'standard')
    const owned = !price || account.smoke?.includes(id)
    return `<button class="item ${applied ? 'selected' : ''}" data-smoke="${id}" aria-pressed="${applied}"
      ${!owned && account.coins < price ? 'disabled' : ''}>
      <i style="--tint:${color ?? '#ebfaff'}"></i>${tr(name)}
      <small>${applied ? icon('check') + tr('Applied') : owned ? tr('Apply to fleet') : tr('Buy for {coins}', { coins: coins(price) })}</small></button>`
  }).join('')}</div>
  <button class="primary" data-panel="">${tr('Resume flight')}</button>
  <div class="pair"><button class="secondary" data-panel="hangar">${tr('Hangar')}</button>
  <button class="secondary" data-panel="deliveries">${tr('Deliveries')}</button></div>`
}
