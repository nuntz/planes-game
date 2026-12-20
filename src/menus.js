import * as T from 'three'
import { fleet, fleetSize, flybyPrize, flybyGoal, airplane, stationaryPropellers } from './planes.js'
import { valleys, volcano } from './watersheds.js'
import { board, receipt, paintShop } from './courierMenus.js'
import { livery } from './deliveries.js'
import { regions, missions, fields } from './world.js'
import { exploring, landmarks, visitors, postcards } from './explore.js'
import { postcard } from './sights.js'
import { times, forecast, conditions } from './weather.js'
import { score, goldTime } from './flight.js'
import { raceTime, ringCourse } from './racing.js'
import { $, atlas, icon, fmt } from './hud.js'

export function unlocked(id, save) {
  if (id === flybyPrize) return save.nearMisses >= flybyGoal
  return id < 3 || (id >= 57 ? save.visited.includes(id - 57) : !!save.records[id - 3])
}
const stars = (n) => '★'.repeat(n) + '☆'.repeat(3 - n)
let preview
function showPlane(id, finish) {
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
  stationaryPropellers(plane)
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
    if (drag === null) plane.rotation.y += 0.003
    renderer.render(scene, camera)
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
    c.strokeText(name, tx, ty)
    c.fillStyle = '#e2fcff'
    c.fillText(name, tx, ty)
  }
  c.restore()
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
function bindings(pairs) {
  return (
    '<div class="keys">' +
    pairs.map(([key, name]) => `<span><kbd>${key}</kbd>${name}</span>`).join('') +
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
function tuning(settings, gamepad) {
  const row = (key, title, choices) => `<div class="conditions pitch">
    <span>${title}</span><div role="group" aria-label="${title}">
    ${choices.map(([value, label]) => `<button data-setting="${key}" data-value='${JSON.stringify(value)}' aria-pressed="${settings[key] === value}">${label}</button>`).join('')}
    </div></div>`
  const pitch = [
    [false, 'Up to climb'],
    [true, 'Down to climb'],
  ]
  return `
    <div class="conditions devices"><div role="group" aria-label="Input settings">
      <button data-device="mouse" aria-pressed="${!gamepad}">Mouse</button>
      <button data-device="gamepad" aria-pressed="${gamepad}">Controller</button>
    </div></div>
    <div ${gamepad ? 'hidden' : ''}>
      <p>Drag from anywhere in the sky. The farther you move, the harder you turn. Release to level out.</p>
      ${row('mouseMode', 'Left button', [
        ['drag', 'Hold'],
        ['toggle', 'Toggle'],
        ['look', 'Look only'],
      ])}
      ${row('mouseRange', 'Sensitivity', [
        [165, 'Fine'],
        [115, 'Balanced'],
        [75, 'Fast'],
      ])}
      ${row('mouseInvert', 'Mouse pitch', pitch)}
      <p>Toggle lets you click once to set the stick center, then click again to release it. Look only restores drag-to-look and disables mouse flight actions.</p>
      ${bindings(mouseBindings)}
    </div>
    <div ${gamepad ? '' : 'hidden'}>
      <div class="padTest"><div><strong id="padStatus"></strong><p>Test the left stick here. Use the D-pad to change settings.</p></div>
        <div class="padScope"><i id="padPreview"></i></div>
      </div>
      ${row('deadZone', 'Dead zone', [
        [0.08, '8%'],
        [0.15, '15%'],
        [0.25, '25%'],
      ])}
      ${row('padCurve', 'Response', [
        [0.75, 'Fine'],
        [0.45, 'Balanced'],
        [0, 'Direct'],
      ])}
      ${row('padInvert', 'Stick pitch', pitch)}
      ${row('rumble', 'Vibration', [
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
        ['A / ×', 'Fly · Select'],
        ['B / ○', 'Back'],
        ['X / □', 'Retry leg'],
        ['Y / △', 'Camera'],
        ['← / →', 'Map · Hangar'],
        ['↑', 'Postcards'],
        ['Menu', 'Pause · Resume'],
        ['D-pad', 'Move focus'],
      ])}
    </div>
    <button class="primary" data-panel="pause">Back to pause</button>`
}

export function menu(panel, s, save, selection, earned, hasGhost) {
  const host = $('overlay')
  host.hidden = !panel
  if (!panel) {
    host.innerHTML = ''
    return
  }
  const total = fleetSize(save)
  const progress = Math.min(save.nearMisses, flybyGoal) + '/' + flybyGoal + ' near misses'
  const head = (title, sub) => `<header><div><label>Azure Air Club</label><h1>${title}</h1></div><b>${sub}</b>
 <button aria-label="Close" data-panel="">${icon('close')}</button></header>`
  let html = ''
  const wallet = save.courier
  if (panel === 'deliveries') {
    html = head('Deliveries', wallet.coins + ' coins') + board(selection, wallet, s.delivery, icon)
  } else if (panel === 'delivered') {
    html = head('Delivered', wallet.coins + ' coins') + receipt(wallet)
  } else if (panel === 'paint') {
    html = head('Liveries', wallet.coins + ' coins') + paintShop(selection, wallet, icon)
  } else if (panel === 'tuning') {
    html = head('Flight controls', '') + tuning(save.controls, selection === 'gamepad')
  } else if (panel === 'album') {
    const wandering = selection === 1
    const free = exploring(s)
    const canTrack = free && !wandering
    const instructions = !free
      ? 'Fly within 300 m to collect a card. Switch to free flight for landmark tracking and boost refills.'
      : wandering
        ? 'Visitors come and go. Fly within 300 m to collect a card and refill boost. Try different skies in the pause menu.'
        : 'Choose a card to track it, then choose it again for runway guidance. Fly within 300 m to collect a card and refill boost.'
    const trails =
      save.cards.length < postcards.length
        ? '<p>Fill the album to unlock permanent rainbow trails in free flight.</p>'
        : free
          ? `<button class="secondary" data-ribbons aria-pressed="${!!save.rainbow}">Rainbow trails · ${save.rainbow ? 'Always on' : 'On discovery'}</button>`
          : '<p>Album complete · Rainbow trails unlocked in free flight.</p>'
    const page = wandering ? visitors : landmarks
    const totalFound = (list) => list.filter((p) => save.cards.includes(p.id)).length
    html =
      head('Postcards', save.cards.length + ' / ' + postcards.length + ' collected') +
      `
      <div class="conditions"><div>
       <button data-page="0" aria-pressed="${!wandering}">Landmarks · ${totalFound(landmarks)}/9</button>
       <button data-page="1" aria-pressed="${wandering}">Chance encounters · ${totalFound(visitors)}/9</button>
      </div></div>
      <p>${instructions}</p>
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
          <div><small>${region}</small><strong>${own ? p.name : p.hint}</strong>
          ${canTrack ? '<span>' + icon(tracked ? 'close' : 'pin') + (tracked ? 'Stop tracking' : 'Track') + '</span>' : ''}</div>
        </${tag}>`
        })
        .join('')}</div>
      ${trails}
      <button class="primary" data-panel="">Resume flight ${icon('arrow')}</button>`
  } else if (panel === 'map') {
    const m = missions[selection],
      r = m.region,
      record = save.records[m.id]
    html =
      head('Flight map', Object.keys(save.records).length + ' / 54 flights') +
      `
  <div class="columns"><div id="chart">
   <canvas id="atlas" width="720" height="720"></canvas>
   ${regions.map((a) => `<button style="left:${50 + a.x * 0.005}%;top:${50 + a.z * 0.005}%" data-map="${a.id * 6}" class="${r === a ? 'selected' : ''}">${a.name}</button>`).join('')}
   </div>
   <div class="info">
   <h2>${r.name}</h2>
   <div class="routes">${missions
     .filter((q) => q.region === r)
     .map(
       (q) =>
         `<button class="item ${m === q ? 'selected' : ''}" data-map="${q.id}"><em>0${q.kind + 1}</em>${q.name}<small>${save.records[q.id]?.longest === q.goal ? '<b class="perfectRun">Perfect</b> ' : ''}${save.records[q.id] ? stars(save.records[q.id].stars) : q.type}</small></button>`,
     )
     .join('')}</div>
   <p>${m.description} · ${m.kind === 3 ? m.goal + ' s' : (m.length / 1000).toFixed(1) + ' km'}<br>
   ${record ? 'Best ' + raceTime(record.time) : 'Earn the ' + fleet[m.id + 3].name + ' · ' + fleet[m.id + 3].type} · ★ ${raceTime(goldTime(m))}
   ${record?.longest ? '<br>Best streak · ' + record.longest + ' / ' + m.goal + ' rings' : ''}</p>
   <button class="primary" data-launch="${m.id}">${m.id === s.id && !s.done ? 'Restart' : 'Start'} flight ${icon('arrow')}</button>
   <button class="secondary" data-origin="${r.id}">${s.delivery ? 'Current delivery' : 'Deliveries'} · ${wallet.coins} coins ${icon('arrow')}</button>
   <button class="secondary" ${save.visited.includes(r.id) ? 'data-park' : 'data-free'}="${r.id}">${save.visited.includes(r.id) ? 'Free flight · Start on runway' : 'Free flight · Track runway'}</button>
   </div></div>`
  } else if (panel === 'hangar') {
    const a = fleet[selection],
      own = unlocked(a.id, save),
      secret = a.id >= 57
    const path = secret ? regions[a.id - 57] : missions[a.id - 3]
    html =
      head('Hangar', total + ' / ' + fleet.length + ' planes') +
      `
   <div class="columns">
   <div class="details">
    <div id="showroom"></div>
    <label>${a.type} · No. ${a.number}</label><h2>${a.name}</h2>
    <div class="stats"><div>Cruise<b>${Math.round(a.speed * 3.6)} km/h</b></div><div>Agility<b>${Math.round(a.handling * 100)}</b></div><div>Boost<b>${a.boost} sec</b></div></div>
    ${own ? `<button class="primary" data-plane="${a.id}">Fly ${a.name} ${icon('plane')}</button>` : a.id === flybyPrize ? `<button class="primary" data-run>Flyby Run · ${progress}</button>` : `<button class="primary" ${secret ? 'data-free' : 'data-launch'}="${path.id}">${secret ? 'Track runway at ' : 'Fly '}${path.name} to unlock</button>`}
    ${own ? `<button class="secondary" data-paint="${a.id}">Liveries · ${livery(wallet.equipped).name}</button>` : ''}
   </div>
   <div id="fleet">${fleet.map((p) => `<button data-select="${p.id}" class="item ${a === p ? 'selected' : ''}"><i style="color:${p.paint}">${icon('plane')}</i><span>${p.name}<small>${p.type}</small></span>${p.id === s.plane ? icon('check') : unlocked(p.id, save) ? '' : icon('lock')}</button>`).join('')}</div>
   </div>`
  } else if (panel === 'complete') {
    const m = missions[s.id],
      result = score(s)
    const finale = Object.keys(save.records).length === missions.length && earned
    const best = save.records[s.id]
    const delta = s.improvement ?? result.time - best.time
    const timeNote = s.improvement
      ? 'New best · −' + delta.toFixed(2) + ' s'
      : earned
        ? 'First finish'
        : delta > 0
          ? '+' + delta.toFixed(2) + ' s from best'
          : 'Matched best'
    html =
      head(
        finale
          ? total === fleet.length
            ? 'Fleet complete'
            : 'Tour complete'
          : s.longest === m.goal
            ? 'Perfect flight'
            : 'Flight complete',
        total + ' / ' + fleet.length + ' planes',
      ) +
      `
   <div class="reward">
   <div id="showroom"></div><div class="stars" aria-label="${result.stars} out of 3 stars">${[1, 2, 3].map((i) => `<span class="${result.stars >= i ? 'lit' : ''}">★</span>`).join('')}</div>
   <h2>${earned ? 'Unlocked · ' + fleet[s.id + 3].name : m.name}</h2>
   <div class="resultTime">${raceTime(result.time)} <b class="${s.improvement ? 'perfectRun' : ''}">${timeNote}</b></div>
   <div class="scorecard">
   <div>Best time<strong>${raceTime(best.time)}</strong></div>
   <div>Gold time<strong>${raceTime(goldTime(m))}</strong></div>
   ${ringCourse(m) && s.perfect != null ? `<div>Perfect<strong>${s.perfect} / ${m.goal}</strong></div><div>Streak<strong>×${s.longest}</strong></div>` : `<div>Crashes<strong>${s.crashes}</strong></div><div>Penalty<strong>+${s.penalty} s</strong></div>`}
   </div>
   <button class="primary" ${finale ? 'data-finish' : 'data-next'}="1">${finale ? 'Free' : 'Next'} flight with ${fleet[s.id + 3].name} ${icon('arrow')}</button>
   <div class="pair"><button class="secondary" data-launch="${m.id}">Retry</button><button class="secondary" data-panel="map">Flight map</button></div></div>`
  } else {
    const sky = conditions(save)
    html =
      head('Paused', fmt(s.time + s.penalty)) +
      `
  <div class="pause">
  <h2>${fleet[s.plane].name} · ${s.delivery ? 'Delivery' : s.run ? 'Flyby Run' : missions[s.id]?.name || 'Free flight'}</h2>
  <p>${s.delivery ? 'Land at ' + regions[s.delivery.to].name + '. Follow the gold marker and line up north or south.' : s.run ? 'Pass within 10 m without touching. Each near miss restores half your boost. Earn five across any flights to unlock Sundog.' : ringCourse(missions[s.id]) ? 'Aim for the center of each ring to build a perfect streak.' : missions[s.id]?.description || 'Look for turquoise diamonds on the radar or press J for postcard clues. Fly over a runway below 110 m to earn a plane. To land, line up with the runway and hold brake as you descend. Leave room to stop.'}</p>
  <div class="conditions">
    <div role="group" aria-label="Time of day">${Object.entries(times)
      .map(
        ([name, hour]) => `<button data-hour="${hour}" aria-pressed="${sky.phase === name}">${name}</button>`,
      )
      .join('')}</div>
    <div role="group" aria-label="Weather">${forecast
      .map(({ name }, i) =>
        forecast.findIndex((w) => w.name === name) === i
          ? `<button data-weather="${i}" aria-pressed="${sky.name === name}">${name}</button>`
          : '',
      )
      .join('')}</div>
  </div>
  <div class="conditions pitch">
    <span id="pitchLabel">Keyboard pitch</span>
    <div role="group" aria-labelledby="pitchLabel">
      <button data-climb="W" aria-pressed="${save.climbKey !== 'S'}">W or ↑ to climb</button>
      <button data-climb="S" aria-pressed="${save.climbKey === 'S'}">S or ↓ to climb</button>
    </div>
  </div>
  ${
    ringCourse(missions[s.id])
      ? `<div class="conditions pitch">
    <span>Ghost plane</span>
    <div role="group" aria-label="Ghost plane">
      ${[['gold', 'Gold pace'], ...(hasGhost ? [['best', 'My best']] : []), ['off', 'Off']].map(([value, label]) => `<button data-pace="${value}" aria-pressed="${(save.pace === 'best' && !hasGhost ? 'gold' : save.pace) === value}">${label}</button>`).join('')}
    </div>
  </div>`
      : ''
  }
  <p id="padLost" hidden>Controller disconnected. Reconnect it or resume with another input.</p>
  ${
    document.body.dataset.input === 'gamepad'
      ? bindings([
          ['Left stick', 'Steer'],
          ['Right stick', 'Look around'],
          ['RT / LT', 'Boost · Brake'],
          ['LB / RB', 'Roll'],
          ['A / B', 'Select · Back'],
          ['Y', 'Camera'],
        ])
      : document.body.dataset.input === 'mouse' && save.controls.mouseMode !== 'look'
        ? bindings(mouseBindings)
        : bindings([
            ['WASD', 'Steer'],
            ['Shift', 'Boost'],
            ['Space', 'Brake'],
            ['Q / E', 'Roll'],
            ['C', 'Camera'],
            ['R', s.run ? 'Restart run' : s.id === -1 ? 'Recover' : 'Retry leg +4s'],
          ])
  }
  <p class="touchHelp">Drag the stick to steer and climb. Use the buttons on the right to brake, boost and roll.</p>
  <button class="secondary tuneButton" data-panel="tuning">Mouse &amp; controller ${icon('arrow')}</button>
  <button class="primary" data-panel="">Resume flight ${icon('arrow')}</button>
  <button class="secondary" data-panel="deliveries">${s.delivery ? 'Current delivery' : 'Deliveries'} · ${wallet.coins} coins</button>
  <div class="pair"><button class="secondary" data-panel="hangar">Hangar</button><button class="secondary" data-panel="map">Flight map</button></div>
  <div class="pair"><button class="secondary" data-free="-1">Free flight</button>
  ${s.run ? '<button class="secondary" data-retry>Restart run</button>' : `<button data-panel="album" class="secondary">${icon('postcard')} Postcards · ${save.cards.length}/${postcards.length}</button>`}</div>
  ${missions[s.id] ? `<div class="pair"><button class="secondary" data-retry>Retry leg · +4 s</button><button class="secondary" data-launch="${s.id}">Restart flight<span class="restartKey">Shift + R</span></button></div>` : s.run ? '' : '<button class="secondary" data-retry>Recover</button>'}
  ${s.run ? '' : `<button class="secondary" data-run>Flyby Run · ${save.nearMisses >= flybyGoal ? save.nearMisses + ' near misses' : progress + ' for Sundog'}</button>`}
  <a class="repo" href="https://github.com/nuntz/planes-game" target="_blank" rel="noopener noreferrer" aria-label="View on GitHub (opens in a new tab)">
    ${icon('github')} View on GitHub ${icon('external')}
  </a>
  </div>`
  }
  const scroll = $('fleet')?.scrollTop
  host.innerHTML = '<section class="' + panel + '">' + html + '</section>'
  if (panel === 'deliveries') drawMap({ start: fields[selection.from], route: [fields[selection.to]] }, s)
  if (panel === 'paint') showPlane(selection.plane, selection.id)
  if (panel === 'map') drawMap(missions[selection], s)
  if (panel === 'hangar') {
    showPlane(selection, wallet.equipped)
    if (scroll != null) $('fleet').scrollTop = scroll
    else $('fleet').querySelector('.selected').scrollIntoView({ block: 'nearest' })
  }
  if (panel === 'complete') showPlane(earned ? s.id + 3 : s.plane, wallet.equipped)
}
