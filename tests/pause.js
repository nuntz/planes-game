import test from 'node:test'
import assert from 'node:assert/strict'
import { mainMenu, titleFlight, titleScreen, summary } from '../src/home.js'
import { tourPanel } from '../src/tourUI.js'
import { today, migrateCourier } from '../src/deliveries.js'
import { thermalHint } from '../src/freeFlightUI.js'
import { conditions, dayLength, weatherStart } from '../src/weather.js'
import { pauseMenu } from '../src/pause.js'
import { launch, flybyRun, freeFlight } from '../src/flight.js'
import { startLesson } from '../src/school.js'
import { defaults } from '../src/controls.js'

const save = {
  records: {},
  cards: [],
  visited: [],
  nearMisses: 0,
  courier: { coins: 42 },
  dayTime: 200,
  weatherTime: 0,
  controls: defaults,
  pace: 'best',
  climbKey: 'W',
}
const home = (s) => pauseMenu(s, save, 'flight')

test('Flight shows actions for the current mode without mixing in preferences', () => {
  const flight = launch(0)
  const menu = home(flight)
  assert.match(menu, /First Flight/)
  assert.match(menu, /data-launch="0"/)
  assert.match(menu, /data-panel="main"/)
  assert.doesNotMatch(menu, /data-panel="(map|tour|challenges|album|hangar|school|deliveries|logbook|replays)"|data-run|data-free/)
  assert.doesNotMatch(menu, /data-(language|hour|weather|device|setting|quality|music|pace)/)
  const run = home(flybyRun(flight))
  assert.match(run, /Restart run/)
  assert.doesNotMatch(run, /data-run|data-panel="album"/)
  const free = freeFlight(flight)
  assert.doesNotMatch(home(free), /data-free|data-launch/)
  assert.doesNotMatch(home({ ...free, guide: 0 }), /data-free/)
})

test('Lesson and delivery menus respect their flight and weather restrictions', () => {
  const s = startLesson()
  assert.match(home(s), /Resume lesson/)
  assert.match(home(s), /data-leave/)
  assert.doesNotMatch(home(s), /data-run|data-free|data-panel="(map|tour|challenges)"/)
  delete s.lesson
  assert.match(home(s), /Delivery/)
  assert.doesNotMatch(home(s), /data-retry/)
  s.delivery.departed = true
  assert.match(home(s), /Recover · \+4 s/)
  const sky = pauseMenu(s, save, 'weather')
  assert.equal(sky.match(/disabled data-(hour|weather)/g).length, 9)
  assert.match(sky, /Contract weather/)
  assert.doesNotMatch(home({ ...s, unloading: true }), /data-retry|data-panel="school"/)
})

test('Settings only offers available ghosts and Controls only shows the selected device', () => {
  const s = launch(0)
  assert.match(pauseMenu(s, save, 'settings'), /data-pace="gold"\s+aria-pressed="true"/)
  assert.match(pauseMenu(s, save, 'settings', null, true), /data-pace="best"\s+aria-pressed="true"/)
  assert.doesNotMatch(pauseMenu(freeFlight(s), save, 'settings'), /data-pace/)
  for (const [device, marker] of Object.entries({
    keyboard: 'data-climb',
    touch: 'touchDiagram',
    mouse: 'mouseInvert',
    gamepad: 'padScope',
  })) {
    const page = pauseMenu(s, save, 'tuning', device)
    assert.ok(page.includes(marker))
    assert.doesNotMatch(page, /undefined/)
    assert.equal(new Set(page.match(/data-climb|touchDiagram|mouseInvert|padScope/g)).size, 1)
  }
})

test('the first flight starts without a rings counter or a resume label', () => {
  const s = launch(0)
  const state = { ...save, plane: 0, courier: migrateCourier({}), logbook: { seconds: 0, landings: 0 } }
  const title = titleScreen(s, state)
  assert.match(title, /Start flight/)
  assert.doesNotMatch(title, /Continue|Rings/)
  assert.match(mainMenu(s, state, 'continue'), /Start flight<small>First Flight/)
  assert.match(summary('continue', s, state), /Start flight/)
  assert.match(titleScreen({ ...s, time: 1 }, state), /Continue · First Flight · Rings 0 \/ 8/)
  assert.match(titleScreen(s, { ...state, tourIntros: [0] }), /Continue · First Flight/)
})

