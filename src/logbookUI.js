import { graduateBadge } from './schoolUI.js'
import { tr, decimal } from './i18n.js'
import { regions } from './world.js'
import { fleet } from './planes.js'
import { postcards } from './explore.js'
import { achievements, collected, pilotLog } from './logbook.js'

export function logbook(save, icon) {
  const log = pilotLog(save)
  const goals = achievements(save)
  const clock = [Math.floor(log.seconds / 3600), Math.floor(log.seconds / 60) % 60, Math.floor(log.seconds % 60)]
    .map((n, i) => i ? String(n).padStart(2, '0') : n)
    .join(':')
  return `<div class="campaign">
    <div class="pilotLog">
      <div>
        <h2>${tr('Logbook')}</h2>
        <dl>
          <div><dt>${tr('Air time')}</dt><dd>${clock}</dd></div>
          <div><dt>${tr('Distance')}</dt><dd>${decimal(log.metres / 1000, 1)} km</dd></div>
          <div><dt>${tr('Landings')}</dt><dd>${log.landings}</dd></div>
        </dl>
        ${graduateBadge(save, icon)}
      </div>
      <div class="logActions">
        ${collected(save) ? `<button class="primary" data-panel="credits">${icon('film')}${tr('Full collection')} · ${tr('Credits')}</button>` : ''}
        <button class="contractRow" data-panel="album">${icon('postcard')}${tr('Postcards')}<span>${save.cards.length} / ${postcards.length} ${icon('chevron')}</span></button>
        <button class="contractRow" data-panel="replays">${icon('film')}${tr('Replays')}<span>${icon('chevron')}</span></button>
      </div>
    </div>
    <article>
      <div>
        <h2>${tr('Achievements')} <span>${goals.filter(a => a.earned).length} / ${goals.length}</span></h2>
        ${goals.map(({ name, goal, count, target, earned }) => `
          <div class="logRow ${earned ? 'earned' : ''}"><span>${tr(name)}<small>${tr(goal)}</small></span>
          <b>${earned ? `<span role="img" aria-label="${tr('Done')}">${icon('check')}</span>` : count + ' / ' + target}</b></div>`).join('')}
      </div>
      <div>
        <h2>${tr('Regions')} <span>${log.regions.length} / ${regions.length}</span></h2>
        <p><span>${icon('plane')} ${tr('Visited')}</span><span>${icon('moon')} ${tr('Night landing')}</span></p>
        ${regions.map(({ name, id }) => `<div class="logRow">
          <span>${tr(name)}</span>
          <b>${log.regions.includes(id) ? `<span role="img" aria-label="${tr('Visited')}">${icon('plane')}</span>` : ''}</b>
          <b>${log.nights.includes(id) ? `<span role="img" aria-label="${tr('Night landing')}">${icon('moon')}</span>` : ''}</b>
        </div>`).join('')}
      </div>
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
