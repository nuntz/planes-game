import { tr, decimal, coins } from './i18n.js'
import { regions } from './world.js'
import { fleet } from './planes.js'
import { liveries, livery, nextTier, offersFrom, route, tiers } from './deliveries.js'

export function board({ from, to }, account, current, icon) {
  const offer = route(from, to)
  const next = nextTier(account)
  const progress = next
    ? tr('{tier} opens at {count} deliveries', { tier: tr(next.name), count: next.required })
    : tr('All 72 routes open')
  return `
    <div class="columns">
      <div class="dispatchInfo">
        <div id="chart">
          <canvas id="atlas" width="720" height="720"></canvas>
          ${regions
            .map(
              (r) => `<button style="left:${50 + r.x * 0.005}%;top:${50 + r.z * 0.005}%"
            data-origin="${r.id}" class="${from === r.id ? 'selected' : to === r.id ? 'arrival' : ''}"
            aria-pressed="${from === r.id}" ${current ? 'disabled' : ''}>${tr(r.name)}</button>`,
            )
            .join('')}
        </div>
        <div class="routeProgress"><b>${tr('{count} delivered', { count: account.completed })}</b> · ${progress}</div>
      </div>
      <div class="info">
        <label>${current ? tr('Cargo aboard') : tr('Pick a departure on the map')}</label>
        <h2>${tr('From {region}', { region: tr(regions[from].name) })}</h2>
        ${
          current
            ? `<p>${tr('Land at {region}. The gold marker points to the runway. Approach from the north or south.', { region: `<strong>${tr(regions[to].name)}</strong>` })}</p>`
            : `<div class="routes">${offersFrom(from)
                .map(({ to: dest, distance, base, tier }) => {
                  const locked = account.completed < tier.required
                  return `<button class="item ${dest === to ? 'selected' : ''}" data-destination="${dest}"
            aria-pressed="${dest === to}" ${locked ? 'disabled' : ''}>
            <span>${tr(regions[dest].name)}</span><small>${decimal(distance / 1000, 1)} km</small>
            <b>${locked ? icon('lock') + tier.required : coins(base)}</b></button>`
                })
                .join('')}</div>`
        }
        <p class="fare">${tr(offer.tier.name)} · ${tr('{base} base + up to {bonus} bonus coins', { base: offer.base, bonus: 2 * Math.round(offer.base / 2) })}<br>
        ${tr('Fly direct, avoid recoveries and touch down gently on the centerline.')}</p>
        ${
          current
            ? `<button class="primary" data-panel="">${tr('Resume delivery')}</button>
          <button class="secondary" data-cancel-delivery>${tr('Cancel delivery · No payout')}</button>`
            : `<button class="primary" data-dispatch>${tr('Deliver to {region}', { region: tr(regions[to].name) })} ${icon('arrow')}</button>`
        }
      </div>
    </div>`
}

export function receipt(account) {
  const bill = account.last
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
    <p>${tr('{distance} km flown · {recoveries} recoveries · {stops} extra stops', { distance: decimal(bill.flown / 1000, 1), recoveries: bill.recoveries, stops: bill.stops })}</p>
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
          <small>${item.id === account.equipped ? tr('Applied') : account.owned.includes(item.id) ? tr('Owned') : coins(item.price)}</small>
        </button>`,
        )
        .join('')}</div>
      <p>${tr('One purchase covers your whole fleet. Paint changes appearance only.')}</p>
      ${
        applied
          ? `<button class="primary" data-panel="">${icon('check')} ${tr('Applied · Resume')}</button>`
          : owner
            ? `<button class="primary" data-equip="${id}">${tr('Apply to fleet')}</button>`
            : cost > 0
              ? `<button class="primary" data-panel="deliveries">${tr('Earn {coins} more', { coins: coins(cost) })} ${icon('arrow')}</button>`
              : `<button class="primary" data-buy="${id}">${tr('Buy for {coins}', { coins: coins(option.price) })}</button>`
      }
      <div class="pair"><button class="secondary" data-select="${plane}">${tr('Hangar')}</button>
        <button class="secondary" data-panel="deliveries">${tr('Deliveries')}</button></div>
    </div>
  </div>`
}
