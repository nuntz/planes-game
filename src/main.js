import './style.css'
import { setupHUD, updateHUD, $, icon, toast } from './hud.js'
import { launch, park, advance, resetLeg, freeFlight, flybyRun, flyby, score } from './flight.js'
import { fleet, fleetSize, flybyGoal } from './planes.js'
import { clamp, missions } from './world.js'
import { createView } from './view.js'
import { menu, unlocked } from './menus.js'
import { motor, wake, sound, impactSound } from './audio.js'
import { keyName, flightKeys } from './keyboard.js'
import { explore, exploring, postcards } from './explore.js'
import { dayLength, weatherLength, times, tickWeather, conditions } from './weather.js'

setupHUD()
const storageKey = 'planes.airclub.v1'
let save = {
  plane: 0,
  records: {},
  visited: [],
  cards: [],
  nearMisses: 0,
  audio: true,
  climbKey: 'W',
  dayTime: (dayLength * times.Day) / 24,
  weatherTime: 0,
}
try {
  Object.assign(save, JSON.parse(localStorage.getItem(storageKey)))
} catch {}
const sky = conditions(save)
const view = createView($('world'))
const firstUnfinished = () => missions.find((m) => !save.records[m.id])?.id ?? 0
let s = save.flight || launch(firstUnfinished(), save.plane)
let crash = null,
  ready = true,
  mode = 0,
  panel = '',
  selection = 0,
  earned = false,
  orbit = 0,
  drag = null,
  axis = null
