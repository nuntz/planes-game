import { briefing as challengeBriefing, shareButton, verdict } from './challenge.js'
import { credits, logbook } from './logbookUI.js'
import { achievements, collected } from './logbook.js'
import { tr, decimal, coins } from './i18n.js'
import * as T from 'three'
import { fleet, fleetSize, flybyPrize, flybyGoal, airplane, stationaryPropellers } from './planes.js'
import { valleys, volcano } from './watersheds.js'
import { board, receipt, paintShop, smokeShop } from './courierMenus.js'
import { briefing, graduation } from './schoolUI.js'
import { livery } from './deliveries.js'
import { regions, missions, fields } from './world.js'
import { exploring, landmarks, visitors, postcards } from './explore.js'
import { postcard } from './sights.js'
import { freePanel, refreshSetup } from './freeFlightUI.js'
import { titleScreen, mainMenu } from './home.js'
import { pauseMenu, settings } from './pause.js'
import { canCarry, score, goldTime } from './flight.js'
import { minSink } from './dynamics.js'
import { raceTime, ringCourse, loadGhost, modelFor, recordsFor } from './racing.js'
import { $, atlas, icon, fmt } from './hud.js'

export function unlocked(id, save) {
  if (id === flybyPrize) return save.nearMisses >= flybyGoal
  return id < 3 || (id >= 57 ? save.visited.includes(id - 57) : !!save.records[id - 3])
}
const stars = (n) => '★'.repeat(n) + '☆'.repeat(3 - n)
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
function regionChart(selected) {
  return `<div id="chart" role="group" aria-label="${tr('Region')}">
   <canvas id="atlas" width="720" height="720"></canvas>
   ${regions.map((a) => `<button style="left:${50 + a.x * 0.005}%;top:${50 + a.z * 0.005}%" ${!selected ? `data-region="${a.id}"` : `data-map="${a.id * 6}" class="${selected === a ? 'selected' : ''}"`}>${tr(a.name)}</button>`).join('')}
   </div>`
}

