import './style.css'
import { copyChallenge, parseChallenge, parseChallengeLink } from './challenge.js'
import { achievements, logDelivery, logStep, pilotLog } from './logbook.js'
import './pause.css'
import './home.css'
import './freeFlight.css'
import './tour.css'
import { phaseCall, signal } from './objectives.js'
import { chapterOpening, openings, openingShot, openingHold } from './openings.js'
import { chapters, chapterFlights, runwayEnding, nextFlight, openFlight, tourPosition } from './tour.js'
import { raceRegions, selectRace } from './tourUI.js'
import { setupFlight, refreshSetup } from './freeFlightUI.js'
import { summary, titleFlight } from './home.js'
import './studio.css'
import { wildlife, towerRadio } from './reactions.js'
import { flightViews } from './camera.js'
import { flightRecorder, ghostClip } from './replay.js'
import { studioControls, studioSky, savePhoto } from './studio.js'
import { setLanguage, tr } from './i18n.js'
import { drillStep, syllabus } from './drills.js'
import { startLesson, lessonInput, crossing, crossingSpeed } from './school.js'
import { migrateCourier, smoke, applySmoke, buyLivery, equipLivery, deliver, contracts, dailyContract, today } from './deliveries.js'
import { atlas, ringHint, setupHUD, localizeHUD, updateHUD, $, icon, toast, showSplit, showFlyby } from './hud.js'
import { cleared, flybyScore } from './flyby.js'
import {
  launch,
  target,
  thermalClimb,
  migrateGliders,
  planeRestriction,
  park,
  canCarry,
  toggleWheels,
  startDelivery,
  advance,
  resetLeg,
  freeFlight,
  flybyRun,
  flyby,
  score,
  pacePlane,
} from './flight.js'
import { fleet, poweredPlane, unlocked, fleetSize, flybyGoal } from './planes.js'
import { clamp, mix, dist, courseFor, missions, regions, regionAt } from './world.js'
import { createView } from './view.js'
import { menu } from './menus.js'
import { inputLabel } from './pause.js'
import { audioMode, motor, wake, sound, tyreSound, impactSound, gateSound, unlockSound } from './audio.js'
import { recordPose, replayPose, saveGhost, loadGhost, replayRecord, finishMission, recordsFor, flybyKey, thermalKey, timingRecord } from './racing.js'
import { buttons, controllers, defaults, focusMenu, vibrate } from './controls.js'
import { flightMouse } from './mouse.js'
import { keyName, flightKeys } from './keyboard.js'
import { explore, exploring, postcards } from './explore.js'
import {
  dayLength, weatherLength, weatherStart, missionWeather, skyVersion, times,
  tickWeather, conditions, pinnedSky, migrateSky, selectWeather, weatherVibration,
} from './weather.js'
import { storageKey } from './backup.js'
import { platform } from './platform.js'
import { gameUpdates } from './updates.js'

let restoring = false
const save = {
  plane: 0,
  records: {},
  visited: [],
  cards: [],
  nearMisses: 0,
  audio: true,
  music: true,
  vario: true,
  climbKey: 'W',
  pace: 'best',
  quality: 'auto',
  edgeBlur: true,
  flightPath: true,
  manual: false,
  skyVersion,
  dayTime: (dayLength * times.Day) / 24,
  weatherTime: 0,
}
try {
  const saved = JSON.parse(localStorage.getItem(storageKey))
  migrateSky(saved)
  Object.assign(save, saved)
} catch {}
const language = setLanguage(save.language ?? navigator.language)
$('loading').stage('building', language)
// Give the poster a paint even when the entire game is cached or in one file.
await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
setupHUD()
const updates = gameUpdates(persist, () => {
  clear()
  if (updates.dialog.open) studio?.blur()
  syncAudio()
})
const bindSettings = platform(
  save,
  () => {
    // pagehide and visibilitychange must not write the previous flight back.
    restoring = true
    location.reload()
  },
  updates,
)
const courier = migrateCourier(save)
const currentTrail = () => smoke.find((item) => item.id === courier.trail)?.color
let trailColor = currentTrail()
const log = pilotLog(save)
const awarded = new Set(achievements(save).filter((a) => a.earned).map((a) => a.name))
const notifications = []
const settings = (save.controls = { ...defaults, ...save.controls })
const view = createView($('world'), save.quality, save.records)
$('loading').stage('rendering')
migrateGliders(save)
const firstUnfinished = () => nextFlight(save.records)?.id ?? 0
let s = save.lesson || save.flight || launch(firstUnfinished(), save.plane)
s.manual = !s.lesson && save.manual
// A loan ends whenever the pilot leaves Thermal climb.
function ownedPlane() {
  if (!s.thermal || unlocked(s.plane, save)) return s.plane
  return unlocked(save.plane, save) ? save.plane : poweredPlane(s.plane)
}
if (!save.flight && !save.lesson && s.id >= 6 && courseFor(s)?.hour == null) tourSky(save, s.id)
if (courseFor(s)?.convoy && !s.attack && save.supplyPath) s.supplyPath = save.supplyPath
const sky = conditions(save, {}, pinnedSky(s, save))
let ghost = paceGhost(s.id, s.courseVersion)
let crash = null,
  ready = !s.unloading && !s.lesson,
  mode = 0,
  panel = '',
  mainOrigin = '',
  selection = 0,
  earned = false,
  orbit = 0,
  drag = null,
  axis = null
const recorder = flightRecorder()
const observe = wildlife()
const approach = towerRadio()
let pingAt = 0
let studio, draft, parentMenu, opening
const hangar = { owned: false, plane: 0 }
const keys = flightKeys()
let titleShift = null
const touchKeys = new Map()
const taps = new Set()
let stick = { x: 0, y: 0 }
const pads = controllers()
let pad = {},
  device = '',
  lookHeight = 0
const mouse = flightMouse(
  $('world'),
  $('mouseStick'),
  settings,
  () => {
    if (studio || panel || crash) return false
    useDevice('mouse')
    focusFlight()
    go()
    return true
  },
  (key) => taps.add(key),
)
function useDevice(next) {
  if (device === next) return
  if (next !== 'mouse') mouse.clear()
  device = next
  document.body.dataset.input = next
  const hint = $('overlay').querySelector('[data-ring-hint]')
  if (hint) hint.textContent = ringHint(hint.dataset.ringHint, next)
  const deviceName = $('overlay').querySelector('[data-section="tuning"] small')
  if (deviceName) deviceName.textContent = inputLabel(next)
  document.body.classList.toggle('keyboard', next === 'gamepad' || next === 'keyboard')
}
const focusFlight = () => $('world').focus({ preventScroll: true })
const beep = (notes) => {
  if (save.audio) sound(notes)
}
const radioPing = () => beep([880])
const celebrate = (notes) => (save.audio && save.music && unlockSound()) || beep(notes)
function persist() {
  if (restoring) return
  for (const { name, earned } of achievements(save)) {
    if (earned && !awarded.has(name)) {
      awarded.add(name)
      notifications.push(name)
    }
  }
  // A lesson has its own checkpoint. Never replace a paused race or job.
  if (s.lesson) save.lesson = s
  else {
    // While browsing from a paused lesson, keep both checkpoints intact.
    if (!mainOrigin) delete save.lesson
    save.flight = s.done && !s.ending ? null : s
    save.plane = ownedPlane()
  }
  try {
    localStorage.setItem(storageKey, JSON.stringify(save))
  } catch {
    // Drop optional replay data before sacrificing a checkpoint or unlock.
    if (save.flight?.trace) {
      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify({ ...save, flight: { ...save.flight, trace: undefined } }),
        )
        return true
      } catch {}
    }
    const warning = $('saveHint') ?? $('saveError')
    const failure = tr('Progress could not be saved on this device')
    if (warning) warning.textContent = failure + '. ' + tr('Free up storage space, or export your save in Settings.')
    else toast(failure)
    return false
  }
  return true
}
function syncAudio() {
  // Every screen reached from the main menu keeps its music.
  const scene = studio || updates.dialog.open ? 'pause' : opening ? 'opening' : mainOrigin ? 'main' : panel
  audioMode(save.audio && !document.hidden && document.hasFocus(), save.music, scene)
}
function setSound(toggle = false) {
  if (toggle) save.audio = !save.audio
  syncAudio()
  if (toggle && save.audio) wake()
  for (const option of document.querySelectorAll('[data-audio]'))
    option.setAttribute('aria-pressed', String((option.dataset.audio === 'on') === save.audio))
  $('sound').innerHTML = icon(save.audio ? 'sound' : 'mute')
  $('sound').setAttribute('aria-pressed', String(save.audio))
  if (toggle) {
    persist()
    beep([523, 659])
  }
}
setSound()
if (!s.lesson && !s.run && !s.thermal && !s.time && !s.explore) {
  explore(s, save, sky)
  persist()
}
function clear() {
  titleShift = null
  keys.clear()
  mouse.clear()
  pads.reset()
  pad = {}
  lookHeight = 0
  touchKeys.clear()
  taps.clear()
  drag = null
  axis = null
  stick = { x: 0, y: 0 }
  $('stick').firstChild.style.transform = ''
}
// Keep choices local while visiting the hangar or sky picker. The in-flight
// shortcut returns to the cockpit, while main menu trips return to their row.
function flightSetup(mode, index) {
  const shortcut = draft?.shortcut ?? (!mainOrigin && !s.done && panel !== 'title')
  const setup = { ...setupFlight(s, s.thermal || courseFor(s)?.hour != null ? save : sky), mode, shortcut, pace: save.pace }
  if (mode === 'tour') {
    const next = nextFlight(save.records)
    setup.region = tourPosition(save.records)
    if (s.done && earned) setup.plane = s.id + 3
    if (next && next.id !== s.id) tourSky(setup, next.id)
  } else if (mode === 'challenges') {
    const id = index ?? (save.records[s.id] ? s.id : undefined)
    const first = raceRegions(save.records)[0]
    selectRace(setup, save.records, missions[id]?.region.id ?? first?.id ?? 0, id)
    if (index == null && (!first || panel === 'hangar')) setup.event = 'run'
  }
  if (mode === 'free') {
    setup.plane = ownedPlane()
    if (index != null) {
      setup.fromHangar = true
      setup.region = index
    }
  } else {
    setup.substitute = !!fleet[setup.plane].glider
    setup.plane = poweredPlane(setup.plane)
  }
  return setup
}