const keys = flightKeys()
const touchKeys = new Map()
let stick = { x: 0, y: 0 }
const focusFlight = () => $('world').focus({ preventScroll: true })
const beep = (notes) => {
  if (save.audio) sound(notes)
}
function persist() {
  save.flight = s.done ? null : s
  save.plane = s.plane
  try {
    localStorage.setItem(storageKey, JSON.stringify(save))
  } catch {
    toast('Progress could not be saved on this device')
  }
}
function setSound(toggle = false) {
  if (toggle) save.audio = !save.audio
  $('sound').innerHTML = icon(save.audio ? 'sound' : 'mute')
  $('sound').setAttribute('aria-pressed', String(save.audio))
  if (toggle) {
    persist()
    beep([523, 659])
  }
}
setSound()
if (!s.run && !s.time && !s.explore) {
  explore(s, save, sky)
  persist()
}
function clear() {
  keys.clear()
  touchKeys.clear()
  drag = null
  axis = null
  stick = { x: 0, y: 0 }
  $('stick').firstChild.style.transform = ''
}
function open(name, index) {
  clear()
  if (!name && s.done) {
    s = freeFlight(s)
    ready = true
  }
  if (crash && crash.owner !== s) crash = null
  if (!name && !s.explore && !s.time) explore(s, save, sky)
  panel = name
  selection =
    index ?? (name === 'album' ? 0 : name === 'map' ? (s.id === -1 ? firstUnfinished() : s.id) : s.plane)
  menu(panel, s, save, selection, earned)
  if (panel) motor(s, false)
  else focusFlight()
  persist()
}
function start(id, plane = s.plane) {
  s = launch(id, plane)
  ready = true
  orbit = 0
  open('')
  toast('Steer or press Enter to fly')
}
function startRun() {
  s = flybyRun(s)
  ready = true
  orbit = 0
  open('')
  toast('Skim past the planes · Tap the sky or press Enter')
}
function retry() {
  if (s.run) return startRun()
  crash = null
  resetLeg(s)
  view.traffic.reset(s)
  open('')
  ready = true
  toast('Ready · Steer to fly')
}
function go() {
  if (ready) {
    ready = false
    $('toast').textContent = ''
    beep([440, 660])
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) {
    if (e.target === $('overlay')) open('')
    return
  }
  const data = b.dataset
  b.blur()
  if (b.id === 'sound') setSound(true)
  if ('hour' in data || 'weather' in data || 'climb' in data) {
    if ('climb' in data) save.climbKey = data.climb
    else {
      if ('hour' in data) save.dayTime = (Number(data.hour) * dayLength) / 24
      else save.weatherTime = Number(data.weather) * weatherLength
      conditions(save, sky)
    }
    for (const option of b.parentElement.children) option.setAttribute('aria-pressed', String(option === b))
    painted = false
    persist()
  }
  if ('panel' in data) open(data.panel)
  if ('ribbons' in data && exploring(s) && save.cards.length === postcards.length) {
    save.rainbow = !save.rainbow
    open('album', selection)
  }
  if ('page' in data) open('album', +data.page)
  if ('guide' in data && exploring(s)) {
    if (s.guide === +data.guide) delete s.guide
    else s.guide = +data.guide
    open('')
  }
  if ('select' in data) open('hangar', +data.select)
  if ('map' in data) open('map', +data.map)
  if ('launch' in data) start(+data.launch)
  if ('retry' in data) retry()
  if ('run' in data) startRun()
  if ('park' in data) {
    s = park(s, +data.park)
    open('')
    ready = false
  }
  if ('free' in data) {
    s = freeFlight(s, +data.free)
    open('')
    ready = true
    toast(
      +data.free < 0
        ? 'Fly near the turquoise diamonds to collect postcards'
        : 'Fly over a runway below 110 m to earn a plane',
    )
  }
  if ('plane' in data && unlocked(+data.plane, save)) {
    if (s.afloat && fleet[+data.plane].frame !== 6) {
      toast('Take off before switching to a land plane')
      return
    }
    if (s.plane !== +data.plane) delete s.gear
    s.plane = +data.plane
    if (!s.parked && !s.takeoff) s.speed = fleet[s.plane].speed
    open('')
    toast('Now flying · ' + fleet[s.plane].name)
  }
  if ('finish' in data) {
    const reward = s.id + 3
    s = freeFlight(s)
    s.plane = reward
    open('')
    ready = true
  }
  if ('next' in data) {
    const next = missions.find((m) => m.id > s.id && !save.records[m.id])?.id ?? firstUnfinished()
    start(next, s.id + 3)
  }
})
const flyKeys = [
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'Space',
  'ShiftLeft',
  'ShiftRight',
  'KeyQ',
  'KeyE',
  'Enter',
]
addEventListener(
  'keydown',
  (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const k = keyName(e)
    if (['Space', 'Enter'].includes(k) && document.activeElement.tagName === 'BUTTON') return
    const fly = flyKeys.includes(k)
    if (!fly && !['KeyF', 'Escape', 'KeyP', 'KeyM', 'KeyH', 'KeyJ', 'KeyC', 'KeyR'].includes(k)) return
    if (!panel || !fly) e.preventDefault()
    if (e.repeat) return
    if (!touchKeys.size && axis === null) document.body.classList.add('keyboard')
    wake()
    if (k === 'KeyF') setSound(true)
    if (k === 'Escape' || k === 'KeyP') {
      open(panel ? '' : 'pause')
      return
    }
    if (k === 'KeyJ' && !s.run && !s.done) {
      open(panel === 'album' ? '' : 'album')
      return
    }
    if (k === 'KeyM' || k === 'KeyH') {
      const next = k === 'KeyM' ? 'map' : 'hangar'
      open(panel === next ? '' : next)
      return
    }
    if (panel || crash) return
    if (k === 'KeyC') {
      mode = (mode + 1) % 3
      toast(['Chase', 'Wide', 'Overhead'][mode])
    }
    if (k === 'KeyR') retry()
    if (fly) {
      focusFlight()
      keys.press(k)
      go()
    }
  },
  { capture: true },
)
addEventListener('keyup', (e) => keys.release(keyName(e)), { capture: true })
addEventListener('pointerdown', (e) => {
  wake()
  if (panel || crash) return
  if (e.pointerType === 'touch' && !touchKeys.size) document.body.classList.remove('keyboard')
  let key = e.target.closest('[data-key]')
  if (key) {
    touchKeys.set(e.pointerId, key.dataset.key)
    key.setPointerCapture(e.pointerId)
    go()
  } else if (e.target.closest('#stick')) {
    axis = e.pointerId
    $('stick').setPointerCapture(e.pointerId)
    go()
    move(e)
  } else if (e.target === $('world')) {
    focusFlight()
    drag = { id: e.pointerId, x: e.clientX }
    go()
  }
})
function move(e) {
  if (drag?.id === e.pointerId) orbit = ((e.clientX - drag.x) * 5) / innerWidth
  if (e.pointerId === axis) {
    const box = $('stick').getBoundingClientRect()
    let dx = e.clientX - box.left - box.width / 2,
      dy = e.clientY - box.top - box.height / 2,
      len = Math.max(39, Math.hypot(dx, dy))
    stick = { x: dx / len, y: -dy / len }
    $('stick').firstChild.style.transform = 'translate(' + stick.x * 39 + 'px,' + -stick.y * 39 + 'px)'
  }
}
addEventListener('pointermove', move)
function release(e) {
  if (drag?.id === e.pointerId) drag = null
  if (e.pointerId === axis) {
    axis = null
    stick.x = stick.y = 0
    $('stick').firstChild.style.transform = ''
  }
  touchKeys.delete(e.pointerId)
}
addEventListener('pointerup', release)
addEventListener('pointercancel', release)
addEventListener('pagehide', persist)
addEventListener('blur', () => {
  clear()
  if (!ready && !panel) open('pause')
})
function input(dt) {
  const held = (...codes) =>
    +codes.some((k) => keys.active(k) || (touchKeys.size && [...touchKeys.values()].includes(k)))
  const boost = held('ShiftLeft', 'ShiftRight')
  const brake = held('Space')
  const roll = held('KeyE') - held('KeyQ')
  const { steer, lift } = keys.step(dt, save.climbKey)
  return { steer: stick.x || steer, lift: stick.y || lift, boost, brake, roll }
}
let elapsed = 0,
  last = performance.now(),
  saveAt = 0,
  painted = false
