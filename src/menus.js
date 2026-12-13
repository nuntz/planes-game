import * as T from 'three'
import { fleet, fleetSize, flybyPrize, flybyGoal, airplane } from './planes.js'
import { regions, missions } from './world.js'
import { score } from './flight.js'
import { $, atlas, icon, fmt } from './hud.js'

export function unlocked(id, save) {
  if (id === flybyPrize) return save.nearMisses >= flybyGoal
  return id < 3 || (id >= 57 ? save.visited.includes(id - 57) : !!save.records[id - 3])
}
const stars = (n) => '★'.repeat(n) + '☆'.repeat(3 - n)
let preview
function showPlane(id) {
  if (!preview) {
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
    renderer.setSize(800, 530, false)
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(41, 800 / 530, 0.1, 60)
    camera.position.set(0, 6, 13.75)
    camera.lookAt(0, 0, 0)
    const key = new T.DirectionalLight(0xfff6df, 2.7)
    key.position.set(-3, 7, 5)
    scene.add(key, new T.HemisphereLight(0xffffff, 0xbbdaff, 1.96))
    preview = { scene, camera, renderer }
  }
  const { scene, camera, renderer } = preview
  if (preview.plane) scene.remove(preview.plane)
  const plane = airplane(id)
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
export function menu(panel, s, save, selection, earned) {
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
  if (panel === 'map') {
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
         `<button class="item ${m === q ? 'selected' : ''}" data-map="${q.id}"><em>0${q.kind + 1}</em>${q.name}<small>${save.records[q.id] ? stars(save.records[q.id].stars) : q.type}</small></button>`,
     )
     .join('')}</div>
   <p>${m.description} · ${m.kind === 3 ? m.goal + ' s' : (m.length / 1000).toFixed(1) + ' km'}<br>
   ${record ? 'Best time ' + fmt(record.time) : 'Earn the ' + fleet[m.id + 3].name + ' · ' + fleet[m.id + 3].type}</p>
   <button class="primary" data-launch="${m.id}">${m.id === s.id && !s.done ? 'Restart' : 'Start'} flight ${icon('arrow')}</button>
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
   </div>
   <div id="fleet">${fleet.map((p) => `<button data-select="${p.id}" class="item ${a === p ? 'selected' : ''}"><i style="color:${p.paint}">${icon('plane')}</i><span>${p.name}<small>${p.type}</small></span>${p.id === s.plane ? icon('check') : unlocked(p.id, save) ? '' : icon('lock')}</button>`).join('')}</div>
   </div>`
  } else if (panel === 'complete') {
    const m = missions[s.id],
      result = score(s)
    const finale = Object.keys(save.records).length === missions.length && earned
    html =
      head(
        finale ? (total === fleet.length ? 'Fleet complete' : 'Tour complete') : 'Flight complete',
        total + ' / ' + fleet.length + ' planes',
      ) +
      `
   <div class="reward">
   <div id="showroom"></div><div class="stars">${stars(result.stars)}</div>
   <h2>${earned ? 'Unlocked' : 'Flown'} · ${fleet[s.id + 3].name}</h2>
   <p>${m.name} · ${fmt(result.time)} · Best ${fmt(save.records[s.id].time)}</p>
   <button class="primary" ${finale ? 'data-finish' : 'data-next'}="1">${finale ? 'Free' : 'Next'} flight with ${fleet[s.id + 3].name} ${icon('arrow')}</button>
   <div class="pair"><button class="secondary" data-launch="${m.id}">Retry</button><button class="secondary" data-panel="map">Flight map</button></div></div>`
  } else {
    html =
      head('Paused', fmt(s.time + s.penalty)) +
      `
  <div class="pause">
  <h2>${fleet[s.plane].name} · ${s.run ? 'Flyby Run' : missions[s.id]?.name || 'Free flight'}</h2>
  <p>${s.run ? 'Pass within 10 m without touching. Each near miss restores half your boost. Earn five across any flights to unlock Sundog.' : missions[s.id]?.description || 'Fly over a runway below 110 m to earn a plane. To land, line up with the runway and hold brake while descending over the first half.'}</p>
  <div class="keys">${[
    ['W / S', 'Climb / dive'],
    ['A / D', 'Turn left / right'],
    ['Shift', 'Boost'],
    ['Space', 'Brake'],
    ['Q / E', 'Roll'],
    ['R', s.run ? 'Restart run' : s.id === -1 ? 'Recover' : 'Retry leg +4s'],
    ['C', 'Camera'],
    ['Drag', 'Look around'],
    ['M', 'Flight map'],
    ['H', 'Hangar'],
  ]
    .map(([key, name]) => `<span><kbd>${key}</kbd>${name}</span>`)
    .join('')}</div>
  <p class="touchHelp">Drag the stick to steer and climb. Use the buttons on the right to brake, boost and roll.</p>
  <button class="primary" data-panel="">Resume flight ${icon('arrow')}</button>
  <div class="pair"><button class="secondary" data-panel="hangar">Hangar</button><button class="secondary" data-panel="map">Flight map</button></div>
  <div class="pair"><button class="secondary" data-free="-1">Free flight</button><button class="secondary" data-retry="1">${s.run ? 'Restart run' : s.id === -1 ? 'Recover' : 'Retry leg'}</button></div>
  ${s.run ? '' : `<button class="secondary" data-run>Flyby Run · ${save.nearMisses >= flybyGoal ? save.nearMisses + ' near misses' : progress + ' for Sundog'}</button>`}
  </div>`
  }
  const scroll = $('fleet')?.scrollTop
  host.innerHTML = '<section class="' + panel + '">' + html + '</section>'
  if (panel === 'map') drawMap(missions[selection], s)
  if (panel === 'hangar') {
    showPlane(selection)
    if (scroll != null) $('fleet').scrollTop = scroll
    else $('fleet').querySelector('.selected').scrollIntoView({ block: 'nearest' })
  }
  if (panel === 'complete') showPlane(s.id + 3)
}