// Menus can be pinched larger. Capping the scale returns to full size for the
// flight, where two thumbs on the controls must not zoom the page.
const viewport = document.querySelector('meta[name=viewport]')
const scale = viewport.content.replace(/, maximum-scale=1$/, '')
function allowZoom(allowed) {
  viewport.content = scale + (allowed ? '' : ', maximum-scale=1')
}
// Keep one history entry under the title so the browser's Back button can
// step through the menus, then leave the game from the title.
let place = history.state ?? 0
function holdBack() {
  if (panel === 'title' || place) return
  history.pushState(1, '')
  place = 1
}

function open(name, index, departure) {
  // All routes back to the controls close the menu here. A new departure
  // stays pending until the pilot accepts the card, so Back keeps the save.
  let intro
  if (!name) {
    const flight = departure ?? s
    if (missions[flight.id] && !flight.targetTime && !flight.attack && !openFlight(save.records, flight.id)) {
      // A pre-Tour checkpoint may be on a route the pilot hasn't reached yet.
      name = mainOrigin ? 'main' : 'tour'
    } else {
      intro = chapterOpening(flight, save)
      if (intro === 'card') {
        mainOrigin ||= 'continue'
        return open('intro', { chapter: missions[flight.id].region.id, departure, back: panel })
      }
      if (departure) commitLaunch(departure)
    }
  }
  const previous = panel
  const returningToParent = name && name === parentMenu
  if (name !== previous) {
    const children = { logbook: ['album', 'replays', 'credits'], hangar: ['paint', 'trails'], settings: ['tuning'] }
    parentMenu = children[previous]?.includes(name) ? previous : undefined
  }
  if (s.lesson && name && !mainOrigin && !['main', 'title', 'challenge', 'tuning', 'modeChange'].includes(name)) name = 'pause'
  if (['free', 'tour', 'challenges'].includes(name)) {
    if (draft?.mode !== name) {
      draft = flightSetup(name, index)
      mainOrigin = name
    }
  } else if (!['hangar', 'album', 'flightSky', 'paste', 'intro'].includes(name)) draft = null
  if (name === 'hangar') {
    if (draft) index ??= draft.plane
    else {
      if (returningToParent) index = hangar.plane
      if (previous !== 'hangar' && !returningToParent && index == null) hangar.owned = false
      hangar.plane = index ?? s.plane
    }
  }
  if (name === 'main') {
    if (mainOrigin && save.lesson) s = save.lesson
    index = mainOrigin || 'continue'
    mainOrigin = ''
  } else if (!name || name === 'title') mainOrigin = ''
  const home = name === 'main' || name === 'title'
  if (name === 'title' && !device && matchMedia('(pointer: coarse)').matches) useDevice('touch')
  if (home || panel === 'main' || panel === 'title' || name === 'challenge') painted = false
  $('hud').hidden = home || !!mainOrigin || name === 'ending'
  if (home) $('toast').textContent = ''
  clear()
  $('hud').inert = $('world').inert = !!name
  allowZoom(!!name)
  $('split').hidden = true
  if (!name && s.done) {
    s = freeFlight(s)
    ready = true
  }
  s.manual = !s.lesson && save.manual
  conditions(save, sky, pinnedSky(s, save))
  if (crash && crash.owner !== s) crash = null
  if (!name && !s.lesson && !s.explore && !s.time) explore(s, save, sky)
  panel = name
  if (intro !== 'scene') syncAudio()
  selection = index ?? (name === 'album' ? 0 : s.plane)
  if (name === 'school') {
    const next = mainOrigin && syllabus.find(id => save.school?.[id] == null)
    selection = index ?? (next || 'delivery')
  }
  if (name === 'pause') selection = index ?? 'flight'
  if (name === 'tuning') selection = index ?? (device || 'keyboard')
  if (name === 'deliveries') {
    const from = s.delivery?.from ?? index?.from ?? regionAt(s.x, s.z).id
    selection = s.delivery ?? (index?.day != null ? index : contracts(from, courier)[index?.slot ?? 0])
  }
  if (name === 'paint') selection = index ?? { plane: s.plane, id: courier.equipped }
  if (name === 'replays') selection = recorder.recent()?.duration
  menu(panel, s, save, selection, earned, !!ghost, !!mainOrigin, flightViews[mode], device, draft, parentMenu, hangar)
  if (home || panel === 'settings' || (panel === 'pause' && selection === 'settings')) bindSettings(view.autoHigh)
  if (previous !== panel && (panel === 'hangar' || panel === 'logbook')) $('overlay').scrollTop = 0
  if (home || panel === 'graduate' || panel === 'settings' || panel === 'pause' || panel === 'tuning') $('overlay').scrollTop = 0
  if (returningToParent) {
    const selector = previous === 'paint' ? '[data-paint]' : `[data-panel="${previous}"]`
    $('overlay').querySelector(selector)?.focus()
  } else if (panel === 'modeChange') {
    $('overlay').querySelector('[data-cancel-mode]').focus()
  } else if (panel === 'school' || panel === 'deliveries') {
    if (previous !== panel) $('overlay').scrollTop = 0
    const target = panel === 'school' ? $('overlay').querySelector('[data-lesson]')
      : $('overlay').querySelector('[aria-current]') ?? $('overlay').querySelector('.primary')
    target.focus({ preventScroll: true })
    const keys = device === 'keyboard' || device === 'gamepad'
    // Arrow navigation moves focus back to the selected lesson row.
    if (panel === 'school' && previous === panel ? !keys : keys)
      target.scrollIntoView({ block: 'nearest' })
  } else if (panel === 'free') {
    const child = (previous === 'hangar' && index == null) || previous === 'album'
    if (!child) $('overlay').scrollTop = 0
    $('overlay').querySelector(child ? `.campaign [data-panel="${previous}"]` : '#chart [aria-pressed=true]')
      .focus({ preventScroll: !child })
  } else if (panel === 'paste' && device !== 'gamepad') {
    $('challengeLink').focus()
  } else if (panel === 'tour' || panel === 'challenges') {
    if (previous !== panel) $('overlay').scrollTop = 0
    const back = ['hangar', 'flightSky', 'paste'].includes(previous)
    const selector = back ? (previous === 'paste' ? '[data-paste]' : `[data-panel="${previous}"]`)
      : '[aria-current]'
    const selected = $('overlay').querySelector(selector)
    selected?.focus({ preventScroll: !back })
    if (!back && matchMedia('(max-width: 980px)').matches) {
      // On phones the briefing is above the list. Keep directional input on a visible
      // selector and bring the updated briefing back into view after a tap.
      if (device === 'keyboard' || device === 'gamepad') {
        const aircraft = $('overlay').querySelector('.flightDetail [data-panel=hangar]')
        if (previous !== panel && aircraft && selected?.getBoundingClientRect().bottom > innerHeight) aircraft.focus()
        else selected?.scrollIntoView({ block: 'nearest' })
      } else if (previous === panel) $('overlay').querySelector('.flightDetail').scrollIntoView({ block: 'nearest' })
    }
  } else if (panel) {
    const keyboardMenu = mainOrigin || ['pause', 'tuning', 'complete', 'runResult', 'graduate'].includes(panel)
    if (home || panel === 'intro' || panel === 'ending' || (panel === 'pause' && selection === 'flight') ||
        device === 'gamepad' || (device === 'keyboard' && keyboardMenu)) focusMenu($('overlay'))
  } else if (intro === 'scene') {
    // Persist the chosen flight at time zero together with the seen flag.
    markIntro(missions[s.id].region.id)
    playOpening(false)
  } else focusFlight()
  persist()
  holdBack()
}
function paceGhost(id, courseVersion) {
  const record = recordsFor(save)[id]
  return record?.courseVersion === courseVersion && loadGhost(id, record)
}
function applySky() {
  save.dayTime = draft.dayTime
  if (save.weatherTime !== draft.weatherTime || save.resumeWind !== draft.resumeWind)
    selectWeather(save, draft.weatherTime)
}
function tourSky(setup, id) {
  if (missionWeather[id]) selectWeather(setup, weatherStart(missionWeather[id]))
  const hour = id >= 36 && id < 42 ? 21 + (id - 36) : { 6: 16, 12: 9, 18: 13, 24: 17, 30: 6, 42: 6, 48: 13, 53: 17 }[id]
  if (hour != null) setup.dayTime = dayLength * (hour % 24) / 24
}
function start(id, plane = s.plane, target) {
  // Unversioned links and retries of old checkpoints keep their original route.
  const courseVersion = panel === 'challenge' ? selection.courseVersion ?? 1
    : !draft && id === s.id ? s.courseVersion ?? 1 : missions[id].courseVersion
  const flight = launch(id, plane, courseVersion)
  if (target || save.records[id] || panel === 'challenges') flight.attack = true
  if (target) flight.targetTime = target
  open('', undefined, flight)
}
function commitLaunch(flight) {
  const { id, targetTime } = flight
  if (draft && missions[id].hour == null) applySky()
  if (panel === 'challenges') save.pace = draft.pace
  $('toast').textContent = ''
  // Introduce each weather system on a new route. A restart, challenge
  // or return to a completed route keeps the pilot's chosen forecast.
  if (missions[id].hour == null && !draft && !save.records[id] && id !== s.id && !targetTime) tourSky(save, id)
  s = flight
  if (courseFor(s).convoy && !s.attack && save.supplyPath) s.supplyPath = save.supplyPath
  ghost = paceGhost(id, s.courseVersion)
  ready = true
  orbit = 0
}