function frame(t) {
  let dt = clamp((t - last) / 1000, 0, 0.2)
  last = t
  if (!panel || !painted) {
    elapsed += dt
    if (!drag) orbit *= Math.exp(-dt * 7)
    if (crash && !panel) {
      crash.age += dt
      if (crash.age >= 1.35) crash = null
    } else if (!ready && !panel) {
      for (let left = dt; left > 0 && !panel; left -= 1 / 60) {
        const step = Math.min(left, 1 / 60)
        const previous = s.nearMisses || 0
        tickWeather(save, step, sky)
        const event = advance(s, input(step), step, view.traffic, sky, view.obstacles)
        if (s.nearMisses > previous) {
          const n = ++save.nearMisses
          if (n === flybyGoal) {
            beep([523, 659, 784, 1047, 1319])
            toast('Sundog unlocked · Open the hangar')
          } else {
            beep([784, 1047])
            toast(
              'Near miss · +50% boost' + (n < flybyGoal ? ' · ' + n + '/' + flybyGoal + ' for Sundog' : ''),
            )
          }
          persist()
        }
        if (event === 'landed') {
          beep([392, 523, 659])
          persist()
        }
        if (event === 'pass') {
          beep([523, 659, 784])
          persist()
          $('ping').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 520, easing: 'ease-out' })
          $('count').animate([{ transform: 'scale(1.4)' }, { transform: 'scale(1)' }], { duration: 360 })
        } else if (event === 'crash' || event === 'collision') {
          if (save.audio) impactSound()
          crash = { pose: view.traffic.impact, age: 0, owner: s, midair: event === 'collision' }
          clear()
          persist()
          break
        } else if (event === 'complete') {
          const record = score(s)
          earned = !save.records[s.id]
          if (earned || save.records[s.id].time > record.time) save.records[s.id] = record
          beep([523, 659, 784, 1047, 1319])
          open('complete')
        }
        if (s.run && view.traffic.course.at(-1).position.z > s.z + 70) {
          s = freeFlight(s)
          toast('Flyby Run complete · Pause to fly again')
          persist()
        }
        const found = explore(s, save, sky)
        if (found) {
          beep(found.fresh ? [659, 988, 1319, 1568] : [784, 1047])
          const title =
            save.cards.length === postcards.length && found.fresh
              ? 'Album complete'
              : found.fresh
                ? 'New postcard'
                : 'Boost full'
          toast(title + ' · ' + found.card.name)
          if (exploring(s))
            $('album').animate([{ transform: 'scale(1.14)' }, { transform: 'scale(1)' }], { duration: 500 })
          persist()
        }
        let field = flyby(s, save.visited)
        if (field !== undefined) {
          beep([523, 784, 1047, 1319])
          toast(
            fleetSize(save) === fleet.length
              ? 'Fleet complete · ' + fleet.length + ' planes!'
              : 'Unlocked · ' + fleet[57 + field].name + ' · H for Hangar',
          )
          persist()
        }
      }
      if (t > saveAt) {
        persist()
        saveAt = t + 5000
      }
    }
    motor(s, save.audio && !ready && !panel && !s.parked && !crash, sky)
    const pose = crash?.pose || s
    const active = view.render(pose, elapsed, dt, ready, mode, orbit, save.visited, crash, sky, save.rainbow)
    updateHUD(pose, active, save, ready, crash, view.traffic.all, sky)
    painted = true
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