test('Main menu reads progress across modes and only flags an unplayed daily contract', () => {
  const state = structuredClone(save)
  const account = migrateCourier(state)
  state.logbook = { seconds: 500, landings: 5 }
  state.records[15] = { stars: 3 }
  const s = launch(0)
  const render = () => mainMenu(s, state, 'continue')
  const html = render()
  assert.match(html, /Chapter 1 of 9/)
  assert.match(html, /★ 3 \/ 162/)
  assert.match(html, /42 coins/)
  assert.match(html, /<b>New<\/b>/)
  const day = today()
  for (const played of [{ playedDay: day }, { daily: { day } }, { manualBests: { daily: { day } } }]) {
    Object.assign(account, played)
    assert.doesNotMatch(render(), /<b>New<\/b>/)
    for (const key of Object.keys(played)) delete account[key]
  }
  account.daily = { day: day - 1 }
  assert.match(render(), /<b>New<\/b>/)
  const choices = [...html.matchAll(/data-choice="(\w+)"/g)].map(match => match[1])
  assert.deepEqual(choices, ['continue', 'tour', 'deliveries', 'challenges', 'school', 'free', 'hangar', 'logbook', 'settings'])
  for (const key of choices) {
    const card = summary(key, s, state)
    assert.equal(card.match(/<strong>/g).length, 3)
    assert.equal(card.match(/<button/g).length, 1)
    assert.doesNotMatch(card, /undefined|NaN/)
  }
  assert.match(titleScreen(startLesson()), /Continue · Flight school/)
  assert.match(titleScreen(freeFlight(s)), /Continue · Free flight/)
  assert.match(titleScreen(flybyRun(s)), /Continue · Flyby Run/)
})

test('Tour resumes the saved flight first and warns before replacing another', () => {
  const save = { records: Object.fromEntries([0, 1, 2, 3, 4, 5].map((id) => [id, { stars: 1 }])), visited: [], cards: [],
    courier: migrateCourier({}), manual: false }
  const draft = { mode: 'tour', region: 1, plane: 0, dayTime: 0, weatherTime: 0 }
  const detail = (s, extra) => tourPanel(s, save, { ...draft, ...extra }).split('flightDetail')[1]
  const fresh = launch(6)
  assert.match(detail(fresh), /class="primary" data-launch="6"/)
  assert.doesNotMatch(detail(fresh), /Resume flight|Starting replaces/)
  const saved = { ...launch(6), time: 30, progress: 4.7 }
  assert.match(detail(saved), /class="primary" data-panel="">Resume flight · 4%[\s\S]+class="secondary" data-launch="6">Restart flight/)
  assert.doesNotMatch(detail(saved), /Starting replaces/)
  assert.match(detail(saved, { changed: true }), /Starting replaces[\s\S]+class="primary" data-launch="6"[\s\S]+class="secondary" data-panel="">Resume flight/)
  const other = { ...launch(2), time: 12 }
  assert.match(detail(other), /Starting replaces[\s\S]+class="primary" data-launch="6"/)
  assert.doesNotMatch(detail({ ...other, done: true }), /Starting replaces/)
  assert.doesNotMatch(detail({ ...freeFlight(fresh), time: 90 }), /Starting replaces/)
})

test('The active input names the roll and boost controls in Pause and Continue', () => {
  const state = structuredClone(save)
  migrateCourier(state)
  state.logbook = { seconds: 0, landings: 0 }
  const sprint = launch(6, 0, 2)
  for (const [device, key] of [['keyboard', 'Shift'], ['gamepad', 'RT'], ['touch', 'Boost'], ['mouse', 'right button']]) {
    for (const html of [pauseMenu(sprint, state, 'flight', device), summary('continue', sprint, state, device)])
      assert.ok(html.includes('Hold ' + key + ' through the blue ring'))
  }
  assert.match(pauseMenu(launch(2), state, 'flight', 'touch'), /Tap Roll/)
  assert.match(mainMenu(sprint, state, 'continue'), /Race friends or chase scores/)
})

test('The title fly-by stops moving with reduced motion', () => {
  const draw = titleFlight()
  const poses = []
  const view = {
    reducedMotion: { matches: false },
    render(plane, time, dt, sky, paint, camera) {
      poses.push([plane.z, time, camera.orbit, camera.lookHeight])
    },
  }
  draw(view, 1, false)
  draw(view, 1, false)
  assert.notDeepEqual(poses[0], poses[1])
  view.reducedMotion.matches = true
  draw(view, 1, true)
  assert.deepEqual(poses[1], poses[2])
})

test('Free flight thermal guidance follows the terrain, sunlight and forecast', () => {
  const sky = (hour, name) => conditions({ dayTime: hour * dayLength / 24, weatherTime: weatherStart(name) })
  assert.equal(thermalHint(0, sky(10, 'Clear')), 'Strong over sunlit land')
  assert.equal(thermalHint(6, sky(10, 'Clear')), 'Weak over snow')
  assert.equal(thermalHint(0, sky(10, 'Mist')), 'Weak over land')
  assert.equal(thermalHint(0, sky(10, 'Showers')), 'Moderate over land')
  assert.equal(thermalHint(4, sky(0, 'Clear')), 'None at night')
})
