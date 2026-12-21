import test from 'node:test'
import assert from 'node:assert/strict'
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
  assert.match(menu, /42 coins/)
  assert.doesNotMatch(menu, /data-(language|hour|weather|device|setting|quality|music|pace)/)
  const run = home(flybyRun(flight))
  assert.match(run, /Restart run/)
  assert.doesNotMatch(run, /data-run|data-panel="album"/)
  const free = freeFlight(flight)
  assert.doesNotMatch(home(free), /data-free|data-launch/)
  assert.match(home({ ...free, guide: 0 }), /data-free/)
})

test('Lesson and delivery menus respect their flight and weather restrictions', () => {
  const s = startLesson()
  assert.match(home(s), /Resume lesson/)
  assert.match(home(s), /data-leave/)
  assert.doesNotMatch(home(s), /data-run|data-free|data-panel="map"/)
  delete s.lesson
  assert.match(home(s), /Current delivery/)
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
