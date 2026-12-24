import { graduateBadge } from './schoolUI.js'
import { tr, decimal } from './i18n.js'
import { regions } from './world.js'
import { fleet } from './planes.js'
import { postcards } from './explore.js'
import { collected, pilotLog } from './logbook.js'

export function logbook(save, icon, goals) {
  const log = pilotLog(save)
  const clock = [Math.floor(log.seconds / 3600), Math.floor(log.seconds / 60) % 60, Math.floor(log.seconds % 60)]
    .map((n, i) => i ? String(n).padStart(2, '0') : n)
    .join(':')
  return `<div class="campaign">
    <div class="pilotLog">
      <label>${tr('Logbook')}</label>
      <div class="scorecard">
        <div>${tr('Air time')}<strong>${clock}</strong></div>
        <div>${tr('Distance')}<strong>${decimal(log.metres / 1000, 1)} km</strong></div>
        <div>${tr('Landings')}<strong>${log.landings}</strong></div>
        <div>${tr('Regions')}<strong>${log.regions.length} / ${regions.length}</strong></div>
      </div>
      ${graduateBadge(save, icon)}
      ${collected(save) ? `<button class="primary" data-panel="credits">${icon('film')}${tr('Full collection')} · ${tr('Credits')}</button>` : ''}
      <button class="contractRow" data-panel="album">${icon('postcard')}${tr('Postcards')}<span>${save.cards.length} / ${postcards.length} ${icon('chevron')}</span></button>
      <button class="contractRow" data-panel="replays">${icon('film')}${tr('Replays')}<span>${icon('chevron')}</span></button>
    </div>
    <article>
      <h2>${tr('Achievements')}</h2>
      ${goals.map(({ name, goal, count, target, earned }) => `
        <div class="logRow ${earned ? 'earned' : ''}"><span>${tr(name)}<small>${tr(goal)}</small></span>
        <b>${earned ? '★' : count + ' / ' + target}</b></div>`).join('')}
    </article>
    <article>
      <h2>${tr('Regions')}</h2>
      <p>${icon('plane')} ${tr('Visited')} &nbsp; ${icon('moon')} ${tr('Night landing')}</p>
      ${regions.map(({ name, id }) => `<div class="logRow">
        <span>${tr(name)}</span>
        <b>${log.regions.includes(id) ? `<span role="img" aria-label="${tr('Visited')}">${icon('plane')}</span>` : '–'}</b>
        <b>${log.nights.includes(id) ? `<span role="img" aria-label="${tr('Night landing')}">${icon('moon')}</span>` : '–'}</b>
      </div>`).join('')}
    </article>
  </div>`
}

export function credits(save) {
  return `<div class="reward">
    <div id="showroom"></div>
    <h2>${tr('All islands, all wings')}</h2>
    <p>${tr('{planes} planes and {cards} postcards. The whole club is yours.', { planes: fleet.length, cards: postcards.length })}</p>
    <div class="roll">
      <label>${tr('Pilot')}</label><strong>${tr('You')} · ${decimal(save.logbook.metres / 1000, 1)} km</strong>
      <label>${tr('Game')}</label><strong>Azure Air Club</strong>
      <label>${tr('Graphics and type')}</label><strong>Three.js · Figtree · Barlow Condensed</strong>
      <h2>${tr('Thanks for flying!')}</h2>
    </div>
    <button class="primary" data-panel="">${tr('Resume flight')}</button>
    <button class="secondary" data-panel="logbook">${tr('Logbook')}</button>
  </div>`
}
