import { openFlight } from './tour.js'
import { stars } from './stars.js'
import { drawCourse, tourPanel, challengesPanel, storyPage, pastePanel, skyPanel, tourResult, objectiveResult } from './tourUI.js'
import { briefing as challengeBriefing, shareButton, verdict } from './challenge.js'
import { credits, logbook } from './logbookUI.js'
import { achievements, collected } from './logbook.js'
import { tr, decimal, coins } from './i18n.js'
import * as T from 'three'
import { fleet, unlocked, fleetSize, flybyPrize, flybyGoal, airplane, stationaryPropellers } from './planes.js'
import { valleys, volcano } from './watersheds.js'
import { board, courierProgress, receipt, paintShop, smokeShop } from './courierMenus.js'
import { briefing, debrief, schoolProgress } from './schoolUI.js'
import { livery } from './deliveries.js'
import { regions, courseFor, missions, fields } from './world.js'
import { exploring, landmarks, visitors, postcards } from './explore.js'
import { postcard } from './sights.js'
import { freePanel, refreshSetup } from './freeFlightUI.js'
import { titleScreen, mainMenu, backButton, modeHeader, modeFooter, replaces, powerNotice } from './home.js'
import { pauseMenu, settings, tuning } from './pause.js'
import { flightClock, planeRestriction, score, goldTime } from './flight.js'
import { minSink } from './dynamics.js'
import { raceTime, ringCourse, loadGhost, replayRecord, recordsFor } from './racing.js'
import { $, atlas, icon, fmt } from './hud.js'