function markIntro(chapter) {
  save.tourIntros ??= []
  save.tourIntros.push(chapter)
}

function towerCall(region, line) {
  return tr('{region} tower', { region: tr(region.name) }) + ' · ' + tr(line)
}

const useRouteSky = shot => shot.routeSky || shot.rainFront

// Only the disposable pose is passed to the renderer (gear, traffic, etc.).
// A manual viewing keeps even the Tour panel and its scroll position alive.
function playOpening(replay) {
  const chapter = replay ? draft.region : missions[s.id].region.id
  const pose = replay ? launch(chapterFlights[chapter][0].id, draft.plane) : launch(s.id, s.plane, s.courseVersion)
  const light = replay ? conditions({ ...save, ...draft }, {}, pinnedSky(pose, draft)) : sky
  const shots = openings[chapter]
  opening = { shots, pose, light, replay, time: 0, preparing: true }
  // Stage the establishing shots in their route weather. Cut back to
  // the pilot's actual sky for the run-in, including on a manual replay.
  if (shots.some(useRouteSky)) {
    const front = { ...save }
    tourSky(front, pose.id)
    opening.front = conditions(front)
  }
  clear()
  syncAudio()
  $('overlay').hidden = $('hud').hidden = $('world').inert = true
  allowZoom(false)
  $('opening').hidden = false
  $('opening').focus({ preventScroll: true })
  $('skip').textContent = tr(device === 'touch' ? 'Tap to skip' : device === 'gamepad' ? 'Any button to skip'
    : device === 'mouse' ? 'Click to skip' : 'Any key to skip')
  $('chapterTitle').firstChild.textContent = tr('Chapter {n}', { n: chapter + 1 })
  $('chapterTitle').lastChild.textContent = tr(chapters[chapter][0])
  $('opening').className = 'titling'
  painted = false
}

const titleDuration = 1500
function prepareOpening(o, t, still) {
  // Give the title a paint before asking WebGL for a new island.
  if (o.titleStart == null) {
    o.titleStart = t
    return
  }
  const age = t - o.titleStart
  if (!o.frame) {
    o.frame = openingShot(o.shots, 0, still, o.pose)
    view.primeOpening(o.frame)
  }
  // Work in batches so a skip can interrupt terrain generation. After
  // three seconds stream any remaining distant cuts during playback.
  if (!painted) {
    if (age < titleDuration && view.prepareTerrain(40)) return
    o.firstLight = renderOpening(o, 0, still)
    return
  }
  if (age < 3000 && view.prepareTerrain(40)) return
  if (age < titleDuration) {
    if (!o.replay) atlas(12)
    return
  }
  o.preparing = false
  $('opening').className = 'revealing'
  $('caption').textContent = tr(o.frame.shot.caption)
  o.last = t
  motor(o.pose, true, o.firstLight, view.soundScene)
}

// Keep the scene and its audio alive for the welcome. Only a separate
// input hands over the camera, starts the recorder and releases the clock.
function finishOpening(cancel = false) {
  const o = opening
  clear()
  if (!cancel && !o.replay && !o.hold) {
    const frame = openingHold(o, view.reducedMotion.matches)
    if (frame !== o.frame) painted = false
    o.frame = frame
    o.hold = true
    $('opening').className = 'waiting'
    const region = missions[s.id].region
    $('welcome').textContent = towerCall(region, chapters[region.id][2])
    $('depart').lastChild.textContent = tr(device === 'gamepad' ? 'Press A to start' : device === 'touch' ? 'Tap to start'
      : device === 'mouse' ? 'Click to start' : 'Press Enter to start')
    return
  }
  opening = null
  $('opening').hidden = true
  $('opening').className = ''
  $('caption').textContent = ''
  painted = false
  syncAudio()
  if (o.replay) {
    allowZoom(true)
    $('overlay').hidden = false
    $('overlay').querySelector('[data-watch]').focus({ preventScroll: true })
  } else {
    elapsed += o.time
    last = null
    $('hud').hidden = $('world').inert = false
    focusFlight()
    if (!cancel) {
      if (o.itineraries) s.itineraries = o.itineraries
      go()
    }
  }
}
function drawOpening(t, dt) {
  const o = opening
  const still = view.reducedMotion.matches
  if (!o.hold && o.preparing) return prepareOpening(o, t, still)
  if (!o.hold) {
    const time = o.time + (o.last == null ? 0 : Math.max(0, t - o.last) / 1000)
    o.last = t
    const intro = openingShot(o.shots, time, still, o.pose)
    if (!intro) {
      finishOpening()
      if (!opening) return
    } else {
      o.time = time
      if (o.frame?.shot !== intro.shot) {
        $('caption').textContent = tr(intro.shot.caption)
        painted = false
      }
      if (intro.pulse != null && (o.frame?.shot !== intro.shot || Math.floor(intro.pulse) !== Math.floor(o.frame.pulse)))
        radioPing()
      o.frame = intro
    }
  }
  const light = renderOpening(o, dt, still)
  motor(o.pose, true, light, view.soundScene)
  // Finish the title's backlog during shot one, even on a still. Later
  // cuts refresh the tile queue and need the normal streaming budget.
  const budget = Math.min(24, dt * 500)
  if (!o.hold && o.frame.shot === o.shots[0] && view.prepareTerrain(budget)) return
  if (!o.replay) atlas(o.hold ? Infinity : budget)
}
function renderOpening(o, dt, still) {
  const range = o.frame.shot.rainFront
  const light = useRouteSky(o.frame.shot) ? o.front : o.light
  if (range) light.visibility = mix(range[0], range[1], o.frame.progress)
  // Leave the last canvas untouched. A resize redraws that same frozen pose.
  if (!painted || (o.time > 0 && !o.hold && !still)) {
    view.render(o.pose, elapsed + o.time, o.hold || still ? 0 : dt, light, courier.equipped, {
      intro: o.frame, shots: !painted && !o.hold ? o.shots : undefined,
    })
    // Keep the timetable off the saved flight until the pilot starts.
    if (!o.replay && !o.itineraries && !s.itineraries) o.itineraries = view.traffic.schedule()
    painted = true
  }
  return light
}
function dispatchJob(offer, target) {
  if (!canCarry(poweredPlane(s.plane), offer)) return open('deliveries', offer)
  const flight = startDelivery(s, courier, offer.from, offer.to, offer)
  if (!flight) return
  if (flight.delivery.day === today()) courier.playedDay = flight.delivery.day
  if (target) flight.delivery.targetTime = target
  s = flight
  ghost = null
  ready = false
  orbit = 0
  $('toast').textContent = ''
  open('')
}
function startRun(thermal = false) {
  s = thermal ? thermalClimb(s, save) : flybyRun(s)
  ghost = null
  ready = true
  orbit = 0
  open('')
  $('toast').textContent = ''
}