export function menu(panel, s, save, selection, earned, hasGhost, fromMain, camera, device, draft) {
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
  const back = draft ? 'free' : fromMain ? 'main' : ''
  const club = fromMain
    ? `<button class="backMain" data-panel="${back}">${icon('arrow')}${tr(draft ? 'Free flight' : 'Main menu')}</button>`
    : `<label>Azure Air Club</label>`
  const head = (title, sub) => `<header><div>${club}<h1>${tr(title)}</h1></div><b>${sub}</b>
 <button aria-label="${tr('Close')}" data-panel="${back}">${icon('close')}</button></header>`
  let html = ''
  const wallet = save.courier
  const records = recordsFor(save)
  if (panel === 'title') html = titleScreen(s)
  else if (panel === 'free') html = freePanel(draft, s, save, regionChart())
  else if (panel === 'main') html = mainMenu(s, save, selection)
  else if (panel === 'settings') html = head('Settings', '') + settings(s, save, hasGhost, true)
  else if (panel === 'challenge') {
    html = head('Challenge', 'Azure Air Club') + challengeBriefing(selection)
  } else if (panel === 'logbook') {
    const goals = achievements(save)
    html = head('Logbook', '★ ' + goals.filter((a) => a.earned).length + ' / ' + goals.length) +
      `<div class="pair"><button class="secondary" data-panel="album">${icon('postcard')}${tr('Postcards')}</button>
       <button class="secondary" data-panel="replays">${icon('film')}${tr('Replays')}</button></div>` + logbook(save, icon)
  } else if (panel === 'credits' && collected(save)) {
    html = head('Full collection', tr('Credits')) + credits(save)
  } else if (panel === 'replays') {
    const saved = missions.filter((m) => loadGhost(m.id, records[m.id]))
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
                  `<button class="item" data-replay="${m.id}">${icon('play')} ${tr(m.name)}<small>${raceTime(records[m.id].time)}</small></button>`,
              )
              .join('')}</div>`
          : ''
      }`
  } else if (panel === 'school') {
    html = head('Flight school', tr('1 min')) + briefing(wallet, icon)
  } else if (panel === 'graduate') {
    html = head('First landing', coins(wallet.coins)) + graduation(selection, wallet, icon)
  } else if (panel === 'deliveries') {
    html = head('Deliveries', coins(wallet.coins)) + board(selection, wallet, s.delivery, icon, s.plane, save.manual)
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
  } else if (panel === 'map') {
    const m = missions[selection],
      r = m.region,
      record = records[m.id]?.time != null ? records[m.id] : undefined
    html =
      head('Flight map', tr('{count} / 54 flights', { count: Object.keys(save.records).length })) +
      `
  <div class="columns">${regionChart(r)}
   <div class="info">
   <h2>${tr(r.name)}</h2>
   <div class="routes">${missions
     .filter((q) => q.region === r)
     .map(
       (q) =>
         `<button class="item ${m === q ? 'selected' : ''}" data-map="${q.id}"><em>0${q.kind + 1}</em>${tr(q.name)}<small>${records[q.id]?.longest === q.goal ? `<b class="perfectRun">${tr('Perfect')}</b> ` : ''}${save.records[q.id] ? stars(save.records[q.id].stars) : tr(q.type)}</small></button>`,
     )
     .join('')}</div>
   <p>${tr(m.description)} · ${m.kind === 3 ? m.goal + ' s' : decimal(m.length / 1000, 1) + ' km'}<br>
   ${record ? tr(record.model === modelFor(save.manual) ? 'Best' : 'Previous model') + ' ' + raceTime(record.time) : save.records[m.id] ? tr('Best') + ' —' : tr('Earn the {plane}', { plane: fleet[m.id + 3].name }) + ' · ' + tr(fleet[m.id + 3].type)} · ★ ${raceTime(goldTime(m))}
   ${record?.longest ? '<br>' + tr('Best streak · {count} / {total} rings', { count: record.longest, total: m.goal }) : ''}</p>
   <button class="primary" data-launch="${m.id}">${tr(m.id === s.id && !s.done ? 'Restart flight' : 'Start flight')} ${icon('arrow')}</button>
   ${record?.model === modelFor(save.manual) ? shareButton('flight', m.id, record.time, save.manual) : ''}
   ${loadGhost(m.id, record) ? `<button class="secondary" data-replay="${m.id}">${icon('film')}${tr('Watch best run')}</button>` : ''}
   <button class="secondary" data-origin="${r.id}">${tr(s.delivery ? 'Current delivery' : 'Deliveries')} · ${coins(wallet.coins)} ${icon('arrow')}</button>
   <button class="secondary" ${save.visited.includes(r.id) ? 'data-park' : 'data-free'}="${r.id}">${tr(save.visited.includes(r.id) ? 'Free flight · Start on runway' : 'Free flight · Track runway')}</button>
   </div></div>`
  } else if (panel === 'hangar') {
    const a = fleet[selection],
      own = unlocked(a.id, save),
      secret = a.id >= 57
    const path = secret ? regions[a.id - 57] : missions[a.id - 3]
    let action
    if (draft && s.afloat && a.frame !== 6)
      action = `<p>${tr('Take off before switching to a land plane')}</p>`
    else if (own && !canCarry(a.id, s.delivery))
      action = `<p>${tr('Heavy cargo exceeds the floatplane payload limit.')}</p>`
    else if (own)
      action = `<button class="primary" data-plane="${a.id}">${draft ? tr('Select') : tr('Fly {plane}', { plane: a.name })} ${icon('plane')}</button>`
    else if (a.id === flybyPrize)
      action = `<button class="primary" data-run>${tr('Flyby Run')} · ${progress}</button>`
    else
      action = `<button class="primary" ${secret ? 'data-free' : 'data-launch'}="${path.id}">${secret ? tr('Track runway at {region} to unlock', { region: tr(path.name) }) : tr('Fly {flight} to unlock', { flight: tr(path.name) })}</button>`
    const planes = draft ? fleet.filter(p => unlocked(p.id, save)) : fleet
    html =
      head('Hangar', tr('{count} / {total} planes', { count: total, total: fleet.length })) +
      `
   <div class="columns">
   <div class="details">
    <div id="showroom"></div>
    <label>${tr(a.type)} · ${tr('No.')} ${a.number}</label><h2>${a.name}</h2>
    <div class="stats">
      <div>${tr('Cruise')}<b>${Math.round(a.speed * 3.6)} km/h</b></div>
      <div>${tr('Top speed')}<b>${Math.round(a.topSpeed * 3.6)} km/h</b></div>
      <div>${tr('Stall')}<b>${Math.round(a.stall * 3.6)} km/h</b></div>
      <div>${tr(a.climb ? 'Climb' : 'Min. sink')}<b>${a.climb || decimal(minSink, 1)} m/s</b></div>
      <div>${tr('Roll')}<b>${decimal(a.rollTime, 2)} s</b></div>
      <div>${tr(a.climb ? 'Boost' : 'Race tow')}<b>${a.boost} s</b></div>
    </div>
    ${action}
    ${own && !draft ? `<div class="pair"><button class="secondary" data-paint="${a.id}">${tr('Liveries')} · ${tr(livery(wallet.equipped).name)}</button>
      <button class="secondary" data-panel="trails">${tr('Wing trails')}</button></div>` : ''}
   </div>
   <div id="fleet">${planes.map((p) => `<button data-select="${p.id}" class="item ${a === p ? 'selected' : ''}"><i style="color:${p.paint}">${icon('plane')}</i><span>${p.name}<small>${tr(p.type)}</small></span>${p.id === (draft?.plane ?? s.plane) ? icon('check') : unlocked(p.id, save) ? '' : icon('lock')}</button>`).join('')}</div>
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
    const m = missions[s.id],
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
    html =
      head(
        finale
          ? total === fleet.length
            ? 'Fleet complete'
            : 'Tour complete'
          : s.longest === m.goal
            ? 'Perfect flight'
            : 'Flight complete',
        tr('{count} / {total} planes', { count: total, total: fleet.length }),
      ) +
      `
   <div class="reward">
   <div id="showroom"></div><div class="stars" aria-label="${tr('{count} out of 3 stars', { count: result.stars })}">${[1, 2, 3].map((i) => `<span class="${result.stars >= i ? 'lit' : ''}">★</span>`).join('')}</div>
   <h2>${earned ? tr('Unlocked · {plane}', { plane: fleet[s.id + 3].name }) : tr(m.name)}</h2>
   ${verdict(s.targetTime, result.time)}
   <div class="resultTime">${raceTime(result.time)} <b class="${s.improvement ? 'perfectRun' : ''}">${timeNote}</b></div>
   <div class="scorecard">
   <div>${tr('Best time')}<strong>${best?.time == null ? '—' : raceTime(best.time)}</strong></div>
   <div>${tr('Gold time')}<strong>${raceTime(goldTime(m))}</strong></div>
   ${ringCourse(m) && s.perfect != null ? `<div>${tr('Perfect')}<strong>${s.perfect} / ${m.goal}</strong></div><div>${tr('Streak')}<strong>×${s.longest}</strong></div>` : `<div>${tr('Crashes')}<strong>${s.crashes}</strong></div><div>${tr('Penalty')}<strong>+${s.penalty} s</strong></div>`}
   </div>
   ${collected(save) ? `<button class="secondary" data-panel="credits">★ ${tr('Full collection')} · ${tr('Credits')}</button>` : ''}
   <button class="primary" ${finale ? 'data-finish' : 'data-next'}="1">${tr(finale ? 'Free flight with {plane}' : 'Next flight with {plane}', { plane: fleet[s.id + 3].name })} ${icon('arrow')}</button>
   ${s.unranked ? '' : shareButton('flight', m.id, result.time, s.manual)}
   ${s.trace?.frames.length > 1 ? `<button class="secondary" data-replay="finish">${icon('film')}${tr('Watch replay')}</button>` : ''}
   <div class="pair"><button class="secondary" data-launch="${m.id}">${tr('Retry')}</button><button class="secondary" data-panel="map">${tr('Flight map')}</button></div></div>`
  } else {
    const active = panel === 'tuning' ? panel : selection
    html =
      (active === 'flight' ? '' : head('Paused', fmt(s.delivery?.elapsed ?? s.time + s.penalty))) +
      pauseMenu(s, save, active, active === 'flight' ? device : selection, hasGhost, camera)
  }
  const scroll = $('fleet')?.scrollTop
  host.innerHTML = '<section class="' + panel + '">' + html + '</section>'
  if (panel === 'pause' && selection === 'flight') showPlane(s.plane, wallet.equipped, true)
  if (panel === 'deliveries')
    drawMap(
      { start: fields[selection.from], route: [...(selection.leg?.markers ?? []), fields[selection.to]] },
      s,
    )
  if (panel === 'paint') showPlane(selection.plane, selection.id)
  if (panel === 'free') {
    drawMap(null, s)
    showPlane(draft.plane, wallet.equipped, true)
    refreshSetup(draft, save)
  }
  if (panel === 'map') drawMap(missions[selection], s)
  if (panel === 'hangar') {
    showPlane(selection, wallet.equipped)
    if (scroll != null) $('fleet').scrollTop = scroll
    else $('fleet').querySelector('.selected').scrollIntoView({ block: 'nearest' })
  }
  if (panel === 'credits') showPlane(s.plane, wallet.equipped)
  if (panel === 'complete') showPlane(earned ? s.id + 3 : s.plane, wallet.equipped)
}
