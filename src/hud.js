import { fleet, fleetSize, flybyGoal } from './planes.js'
import { goldTime, landingStatus } from './flight.js'
import { missions, regions, regionAt, height, bearing, clamp, turn, TAU, fields } from './world.js'
import { exploring, landmarks, postcards, discoveryPosition } from './explore.js'
import { chartColor } from './land.js'

export const $ = (id) => document.getElementById(id)
const glyphs = {
  plane:
    '<path fill="currentColor" stroke="none" d="M10.4 4q1.6-6 3.2 0l.45 5 8.7 5v2.3l-8.7-2.55-.48 5.35 2.6 2.3v1.45L12 21.8l-4.17 1.05V21.4l2.6-2.3-.48-5.35-8.7 2.55V14l8.7-5Z"/>',
  map: '<path d="M2 5l6-2.5 8 3 6-2.5v16l-6 2.5-8-3L2 21zM8 3v15m8-12v15"/>',
  flag: '<path d="M4 22V3m1 1q3-2 8 0t7 0v10q-2 2-7 0t-8 0" fill="currentColor"/>',
  sound: '<path d="M3 9v6h4l5 4V5L7 9z" fill="currentColor"/><path d="M16 9q3 3 0 6m3-9q6 6 0 12"/>',
  mute: '<path d="M3 9v6h4l5 4V5L7 9z" fill="currentColor"/><path d="m16 10 5 5m0-5-5 5"/>',
  pause: '<path fill="currentColor" d="M6 5h3v14H6zM15 5h3v14h-3z"/>',
  boost: '<path fill="currentColor" d="m14 2-11 12h8l-2 8 12-13h-9Z"/>',
  speed:
    '<path d="M3 18a10 10 0 1 1 18 0M12 15l5-7M4 13h1m2-6 1 1m4-3v1m7 7h1"/><circle cx="12" cy="15" r="1"/>',
  altitude: '<path d="m2 19 7-12 4 7 3-5 6 10zm15-17v5m-2-3 2-2 2 2"/>',
  pin: '<path d="M19 10q0 5-7 12-7-7-7-12a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  postcard:
    '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M3 17l6-7 4 5 3-3 5 5"/><circle cx="16.5" cy="8.5" r="1.5"/>',
  arrow: '<path d="M3 12h18m-7-7 7 7-7 7"/>',
  github:
    '<path fill="currentColor" stroke="none" d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.4-4-1.4-.5-1.4-1.3-1.8-1.3-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.9 2.8 1.4 3.5 1.1.1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-6a4.7 4.7 0 0 1 1.2-3.2c-.1-.3-.5-1.6.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.6.2 2.9.1 3.2a4.7 4.7 0 0 1 1.2 3.2c0 4.7-2.8 5.7-5.5 6 .5.4.9 1.1.9 2.2v3.2c0 .3.2.7.8.6A12 12 0 0 0 12 .3Z"/>',
  external: '<path d="M5 19 19 5M7 5h12v12"/>',
}
export const icon = (name) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" fill="none">${glyphs[name]}</svg>`
export const fmt = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
let touchControls
export function setupHUD() {
  touchControls = matchMedia('(pointer: coarse), (max-width: 720px)')
  document.body.insertAdjacentHTML(
    'beforeend',
    `
 <div id="hud">
 <div class="corner">
 <div class="brand"><svg viewBox="0 0 76 44" fill="currentColor"><path d="M1 9h25l5 5H6zm8 8h20l5 5H14zm8 8h14l3 5H22zM75 9H50l-5 5h25zm-8 8H47l-5 5h20zm-8 8H45l-3 5h12z"/><path d="M35 9q3-16 6 0l1 8 14 12v3l-14-5-1 9 4 5v2l-7-2-7 2v-2l4-5-1-9-14 5v-3l14-12z"/></svg>PLANES<span>!</span></div>
 <button id="objective" class="glass" data-panel="map">
 <div class="row"><i>${icon('flag')}</i><strong id="title"></strong><b id="count"></b></div>
 <div id="hint"></div><div id="segments"></div>
 </button>
 <div id="clock" class="glass"></div></div><div id="aim"><i></i></div><div id="ping"></div>
 <canvas id="compass" width="680" height="118"></canvas>
 <nav>
 <button class="glass" data-panel="hangar" aria-label="Hangar" title="Hangar (H)">${icon('plane')}<span>Hangar</span><b id="total"></b></button>
 <button class="glass" data-panel="map" aria-label="Map" title="Flight map (M)">${icon('map')}<span>Map</span></button>
 <button class="glass" id="sound" aria-label="Sound" title="Toggle sound (F)">${icon('sound')}</button>
 <button class="glass" data-panel="pause" aria-label="Pause" title="Pause (Esc)">${icon('pause')}</button>
 </nav>
 <button id="conditions" class="glass" data-panel="pause" aria-label="Time and weather" title="Time and weather · Arrow shows wind drift"><b id="localTime"></b><span id="weather"></span><span id="wind"><i>${icon('arrow')}</i><span></span></span></button>
 <button id="album" hidden class="glass" data-panel="album" title="Postcards (J)">${icon('postcard')}<span>Postcards</span><b></b></button>
 <button id="radar" data-panel="map" aria-label="Open flight map"><canvas id="mini" width="400" height="400"></canvas><span class="glass">${icon('pin')}<b id="location"></b></span></button>
 <div class="instruments glass">
 <div class="gauges">
 <div><label>${icon('speed')} Speed</label><strong id="speed">223</strong><small>km/h</small></div>
 <div><label>${icon('altitude')} Altitude</label><strong id="alt">280</strong><small>m</small></div>
 </div>
 <div class="power">${icon('boost')}<div><div id="fuel"></div></div></div>
 </div>
 <div id="controls" class="glass">
 <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Steer</span><span><kbd>Shift</kbd> Boost</span><span><kbd>Space</kbd> Brake</span><span><kbd>Q</kbd><kbd>E</kbd> Roll</span><span><kbd>C</kbd> Camera</span>
 </div>
 <div id="touch"><div id="stick"><i></i></div><div class="touchButtons"><button data-key="Space" class="glass">Brake</button><button data-key="KeyE" class="glass">Roll</button><button data-key="ShiftLeft" class="glass">Boost</button></div></div>
 <div id="marker"><b></b><i></i></div>
 <div id="notice" class="glass"></div>
 <div id="toast" class="glass"></div>
 </div>
 <div id="overlay" hidden></div>`,
  )
}
let map
export function atlas() {
  if (map) return map
  map = document.createElement('canvas')
  const size = 864
  map.width = map.height = size
  let ctx = map.getContext('2d')
  const img = ctx.createImageData(size, size)
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      let x = (i / size - 0.5) * 20000,
        z = (j / size - 0.5) * 20000
      let h = height(x, z),
        r = regionAt(x, z)
      const c = chartColor(h, r, x, z).clone().convertLinearToSRGB()
      let l = (h < 0 ? 0.78 : 0.95) * 255
      img.data.set([c.r * l, c.g * l, c.b * l, 255], (j * size + i) * 4)
    }
  ctx.putImageData(img, 0, 0)
  return map
}
const gold = '#ffcf32',
  navy = '#092745'