function finishRun() {
  const key = s.thermal ? thermalKey(save) : flybyKey(save)
  const result = s.thermal
    ? { thermal: true, plane: s.plane, points: s.thermal.gain, end: s.crashes ? 'Crash' : s.parked ? 'Landing' : 'Time up' }
    : { ...flybyScore(s.flybys), flybys: s.flybys }
  result.previous = save[key] ?? 0
  result.replay = recorder.recent()?.duration
  result.unranked = s.unranked
  if (!s.unranked) {
    save[key] = Math.max(result.previous, result.points)
    if (s.run) save[key + 'Streak'] = Math.max(save[key + 'Streak'] ?? 0, result.longest)
  }
  const recover = s.thermal && (s.crashes || s.parked)
  s = freeFlight({ ...s, plane: ownedPlane() })
  if (recover) resetLeg(s)
  ready = true
  if (!save.music) beep([523, 659, 784, 1047])
  buzz(100, 0.22)
  open('runResult', result)
}

function raceAgain() {
  if (panel === 'graduate') beginLesson(selection.id)
  else if (panel === 'runResult') startRun(selection.thermal)
  else if (panel === 'complete') start(s.id, s.plane, s.targetTime)
}
function beginLesson(id = s.lesson?.drill) {
  if (!s.lesson) persist()
  s = startLesson(id)
  ready = false
  orbit = 0
  $('toast').textContent = ''
  open('')
}

function endLesson(finished = false) {
  const { drill, bill, retries, hits } = s.lesson
  const id = drill ?? 'delivery'
  let result
  if (finished) {
    const marks = save.school ??= {}
    const perfect = s.perfect || 0
    marks[id] = Math.max(marks[id] ?? 0, perfect)
    result = {
      id, bill, perfect, retries, hits, time: s.time, speed: s.landing?.speed,
      replay: drill && recorder.recent()?.duration,
    }
    buzz(100, 0.22)
  }
  s = save.flight || launch(firstUnfinished(), save.plane)
  ghost = paceGhost(s.id, s.courseVersion)
  ready = !s.unloading
  orbit = 0
  open(result ? 'graduate' : '', result)
}

function retry() {
  if (s.unloading) return
  if (s.lesson) return beginLesson()
  if (s.run || s.thermal) return startRun(!!s.thermal)
  $('toast').textContent = ''
  crash = null
  resetLeg(s)
  view.traffic.reset(s)
  open('')
  ready = true
}
function changeWheels() {
  if (toggleWheels(s)) go()
}
function go() {
  if (ready) {
    ready = false
    if (s.gear) recorder.record(s, sky, elapsed, courier.equipped)
    recordPose(s)
    $('toast').textContent = ''
    beep([440, 660])
    holdBack()
  }
}
// Keep the source panel mounted, including its scroll position and selection.
// Closing a replay from the results screen must never start another flight.
function enterStudio(source, current = false) {
  const recent = source === 'recent'
  const finish = source === 'finish'
  const id = finish ? s.id : Number(source)
  const best = recordsFor(save)[id]
  const record = finish ? s : current ? best : replayRecord(best)
  const clip = recent
    ? recorder.recent()
    : source && ghostClip(finish ? s.trace.frames : loadGhost(id, record), id, record?.splits, record?.courseVersion)
  if (source && !clip) {
    if (panel) return open('replays')
    return toast(tr('Fly a little longer to record a replay'))
  }
  const title = clip ? tr(recent ? 'Instant replay' : missions[id].name) : tr(regionAt(s.x, s.z).name)
  const previous = document.activeElement
  clear()
  $('world').inert = true
  allowZoom(false)
  $('hud').hidden = $('overlay').hidden = true
  studio = studioControls(clip, title, () => {
    studio = null
    clear()
    $('world').inert = !!panel
    allowZoom(!!panel)
    $('hud').hidden = !!mainOrigin
    $('overlay').hidden = !panel
    painted = false
    syncAudio()
    if (!panel) focusFlight()
    else if (previous.tagName === 'BUTTON') previous.focus({ preventScroll: true })
    else if (device === 'gamepad') focusMenu($('overlay'))
  })
  syncAudio()
}

function previewChoice(button) {
  if (!button || button.dataset.choice === selection) return
  $('overlay').querySelector('[data-choice][aria-current]').removeAttribute('aria-current')
  button.setAttribute('aria-current', 'true')
  selection = button.dataset.choice
  $('summary').innerHTML = summary(selection, s, save, device)
}
$('overlay').addEventListener('focusin', (e) => {
  if (device !== 'touch') previewChoice(e.target.closest('[data-choice]'))
})
// The way from a row to its button in the summary often crosses other rows.
// Hold the preview while the mouse heads there, unless it stops on the way.
// Judge the last 12 to 24 pixels, so a curved or unsteady path still counts.
let hover, past = { x: 0, y: 0 }, recent = past
function aiming({ clientX: x, clientY: y }) {
  if (Math.hypot(x - recent.x, y - recent.y) >= 12) {
    past = recent
    recent = { x, y }
  }
  const box = $('summary').getBoundingClientRect()
  if (box.left <= x) return false
  const heading = Math.atan2(y - past.y, x - past.x)
  const towards = (edge) => Math.atan2(edge - y, box.left - x)
  // Moving straight up or down the rows is a choice, even beside the summary.
  return Math.abs(heading) < 1.2 && heading > towards(box.top) - 0.6 && heading < towards(box.bottom) + 0.6
}
function showsInputHints() {
  return draft || panel === 'title' || panel === 'main' || panel === 'school' || panel === 'deliveries' ||
    panel === 'logbook' || panel === 'settings'
}
$('overlay').addEventListener('pointermove', (e) => {
  if (!showsInputHints() || e.pointerType !== 'mouse') return
  useDevice('mouse')
  if (panel !== 'main') return
  clearTimeout(hover)
  const button = e.target.closest('[data-choice]')
  const wait = aiming(e)
  if (!button) return
  const preview = () => device === 'mouse' && button.focus({ preventScroll: true })
  if (wait) hover = setTimeout(preview, 250)
  else preview()
})

function resumeFlight() {
  open('')
  if (!panel && !opening) go()
}
// Coming from a menu, hold an airborne plane until the player takes the controls.
function continueFlight() {
  if (s.ending && runwayEnding(s, save.records)) {
    painted = false
    mainOrigin = ''
    ready = false
    return open('ending', regions.length - 1)
  }
  open('')
  if (panel || opening) return
  if (s.parked || s.lesson || s.unloading) go()
  else ready = true
}

function chooseSky(target, data) {
  if ('hour' in data) target.dayTime = (Number(data.hour) * dayLength) / 24
  if ('weather' in data) selectWeather(target, Number(data.weather) * weatherLength)
}

function startFree(field, runway, plane = ownedPlane()) {
  const source = plane === s.plane ? s : { ...s, plane, gear: undefined }
  s = runway ? park(source, field) : freeFlight(source, field)
  open('')
  ready = !runway
  if (ready) toast(field < 0
    ? tr('Fly near the turquoise diamonds to collect postcards')
    : tr('Fly over a runway below 110 m to earn a plane'))
}

function finishModeChange(accept) {
  if (accept) {
    save.manual = selection
    delete s.targetTime
    if (s.delivery) delete s.delivery.targetTime
    ghost = paceGhost(s.id, s.courseVersion)
  }
  open(mainOrigin ? 'settings' : 'pause', 'settings')
  $('overlay').querySelector('[data-runway][aria-pressed=true]').focus()
}

function returnToHangar() {
  mainOrigin = draft.shortcut ? '' : 'hangar'
  draft = null
  open('hangar', hangar.plane)
  $('overlay').querySelector('[data-free]')?.focus()
}

function backPanel() {
  if (parentMenu) return parentMenu
  if (draft) return panel !== draft.mode ? draft.mode : draft.shortcut ? '' : 'main'
  return mainOrigin ? 'main' : ''
}