export { unlocked } from './planes.js'
let preview
function showPlane(id, finish, still = false) {
  if (!preview) {
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
    renderer.setSize(800, 530, false)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFSoftShadowMap
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(41, 800 / 530, 0.1, 60)
    camera.position.set(0, 5.9, 13.25)
    camera.lookAt(0, 0, 0)
    const key = new T.DirectionalLight(0xfff6df, 2.7)
    key.position.set(-6, 13, 8)
    key.castShadow = true
    Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, far: 32 })
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.normalBias = 0.016
    key.shadow.bias = -0.00045
    key.shadow.intensity = 0.76
    const rim = new T.DirectionalLight(0x94dbff, 1.95)
    rim.position.set(1, 0.4, -2)
    scene.add(key, rim, new T.HemisphereLight(0xfffafa, 0x9ec5ff, 1.64))
    preview = { scene, camera, renderer }
  }
  const { scene, camera, renderer } = preview
  if (preview.plane) scene.remove(preview.plane)
  const plane = airplane(id, false, finish)
  // The showroom lights and turntable are sized in model coordinates.
  plane.scale.setScalar(1)
  stationaryPropellers(plane)
  // Allow for the nearer tip swinging past the camera on a long-span glider.
  camera.position.set(0, 5.9, 13.25).multiplyScalar(Math.max(1, plane.userData.span / 6.55))
  for (const part of plane.children) {
    if (['navigation', 'core', 'thrust'].includes(part.name)) part.visible = false
  }
  plane.traverse((part) => {
    if (part.isMesh && !part.material.transparent) part.castShadow = part.receiveShadow = true
  })
  scene.add(plane)
  preview.plane = plane
  plane.rotation.y = 2.4
  plane.rotation.z = -0.14
  if (still) {
    // A single frame of the player's own plane, including the current livery.
    const canvas = renderer.domElement
    canvas.onpointerdown = canvas.onpointermove = canvas.onlostpointercapture = null
    $('aircraft').append(canvas)
    renderer.render(scene, camera)
    return
  }
  $('showroom').append(renderer.domElement)
  let drag = null
  renderer.domElement.onpointerdown = (e) => {
    drag = e.clientX
    renderer.domElement.setPointerCapture(e.pointerId)
  }
  renderer.domElement.onpointermove = (e) => {
    if (drag !== null) {
      plane.rotation.y += (e.clientX - drag) * 0.014
      drag = e.clientX
    }
  }
  renderer.domElement.onlostpointercapture = () => (drag = null)
  function draw() {
    if (plane !== preview.plane || !renderer.domElement.isConnected) return
    if (!$('overlay').hidden) {
      if (drag === null) plane.rotation.y += 0.003
      renderer.render(scene, camera)
    }
    requestAnimationFrame(draw)
  }
  draw()
}
function drawMap(m, s) {
  const c = $('atlas').getContext('2d')
  c.drawImage(atlas(), 0, 0, 720, 720)
  c.strokeStyle = '#ffffff32'
  c.lineWidth = 1
  for (let j = 0; j < 720; j += 36) {
    c.beginPath()
    c.moveTo(j, 0)
    c.lineTo(j, 720)
    c.moveTo(0, j)
    c.lineTo(720, j)
    c.stroke()
  }
  const x = (p) => 360 + 0.036 * p.x,
    y = (p) => 360 + 0.036 * p.z
  // Put the names out over the sea, clear of the region buttons.
  c.save()
  c.font = 'italic 600 16px Figtree, sans-serif'
  c.lineJoin = 'round'
  c.textAlign = 'center'
  const sites = [
    ...valleys.map((v) => ({ name: v.name, point: v.sections[0] })),
    { name: 'Caldera', point: volcano },
  ]
  for (const { name, point } of sites) {
    const u = x(point),
      v = y(point)
    const tx = Math.max(75, Math.min(645, u)),
      ty = v + (point === volcano ? 34 : -31)
    c.lineWidth = 1.6
    c.strokeStyle = '#e1f8ff'
    c.beginPath()
    c.moveTo(u, v)
    c.lineTo(tx, ty + (ty < v ? 6 : -16))
    c.stroke()
    c.beginPath()
    c.arc(u, v, 3.2, 0, Math.PI * 2)
    c.fillStyle = point === volcano ? '#ff6f38' : '#77efff'
    c.fill()
    c.stroke()
    c.lineWidth = 4
    c.strokeStyle = '#113b62'
    c.strokeText(tr(name), tx, ty, 144)
    c.fillStyle = '#e2fcff'
    c.fillText(tr(name), tx, ty, 144)
  }
  c.restore()
  if (m) {
    c.beginPath()
    c.moveTo(x(m.start), y(m.start))
    for (const p of m.route) c.lineTo(x(p), y(p))
    c.lineWidth = 5
    c.strokeStyle = '#143456'
    c.stroke()
    c.lineWidth = 3
    c.strokeStyle = '#ffd337'
    c.stroke()
    for (const p of m.route) {
      c.fillStyle = 'white'
      c.beginPath()
      c.arc(x(p), y(p), 3, 0, 7)
      c.fill()
    }
  }
  c.fillStyle = 'white'
  c.translate(x(s), y(s))
  c.rotate(s.heading)
  c.beginPath()
  c.moveTo(0, -16)
  c.lineTo(9, 11)
  c.lineTo(0, 6)
  c.lineTo(-9, 11)
  c.closePath()
  c.strokeStyle = '#092341'
  c.stroke()
  c.fill()
}
function regionChart(offer, current) {
  return `<div id="chart" role="group" aria-label="${tr('Region')}">
   <canvas id="atlas" width="720" height="720"></canvas>
   ${regions.map((a) => `<button style="left:${50 + a.x * 0.005}%;top:${50 + a.z * 0.005}%" ${offer
     ? `data-origin="${a.id}" aria-pressed="${a.id === offer.from}" ${a.id === offer.to ? 'class="arrival"' : ''} ${current ? 'disabled' : ''}`
     : `data-region="${a.id}"`}>${tr(a.name)}</button>`).join('')}
   </div>`
}