function circle(c, x, y, r, fill, stroke, w = 2) {
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  if (fill) {
    c.fillStyle = fill
    c.fill()
  }
  if (stroke) {
    c.lineWidth = w
    c.strokeStyle = stroke
    c.stroke()
  }
}
function radar(s, g, traffic, cards) {
  let c = $('mini').getContext('2d')
  c.save()
  c.clearRect(0, 0, 400, 400)
  c.translate(200, 200)
  circle(c, 0, 0, 196, '#0a2945de', '#ffffffee', 4)
  c.save()
  circle(c, 0, 0, 183)
  c.clip()
  c.rotate(-s.heading)
  const x = (p) => (p.x - s.x) * 0.132,
    y = (p) => (p.z - s.z) * 0.132
  c.drawImage(atlas(), x({ x: -10000 }), y({ z: -10000 }), 2640, 2640)
  circle(c, 0, 0, 88, null, '#fff4')
  for (let p of fields) {
    c.fillStyle = '#f5ffff'
    c.fillRect(x(p) - 4, y(p) - 45, 8, 90)
  }
  if (exploring(s)) {
    for (const p of [...landmarks, ...(s.explore?.events || [])]) {
      if (p.collected || p.intensity < 0.1 || (p.region !== undefined && cards.includes(p.id))) continue
      c.save()
      const point = discoveryPosition(p, s.time)
      c.translate(x(point), y(point))
      c.rotate(s.heading + Math.PI / 4)
      c.fillStyle = '#43ffde'
      c.strokeStyle = navy
      c.lineWidth = 4
      c.fillRect(-9, -9, 18, 18)
      c.strokeRect(-9, -9, 18, 18)
      c.restore()
    }
  }
  for (const plane of traffic) {
    const p = plane.position
    if (plane.visible && Math.abs(p.y - s.y) < 120 && plane.position.distanceToSquared(s) < 1200 ** 2)
      circle(c, x(p), y(p), 7, '#ff6950', navy, 2)
  }
  const m = missions[s.id]
  if (g) {
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(x(g), y(g))
    if (m && m?.kind !== 3) for (let p of m.route.slice(s.progress + 1, s.progress + 6)) c.lineTo(x(p), y(p))
    c.setLineDash([9, 9])
    c.strokeStyle = '#ffffffee'
    c.lineWidth = 4
    c.stroke()
    c.setLineDash([])
    if (m && m?.kind !== 3)
      for (let p of m.route.slice(s.progress + 1, s.progress + 6)) circle(c, x(p), y(p), 6, navy, 'white', 3)
    let a = Math.min(1, 162 / Math.hypot(x(g), y(g)))
    circle(c, x(g) * a, y(g) * a, 13, gold, navy, 4)
    circle(c, x(g) * a, y(g) * a, 6, navy)
  }
  c.restore()
  for (let i = 0; i < 36; i++) {
    c.rotate(TAU / 36)
    c.fillStyle = '#ffffffb8'
    c.fillRect(-1, -183, 2, i % 3 ? 6 : 11)
  }
  c.font = '900 26px "Figtree Variable", Arial'
  c.textAlign = 'center'
  let nx = -Math.sin(s.heading) * 156,
    ny = -Math.cos(s.heading) * 156
  c.fillStyle = 'white'
  c.lineWidth = 7
  c.strokeStyle = navy
  c.strokeText('N', nx, ny + 9)
  c.fillText('N', nx, ny + 9)
  c.beginPath()
  c.moveTo(0, -29)
  c.lineTo(17, 17)
  c.lineTo(0, 10)
  c.lineTo(-17, 17)
  c.closePath()
  c.lineWidth = 5
  c.stroke()
  c.fill()
  c.restore()
}
function compass(s) {
  const c = $('compass').getContext('2d')
  c.clearRect(0, 0, 680, 118)
  c.save()
  c.translate(340, 0)
  c.shadowColor = '#13365eaa'
  c.shadowBlur = 6
  c.shadowOffsetY = 2
  const h = (s.heading / TAU) * 72
  for (let i = Math.floor(h) - 14; i <= h + 14; i++) {
    let x = (i - h) * 25
    c.globalAlpha = clamp((340 - Math.abs(x)) / 90)
    c.fillStyle = 'white'
    if (i % 9 === 0) {
      c.font = '900 30px "Figtree Variable", Arial'
      c.textAlign = 'center'
      c.fillText(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][(i / 9 + 8) % 8], x, 35)
    }
    c.fillRect(x - 1.5, i % 3 ? 64 : 51, 3, i % 3 ? 11 : 24)
  }
  c.globalAlpha = 1
  c.fillStyle = gold
  c.beginPath()
  c.moveTo(0, 78)
  c.lineTo(-13, 99)
  c.lineTo(13, 99)
  c.fill()
  c.restore()
}
let timer = 0
export function toast(t) {
  clearTimeout(timer)
  $('toast').textContent = t
  timer = setTimeout(() => ($('toast').textContent = ''), 2200)
}
const landingHints = {
  ground: '',
  waterBrake: 'Hold brake to land on water',
  shore: 'Shore ahead · Go around',
  level: 'Level your wings to land on water',
  water: 'Open water · Brake and descend',
  align: 'Align with the runway',
  brake: 'Hold brake to land',
  short: 'Runway too short · Go around',
  clear: 'Clear to land · Brake and descend',
}
function setText(node, value) {
  if (node.textContent !== value) node.textContent = value
}
let old = ''
export function updateHUD(s, active, save, ready, crash, traffic, sky) {
  $('album').hidden = !exploring(s)
  if (exploring(s)) setText($('album').lastElementChild, save.cards.length + ' / ' + postcards.length)
  setText($('localTime'), fmt(sky.hour * 60).padStart(5, '0'))
  setText($('weather'), sky.name)
  const wind = $('wind')
  wind.hidden = sky.speed < 0.5
  wind.firstChild.style.transform = 'rotate(' + (Math.atan2(sky.windZ, sky.windX) - s.heading) + 'rad)'
  setText(wind.lastChild, Math.round(sky.speed * 3.6) + ' km/h')
  const m = missions[s.id],
    g = active?.g
  const touch = touchControls.matches && !document.body.classList.contains('keyboard')
  const climb = touch ? '' : save.climbKey
  const key = [
    climb,
    s.id,
    s.run,
    s.nearMisses,
    save.nearMisses,
    s.progress | 0,
    s.miss,
    s.near,
    s.done,
    s.parked,
    s.afloat,
    g?.field,
    s.guide,
  ].join('/')
  if (old !== key) {
    old = key
    $('title').textContent = s.parked
      ? s.afloat
        ? 'On water'
        : 'On runway'
      : s.run
        ? 'Flyby Run'
        : m?.name || 'Free flight'
    $('count').textContent = s.run
      ? save.nearMisses >= flybyGoal
        ? '× ' + s.nearMisses
        : save.nearMisses + ' / ' + flybyGoal
      : m
        ? Math.floor(s.progress) + ' / ' + m.goal
        : save.visited.length + ' / 9'
    const action = g?.action
    $('hint').textContent = s.parked
      ? `${climb ? 'Press ' + climb : 'Push up'} or boost to take off`
      : s.run
        ? 'Near misses · Pass within 10 m'
        : s.miss ||
          (action === 'boost'
            ? 'Hold Shift through the blue ring'
            : action === 'roll'
              ? 'Roll through the ring · Q / E'
              : m?.kind === 3
                ? s.near
                  ? 'In formation · Match throttle'
                  : 'Catch the leader · Stay within 180 m'
                : m?.description ||
                  (g?.region !== undefined
                    ? 'Explore ' + regions[g.region].name + ' · Follow the diamond'
                    : g
                      ? 'Fly over ' + regions[g.field].name + ' runway below 110 m'
                      : 'All runways found · Look for turquoise diamonds'))
    $('segments').innerHTML =
      m || s.run
        ? Array.from(
            { length: s.run ? flybyGoal : m.goal },
            (_, j) => '<i class="' + ((s.run ? save.nearMisses : s.progress) > j ? 'gold' : '') + '"></i>',
          ).join('')
        : ''
  }
  $('total').textContent = fleetSize(save) + ' / ' + fleet.length
  $('location').textContent = regionAt(s.x, s.z).name
  $('speed').textContent = Math.round(s.speed * 3.6)
  $('alt').textContent = Math.round(s.y)
  $('fuel').style.transform = 'scaleX(' + s.charge + ')'
  $('controls').classList.toggle('away', s.time > 8 && !ready)
  $('clock').hidden = ready || !m
  if (m) $('clock').innerHTML = fmt(s.time + s.penalty) + ' <span>★ ' + fmt(goldTime(m)) + '</span>'
  $('aim').hidden = ready || !m || !active?.aim
  if (active?.aim) {
    $('aim').style.top = active.aim.y + 'px'
    $('aim').style.left = active.aim.x + 'px'
  }
  compass(s)
  radar(s, g, traffic, save.cards)
  const marker = $('marker')
  marker.hidden = !active || s.parked || s.takeoff
  let alert = ''
  if (active && !s.parked && !s.takeoff) {
    let { pos, radius, d } = active
    let angle = turn(bearing(s, g) - s.heading)
    const outside = !pos || pos.x < 45 || pos.x > innerWidth - 45 || pos.y < 25 || pos.y > innerHeight - 42
    const action = g.action
    const x = outside
      ? !pos
        ? angle < 0
          ? 46
          : innerWidth - 46
        : clamp(pos.x, 46, innerWidth - 46)
      : pos.x
    const y = outside
      ? clamp(pos?.y || innerHeight * 0.48, 120, innerHeight - 130)
      : Math.max(109, pos.y - radius - 12)
    marker.hidden = !outside && d < 130 && m?.kind !== 3
    marker.firstChild.textContent =
      (g.region !== undefined ? '◆ ' : '') +
      (action ? action.toUpperCase() + ' · ' : '') +
      Math.round(d) +
      ' m'
    marker.style.cssText =
      'left:' +
      x +
      'px;top:' +
      y +
      'px;--accent:' +
      (g.region !== undefined
        ? '#43ffde'
        : action === 'roll'
          ? '#ff5a9c'
          : action === 'boost'
            ? '#4aefff'
            : gold)
    marker.lastChild.style.transform =
      'rotate(' +
      (outside ? (!pos || Math.abs(angle) > 0.62 ? (angle < 0 ? 90 : -90) : pos.y < 100 ? 180 : 0) : 0) +
      'deg)'
    if (m && Math.abs(angle) > 1.8) alert = 'Turn back · R to retry this leg'
    if (m?.kind === 3 && d > 495) alert = 'Falling behind · Boost or press R to regroup'
  }
  if (s.y - height(s.x, s.z) < 55 || s.y < 45) alert = climb ? 'Pull up · ' + climb : 'Pull up'
  alert = landingHints[landingStatus(s)] ?? alert
  if (Math.max(Math.abs(s.x), Math.abs(s.z)) > 9350) alert = 'Edge of the archipelago · Turn back'
  if (!ready && s.shield > 0 && !alert) alert = 'Traffic shield · ' + Math.ceil(s.shield) + ' s'
  if (crash) {
    alert = crash.midair ? 'Midair collision' : 'Crash'
    if (crash.pose.obstacle) alert += ' · ' + crash.pose.obstacle
    if (m) alert += ' · +4 s'
  }
  $('notice').textContent = alert
}
