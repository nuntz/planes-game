import { grade, programme } from './display.js'
import { fogBanks, remaining, wingStation } from './navigation.js'
import { demonstration, lineCeiling, phaseCall, radioTarget, revealDuration, signal } from './objectives.js'
import { missionWeather, windExposure } from './weather.js'
import { lessonName } from './drills.js'
import { lessonProgress } from './school.js'
import { lessonKey, lessonPrompt } from './schoolUI.js'
import { language, tr, decimal } from './i18n.js'
import { fleet, flybyGoal } from './planes.js'
import { target, levelWings, flightClock, goldTime, landingStatus, rotationSpeed, touchdownAge } from './flight.js'
import {
  courseFor,
  regions,
  regionAt,
  settlements,
  height,
  flightSurface,
  runwayApproach,
  bearing,
  clamp,
  turn,
  TAU,
  fields,
} from './world.js'
import { exploring, landmarks, postcards, discoveryPosition } from './explore.js'
import { chartColor } from './land.js'
import { network } from './routes.js'
import { ringGlyph } from './ringSymbols.js'
import { racePlace, split, raceTime, hasRings, sweetSpot, flybyKey } from './racing.js'
import { flybyScore, lanes, maxMultiplier } from './flyby.js'

export const $ = (id) => document.getElementById(id)
const glyphs = {
  book: '<path d="M5 20V5q0-2 2-2h12v14H7a2 2 0 0 0 0 4h12M9 8h6m-6 4h4"/>',
  moon: '<path d="M20 15A9 9 0 0 1 9 3a9.3 9.3 0 1 0 11 12Z"/>',
  expand: '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  shrink: '<path d="M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M3 15v6h18v-6"/>',
  upload: '<path d="M12 15V3m-5 5 5-5 5 5M3 15v6h18v-6"/>',
  camera: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',
  film: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M10 9v6l5-3z" fill="currentColor"/>',
  eye: '<path d="M2 12Q12-4 22 12Q12 28 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  grid: '<path d="M8 3v18m8-18v18M3 8h18M3 16h18"/>',
  loop: '<path d="M3 11V9q0-3 3-3h14l-4-4m5 11v2q0 3-3 3H4l4 4"/>',
  previous: '<path d="M6 5v14m12-13L9 12l9 6Z"/>',
  next: '<path d="M18 5v14M6 6l9 6-9 6Z"/>',
  reset: '<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>',
  play: '<path d="M6 4v16l14-8Z" fill="currentColor"/>',
  chevron: '<path d="M9 5l7 7-7 7"/>',
  compass: '<circle cx="12" cy="12" r="10"/><path d="M17 7l-3 7-7 3 3-7Z"/>',
  parcel: ringGlyph('parcel'),
  school: '<path d="M2 9l10-5 10 5-10 5zM6 12v5q6 5 12 0v-5M22 9v7"/>',
  pad: '<path d="M8 6h8q4 0 5 5l1 6q0 5-6-2H8q-6 7-6 2l1-6q1-5 5-5Z"/><path d="M6 11h4M8 9v4m7-1h.1m2.9-2h.1"/>',
  settings: '<path d="M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11"/><circle cx="10" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/>',
  breeze: '<path d="M3 8h10a3 3 0 1 0-3-3M2 12h17a2.6 2.6 0 1 0-2.5-3M4 16h9a3 3 0 1 1-3 3"/>',
  rain: '<path d="M6 14a4 4 0 0 1 0-8 6 6 0 0 1 11 1 3.5 3.5 0 0 1 1 7zM8 17l-2 4m7-4-2 4m7-4-2 4"/>',
  mist: '<path d="M2 6h13M6 10h15M3 14h14M8 18h14"/>',
  storm: '<path d="M6 14a4 4 0 0 1 0-8 6 6 0 0 1 11 1 3.5 3.5 0 0 1 1 7m-5-4-4 6h6l-4 6"/>',
  plane:
    '<path fill="currentColor" stroke="none" d="M10.4 4q1.6-6 3.2 0l.45 5 8.7 5v2.3l-8.7-2.55-.48 5.35 2.6 2.3v1.45L12 21.8l-4.17 1.05V21.4l2.6-2.3-.48-5.35-8.7 2.55V14l8.7-5Z"/>',
  map: '<path d="M2 5l6-2.5 8 3 6-2.5v16l-6 2.5-8-3L2 21zM8 3v15m8-12v15"/>',
  flag: '<path d="M4 22V3m1 1q3-2 8 0t7 0v10q-2 2-7 0t-8 0" fill="currentColor"/>',
  sound: '<path d="M3 9v6h4l5 4V5L7 9z" fill="currentColor"/><path d="M16 9q3 3 0 6m3-9q6 6 0 12"/>',
  mute: '<path d="M3 9v6h4l5 4V5L7 9z" fill="currentColor"/><path d="m16 10 5 5m0-5-5 5"/>',
  pause: '<path fill="currentColor" d="M6 5h3v14H6zM15 5h3v14h-3z"/>',
  ring: ringGlyph('ring'),
  boost: ringGlyph('boost'),
  brake: '<path d="M5 5v14m7-14v14m7-14v14" stroke-width="3"/>',
  roll: ringGlyph('roll'),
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
// Keep the original labels for switching back without replacing live controls.
const labels = []
export function localizeHUD() {
  document.documentElement.lang = language
  for (const update of labels) update()
  $('toast').textContent = ''
}

let touchControls
export const brand = `<div class="brand"><svg viewBox="0 0 76 44" aria-hidden="true" fill="currentColor"><path d="M1 9h25l5 5H6zm8 8h20l5 5H14zm8 8h14l3 5H22zM75 9H50l-5 5h25zm-8 8H47l-5 5h20zm-8 8H45l-3 5h12z"/><path d="M35 9q3-16 6 0l1 8 14 12v3l-14-5-1 9 4 5v2l-7-2-7 2v-2l4-5-1-9-14 5v-3l14-12z"/></svg>Azure <span>Air Club</span></div>`

export function setupHUD() {
  touchControls = matchMedia('(pointer: coarse), (max-width: 720px)')
  document.body.insertAdjacentHTML(
    'beforeend',
    `
 <div id="hud">
 <div class="flightHeader">
   <div class="corner">
     <div id="mission" class="glass">
       <button id="objective" data-panel="tour">
         <div class="row"><strong id="title"></strong><b id="count"></b></div>
         <div id="hint"></div><div id="cargo"></div><progress id="smoothness" max="100" hidden></progress><div id="segments"></div>
       </button>
       <div id="clock"><b></b><span></span></div>
     </div>
     <button id="school" class="glass" data-panel="school" aria-keyshortcuts="L" title="Flight school (L)" hidden>
       ${icon('school')}<span data-i18n>Flight school</span>${icon('arrow')}
     </button>
   </div>
   <div class="flightTools">
     <nav class="glass">
       <button data-panel="hangar" aria-label="Hangar" title="Hangar (H)">${icon('plane')}<span data-i18n>Hangar</span></button>
       <button data-panel="tour" aria-label="Map" title="Tour (M)">${icon('map')}<span data-i18n>Map</span></button>
       <button id="sound" aria-label="Sound" title="Toggle sound (F)">${icon('sound')}</button>
       <button data-panel="pause" aria-label="Pause" title="Pause (Esc)">${icon('pause')}</button>
     </nav>
     <button id="conditions" class="glass" data-panel="pause" aria-label="Time and weather" title="Time and weather · Arrow shows wind drift"><b id="localTime"></b><span id="weather"></span><span id="wind"><i>${icon('arrow')}</i><span></span></span></button>
     <button id="album" hidden class="glass" data-panel="album" title="Postcards (J)">${icon('postcard')}<span data-i18n>Postcards</span><b></b></button>
     <button id="wheels" class="glass" hidden><kbd></kbd><span></span></button>
     <div class="instruments glass">
       <div class="gauges">
         <div><label data-i18n>${icon('speed')} Speed</label><strong id="speed">223</strong><small>km/h</small></div>
         <div><label data-i18n>${icon('altitude')} Altitude</label><strong id="alt">280</strong><small>m</small></div>
       </div>
       <div id="vario" hidden></div>
       <div class="power" id="power">${icon('boost')}<div><div id="fuel"></div></div><span id="release" hidden data-i18n>Release boost</span></div>
     </div>
   </div>
 </div>
 <div id="aim"><i></i></div><div id="ping"></div>
 <svg id="correction" aria-hidden="true" hidden><path/></svg>
 <svg id="flightPath" aria-hidden="true" hidden viewBox="0 0 36 24">
   <path id="vector" d="M23 13a5 5 0 1 0-10 0 5 5 0 1 0 10 0M3 13h10m10 0h10M18 8V3"/>
   <use href="#vector"/>
 </svg>
 <canvas id="compass" width="680" height="118"></canvas>
 <button id="radar" data-panel="tour" aria-label="Tour"><canvas id="mini" width="400" height="400"></canvas><span class="glass">${icon('pin')}<b id="location"></b></span></button>
 <div id="controls" class="glass"></div>
 <div id="mouseStick" hidden><i></i></div>
 <div id="touch"><div id="stick"><i></i></div><div class="touchButtons"><button data-i18n data-key="Space" class="glass">${icon('brake')}Brake</button><button data-i18n data-key="KeyE" class="glass">${icon('roll')}Roll</button><button id="thrust" data-key="ShiftLeft" class="glass">${icon('boost')}Boost</button></div></div>
 <div id="marker"><b><span id="ringSymbol"></span><span id="markerText"></span></b><i></i></div>
 <button id="launch" class="glass" data-go hidden><i></i><span></span></button>
 <div id="split" hidden><strong></strong><span id="refill" hidden>${icon('boost')}<span></span></span><b></b></div>
 <button data-i18n id="recover" class="glass" hidden><span></span>Retry leg · +4 s</button>
 <div id="coach" class="glass" role="status" aria-live="polite" aria-atomic="true" hidden>
   <div class="steps"><b></b><i></i><i></i><i></i><i></i></div>
   <div class="cue"><kbd></kbd><strong></strong></div>
   <div class="tip"></div>
 </div>
 <div id="notice" class="glass"></div>
 <div id="toast" class="glass"></div>
 </div>
 <div id="overlay" hidden></div>
 <div id="opening" tabindex="-1" hidden>
   <p id="chapterTitle" class="storyCaption glass" role="status"><span></span><br><span></span></p>
   <p id="caption" class="storyCaption glass" role="status"></p><button id="skip"></button>
   <p id="welcome" class="storyCaption glass" role="status"></p>
   <button id="depart" class="glass"><i></i><span></span></button>
 </div>`,
  )
  for (const node of document.querySelectorAll('#world, #hud [aria-label], #hud [title]')) {
    for (const attr of ['aria-label', 'title']) {
      const key = node.getAttribute(attr)
      if (key) labels.push(() => node.setAttribute(attr, tr(key)))
    }
  }
  for (const node of document.querySelectorAll('#hud [data-i18n]')) {
    const text = node.lastChild
    const original = text.nodeValue
    const key = original.trim()
    labels.push(() => {
      text.nodeValue = original.replace(key, tr(key))
    })
  }
  localizeHUD()
}
// The radar needs the whole chart only at hand-over. Bake a few rows
// between frames, finishing on demand if a menu needs the chart sooner.
let map
const chart = drawChart()
export function atlas(budget = Infinity) {
  if (map) return map
  const end = performance.now() + budget
  do {
    const row = chart.next()
    if (row.done) {
      map = row.value
      return map
    }
  } while (performance.now() < end)
}
function* drawChart() {
  const map = document.createElement('canvas')
  const size = 864
  map.width = map.height = size
  let ctx = map.getContext('2d')
  const img = ctx.createImageData(size, size)
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let x = (i / size - 0.5) * 20000,
        z = (j / size - 0.5) * 20000
      let h = height(x, z),
        r = regionAt(x, z)
      const c = chartColor(h, r, x, z).clone().convertLinearToSRGB()
      let l = (h < 0 ? 0.78 : 0.95) * 255
      img.data.set([c.r * l, c.g * l, c.b * l, 255], (j * size + i) * 4)
    }
    yield
  }
  ctx.putImageData(img, 0, 0)
  // Bake the routes into the shared chart once, below all flight markers.
  ctx.translate(size / 2, size / 2)
  const scale = size / 20000
  for (const route of [...network, ...settlements.streets]) {
    const local = route.kind === 'lane' || route.kind === 'track'
    const road = local || route.kind === 'road'
    ctx.beginPath()
    for (const p of route.samples) ctx.lineTo(p.x * scale, p.z * scale)
    if (route.closed) ctx.closePath()
    ctx.setLineDash([])
    ctx.strokeStyle = road ? '#513e3288' : '#152c40cc'
    ctx.lineWidth = local ? 1.5 : road ? 2 : 2.4
    ctx.stroke()
    if (!road) ctx.setLineDash([3, 3])
    ctx.strokeStyle = '#fff0c1'
    ctx.lineWidth = local ? 0.72 : 1.1
    ctx.stroke()
  }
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
    if (plane.visible && !plane.userData.ghost && Math.abs(p.y - s.y) < 120 && plane.position.distanceToSquared(s) < 1200 ** 2)
      circle(c, x(p), y(p), 7, '#ff6950', navy, 2)
  }
  const m = courseFor(s)
  if (m?.survey) {
    for (const p of fogBanks(s, m)) circle(c, x(p), y(p), p.radius * .132, '#cde3f7bb', navy, 3)
    c.beginPath()
    for (const p of s.path) c.lineTo(x(p), y(p))
    c.strokeStyle = '#70ffe1'
    c.lineWidth = 5
    c.stroke()
  }
  if (m?.anyOrder && !s.phase) for (const p of remaining(s, m)) {
    const k = Math.min(1, 162 / Math.hypot(x(p), y(p)))
    circle(c, x(p) * k, y(p) * k, 11, '#ffffff', navy, 4)
  }
  if (g && !m?.arch && m?.guide !== 'lights') {
    c.beginPath()
    c.moveTo(0, 0)
    // A distant radio contact supplies a bearing, never a map position.
    const range = Math.hypot(x(g), y(g))
    const radio = radioTarget(s, m)
    const a = radio && range > 30 ? 162 / range : Math.min(1, 162 / range)
    c.lineTo(x(g) * (radio ? a : 1), y(g) * (radio ? a : 1))
    if (s.delivery?.leg && s.delivery.gate === 0) {
      const next = s.delivery.leg.markers[1]
      c.lineTo(x(next), y(next))
    }
    const upcoming = m && !s.phase && (!m.sites || m.style && !m.finale) && !radio && !m.corridor && !m.flyby && m.kind !== 3
      ? m.route.slice(s.progress + 1, m.rescue && !s.formation ? m.radioAt : s.progress + 6) : []
    for (const p of upcoming) c.lineTo(x(p), y(p))
    if (m?.corridor) for (const p of m.route)
      if (p.along > s.progress * m.length / 100 + m.corridor * 1.65) c.lineTo(x(p), y(p))
    c.setLineDash([9, 9])
    c.strokeStyle = m?.sites && !m.style && !s.phase ? 'transparent' : '#ffffffee'
    c.lineWidth = 4
    c.stroke()
    c.setLineDash([])
    for (const p of upcoming) circle(c, x(p), y(p), 6, navy, 'white', 3)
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
const directions = {
  en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
  es: ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'],
  fr: ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'],
}
let compassHeading, compassLanguage
const degrees = angle => String((Math.round(angle * 360 / TAU) % 360 + 360) % 360).padStart(3, '0')
function compass(s) {
  if (touchControls.matches || innerHeight <= 520) return
  if (s.heading === compassHeading && language === compassLanguage) return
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
      c.fillText(directions[language][(i / 9 + 8) % 8], x, 35)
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
  compassHeading = document.fonts.status === 'loaded' ? s.heading : undefined
  compassLanguage = language
}
let timer = 0
export function toast(t, duration = 2200, kind = '') {
  clearTimeout(timer)
  $('toast').classList.toggle('storyCaption', kind === 'radio')
  $('toast').textContent = t
  timer = setTimeout(() => ($('toast').textContent = ''), duration)
}
const landingHints = {
  ground: '',
  wings: 'Level your wings',
  flare: 'Ease back to flare',
  wheelsUp: 'Raise wheels for water',
  wheelsDown: 'Lower wheels for runway',
  waterBrake: 'Hold brake to land on water',
  shore: 'Shore ahead · Go around',
  level: 'Level your wings to land on water',
  water: 'Open water · Brake and descend',
  align: 'Align with the runway',
  drift: 'Drifting · Correct into wind',
  brake: 'Hold brake to land',
  short: 'Runway too short · Go around',
  clear: 'Clear to land · Brake and descend',
}
function setText(node, value) {
  if (node.textContent !== value) node.textContent = value
}
let splitUntil = 0
export function showSplit(s, record) {
  const m = courseFor(s)
  const action = m.route[s.progress - 1].action
  const color = action === 'boost' ? '#4aefff' : action === 'roll' ? '#ff82b6' : action === 'parcel' ? '#45ffa2' : gold
  const result = $('split')
  const { label, delta } = split(s, record)
  const verdict =
    m.kind === 1
      ? 'Joined'
      : s.streak
        ? 'Perfect'
        : action === 'roll'
          ? 'Rolled'
          : action === 'boost'
            ? 'Boosted'
            : 'Cleared'
  result.firstChild.textContent = tr(action === 'parcel' ? 'Delivered' : verdict) + (s.streak > 1 ? ' ×' + s.streak : '')
  result.lastChild.textContent = m.style ? tr('Perfect') + ' · ' + (s.perfect ?? 0) + ' / ' + s.progress
    : m.team && m.rival ? tr('Race position') + ' · ' + racePlace(s, m)
    : (delta < 0 ? '−' : '+') + decimal(Math.abs(delta), 2) + ' s · ' + tr(label)
  result.lastChild.classList.toggle('ahead', m.style ? !!s.streak : delta < 0)
  showFeedback(s, color, s.refill)
}

export function showFlyby(s, score) {
  const pass = s.flybys.at(-1)
  const result = $('split')
  result.firstChild.textContent = pass ? '+' + score.award + ' pts' : tr('Missed')
  result.lastChild.textContent = pass
    ? decimal(pass.gap, 2) + ' m' + (pass.boost ? ' · ' + tr('Boost') : '')
    : tr('Pass within 10 m')
  result.lastChild.classList.toggle('ahead', !!pass)
  showFeedback(s, pass ? gold : '#ffab93')
}

function showFeedback(s, color, refill = 0) {
  const result = $('split')
  const percent = Math.round(refill * 100)
  $('refill').hidden = !percent
  if (percent) $('refill').lastChild.textContent = '+' + percent + '%'
  result.style.setProperty('--accent', color)
  result.hidden = false
  splitUntil = s.time + 1.65
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (percent) $('fuel').animate([{ background: '#66ffdb' }, { background: gold }], { duration: 720 })
  $('ping').style.setProperty('--accent', color)
  $('ping').animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 450, easing: 'ease-out' })
  $('count').animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 320 })
  result.animate(
    [
      { translate: '0 10px', opacity: 0 },
      { translate: '0 0', opacity: 1 },
    ],
    { duration: 150, easing: 'ease-out' },
  )
}
const shortcuts = {
  keyboard: [
    ['WASD', 'Steer'],
    ['Shift', 'Boost'],
    ['Space', 'Brake'],
    ['Q / E', 'Roll'],
    ['C', 'Camera'],
  ],
  mouse: [
    ['Left', 'Steer'],
    ['Right', 'Boost'],
    ['Middle', 'Brake'],
    ['Wheel', 'Roll'],
    ['Alt + drag', 'Look'],
  ],
  gamepad: [
    ['Left stick', 'Steer'],
    ['RT', 'Boost'],
    ['LT', 'Brake'],
    ['LB / RB', 'Roll'],
    ['Menu', 'Pause'],
  ],
}
let controlsMode
let bindingsUntil = 0
function showBindings(mode, gliding) {
  if (language + mode + gliding === controlsMode) return
  controlsMode = language + mode + gliding
  bindingsUntil = performance.now() + 5000
  $('controls').innerHTML = shortcuts[mode]
    .filter(([, label]) => !gliding || label !== 'Boost')
    .map(([key, label]) => `<span><kbd>${tr(key)}</kbd> ${tr(label)}</span>`)
    .join('')
}
export function ringHint(action, mode) {
  if (action === 'boost')
    return tr('Hold {key} through the blue ring', {
      key: tr({ keyboard: 'Shift', gamepad: 'RT', mouse: 'right button', touch: 'Boost' }[mode]),
    })
  if (action === 'roll')
    return {
      keyboard: tr('Roll through the ring · Q / E'),
      mouse: tr('Scroll to roll at the pink ring'),
      gamepad: tr('Roll through the ring · LB / RB'),
      touch: tr('Tap Roll near the pink ring'),
    }[mode]
}
function flightHint(s, m, g, climb, mode, sky) {
  if (s.phase === 'final' && (!s.parked || s.landing && !s.afloat)) return tr(phaseCall.final)
  if (s.unloading) return tr('Braking · Unloading cargo')
  if (s.manual && !s.afloat && (s.parked || s.takeoff))
    return tr('Boost to start · Pull up at {speed} km/h', { speed: Math.ceil(rotationSpeed(s, sky) * 3.6) })
  if (s.parked) {
    const action = mode === 'keyboard' ? tr('Press {key}', { key: climb }) : climb || tr('Push up')
    return tr('{action} or boost to take off', { action })
  }
  if (s.thermal) return tr('Circle with the birds to climb.')
  if (fleet[s.plane].glider) {
    if (sky.night > 0.5) return tr('No thermals at night · Find lift on windward slopes')
    if (sky.name === 'Squall') return tr('Beware of downdraughts under rain clouds')
    if (sky.name === 'Mist') return tr('Weak thermals in mist · Try windward slopes')
    if (sky.name === 'Clear') return tr('Birds and rising wisps mark lift over sunlit land')
    return tr('Low over land? Look upwind of the cloud for lift')
  }
  if (s.delivery?.leg && s.delivery.gate < 2) {
    const { leg, gate } = s.delivery
    return tr('{site} · Gate {gate}/2 · Below {height} m', {
      site: tr(leg.name),
      gate: gate + 1,
      height: leg.ceiling,
    })
  }
  if (s.delivery) return tr('Land at {region} · Line up N/S', { region: tr(regions[s.delivery.to].name) })
  if (s.phase === 'chase') return tr(s.follow >= 10 ? 'Too fast! We lost them.' : phaseCall.chase)
  if (s.phase === 'dive' && !s.near) return tr(phaseCall.dive)
  if (s.phase === 'farewell' || s.phase === 'regroup') return tr(phaseCall[s.phase])
  if (s.phase === 'lead') return tr(phaseCall.lead)
  if (s.phase === 'pass') return tr(m.call ?? phaseCall.pass)
  if (m?.rescue) return tr(m.route[s.progress]?.hint ?? m.description)
  if (m?.wing || m?.sites) return tr(m.description)
  if (m?.corridor || m?.radio) return tr(m.description)
  if (s.run) return tr('Skim past within 10 m · Boost for more')
  if (!s.progress && missionWeather[s.id] === sky.name && sky.speed && sky.name !== 'Mist') {
    if (sky.name === 'Squall') return tr('Dodge dark rain shafts · Pause → Weather')
    if (sky.name === 'Showers') return tr('Use small corrections · Pause → Weather')
    return tr('Aim into the wind · Pause → Weather')
  }
  if (g?.action === 'parcel') return tr('Level your wings')
  if (g?.action === 'boost' || g?.action === 'roll') return ringHint(g.action, mode)
  if (m?.kind === 3)
    return s.near ? tr('In formation · Match throttle') : tr('Catch the leader · Stay within 180 m')
  if (mode !== 'keyboard' && m?.kind === 2) return tr('Roll at the pink rings')
  if (mode !== 'keyboard' && m?.kind === 4) return tr('Hold boost at the blue rings')
  if (m) return tr(m.description)
  if (g?.region !== undefined)
    return tr('Explore {region} · Follow the diamond', { region: tr(regions[g.region].name) })
  if (g) return tr('Fly over {region} runway below 110 m', { region: tr(regions[g.field].name) })
  return tr('All runways found · Look for turquoise diamonds')
}
function schoolHUD(s, mode, save, ready) {
  $('school').hidden = !(ready && s.id === 0 && !s.time && !save.records[0] && !save.courier.completed)
  const coach = $('coach')
  coach.hidden = !s.lesson
  $('radar').disabled = !!s.lesson
  if (!s.lesson) return
  const { id, step, title, tip, key, pace } = lessonPrompt(s, mode, save)
  coach.style.setProperty('--progress', Math.round(100 * lessonProgress(s)) + '%')
  const tag = [language, s.lesson.drill, s.lesson.waiting, id, step, key, pace, tip].join('/')
  if (coach.dataset.cue === tag) return
  coach.dataset.cue = tag
  coach.dataset.phase = id
  coach.dataset.drill = s.lesson.drill || ''
  setText(coach.querySelector('b'), tr(s.lesson.waiting ? 'Your turn' : 'Flight school') + ' · ' + step + '/4' + pace)
  coach.querySelectorAll('i').forEach((bar, i) => {
    bar.classList.toggle('lit', i + 1 < step)
    bar.classList.toggle('active', i + 1 === step)
  })
  const kbd = coach.querySelector('kbd')
  kbd.hidden = !key
  setText(kbd, key)
  setText(coach.querySelector('strong'), title)
  setText(coach.querySelector('.tip'), tip)
}
function showCorrection(cue, center) {
  const arrow = $('correction')
  arrow.toggleAttribute('hidden', !cue)
  if (!cue) return
  const { edge, error, opacity } = cue
  const angle = Math.atan2(edge.y - center.y, edge.x - center.x)
  // Grow from a small pointer just outside Perfect to full length at
  // the rim. Keep length independent of how close the ring looks.
  const amount = clamp((error - sweetSpot) / (1 - sweetSpot))
  const length = 14 + Math.min(34, innerHeight * 0.05) * amount
  arrow.firstChild.setAttribute('d', `M5 10L14 3V8H${length}V12H14V17Z`)
  arrow.style.transform = `translate(${edge.x}px, ${edge.y}px) rotate(${angle}rad)`
  arrow.style.fill = error >= 1 ? gold : 'white'
  arrow.style.opacity = opacity
}
let old = ''
export function updateHUD(s, { active, path }, save, ready, crash, traffic, sky, record, device, connected) {
  $('album').hidden = !exploring(s)
  if (exploring(s)) setText($('album').lastElementChild, save.cards.length + ' / ' + postcards.length)
  setText($('localTime'), fmt(sky.hour * 60).padStart(5, '0'))
  setText($('weather'), tr(sky.name))
  const wind = $('wind')
  const windSpeed = sky.speed * windExposure(s, s.y - flightSurface(s.x, s.z))
  wind.hidden = windSpeed < 0.5
  wind.firstChild.style.transform = 'rotate(' + (Math.atan2(sky.windZ, sky.windX) - s.heading) + 'rad)'
  setText(wind.lastChild, Math.round(windSpeed * 3.6) + ' km/h')
  const m = courseFor(s),
    g = active?.g
  const touch = touchControls.matches && !document.body.classList.contains('keyboard')
  const mode =
    device === 'gamepad' || (connected && !device && !touch)
      ? 'gamepad'
      : device === 'mouse' && save.controls.mouseMode !== 'look'
        ? 'mouse'
        : touch
          ? 'touch'
          : 'keyboard'
  const climb =
    mode === 'gamepad'
      ? tr(save.controls.padInvert ? 'Stick down' : 'Stick up')
      : mode === 'mouse'
        ? tr(save.controls.mouseInvert ? 'Move down' : 'Move up')
        : touch
          ? ''
          : save.climbKey
  const wheels = $('wheels')
  wheels.hidden = fleet[s.plane].frame !== 6 || !!crash
  if (!wheels.hidden) {
    const { down, travel } = s.gear
    wheels.disabled = !s.manual || !!(s.takeoff || s.parked)
    if (s.manual) wheels.setAttribute('aria-keyshortcuts', 'G')
    else wheels.removeAttribute('aria-keyshortcuts')
    const label = down ? (travel === 1 ? 'Wheels down' : 'Lowering wheels') :
      (travel === 0 ? 'Wheels up' : 'Raising wheels')
    setText(wheels.firstChild, !s.manual ? tr('Auto') : mode === 'gamepad' ? '↓' : touch ? '' : 'G')
    setText(wheels.lastChild, tr(label))
    wheels.title = tr('Wheels up for water, down for runways')
  }
  schoolHUD(s, mode, save, ready)
  const glider = !!fleet[s.plane].glider
  const gliding = glider && !s.parked && !s.takeoff
  showBindings(mode === 'touch' ? 'keyboard' : mode, gliding)
  const launch = $('launch')
  launch.hidden = !ready || !!crash || s.parked || s.done || !!$('toast').textContent
  if (!launch.hidden)
    setText(
      launch.lastChild,
      mode === 'gamepad'
        ? tr('Press A to fly')
        : touch
          ? tr('Tap to fly')
          : save.controls.mouseMode === 'look'
            ? tr('Press Enter to fly')
            : save.controls.mouseMode === 'toggle'
              ? tr('Enter or click to fly')
              : tr('Enter or drag to fly'),
    )
  const flaring = s.parked && touchdownAge(s) < 0
  const key = [
    language,
    sky.name,
    sky.night > 0.5,
    flaring,
    mode,
    climb,
    s.id,
    s.courseVersion,
    s.phase, s.follow >= 10,
    s.run,
    !!s.thermal,
    s.flybys?.length,
    s.lesson?.drill ?? !!s.lesson,
    s.delivery?.to,
    s.delivery?.gate,
    s.unloading,
    s.nearMisses,
    save.nearMisses,
    s.progress | 0,
    s.near,
    s.done,
    s.parked,
    s.manual,
    s.plane,
    s.takeoff,
    s.afloat,
    g?.field,
    s.guide,
  ].join('/')
  if (old !== key) {
    old = key
    const thrust = $('thrust')
    thrust.dataset.key = gliding ? 'KeyK' : 'ShiftLeft'
    thrust.innerHTML = gliding ? icon('loop') + tr('Loop') : icon('boost') + tr('Boost')
    $('hud').classList.toggle('displayFlight', !!m?.style)
    $('hud').classList.toggle('rescueFlight', !!m?.rescue)
    $('objective').dataset.panel = s.lesson ? 'pause' : s.thermal ? 'challenges' : s.delivery ? 'deliveries' : 'tour'
    let title = m?.name || 'Free flight'
    if (s.run) title = 'Flyby Run'
    if (s.thermal) title = 'Thermal climb'
    if (s.parked) title = s.afloat ? 'On water' : 'On runway'
    if (s.delivery) title = s.parked && !s.lesson ? regions[s.delivery.to].name : 'Delivery'
    if (flaring) title = 'Landing'
    if (s.unloading) title = 'Delivered'
    const run = s.run && flybyScore(s.flybys)
    $('title').textContent = tr(s.lesson?.drill ? lessonName(s) : title)
    $('count').textContent =
      (s.lesson && !m) || s.delivery || s.unloading
        ? ''
        : s.run
          ? save.nearMisses >= flybyGoal
            ? run.count + ' / ' + lanes.length
            : save.nearMisses + ' / ' + flybyGoal
          : m
            ? (m.corridor || m.survey || m.arch) && !s.phase ? Math.floor(s.progress) + '%'
              : s.phase === 'final' ? tr('Landing') : s.phase === 'farewell' ? '100%' : s.phase === 'chase' ? '' :
                Math.floor(s.progress) + ' / ' + (m.event === 'final' || m.event === 'cargo' || m.event === 'regroup' ? (m.at ?? m.route.length) : m.goal)
            : s.thermal ? '' : save.visited.length + ' / 9'
    $('hint').textContent = s.lesson
      ? s.lesson?.hits?.length ? tr('Perfect') + ' · ' + (s.perfect || 0) + ' / ' + s.progress
        : s.lesson.drill ? tr('Flight school') : tr('Sunset Keys') + ' → ' + tr('Lavender Cape')
      : flaring
        ? tr('Flare')
        : flightHint(s, m, g, climb, mode, sky)
    const segment = (_, j) => {
      if (j < s.matches?.length) return s.matches[j] ? 'perfect' : 'missed'
      if (j < s.flybys?.length) return s.flybys[j] ? 'perfect' : 'missed'
      if (s.centers?.includes(j)) return 'perfect'
      return s.progress > j ? 'gold' : ''
    }
    $('segments').innerHTML = Array.from({ length: s.run ? lanes.length : m?.goal ?? 0 }, segment)
      .map((style) => '<i class="' + style + '"></i>')
      .join('')
    if (s.run) {
      const { points, streak } = run
      if (save.nearMisses < flybyGoal) $('hint').textContent = tr('Pass within 10 m to unlock Sundog')
      const clock = $('clock')
      setText(clock.firstChild, points + ' pts' + (streak > 1 ? ' ×' + Math.min(maxMultiplier, streak) : ''))
      setText(clock.lastChild, tr('Best') + ' ' + (save[flybyKey(save)] || '—'))
      clock.classList.toggle('personal', points > (save[flybyKey(save)] ?? 0))
    }
  }
  setText($('location'), tr(regionAt(s.x, s.z).name))
  setText($('speed'), String(Math.round(s.speed * 3.6)))
  setText($('alt'), String(Math.round(s.gear?.altitude ?? s.y)))
  const vario = $('vario')
  vario.hidden = s.parked || s.takeoff || (!glider && !s.drafting && !(s.manual && s.y < 90))
  if (!vario.hidden) {
    const rate = s.verticalSpeed || 0
    vario.classList.toggle('rising', rate > 0 || s.drafting)
    setText(vario, s.drafting ? tr('Drafting') : (rate > 0 ? '+' : '') + decimal(rate, 1) + ' m/s')
  }
  $('power').hidden = gliding
  $('fuel').style.transform = 'scaleX(' + s.charge + ')'
  $('release').hidden = !s.failed || ready || s.parked || s.takeoff || !!crash
  $('controls').classList.toggle('away', s.time > 8 && !ready && performance.now() > bindingsUntil)
  const job = s.delivery
  $('smoothness').hidden = job?.cargo !== 'Fragile'
  $('clock').hidden = !!s.lesson?.drill || !s.run && !s.thermal && (ready || (!m && !job?.id))
  $('clock').classList.toggle('late', !!job?.id && job.elapsed > job.par)
  if (job?.id) {
    const clock = $('clock')
    const late = job.elapsed > job.par
    const half = job.damaged || (late && job.cargo === 'Perishable')
    const status = half
      ? tr('Half pay')
      : job.cargo === 'Fragile'
        ? Math.ceil(job.smoothness) + '%'
        : tr(job.condition)
    setText($('cargo'), tr(job.cargo) + ' · ' + status)
    $('hint').classList.toggle('above', !!job.leg && job.gate < 2 && !s.parked && s.y > job.leg.ceiling)
    $('cargo').classList.toggle('damaged', !!half)
    if (job.cargo === 'Fragile') $('smoothness').value = job.smoothness
    setText(clock.firstChild, raceTime(job.elapsed).slice(0, -1))
    setText(clock.lastChild, job.targetTime
      ? tr('Target') + ' ' + raceTime(job.targetTime / 100)
      : tr(late ? 'Late' : 'Par') + ' ' + raceTime(job.par).slice(0, -3))
    clock.classList.remove('personal')
  } else {
    $('hint').classList.remove('above')
    setText($('cargo'), '')
  }
  if (s.thermal) {
    const clock = $('clock')
    setText(clock.firstChild, fmt(flightClock(s)))
    setText(clock.lastChild, tr('Height gained') + ' · ' + s.thermal.gain + ' m')
    clock.classList.remove('personal')
  }
  if (m?.figures && !s.done) {
    $('clock').classList.remove('personal')
    const { figure, waiting } = demonstration(s, m)
    const name = tr(figure === 'immelmann' ? 'Immelmann' : figure === 'loop' ? 'Loop' : 'Roll')
    const cue = waiting < 0 ? tr('Watch') + ' · ' + name : s.copy ? name :
      tr(m.judged ? 'Instructor' : 'Your turn') + ' · ' + name + ' · ' + lessonKey(figure, mode, save)
    setText($('hint'), cue)
    setText($('clock').firstChild, s.matches.filter(Boolean).length + ' / ' + m.goal)
    setText($('clock').lastChild, tr('Figures matched'))
  } else if (m && !s.lesson) {
    const clock = $('clock')
    setText(clock.firstChild, raceTime(s.time + s.penalty).slice(0, -1))
    setText(clock.lastChild, s.targetTime
      ? tr('Target') + ' ' + raceTime(s.targetTime / 100)
      : record ? tr('Best') + ' ' + raceTime(record.time) : '★ ' + raceTime(goldTime(m)))
    clock.classList.toggle('personal', !!record)
  }
  if (s.phase === 'eruption' && !s.done) {
    setText($('hint'), s.reveal < revealDuration ? tr('All aircraft, return to base!') :
      flightHint(s, m, g, climb, mode, sky))
  }
  if (m?.guide && !s.phase && !s.parked && !ready) {
    setText($('hint'), tr(s.miss || m.description))
    $('hint').classList.toggle('above', !!s.miss)
  }
  if (((m?.corridor && !m.guide) || s.phase === 'pass') && !s.parked && !ready) {
    const limit = m.lowPass?.ceiling ?? lineCeiling(m, m.length * s.progress / 100)
    setText($('hint'), (s.miss ? tr(s.miss) + ' · ' : '') + tr('Below {height} m', { height: Math.floor(limit) }))
    $('hint').classList.toggle('above', !!s.miss)
  }
  if (s.phase === 'cargo') setText($('hint'), tr(phaseCall.cargo))
  else if (m?.sites && !s.parked && !s.takeoff && !s.done && g) {
    let hint = tr(s.miss || m.description)
    if (m.drops) {
      const climbing = m.runway && !s.departed
      hint = tr(s.miss || (climbing ? 'Climb over the ridge' : 'Auto-drop · Level below 125 m'))
      if (m.anyOrder && s.time < 7 && !s.progress) hint = tr(m.description)
      if (s.phase) hint = tr(s.joining ? 'Turn over the approach light' : phaseCall[s.phase])
    }
    if (m.finale) {
      hint = s.phase ? tr(phaseCall.final) : tr(programme[s.progress])
      if (s.progress === 1 || s.progress === 4)
        hint += ' · ' + tr('Below {height} m', { height: s.progress === 1 ? 122 : 115 })
      if (s.progress === 3) hint += ' · ' + lessonKey('roll', mode, save)
    } else if (m.lowPass) hint = tr('Below {height} m', { height: m.lowPass.ceiling })
    else if (m.climb) hint = tr(s.miss || (s.progress === m.goal - 1 ? 'Highwind Castle' : 'Thermal climb')) + ' · ' + g.y + ' m'
    if (m.arch && !s.miss) hint = tr('Tower · Heading {course}° · You {heading}°', {
      course: degrees(bearing(s, g)), heading: degrees(s.heading),
    })
    if (m.survey && s.miss) hint += ' · +' + Math.floor(s.penalty) + ' s'
    setText($('hint'), hint)
    $('hint').classList.toggle('above', !!s.miss)
  }
  if (m?.style && !s.done) {
    const f = s.formation, clock = $('clock')
    const percent = f ? Math.round(100 * (f.elapsed ? f.held / f.elapsed : 1)) : grade(s, m)
    const value = m.climb ? Math.round(s.liftGain) + ' m' : m.judged && !f ?
      (s.marks.length ? Math.round(s.marks.at(-1) * 100) + '%' : '—') : percent + '%'
    setText(clock.firstChild, m.runway ? Math.round(Math.abs(s.x - m.route.at(-1).x)) + ' m' : value)
    setText(clock.lastChild, tr(f ? 'In formation' : m.climb ? 'Lift' : m.runway ? 'Line offset' : 'Style'))
    clock.classList.remove('personal')
  }
  if (m?.wing && !s.done) {
    const station = wingStation(s, target(s))
    setText($('hint'), tr(station.held ? 'In formation · Match throttle' :
      station.behind < -30 ? 'Ease back · Let the leader catch up' : m.description))
    setText($('count'), Math.floor(s.held) + ' / ' + m.goal + ' s')
  }
  if (m?.rescue && !s.done && !s.parked && !s.takeoff) {
    setText($('hint'), tr(s.miss || m.route[s.progress].hint))
    $('hint').classList.toggle('above', !!s.miss)
  }
  if (m?.flyby && !ready) setText($('count'), flybyScore(s.flybys).points + ' pts')
  if (s.phase === 'chase') setText($('count'), Math.min(10, Math.floor(s.follow)) + ' / 10 s')
  compass(s)
  radar(s, g, traffic, save.cards)
  // The river and runway are flyovers. Keep landing prompts for an
  // actual descent to the surface, below the marked route.
  const flyover = m?.rescue && (!s.progress || s.progress === m.goal - 1)
  const clearance = s.y - flightSurface(s.x, s.z)
  const status = flyover && clearance > 12 ? undefined : landingStatus(s, sky)
  let vector = !m && path
  const marker = $('marker')
  marker.hidden = !active || s.parked || s.takeoff
  let correction
  let alert = ''
  let retry = ''
  if (active && !s.parked && !s.takeoff) {
    let { pos, radius, d } = active
    let angle = turn(bearing(s, g) - s.heading)
    const action = g.action
    const radio = radioTarget(s, m)
    const symbol = !radio && (!s.phase || s.phase === 'eruption') && hasRings(m) ? action || 'ring' : ''
    if (marker.dataset.symbol !== symbol) {
      marker.dataset.symbol = symbol
      $('ringSymbol').innerHTML = symbol ? icon(symbol) : ''
    }
    const danger = active.approach === 'danger'
    const edge = action || danger || radio || m?.corridor ? 88 : g.region !== undefined || symbol ? 60 : 48
    const outside =
      !pos || pos.x < edge || pos.x > innerWidth - edge || pos.y < 25 || pos.y > innerHeight - 42
    // Keep visible mission targets clear. Allow the flight path marker
    // when the pilot breaks away to land with a mission still in progress.
    if (path && outside && s.pitch <= 0 && (status || runwayApproach(s))) vector = path
    if (!outside) correction = active.correction
    let x = clamp(pos?.x ?? (angle < 0 ? 0 : innerWidth), edge, innerWidth - edge)
    // Leave the objective panel clear on narrow portrait screens.
    const guidance = m?.sites || m?.wing || radio || m?.corridor || s.phase
    const top = innerHeight <= 520 ? 54 : (symbol || guidance) && innerWidth < 620 ? 165 : 109
    const y = outside
      ? clamp(pos?.y ?? innerHeight * 0.48, Math.max(top, 120), innerHeight - 130)
      : Math.max(top, pos.y - radius - 12)
    // A crossing aircraft can start behind the objective. Point back
    // from the edge of the panel until there is room above the aircraft.
    let beside = false
    if (guidance && x < 430 && y < 310) {
      const box = $('mission').getBoundingClientRect()
      beside = x < box.right + edge && y < box.bottom + 46
      if (beside) x = Math.min(innerWidth - edge, box.right + edge)
    }
    marker.hidden = !outside && d < (s.run || m?.flyby ? 45 : 130) && !m?.corridor && !radio && !s.phase && m?.kind !== 3 && !action
    if (m?.guide && m.guide !== 'opposite' && !s.phase && !outside && !s.miss) marker.hidden = true
    if (m?.arch && d > 720 && Math.abs(angle) < .6) marker.hidden = true
    if (m?.lights && !outside && Math.abs(angle) < .32) marker.hidden = true
    if (m?.wing && !outside) marker.hidden = wingStation(s, target(s)).held
    const cue = (action === 'parcel' && levelWings(s)) || (action === 'roll' && s.rollReady > d / s.speed) || (action === 'boost' && s.boost)
    if (marker.dataset.approach !== (active.approach || '')) marker.dataset.approach = active.approach || ''
    marker.classList.toggle('armed', !!cue)
    marker.classList.toggle('now', !!action && !cue && d / s.speed < (action === 'roll' ? 1.05 : 1.8))
    setText(
      $('markerText'),
      m?.arch && d > 720 ? degrees(bearing(s, g)) + '°' :
      m?.lights ? tr('Lights') :
      m?.wing ? tr('Formation') :
      radio ? '▮'.repeat(1 + Math.round(4 * signal(d))) + ' · ' +
        Math.round((bearing(s, g) / TAU + 1) * 360) % 360 + '°' :
      m?.corridor && !s.phase ? tr(s.miss || 'On course') :
      (danger ? tr('Dodge') + ' · ' : active.approach === 'close' ? '✓ ' : '') +
        (g.region !== undefined ? '◆ ' : '') +
        (action ? (cue ? '✓ ' : '') + tr(action === 'roll' ? 'Roll' : action === 'parcel' ? 'Airdrop' : 'Boost').toUpperCase() + ' · ' : '') +
        Math.round(d) +
        ' m',
    )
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
            : action === 'parcel' ? '#45ffa2' : gold)
    marker.lastChild.style.transform =
      'rotate(' +
      (beside ? 90 : outside ? (!pos || Math.abs(angle) > 0.62 ? (angle < 0 ? 90 : -90) : pos.y < 100 ? 180 : 0) : 0) +
      'deg)'
    const behind = (m?.kind === 3 || s.phase === 'chase') && d > 495
    if (m && !(s.follow >= 10) && (Math.abs(angle) > 1.8 || behind)) {
      retry = tr(s.miss || (behind ? 'Boost to catch up' : 'Turn back'))
      if (mode === 'gamepad' || mode === 'keyboard')
        alert = tr('{reason} · {key} to retry (+4 s)', { reason: retry, key: mode === 'gamepad' ? 'X' : 'R' })
    }
  }
  showCorrection(correction, active?.pos)
  $('flightPath').toggleAttribute('hidden', !vector)
  if (vector) $('flightPath').style.transform = `translate(${vector.x}px,${vector.y}px)`
  $('aim').hidden = !active?.aim || !!vector || (active.d < 30 && m.kind !== 3)
  if (active?.aim) {
    $('aim').style.top = active.aim.y + 'px'
    $('aim').style.left = active.aim.x + 'px'
  }
  if (m?.corridor || m?.arch || m?.drops || flyover ? clearance < 12 : clearance < 55 || s.y < 45) alert = tr('Pull up') + (climb ? ' · ' + climb : '')
  const landing = landingHints[status]
  wheels.classList.toggle('warning', status === 'wheelsDown' || status === 'wheelsUp')
  if (landing !== undefined) alert = tr(landing)
  if (s.manual && s.takeoff && !s.afloat && s.speed >= rotationSpeed(s, sky)) alert = tr('Rotate · Pull up')
  if (s.stalled) alert = tr('Stall · Lower the nose')
  else if (s.unload) alert = tr('Release back pressure')
  else if (s.buffet > 0.2)
    alert = Math.abs(s.bank) > 0.5 ? tr('Stall risk · Level wings') : tr('Stall risk · Ease off')
  if (Math.max(Math.abs(s.x), Math.abs(s.z)) > 9350) alert = tr('Edge of the archipelago · Turn back')
  if (!ready && s.shield > 0 && !alert) alert = tr('Traffic shield · {time} s', { time: Math.ceil(s.shield) })
  if (crash) {
    alert = crash.pose.flipLevel !== undefined ? tr('Flipped · Wheels down on water') : crash.midair ? tr('Midair collision') : tr('Crash')
    if (crash.pose.obstacle) alert += ' · ' + tr(crash.pose.obstacle)
    if (m) alert += ' · +4 s'
  }
  if (alert) launch.hidden = true
  $('recover').hidden = !!s.lesson || (mode !== 'mouse' && !touch) || !retry || !!alert || ready
  if (!$('recover').hidden) setText($('recover').firstChild, retry)
  if (s.time >= splitUntil || retry || ready || alert || $('toast').textContent) $('split').hidden = true
  setText($('notice'), s.lesson ? '' : alert)
}