export function menu(panel, s, save, selection, earned, hasGhost, fromMain, camera, device, draft, parent, hangar) {
  const host = $('overlay')
  host.hidden = !panel
  if (!panel) {
    host.innerHTML = ''
    return
  }
  const total = fleetSize(save)
  const progress = tr('{count} near misses', {
    count: Math.min(save.nearMisses, flybyGoal) + '/' + flybyGoal,
  })
  const back = parent ?? draft?.mode ?? (fromMain ? 'main' : '')
  const club = fromMain || parent ? backButton(back) : '<label>Azure Air Club</label>'
  const head = (title, sub) => `<header><div>${club}<h1>${tr(title)}</h1></div><b>${sub}</b>
 <button aria-label="${tr('Close')}" data-panel="${back}">${icon('close')}</button></header>`
  let html = ''
  const wallet = save.courier
  const records = recordsFor(save)
  if (panel === 'title') html = titleScreen(s)
  else if (panel === 'free') html = freePanel(draft, s, save, regionChart())
  else if (panel === 'tour') html = tourPanel(s, save, draft)
  else if (panel === 'challenges') html = challengesPanel(s, save, draft)
  else if (panel === 'flightSky') html = skyPanel(draft)
  else if (panel === 'paste') html = pastePanel()
  else if (panel === 'intro' || panel === 'ending') html = storyPage(selection, panel === 'ending')
  else if (panel === 'main') html = mainMenu(s, save, selection, device)
  else if (panel === 'settings') html = modeHeader(save, 'Settings') + settings(s, save, hasGhost, true) + modeFooter(panel)
  else if (panel === 'tuning' && parent === 'settings')
    html = head('Controls', '') + tuning(s, save, selection, true)
  else if (panel === 'modeChange') {
    html = `<h1>${tr('Flight mode')} · ${tr(selection ? 'Manual' : 'Assisted')}</h1>
      <p id="modeWarning">${tr('Changing flight mode removes the time to beat. A flight flown in both modes is unranked.')}</p>
      <button class="primary" data-cancel-mode aria-describedby="modeWarning">${tr('Cancel')}</button>
      <button class="secondary" data-accept-mode>${tr('Change flight mode')}</button>`
  } else if (panel === 'challenge') {
    html = head('Challenge', 'Azure Air Club') + powerNotice(fleet[s.plane].glider) + challengeBriefing(selection, save.records)
  } else if (panel === 'logbook') {
    const goals = achievements(save)
    const progress = tr('Achievements') + ' · ' + goals.filter(a => a.earned).length + ' / ' + goals.length
    html = modeHeader(save, 'Pilot', progress, back) + logbook(save, icon, goals) + modeFooter(panel, !fromMain)
  } else if (panel === 'credits' && collected(save)) {
    html = head('Full collection', tr('Credits')) + credits(save)
  } else if (panel === 'replays') {
    const saved = missions.filter((m) => loadGhost(m.id, replayRecord(records[m.id])))
    html =
      head('Replays', 'Azure Air Club') +
      `
      ${selection ? `<button class="primary" data-replay="recent">${icon('play')}${tr('Instant replay')} · ${raceTime(selection)}</button>` : ''}
      <p>${tr('Instant replay keeps up to a minute of your latest flight. Finish a ring course to save your best run on this device.')}</p>
      ${
        saved.length
          ? `<h2>${tr('My best')}</h2><div class="routes">${saved
              .map(
                (m) =>
                  `<button class="item" data-replay="${m.id}">${icon('play')} ${tr(m.name)}<small>${raceTime(replayRecord(records[m.id]).time)}</small></button>`,
              )
              .join('')}</div>`
          : ''
      }`
  } else if (panel === 'school') {
    html = modeHeader(save, 'Flight school', schoolProgress(save), back) +
      briefing(save, icon, fromMain, selection) + modeFooter(panel, !fromMain)
  } else if (panel === 'graduate') {
    html = head(selection.bill ? 'First landing' : 'Lesson complete', schoolProgress(save)) + debrief(save, selection, icon)
  } else if (panel === 'deliveries') {
    html = modeHeader(save, 'Courier', courierProgress(wallet), back) +
      board(selection, wallet, s, icon, regionChart(selection, s.delivery), powerNotice(fleet[s.plane].glider) + replaces(s)) + modeFooter(panel, !fromMain)
  } else if (panel === 'delivered') {
    html = head('Delivered', coins(wallet.coins)) + receipt(wallet)
  } else if (panel === 'trails') {
    html = head('Wing trails', coins(wallet.coins)) + smokeShop(wallet, icon)
  } else if (panel === 'paint') {
    html = head('Liveries', coins(wallet.coins)) + paintShop(selection, wallet, icon)
  } else if (panel === 'album') {
    const wandering = selection === 1
    const free = !draft && exploring(s)
    const canTrack = free && !wandering
    const instructions = !free
      ? 'Fly within 300 m to collect a card. Switch to free flight for landmark tracking and boost refills.'
      : wandering
        ? 'Visitors come and go. Fly within 300 m to collect a card and refill boost. Try different skies in the pause menu.'
        : 'Choose a card to track it, then choose it again for runway guidance. Fly within 300 m to collect a card and refill boost.'
    const trails =
      save.cards.length < postcards.length
        ? `<p>${tr('Fill the album to unlock permanent rainbow trails in free flight.')}</p>`
        : free
          ? `<button class="secondary" data-ribbons aria-pressed="${!!save.rainbow}">${tr('Rainbow trails')} · ${save.rainbow ? tr('Always on') : tr('On discovery')}</button>`
          : `<p>${tr('Album complete · Rainbow trails unlocked in free flight.')}</p>`
    const page = wandering ? visitors : landmarks
    const totalFound = (list) => list.filter((p) => save.cards.includes(p.id)).length
    html =
      head(
        'Postcards',
        tr('{count} / {total} collected', { count: save.cards.length, total: postcards.length }),
      ) +
      `
      <div class="conditions"><div>
       <button data-page="0" aria-pressed="${!wandering}">${tr('Landmarks')} · ${totalFound(landmarks)}/9</button>
       <button data-page="1" aria-pressed="${wandering}">${tr('Chance encounters')} · ${totalFound(visitors)}/9</button>
      </div></div>
      <p>${tr(instructions)}</p>
      <div class="postcards">${page
        .map((p) => {
          const own = save.cards.includes(p.id)
          const tracked = canTrack && p.region === s.guide
          const tag = canTrack ? 'button' : 'article'
          const region = wandering
            ? { fair: 'Fair skies', dark: 'Night', wet: 'Rain' }[p.when] || 'Open skies'
            : regions[p.region].name
          return `<${tag} ${canTrack ? 'data-guide="' + p.region + '" aria-pressed="' + tracked + '"' : ''} class="postcard ${own ? 'found' : ''}">
          <div class="print">${own ? '<img alt="" src="' + postcard(p.id) + '">' : '<b>?</b>'}</div>
          <div><small>${tr(region)}</small><strong>${tr(own ? p.name : p.hint)}</strong>
          ${canTrack ? '<span>' + icon(tracked ? 'close' : 'pin') + tr(tracked ? 'Stop tracking' : 'Track') + '</span>' : ''}</div>
        </${tag}>`
        })
        .join('')}</div>
      ${trails}
      <button class="primary" data-panel="${draft ? 'free' : ''}">${tr(draft ? 'Free flight' : 'Resume flight')} ${icon('arrow')}</button>`
  } else if (panel === 'hangar') {
    const a = fleet[selection],
      own = unlocked(a.id, save),
      secret = a.id >= 57
    const path = secret ? regions[a.id - 57] : missions[a.id - 3]
    const restriction = planeRestriction(a.id, s, draft)
    let action
    if (own && restriction) action = ''
    else if (draft?.mode === 'free' && s.afloat && a.frame !== 6)
      action = `<p>${tr('Take off before switching to a land plane')}</p>`
    else if (own)
      action = `<button class="primary" data-plane="${a.id}">${draft ? tr('Select') : tr('Fly {plane}', { plane: a.name })} ${icon('plane')}</button>`
    else if (a.id === flybyPrize)
      action = `<button class="primary" data-panel="challenges">${tr('Flyby Run')} · ${progress}</button>`
    else if (!secret && path.id >= 42 && !openFlight(save.records, path.id))
      action = `<button class="primary" data-panel="tour">${tr('Finish in the Tour')}</button>`
    else
      action = `<button class="primary" ${secret ? `data-free="${path.id}"` : 'data-panel="tour"'}>${secret ? tr('Set up Free flight to {region}', { region: tr(path.name) }) : tr('Fly {flight} to unlock', { flight: tr(path.name) })}</button>`
    const planes = draft || hangar.owned ? fleet.filter(p => unlocked(p.id, save)) : fleet
    const filter = draft ? '' : `<div class="conditions fleetFilter"><div role="group" aria-label="${tr('Aircraft')}">
      <button data-fleet="all" aria-pressed="${!hangar.owned}">${tr('All planes')}</button>
      <button data-fleet="owned" aria-pressed="${hangar.owned}">${tr('My planes')}</button>
      <button data-fleet="current">${tr('Equipped plane')}</button>
    </div></div>`
    html = modeHeader(save, 'Hangar', '', back) + `
   <div class="campaign">
    <div class="aircraftList">
      <label>${tr('Aircraft')}</label>${filter}
      <div id="fleet">${planes.map((p) => `<button data-select="${p.id}" class="fleetRow" ${a === p ? 'aria-current="true"' : ''}>
        <i style="color:${p.paint}">${icon('plane')}</i><span>${p.name}<small>${tr(p.type)}</small></span>
        ${p.id === (draft?.plane ?? s.plane) ? icon('check') : !unlocked(p.id, save) || planeRestriction(p.id, s, draft) ? icon('lock') : ''}
      </button>`).join('')}</div>
    </div>
    <article class="preview">
      <label>${tr(a.type)} · ${tr('No.')} ${a.number}</label><h2>${a.name}</h2>
      <div id="showroom"></div>
      ${restriction && (own || a.glider) ? `<p>${tr(restriction)}</p>` : ''}
      ${action}
      ${own && !draft ? `<div class="pair"><button class="secondary" data-paint="${a.id}">${tr('Liveries')} · ${tr(livery(wallet.equipped).name)}</button>
        <button class="secondary" data-panel="trails">${tr('Wing trails')}</button></div>` : ''}
    </article>
    <article class="performance">
      <label>${tr('Performance')}</label>
      <div class="stats">
        <div>${tr('Cruise')}<b>${Math.round(a.speed * 3.6)} km/h</b></div>
        <div>${tr('Top speed')}<b>${Math.round(a.topSpeed * 3.6)} km/h</b></div>
        <div>${tr('Stall')}<b>${Math.round(a.stall * 3.6)} km/h</b></div>
        <div>${tr(a.climb ? 'Climb' : 'Min. sink')}<b>${a.climb || decimal(minSink, 1)} m/s</b></div>
        <div>${tr('Roll')}<b>${decimal(a.rollTime, 2)} s</b></div>
        ${a.glider ? '' : `<div>${tr('Boost')}<b>${a.boost} s</b></div>`}
      </div>
    </article>
   </div>` + modeFooter(panel, back !== 'main')
  } else if (panel === 'runResult' && selection.thermal) {
    const { plane, points, previous, end, unranked, replay } = selection
    const note = unranked ? 'Unranked' : points > previous ? 'New best' : ''
    html = head('Thermal climb', fleet[plane].name) + `
      <div class="reward">
        <label>${tr(end)} · ${tr('Height gained')}</label>
        <div class="runPoints"><strong>${points} <small>m</small></strong></div>
        ${note ? `<h2>${tr(note)}</h2>` : ''}
        <p>${tr('Previous best')} · ${previous} m</p>
        <button class="primary" data-thermal>${icon('roll')}${tr('Fly again')}</button>
        <div class="pair">
          ${replay ? `<button class="secondary" data-replay="recent">${icon('film')}${tr('Instant replay')}</button>` : ''}
          <button class="secondary" data-panel="challenges">${tr('Challenges')}</button>
        </div>
      </div>`
  } else if (panel === 'runResult') {
    const { points, previous, flybys, count, closest, longest, replay } = selection
    const note = selection.unranked ? tr('Unranked') : points > previous
      ? tr('New best')
      : tr('Best') + ' · ' + previous + ' pts'
    const passes = flybys.map((pass, i) =>
      `<div class="${pass ? 'scored' : ''}" style="--i:${i}">
        <small>${i + 1}</small>${pass?.boost ? icon('boost') : ''}
        <b>${pass ? decimal(pass.gap, 2) + ' m' : '—'}</b>
      </div>`,
    ).join('')
    html = head('Flyby Run', fleet[s.plane].name) + `
      <div class="reward">
        <div class="runPoints">${icon('plane')}<strong>${points} <small>pts</small></strong>${icon('plane')}</div>
        <h2>${note}</h2>
        <div class="scorecard">
          <div>${tr('Near misses')}<strong>${count} / ${flybys.length}</strong></div>
          <div>${tr('Closest')}<strong>${count ? decimal(closest, 2) + ' m' : '—'}</strong></div>
          <div>${tr('Streak')}<strong>×${longest}</strong></div>
        </div>
        <div class="runPasses">${passes}</div>
        <p>${tr('Fly closer for more points. Boost adds 50 before the streak multiplier, up to ×5.')}</p>
        <button class="primary" data-run>${icon('roll')}${tr('Fly again')}</button>
        <div class="pair">
          ${replay ? `<button class="secondary" data-replay="recent">${icon('film')}${tr('Instant replay')}</button>` : ''}
          <button class="secondary" data-panel="">${tr('Free flight')}</button>
        </div>
      </div>`
  } else if (panel === 'complete') {
    const m = courseFor(s),
      result = score(s)
    const finale = Object.keys(save.records).length === missions.length && earned
    const best = records[s.id]
    const delta = s.improvement ?? result.time - (best?.time ?? result.time)
    const timeNote = s.unranked ? tr('Unranked') : s.improvement
      ? tr('New best · −{time} s', { time: decimal(delta, 2) })
      : earned || s.firstModelFinish
        ? tr('First finish')
        : delta > 0
          ? tr('+{time} s from best', { time: decimal(delta, 2) })
          : tr('Matched best')
    html = earned && !s.attack && !s.targetTime && !finale ? tourResult(s, save, result) :
      head(
        finale
          ? 'Tour complete'
          : s.longest === m.goal
            ? 'Perfect flight'
            : 'Flight complete',
        tr('{count} / {total} planes', { count: total, total: fleet.length }),
      ) +
      `
   <div class="reward">
   <div id="showroom"></div>${stars(result.stars)}
   <h2>${earned ? tr('Unlocked · {plane}', { plane: fleet[s.id + 3].name }) : tr(m.name)}</h2>
   ${objectiveResult(s)}
   ${verdict(s.targetTime, result.time)}
   ${m.figures || m.style ? '' : `<div class="resultTime">${raceTime(result.time)} <b class="${s.improvement ? 'perfectRun' : ''}">${timeNote}</b></div>
   <div class="scorecard">
   <div>${tr('Best time')}<strong>${best?.time == null ? '—' : raceTime(best.time)}</strong></div>
   <div>${tr('Gold time')}<strong>${raceTime(goldTime(m))}</strong></div>
   ${ringCourse(m) && s.perfect != null ? `<div>${tr('Perfect')}<strong>${s.perfect} / ${m.goal}</strong></div><div>${tr('Streak')}<strong>×${s.longest}</strong></div>` : `<div>${tr('Crashes')}<strong>${s.crashes}</strong></div><div>${tr('Penalty')}<strong>+${Number.isInteger(s.penalty) ? s.penalty : decimal(s.penalty, 1)} s</strong></div>`}
   </div>`}
   ${collected(save) ? `<button class="secondary" data-panel="credits">★ ${tr('Full collection')} · ${tr('Credits')}</button>` : ''}
   <button class="primary" ${finale ? 'data-finish' : `data-launch="${m.id}"`}>${finale ? tr('Free flight with {plane}', { plane: fleet[s.id + 3].name }) : tr('Retry')} ${icon('arrow')}</button>
   ${s.unranked || m.figures || m.style ? '' : shareButton('flight', m.id, result.time, s.manual, s.courseVersion ?? 1)}
   ${s.trace?.frames.length > 1 ? `<button class="secondary" data-replay="finish">${icon('film')}${tr('Watch replay')}</button>` : ''}
   <div class="pair"><button class="secondary" data-panel="tour">${tr('Tour')}</button><button class="secondary" data-attack="${m.id}">${tr('Challenges')}</button></div></div>`
  } else {
    const active = panel === 'tuning' ? panel : selection
    html =
      (active === 'flight' ? '' : head('Paused', fmt(flightClock(s)))) +
      pauseMenu(s, save, active, active === 'flight' ? device : selection, hasGhost, camera)
  }
  const scroll = $('fleet')?.scrollTop
  const mode = ['free', 'tour', 'challenges', 'deliveries', 'school', 'flightSky', 'hangar', 'logbook', 'settings'].includes(panel)
  host.innerHTML = '<section class="' + panel + (mode ? ' mode' : '') + '">' + html + '</section>'
  const warning = host.querySelector('.flightDetail .replaces')
  if (warning) {
    warning.id = 'replaceWarning'
    host.querySelector('.flightDetail .primary').setAttribute('aria-describedby', warning.id)
  }
  if (panel === 'pause' && selection === 'flight') showPlane(s.plane, wallet.equipped, true)
  if (panel === 'deliveries')
    drawMap(
      { start: fields[selection.from], route: [...(selection.leg?.markers ?? []), fields[selection.to]] },
      s,
    )
  if (panel === 'tour') drawCourse(host.querySelector('[data-course]'))
  if (panel === 'school') showPlane(0, wallet.equipped, true)
  if (panel === 'paint') showPlane(selection.plane, selection.id)
  if (panel === 'free') {
    drawMap(null, s)
    showPlane(draft.plane, wallet.equipped, true)
    refreshSetup(draft, save)
  }
  if (panel === 'flightSky') refreshSetup(draft, save)
  if (panel === 'hangar') {
    showPlane(selection, wallet.equipped)
    const list = $('fleet')
    const row = list.querySelector('[aria-current]')
    list.scrollTop = scroll ?? 0
    if (row.offsetTop < list.scrollTop || row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2
  }
  if (panel === 'credits') showPlane(s.plane, wallet.equipped)
  if (panel === 'complete') showPlane(earned ? s.id + 3 : s.plane, wallet.equipped)
}