document.addEventListener('click', (e) => {
  if (studio || updates.dialog.contains(e.target)) return
  // Pointer presses already advanced the scene on pointerdown.
  if (opening) return !e.detail && finishOpening()
  const b = e.target.closest('button')
  if (panel === 'title' && !b?.dataset.language) return b && 'continue' in b.dataset ? continueFlight() : open('main')
  if (!b) {
    if (e.target === $('overlay') && (panel === 'modeChange' || panel === 'free')) return togglePause()
    if (e.target === $('overlay') && !['main', 'intro', 'ending'].includes(panel)) open(backPanel())
    return
  }
  const data = b.dataset
  if (device !== 'gamepad' && e.detail && !data.choice) b.blur()
  const choice = data.choice || data.open
  if (choice) {
    if (choice === 'continue') return continueFlight()
    mainOrigin = choice
    // Free flight starts from the current position, even during a lesson.
    if (s.lesson && choice !== 'free') s = save.flight ?? launch(firstUnfinished(), save.plane)
    return open(choice)
  }
  if ('watch' in data) return playOpening(true)
  if ('intro' in data) {
    markIntro(selection.chapter)
    if (selection.departure) return open('', undefined, selection.departure)
    return continueFlight()
  }
  if ('ending' in data) {
    delete s.ending
    return open('complete')
  }
  if ('attack' in data) return open('challenges', data.attack === '' ? undefined : +data.attack)
  if ('chapters' in data) {
    draft.expanded = !draft.expanded
    b.setAttribute('aria-expanded', String(draft.expanded))
    return
  }
  if ('chapter' in data) {
    draft.region = +data.chapter
    return open('tour')
  }
  if ('event' in data) {
    draft.event = data.event
    return open('challenges')
  }
  if ('raceRegion' in data || 'race' in data || 'ghost' in data) {
    draft.event = null
    if ('raceRegion' in data) selectRace(draft, save.records, +data.raceRegion)
    if ('race' in data) draft.id = +data.race
    if ('ghost' in data) {
      const best = paceGhost(draft.id, missions[draft.id].courseVersion)
      draft.pace = draft.pace === 'off' ? 'gold' : draft.pace === 'gold' && best ? 'best' : 'off'
    }
    open('challenges')
    if ('ghost' in data) $('overlay').querySelector('[data-ghost]').focus({ preventScroll: true })
    return
  }
  if ('paste' in data) {
    open('paste')
    if (device === 'gamepad') {
      const field = $('challengeLink')
      navigator.clipboard?.readText?.().then(text => {
        if (!field.value && field.isConnected) field.value = text
      }).catch(() => field.focus())
    }
    return
  }
  if ('cancelMode' in data || 'acceptMode' in data) return finishModeChange('acceptMode' in data)
  if ('checkLink' in data) {
    const text = $('challengeLink').value.trim()
    const challenge = parseChallengeLink(text)
    if (challenge) return open('challenge', challenge)
    $('linkError').textContent = (text ? tr('Invalid challenge link') : tr('Paste a challenge link')) + '. ' +
      tr('Ask your friend to use “Copy challenge link” on their result screen.')
    $('challengeLink').focus()
    return
  }
  if ((panel === 'free' || panel === 'flightSky') && !data.panel) {
    if ('fly' in data) {
      const field = draft.here ? -1 : draft.region
      applySky()
      return startFree(field, save.visited.includes(field), draft.plane)
    }
    if ('region' in data) {
      draft.region = +data.region
      draft.here = false
    }
    if ('here' in data) {
      draft.here = data.here === '1'
      if (draft.here) draft.region = draft.currentRegion
    }
    if ('hour' in data || 'weather' in data) draft.changed = true
    chooseSky(draft, data)
    refreshSetup(draft, save)
    return
  }
  if ('retryDaily' in data && panel === 'delivered') {
    const { day, targetTime } = courier.last
    return dispatchJob(dailyContract(day), targetTime)
  }
  if ('share' in data) return copyChallenge(b)
  if ('accept' in data && panel === 'challenge') {
    const { type, id, target } = selection
    save.manual = !!selection.manual
    if (type === 'flight') return start(id, s.plane, target)
    return dispatchJob(dailyContract(id), target)
  }
  if (b.id === 'wheels' && !crash && !panel) return changeWheels()
  if ('photo' in data) return enterStudio()
  if ('replay' in data) return enterStudio(data.replay, 'current' in data)
  if ('camera' in data) {
    changeCamera()
    b.lastChild.textContent = tr(flightViews[mode])
    return
  }
  if ('study' in data) {
    if (panel === 'school' && selection === data.study && !e.detail)
      return $('overlay').querySelector('[data-lesson]').click()
    return open('school', data.study)
  }
  if ('lesson' in data) {
    if (e.pointerType === 'mouse' && settings.mouseMode !== 'look') useDevice('mouse')
    return beginLesson(data.lesson || undefined)
  }
  if ('leave' in data && !s.unloading) return endLesson()
  if ('language' in data) {
    save.language = setLanguage(data.language)
    localizeHUD()
    painted = false
    open(panel === 'title' ? 'title' : mainOrigin ? 'settings' : 'pause', 'settings')
    $('overlay').querySelector('[data-language][aria-pressed="true"]').focus()
    return
  }
  if ('section' in data) {
    if (data.section === 'tuning') open('tuning')
    else open('pause', data.section)
    return
  }
  if ('audio' in data) {
    if (save.audio !== (data.audio === 'on')) setSound(true)
    return
  }
  if ('device' in data) {
    open('tuning', data.device)
    $('overlay').querySelector('[data-device][aria-pressed="true"]').focus()
    return
  }
  if ('setting' in data) {
    settings[data.setting] = JSON.parse(data.value)
    for (const option of b.parentElement.children) option.setAttribute('aria-pressed', String(option === b))
    persist()
    if (data.setting === 'rumble' && settings.rumble) vibrate(pad.pad, 55, 0.18)
    return
  }
  if ('go' in data) {
    focusFlight()
    go()
  }
  if (b.id === 'sound') setSound(true)
  const toggle = ['music', 'vario', 'edgeBlur', 'flightPath'].find((key) => key.toLowerCase() in data)
  if (
    'hour' in data ||
    'weather' in data ||
    'climb' in data ||
    'pace' in data ||
    toggle ||
    'runway' in data ||
    'quality' in data
  ) {
    if (toggle) {
      save[toggle] = data[toggle.toLowerCase()] === 'on'
      if (toggle === 'music') syncAudio()
    } else if ('runway' in data) {
      const manual = data.runway === 'manual'
      if (save.manual !== manual && (s.targetTime || s.delivery?.targetTime)) return open('modeChange', manual)
      save.manual = manual
      ghost = paceGhost(s.id, s.courseVersion)
    } else if ('quality' in data) {
      save.quality = data.quality
      view.setQuality(save.quality)
    } else if ('pace' in data) save.pace = data.pace
    else if ('climb' in data) save.climbKey = data.climb
    else {
      if (pinnedSky(s, save)?.id) return
      chooseSky(save, data)
      conditions(save, sky)
    }
    for (const option of b.parentElement.children) option.setAttribute('aria-pressed', String(option === b))
    painted = false
    persist()
  }
  if ('panel' in data) {
    if (panel === 'free' && draft.fromHangar && b.matches('.backMain')) return returnToHangar()
    if (mainOrigin && !data.panel) {
      if (save.lesson) s = save.lesson
      if (draft?.shortcut) return resumeFlight()
      return continueFlight()
    }
    open(data.panel, b.id === 'conditions' ? 'weather' : undefined)
  }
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
  if ('daily' in data) open('deliveries', dailyContract())
  if ('origin' in data) open('deliveries', { from: +data.origin })
  if ('contract' in data) open('deliveries', { from: selection.from, slot: +data.contract })
  if ('refresh' in data && !s.delivery) {
    courier.refreshes = (courier.refreshes ?? 0) + 1
    open('deliveries', { from: selection.from })
  }
  if ('dispatch' in data && !s.delivery) {
    if (selection.day != null && selection.day !== today()) return open('deliveries', dailyContract())
    dispatchJob(selection)
  }
  if ('cancelDelivery' in data) {
    delete s.delivery
    s.field = -1
    open('deliveries')
  }
  if ('preview' in data) open('paint', { plane: s.plane, id: data.preview })
  if ('paint' in data) open('paint', { plane: +data.paint, id: courier.equipped })
  if ('swatch' in data) open('paint', { ...selection, id: data.swatch })
  if ('smoke' in data && applySmoke(courier, data.smoke)) {
    beep([523, 784, 1047])
    trailColor = currentTrail()
    open('trails')
  }
  if ('buy' in data && buyLivery(courier, data.buy)) {
    beep([659, 988])
    open('paint', selection)
  }
  if ('equip' in data && equipLivery(courier, data.equip)) {
    beep([523, 784, 1047])
    open('paint', selection)
  }
  if ('fleet' in data) {
    if (data.fleet !== 'current') hangar.owned = data.fleet === 'owned'
    const selected = data.fleet === 'current' || (hangar.owned && !unlocked(selection, save)) ? ownedPlane() : selection
    open('hangar', selected)
    const selector = data.fleet === 'current' ? '#fleet [aria-current]' : `[data-fleet="${data.fleet}"]`
    $('overlay').querySelector(selector).focus()
    return
  }
  if ('select' in data) open('hangar', +data.select)
  if ('launch' in data) return start(+data.launch, draft?.plane ?? s.plane, draft ? undefined : s.targetTime)
  if ('retry' in data || b.id === 'recover') retry()
  if ('run' in data || 'thermal' in data) return startRun('thermal' in data)
  if ('free' in data) return open('free', +data.free)
  if ('plane' in data && unlocked(+data.plane, save)) {
    if (planeRestriction(+data.plane, s, draft)) return
    if (!draft || draft.mode === 'free') {
      if (s.afloat && fleet[+data.plane].frame !== 6) {
        toast(tr('Take off before switching to a land plane'))
        return
      }
    }
    if (draft) {
      if (draft.plane !== +data.plane) draft.changed = true
      draft.plane = +data.plane
      draft.substitute = false
      return open(draft.mode)
    }
    if (s.plane !== +data.plane) {
      delete s.gear
      s.plane = +data.plane
      const p = fleet[s.plane]
      if (p.glider) s.boost = s.failed = false
      s.speed = !s.time && !s.parked && !s.thermal ? p.speed : Math.min(s.speed, p.topSpeed)
    }
    open('')
    toast(tr('Now flying · {plane}', { plane: fleet[s.plane].name }))
  }
  if ('finish' in data) {
    const reward = s.id + 3
    s = freeFlight(s)
    s.plane = reward
    s.speed = fleet[reward].speed
    open('')
    ready = true
  }
  if ('next' in data) {
    const next = nextFlight(save.records)
    if (next?.region !== missions[s.id].region) return open('tour')
    start(next.id, s.id + 3)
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
  'KeyK',
  'KeyU',
  'KeyQ',
  'KeyE',
  'Enter',
]
// A selection shortcut may launch immediately only when there is no checkpoint at risk.
function launchShortcut(button) {
  const root = $('overlay')
  const action = panel === 'free' && button?.matches('[aria-pressed=true]') ? root.querySelector('[data-fly]')
    : button?.matches('.flightRow[aria-current], [data-event][aria-current]') ? root.querySelector('.flightDetail .primary') : null
  if (!action) return false
  const warning = root.querySelector('.flightDetail .replaces')
  if (warning) {
    action.focus({ preventScroll: true })
    if (warning.getBoundingClientRect().top < 0 || action.getBoundingClientRect().bottom > innerHeight)
      warning.scrollIntoView({ block: 'center' })
  } else action.click()
  return true
}
addEventListener(
  'keydown',
  (e) => {
    if ($('loading')?.inert === false) return
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const k = keyName(e)
    if (updates.dialog.open) {
      if (k.startsWith('Arrow')) {
        e.preventDefault()
        focusMenu(updates.dialog, k.slice(5).toLowerCase())
      }
      if (e.repeat && (k === 'Enter' || k === 'Space')) e.preventDefault()
      return
    }
    if (opening) {
      e.preventDefault()
      if (!e.repeat) {
        useDevice('keyboard')
        finishOpening()
      }
      return
    }
    if (studio) {
      if (device === 'gamepad') useDevice('keyboard')
      return studio.keydown(e, k)
    }
    if (panel === 'paste' && e.target === $('challengeLink') && k !== 'Escape') {
      if (k === 'Enter' && !e.repeat) $('overlay').querySelector('[data-check-link]').click()
      return
    }
    if (panel === 'title') {
      useDevice('keyboard')
      // Wait for release to distinguish Shift alone from Shift+Tab.
      if (k === 'ShiftLeft' || k === 'ShiftRight') {
        if (!e.repeat) titleShift = k
        return
      }
      titleShift = null
      // Leave Tab, function, lock and page keys to the browser.
      const press = k === 'Enter' || k === 'Space'
      if (!press && e.key?.length !== 1 && !/^(Key|Digit|Arrow|Escape)/.test(k)) return
      if (e.repeat) return e.preventDefault()
      wake()
      if (press && $('overlay').contains(document.activeElement)) return
      e.preventDefault()
      return press ? focusMenu($('overlay')).click() : open('main')
    }
    if ((k === 'KeyV' || k === 'KeyI') && (!panel || panel === 'pause')) {
      e.preventDefault()
      if (!e.repeat) enterStudio(k === 'KeyI' ? 'recent' : undefined)
      return
    }
    if (panel && (k === 'Enter' || k === 'Space' || k === 'Tab')) {
      useDevice('keyboard')
      if (k === 'Enter' && !e.repeat && launchShortcut(document.activeElement)) return e.preventDefault()
      if (panel === 'main' && k !== 'Tab' && !e.repeat && document.activeElement.tagName !== 'BUTTON') {
        e.preventDefault()
        focusMenu($('overlay'))?.click()
        return
      }
    }
    if (['Space', 'Enter'].includes(k) && document.activeElement.tagName === 'BUTTON') {
      if (e.repeat) e.preventDefault()
      return
    }
    if (!panel && !s.lesson && k === 'KeyL' && !$('school').hidden) {
      wake()
      useDevice('keyboard')
      open('school')
      return
    }
    if (panel && k.startsWith('Arrow')) {
      e.preventDefault()
      useDevice('keyboard')
      focusMenu($('overlay'), k.slice(5).toLowerCase())
      return
    }
    const fly = flyKeys.includes(k)
    if (!fly && !['KeyF', 'KeyG', 'Escape', 'KeyP', 'KeyM', 'KeyH', 'KeyJ', 'KeyC', 'KeyR'].includes(k)) return
    if (!panel || !fly) e.preventDefault()
    if (e.repeat) return
    // Let pilots use keyboard shortcuts without dropping a mouse or stick turn.
    const steering = k.startsWith('Arrow') || ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(k)
    if (!touchKeys.size && axis === null && (steering || (device !== 'mouse' && device !== 'gamepad')))
      useDevice('keyboard')
    wake()
    if (k === 'KeyF') setSound(true)
    if (k === 'Escape' || k === 'KeyP') {
      if (panel === 'main') useDevice('keyboard')
      togglePause(k === 'Escape')
      return
    }
    if (k === 'KeyM' && panel === 'tour' && draft.shortcut) return open('')
    if (panel === 'main' || mainOrigin || panel === 'ending') return
    if (k === 'KeyJ' && !s.run && !s.thermal && !s.done) {
      open(panel === 'album' ? '' : 'album')
      return
    }
    if (k === 'KeyM' || k === 'KeyH') {
      const next = k === 'KeyM' ? 'tour' : 'hangar'
      open(panel === next ? '' : next)
      return
    }
    if (panel && k === 'KeyR') return raceAgain()
    if (panel || crash) return
    if (k === 'KeyC') changeCamera()
    if (k === 'KeyG') changeWheels()
    if (k === 'KeyR') {
      if (e.shiftKey && missions[s.id]) start(s.id, s.plane, s.targetTime)
      else retry()
    }
    if (fly) {
      focusFlight()
      keys.press(k)
      go()
    }
  },
  { capture: true },
)
addEventListener(
  'keyup',
  (e) => {
    const k = keyName(e)
    if (panel === 'title' && k === titleShift) {
      wake()
      return open('main')
    }
    if (studio) studio.keyup(k)
    else keys.release(k)
  },
  { capture: true },
)
addEventListener('pointerdown', (e) => {
  if (studio || updates.dialog.open) return
  wake()
  if (e.pointerType === 'touch') useDevice('touch')
  else if (e.pointerType === 'mouse' && (showsInputHints() || device === 'gamepad')) useDevice('mouse')
  if (opening) {
    e.preventDefault()
    return finishOpening()
  }
  if (panel || crash) return
  let key = e.target.closest('[data-key]')
  if (key) {
    touchKeys.set(e.pointerId, key.dataset.key)
    taps.add(key.dataset.key)
    key.setPointerCapture(e.pointerId)
    go()
  } else if (e.target.closest('#stick')) {
    axis = e.pointerId
    $('stick').setPointerCapture(e.pointerId)
    go()
    move(e)
  } else if (e.target === $('world') || (e.pointerType === 'mouse' && e.target.closest('#launch'))) {
    if (e.pointerType === 'mouse' && mouse.down(e)) return
    if (e.button !== 0) return
    focusFlight()
    drag = { id: e.pointerId, x: e.clientX }
    go()
  }
})
function move(e) {
  if (studio) return
  if (e.pointerType === 'mouse' && !panel && !crash) mouse.move(e)
  if (drag?.id === e.pointerId) orbit = ((e.clientX - drag.x) * 5) / innerWidth
  if (e.pointerId === axis) {
    const box = $('stick').getBoundingClientRect()
    const dx = e.clientX - box.left - box.width / 2,
      dy = e.clientY - box.top - box.height / 2,
      len = Math.hypot(dx, dy),
      travel = (box.width - $('stick').firstChild.offsetWidth) / 2,
      amount = clamp((len - 3) / (travel - 3))
    const scale = (amount * (0.55 + 0.45 * amount)) / (len || 1)
    stick = { x: dx * scale, y: -dy * scale }
    $('stick').firstChild.style.transform =
      'translate(' + stick.x * travel + 'px,' + -stick.y * travel + 'px)'
  }
}
addEventListener('pointermove', move)
function release(e) {
  if (e.pointerType === 'mouse') {
    if (e.type === 'pointercancel') mouse.clear()
    else mouse.up(e)
  }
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
function togglePause(back = true) {
  if (panel === 'modeChange') return finishModeChange(false)
  if (panel === 'free' && draft.fromHangar) return returnToHangar()
  if (parentMenu) return open(parentMenu)
  if (panel === 'intro') return open(selection.back === 'title' ? 'title' : backPanel())
  if (panel === 'ending') return $('overlay').querySelector('.primary').click()
  if (panel === 'main') return open('title')
  if (mainOrigin) return open(backPanel())
  if (back && (panel === 'tuning' || (panel === 'pause' && selection !== 'flight')))
    return open('pause')
  open(panel ? '' : 'pause')
}
function changeCamera() {
  mode = (mode + 1) % flightViews.length
  $('hud').classList.toggle('cockpit', flightViews[mode] === 'Cockpit')
  toast(tr(flightViews[mode]))
}
function buzz(duration, strength) {
  if (!settings.rumble || device !== 'gamepad') return
  vibrate(pad.pad, duration, strength)
  // Keep gusts from interrupting other cues, even during accelerated flight.
  weatherBuzz = last + 1200
}
function pollController(t) {
  let list
  try {
    list = navigator.getGamepads?.() || []
  } catch {
    list = []
  }
  pad = pads.sample(list, settings, t)
  if (updates.dialog.open) {
    if (!pad.stick || !document.hasFocus()) return
    if (pad.intent) useDevice('gamepad')
    if (device !== 'gamepad') return
    if (pad.pressed & (buttons.back | buttons.pause)) return updates.dialog.close()
    const button = focusMenu(updates.dialog, pad.nav)
    if (pad.pressed & buttons.fly) button?.click()
    return
  }
  if (panel === 'tuning' && selection === 'gamepad') {
    const label = pad.connected
      ? tr('Connected')
      : list.some((p) => p?.connected)
        ? tr('Standard layout required')
        : tr('Press a controller button to connect')
    if ($('padStatus').textContent !== label) $('padStatus').textContent = label
    const axis = pad.preview || pad.stick
    $('padPreview').style.transform =
      'translate(' + (axis?.x || 0) * 24 + 'px,' + -(axis?.y || 0) * 24 + 'px)'
  }
  if (pad.lost && device === 'gamepad') {
    useDevice('keyboard')
    if (studio) return studio.blur()
    if (!panel && !ready) open('pause')
    if ($('padLost')) $('padLost').hidden = false
    return
  }
  if (!pad.stick || document.hidden || !document.hasFocus()) return
  if (pad.intent) {
    useDevice('gamepad')
    if ($('padLost')) $('padLost').hidden = true
    wake()
  }
  if (device !== 'gamepad') return
  if (opening) return pad.intent && finishOpening()
  if (studio) return studio.controller(pad)
  const pressed = pad.pressed
  if (panel === 'title') {
    if (pressed & buttons.fly) return focusMenu($('overlay')).click()
    if (pressed) open('main')
    return
  }
  if (pressed & buttons.pause) return togglePause(false)
  if (panel) {
    if (pressed & buttons.retry) return raceAgain()
    if (pressed & buttons.back) return togglePause()
    const nav = panel === 'tuning' && selection === 'gamepad' && !pad.dpad ? '' : pad.nav
    const button = focusMenu($('overlay'), nav)
    if (pressed & buttons.fly && !launchShortcut(button)) button?.click()
    return
  }
  if (crash) return
  if (pressed & buttons.left) return open('tour')
  if (pressed & buttons.right) return open('hangar')
  if (pressed & buttons.up && !s.run && !s.thermal) return open('album')
  if (pressed & buttons.retry && (!ready || s.time)) return retry()
  if (pressed & buttons.camera) changeCamera()
  if (pressed & buttons.down) changeWheels()
  if (pressed & buttons.loop) taps.add('KeyK')
  if (pressed & buttons.immelmann) taps.add('KeyU')
  if (pressed & (buttons.fly | buttons.loop | buttons.immelmann) || pad.boost > 0.12 || Math.hypot(pad.stick.x, pad.stick.y) > 0.24) go()
}
addEventListener('visibilitychange', () => {
  view.sampleFrame(null)
  syncAudio()
  if (opening) opening.last = null
  if (document.hidden) persist()
})
addEventListener('focus', syncAudio)
addEventListener('blur', () => {
  audioMode(false)
  if (studio) return studio.blur()
  clear()
  if (!ready && !panel) open('pause')
})
function input(dt) {
  const held = (...codes) =>
    +codes.some(
      (k) => keys.active(k) || taps.has(k) || (touchKeys.size && [...touchKeys.values()].includes(k)),
    )
  const gamepad = device === 'gamepad' && pad.stick ? pad : null
  const boost = held('ShiftLeft', 'ShiftRight') || +mouse.output.boost || gamepad?.boost || 0
  const brake = held('Space') || +mouse.output.brake || gamepad?.brake || 0
  const roll = held('KeyE') - held('KeyQ') || gamepad?.roll || 0
  const combo = device === 'touch' && roll
  const loop = held('KeyK') || (combo && boost && !fleet[s.plane].glider)
  const immelmann = held('KeyU') || (combo && brake)
  taps.clear()
  const { steer, lift } = keys.step(dt, save.climbKey)
  const analog = axis !== null ? stick : gamepad?.stick || mouse.output
  return { steer: steer || analog.x, lift: lift || analog.y, boost, brake, roll, loop, immelmann }
}
let elapsed = 0,
  last = performance.now(),
  weatherBuzz = 0,
  stallBuzz = 0,
  saveAt = 0,
  painted = false
const flypast = titleFlight()
const velocity = { x: 0, y: 0, z: 0 }
addEventListener('resize', () => { painted = false })
function frame(t) {
  let dt = last == null ? 0 : clamp((t - last) / 1000, 0, 0.2)
  last = t
  const beforeInput = opening
  pollController(t)
  if (updates.dialog.open || opening && document.hidden) {
    if (opening) opening.last = null
    view.sampleFrame(null)
    requestAnimationFrame(frame)
    return
  }
  if (opening) {
    if (opening === beforeInput) drawOpening(t, dt)
    requestAnimationFrame(frame)
    return
  }
  if (last == null) {
    last = t
    dt = 0
  }
  view.sampleFrame(panel || studio || document.hidden ? null : t)
  if (studio) {
    const shot = studio.update(dt, device === 'gamepad' && document.hasFocus() ? pad : null)
    if (shot) {
      const impact = shot.clip ? null : crash
      const pose = shot.pose ?? impact?.pose ?? s
      const light = studioSky(pose.sky ?? sky, shot.lens.hour)
      view.render(pose, pose.clock ?? elapsed, shot.step, light, pose.finish ?? courier.equipped, {
        studio: shot,
        passes: shot.clip ? pose.passes : observe(s, sky, false),
        crash: impact,
        mode,
      })
      if (shot.save) savePhoto(studio.downloaded)
    }
  } else if (panel === 'title' || panel === 'main' || mainOrigin) {
    if (!painted || (!mainOrigin && !view.reducedMotion.matches))
      flypast(view, dt, panel !== 'title' && !draft)
    painted = true
  } else if (!panel || !painted) {
    elapsed += dt
    const look = device === 'gamepad' ? pad.look : null
    const blend = 1 - Math.exp(-dt * 9)
    if (!drag) orbit += ((look?.x || 0) * Math.PI - orbit) * blend
    lookHeight += ((look?.y || 0) * 0.62 - lookHeight) * blend
    if (crash && !panel) {
      crash.age += dt
      if (crash.age >= 1.35) crash = null
    } else if (!ready && !panel) {
      const duration = crossing(s) ? dt * crossingSpeed : dt
      for (let left = duration; left > 0 && !panel; left -= 1 / 60) {
        const step = Math.min(left, 1 / 60)
        const previous = s.nearMisses || 0
        const resolved = s.flybys?.length ?? 0
        const gate = s.delivery?.gate
        const controls = input(step)
        const leg = s.lesson?.leg
        const command = s.lesson ? lessonInput(s, controls) : controls
        if (s.lesson) s.lesson.waiting = !command
        if (leg !== s.lesson?.leg) {
          beep([659, 880])
          persist()
        }
        if (!command) break
        tickWeather(save, step, sky, pinnedSky(s, save))
        // Reserve the training corridor. Other pilots remain visible.
        const { x, y, z } = s
        if (courseFor(s)?.guide === 'scout') command.reducedMotion = view.reducedMotion.matches
        const event = advance(s, command, step, s.lesson ? null : view.traffic, sky, view.obstacles)
        // Use the last physics step, including wind and sink. Ignore any
        // rounding remainder after the final full step of the frame.
        if (step > 1e-8) {
          velocity.x = (s.x - x) / step
          velocity.y = (s.y - y) / step
          velocity.z = (s.z - z) / step
        }
        logStep(log, s, event, sky, step, x, z)
        if (s.stalled || s.buffet > 0.2) {
          if (t >= stallBuzz) {
            buzz(s.stalled ? 90 : 50, s.stalled ? 0.21 : 0.14 * s.buffet)
            stallBuzz = t + 650
          }
        } else if (t >= weatherBuzz) {
          const vibration = weatherVibration(s, view.reducedMotion.matches)
          if (vibration) buzz(45, vibration)
        }
        if (s.lesson?.drill) {
          const outcome = drillStep(s, event)
          if (event === 'pass' || event === 'complete') {
            view.pass(s)
            if (save.audio) gateSound(s)
            buzz(45, 0.12)
          }
          if (outcome === 'finish') {
            endLesson(true)
            break
          }
          if (outcome) {
            s = outcome
            recorder.retry(s)
            clear()
            persist()
            break
          }
          if (leg !== s.lesson.leg) persist()
        }
        if (event === 'light' || event === 'drop') {
          if (event === 'drop') toast(tr('Parcel away'))
          buzz(45, .12)
          persist()
        }
        const lastDrop = s.drops?.at(-1)
        if (lastDrop && !s.phase && s.time >= lastDrop.time + lastDrop.duration && !lastDrop.reported) {
          lastDrop.reported = true
          toast(tr('Landing error') + ' · ' + Math.round(lastDrop.error) + ' m')
        }
        if (event === 'figure') {
          toast(s.marks ? tr('Style') + ' · ' + Math.round(s.marks.at(-1) * 100) + '%' : tr(s.matches.at(-1) ? 'Matched!' : 'Missed'))
          persist()
        }
        if (event === 'phase') {
          const m = courseFor(s)
          const call = s.joining ? 'Turn over the approach light' : m.call ?? phaseCall[s.phase]
          if (s.phase !== 'cargo') toast(towerCall(m.region, call), 5000, 'radio')
          persist()
        }
        if (event === 'bounce') {
          buzz(80, 0.3)
          toast(tr('Bounce · Ease back or go around'))
        }
        if (s.delivery?.gate !== gate) {
          if (!s.delivery.gate) toast(tr('Above ceiling · Return to gate 1'))
          else {
            beep(s.delivery.gate === 1 ? [523, 659] : [659, 784, 1047])
            if (s.delivery.gate === 2) toast(tr('Low pass complete · Follow the runway marker'))
          }
        }
        view.deflect(command, s, step)
        if (!s.lesson) recordPose(s)
        const passedPlane = s.flybys?.length > resolved
        const scored = passedPlane && s.flybys.at(-1)
        if (passedPlane && event !== 'collision') {
          const score = flybyScore(s.flybys)
          if (scored) {
            if (save.audio) gateSound({ speed: s.speed, streak: score.streak })
            buzz(50, 0.28 - scored.gap * 0.018)
          }
          showFlyby(s, score)
        }
        if (s.nearMisses > previous) {
          const n = ++save.nearMisses
          if (n === flybyGoal) {
            celebrate([523, 659, 784, 1047, 1319])
            toast(tr('Sundog unlocked · Open the hangar'))
          } else if (!scored) {
            beep([784, 1047])
            toast(
              tr(fleet[s.plane].glider ? 'Near miss' : 'Near miss · +50% boost') +
                (n < flybyGoal ? ' · ' + tr('{progress} for Sundog', { progress: n + '/' + flybyGoal }) : ''),
            )
          }
          persist()
        }
        if (s.thermal && s.done) {
          finishRun()
          break
        }
        if (event === 'landed') persist()
        if (event === 'touchdown') {
          if (save.audio) tyreSound(s.landing.skid)
          beep([392, 523, 659])
          buzz(50, s.afloat ? 0.08 : 0.12)
          if (s.delivery) {
            const bill = deliver(s, courier)
            if (bill) {
              if (!s.lesson) logDelivery(log, bill)
              beep([523, 659, 784, 1047])
            } else if (s.delivery.leg && s.delivery.gate < 2) toast(tr('Complete the low pass first'))
            else
              toast(tr('Cargo still aboard · Land at {region}', { region: tr(regions[s.delivery.to].name) }))
          }
          persist()
        }
        if (event === 'delivered') {
          if (s.lesson) endLesson(true)
          else open('delivered')
          break
        }
        if (event === 'pass' && !s.lesson) {
          view.pass(s)
          buzz(45, s.streak ? 0.18 : 0.11)
          if (save.audio) gateSound(s)
          showSplit(s, timingRecord(s.id, save, ghost, courseFor(s)))
          persist()
        } else if (event === 'crash' || event === 'collision') {
          if (s.lesson) {
            beginLesson()
            break
          }
          if (s.delivery?.id) {
            courier.streak = 0
            s.delivery.crashed = true
          }
          buzz(150, 0.42)
          crash = { pose: view.traffic.impact, age: 0, owner: s, midair: event === 'collision' }
          if (save.audio) impactSound(crash.pose.splashLevel !== undefined)
          clear()
          persist()
          break
        } else if (event === 'complete') {
          buzz(115, 0.25)
          const record = score(s)
          earned = !save.records[s.id]
          const faster = finishMission(s, save, record)
          if (!save.music) beep([523, 659, 784, 1047, 1319])
          if (runwayEnding(s, save.records)) {
            // The final braking tick precedes the draw. Catch the traffic
            // clock up before saving a parked checkpoint.
            view.traffic.place(s, sky)
            s.ending = true
            open('ending', regions.length - 1)
          }
          else open('complete')
          if (faster) saveGhost(s)
        }
        if (s.run && cleared(s, view.traffic.course.at(-1))) {
          finishRun()
          break
        }
        if (s.lesson) continue
        const found = explore(s, save, sky)
        if (found) {
          if (found.fresh) celebrate([659, 988, 1319, 1568])
          else beep([784, 1047])
          const title =
            save.cards.length === postcards.length && found.fresh
              ? 'Album complete'
              : found.fresh
                ? 'New postcard'
                : fleet[s.plane].glider ? 'Postcards' : 'Boost full'
          toast(tr(title) + ' · ' + tr(found.card.name))
          if (exploring(s))
            $('album').animate([{ transform: 'scale(1.14)' }, { transform: 'scale(1)' }], { duration: 500 })
          persist()
        }
        let field = flyby(s, save.visited)
        if (field !== undefined) {
          celebrate([523, 784, 1047, 1319])
          toast(
            fleetSize(save) === fleet.length
              ? tr('Fleet complete · {count} planes!', { count: fleet.length })
              : tr('Unlocked · {plane} · Open the hangar', { plane: fleet[57 + field].name }),
          )
          persist()
        }
      }
      if (t > saveAt) {
        persist()
        saveAt = t + 5000
      }
    }
    const pose = crash?.pose || s
    const record = timingRecord(s.id, save, ghost, courseFor(s))
    const pace =
      save.pace === 'off' || courseFor(s)?.team || s.lesson || ready || crash || s.done
        ? null
        : record && ghost
          ? replayPose(ghost, s.time + s.penalty)
          : courseFor(s)?.pacer ? null : pacePlane(s)
    const live = !ready && !panel && !crash
    const passes = observe(s, sky, live)
    const guidance = view.render(pose, elapsed, dt, sky, courier.equipped, {
      ready,
      mode,
      orbit,
      visited: save.visited,
      crash,
      alwaysRainbow: save.rainbow,
      trailColor,
      blurEdges: live && save.edgeBlur,
      velocity: live && save.flightPath && !s.run && !s.lesson ? velocity : null,
      passes,
      pace,
      lookHeight,
    })
    if (!ready && !crash) recorder.record(s, sky, elapsed, courier.equipped, passes)
    if (live && !s.lesson && notifications.length && !$('toast').textContent)
      toast('★ ' + tr(notifications.shift()) + ' · ' + tr('Logbook'), 3500)
    if (live && !s.done && (courseFor(s)?.radio || courseFor(s)?.finale && s.progress === 2) && !s.phase && t >= pingAt) {
      const strength = signal(dist(s, target(s)))
      radioPing()
      pingAt = t + 1200 - 950 * strength
    }
    const call = live && approach(s)
    if (call && !$('toast').textContent && !s.lesson)
      toast(
        tr('{region} Tower · Runway {number} · In sight', {
          region: tr(regions[call.index].name),
          number: call.runway,
        }),
        3200,
        'radio',
      )
    motor(s, live, sky, view.soundScene, call, save.vario)
    updateHUD(pose, guidance, save, ready, crash, view.traffic.all, sky, record, device, pad.connected)
    painted = true
  }
  requestAnimationFrame(frame)
}
function offerChallenge() {
  const challenge = parseChallenge(location.hash)
  if (!challenge || studio) return
  if (opening) finishOpening(true)
  if (mainOrigin && save.lesson) s = save.lesson
  mainOrigin = ''
  history.replaceState(null, '', location.href.split('#')[0])
  place = 0
  open('challenge', challenge)
  return true
}
addEventListener('hashchange', offerChallenge)
addEventListener('popstate', () => {
  const back = (history.state ?? 0) < place
  place = history.state ?? 0
  // A challenge link typed into this tab also arrives here.
  if (!back || parseChallenge(location.hash)) return
  if (updates.dialog.open) updates.dialog.close()
  else if (opening) finishOpening()
  else if (studio) studio.close()
  else if (panel === 'title') return history.back()
  else togglePause()
  holdBack()
})
if (!offerChallenge()) open('title')
requestAnimationFrame((t) => {
  frame(t)
  $('loading').finish()
  // The loading screen keeps the overlay hidden until the first frame.
  if (panel === 'title') focusMenu($('overlay'))
})
