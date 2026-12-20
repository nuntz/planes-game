import { regions } from './world.js'
import { fleet } from './planes.js'
import { liveries, livery, nextTier, offersFrom, route, tiers } from './deliveries.js'

export function board({ from, to }, account, current, icon) {
  const offer = route(from, to)
  const next = nextTier(account)
  const progress = next
    ? next.name + ' opens at ' + next.required + ' deliveries'
    : 'All 72 routes open'
  return `
    <div class="columns">
      <div class="dispatchInfo">
        <div id="chart">
          <canvas id="atlas" width="720" height="720"></canvas>
          ${regions.map((r) => `<button style="left:${50 + r.x * .005}%;top:${50 + r.z * .005}%"
            data-origin="${r.id}" class="${from === r.id ? 'selected' : to === r.id ? 'arrival' : ''}"
            aria-pressed="${from === r.id}" ${current ? 'disabled' : ''}>${r.name}</button>`).join('')}
        </div>
        <div class="routeProgress"><b>${account.completed} delivered</b> · ${progress}</div>
      </div>
      <div class="info">
        <label>${current ? 'Cargo aboard' : 'Pick a departure on the map'}</label>
        <h2>From ${regions[from].name}</h2>
        ${current ? `<p>Land at <strong>${regions[to].name}</strong>. The gold marker points to the runway. Approach from the north or south.</p>` :
        `<div class="routes">${offersFrom(from).map(({to: dest, distance, base, tier}) => {
          const locked = account.completed < tier.required
          return `<button class="item ${dest === to ? 'selected' : ''}" data-destination="${dest}"
            aria-pressed="${dest === to}" ${locked ? 'disabled' : ''}>
            <span>${regions[dest].name}</span><small>${(distance / 1000).toFixed(1)} km</small>
            <b>${locked ? icon('lock') + tier.required : base + ' coins'}</b></button>`
        }).join('')}</div>`}
        <p class="fare">${offer.tier.name} · ${offer.base} base + up to ${2 * Math.round(offer.base / 2)} bonus coins<br>
        Fly direct, avoid recoveries and touch down gently on the centerline.</p>
        ${current ? `<button class="primary" data-panel="">Resume delivery</button>
          <button class="secondary" data-cancel-delivery>Cancel delivery · No payout</button>` :
        `<button class="primary" data-dispatch>Deliver to ${regions[to].name} ${icon('arrow')}</button>`}
      </div>
    </div>`
}

export function receipt(account) {
  const bill = account.last
  const opened = tiers.find((tier) => tier.required === account.completed)
  const next = nextTier(account)
  return `<div class="reward">
    <label>${regions[bill.from].name} → ${regions[bill.to].name}</label>
    <h2>+${bill.total} coins</h2>
    <div class="scorecard">
      <div>Route<strong>${bill.base}</strong></div>
      <div>Flying<strong>+${bill.flying}</strong></div>
      <div>Landing<strong>+${bill.touchdown}</strong></div>
    </div>
    <p>${(bill.flown / 1000).toFixed(1)} km flown · ${bill.recoveries} recoveries · ${bill.stops} extra stops</p>
    <p>${account.completed} delivered · ${opened ? opened.name + ' routes unlocked!' : next ? next.name + ' opens at ' + next.required : 'All routes open'}</p>
    <button class="primary" data-panel="paint">Browse liveries</button>
    <button class="secondary" data-origin="${bill.to}">New delivery from ${regions[bill.to].name}</button>
    <button class="secondary" data-panel="">Stay on runway</button>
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
      <label>${fleet[plane].name} · Preview</label>
      <h2>${option.name}</h2>
    </div>
    <div class="info">
      <div class="routes">${liveries.map((item) => `
        <button class="item ${item.id === id ? 'selected' : ''}" data-swatch="${item.id}" aria-pressed="${item.id === id}">
          <i style="--paint:${item.paint ?? fleet[plane].paint};--trim:${item.trim ?? '#fffbee'}"></i>
          ${item.name}
          <small>${item.id === account.equipped ? 'Applied' : account.owned.includes(item.id) ? 'Owned' : item.price + ' coins'}</small>
        </button>`).join('')}</div>
      <p>One purchase covers your whole fleet. Paint changes appearance only.</p>
      ${applied ? `<button class="primary" data-panel="">${icon('check')} Applied · Resume</button>` :
        owner ? `<button class="primary" data-equip="${id}">Apply to fleet</button>` :
        cost > 0 ? `<button class="primary" data-panel="deliveries">Earn ${cost} more coins ${icon('arrow')}</button>` :
        `<button class="primary" data-buy="${id}">Buy for ${option.price} coins</button>`}
      <div class="pair"><button class="secondary" data-select="${plane}">Hangar</button>
        <button class="secondary" data-panel="deliveries">Deliveries</button></div>
    </div>
  </div>`
}
