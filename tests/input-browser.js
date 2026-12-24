import { continueFlight } from './launch-browser.js'
import assert from 'node:assert/strict'

// Feed snapshots through the real animation loop. Hold the simulation
// between input changes so slow WebGL runners see the same maneuvers.
export default async function inputs(page, shot) {
  await page.addInitScript(() => {
    const frames = []
    let time = performance.now()
    // Allow the loading screen to paint before taking control of the simulation.
    const request = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (fn) => document.getElementById('hud') ? frames.push(fn) : request(fn)
    window.pulses = []
    let pad = null
    Object.defineProperty(navigator, 'getGamepads', { value: () => [null, pad] })
    window.stepFlight = ({ buttons, axes, frames: count }) => {
      if (buttons === null) pad = null
      else if (buttons)
        pad = {
          index: 1,
          mapping: 'standard',
          vibrationActuator: {
            playEffect: (type, pulse) => window.pulses.push({ type, time, ...pulse }),
          },
          connected: true,
          axes,
          buttons: Array.from({ length: 17 }, (_, i) => ({
            pressed: buttons[i] > 0.5,
            value: buttons[i] || 0,
          })),
        }
      for (let i = 0; i < count; i++) {
        time += 160
        for (const f of frames.splice(0)) f(time)
      }
    }
  })
  await page.reload()
  await page.waitForSelector('#hud', { state: 'attached' })
  const frame = (buttons, axes = [0, 0, 0, 0], frames = 1) =>
    page.evaluate((options) => window.stepFlight(options), { buttons, axes, frames })
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('planes.airclub.v1')))
  const button = async (i) => {
    await frame({ [i]: 1 })
    await frame({})
  }
  const click = (selector) => page.locator(selector).evaluate((el) => el.click())
  await frame()
  await continueFlight(page)
  await page.mouse.move(540, 460)
  await page.mouse.down()
  await page.mouse.move(604, 398)
  await page.mouse.down({ button: 'right' })
  await frame(undefined, [], 2)
  assert.ok(await page.locator('#mouseStick').isVisible())
  await shot('mouse-flight')
  await page.mouse.up({ button: 'right' })
  await page.mouse.up()
  assert.ok(await page.locator('#mouseStick').isHidden())
  await page.keyboard.press('p')
  let s = (await read()).flight
  assert.ok(s.y > 280 && s.heading > 0 && s.boost, 'mouse turns and climbs while boosting')
  await click('[data-section="tuning"]')
  await frame()
  await shot('mouse-settings')
  await click('[data-setting="mouseInvert"][data-value="true"]')
  await click('[data-setting="mouseRange"][data-value="75"]')
  await click('[data-section="flight"]')
  await click('.pause .primary')
  await page.mouse.move(530, 400)
  await page.mouse.down()
  await page.mouse.move(530, 475)
  await page.mouse.down({ button: 'middle' })
  await page.mouse.wheel(0, -100)
  await frame(undefined, [], 2)
  await page.mouse.up({ button: 'middle' })
  await page.mouse.up()
  await page.keyboard.press('p')
  const second = (await read()).flight
  assert.ok(
    second.pitch > s.pitch && second.speed < s.speed && !second.boost && second.roll < 0,
    'inverted pitch, brake and wheel roll',
  )
  await click('.pause [data-launch]')
  await frame({}, [0.05, 0.05, 0, 0])
  assert.ok(await page.locator('#launch').isVisible())
  await frame({ 0: 1 })
  assert.deepEqual(await page.evaluate(() => window.pulses), [])
  await frame({ 5: 1, 7: 0.64 }, [-0.75, -0.5, 0.35, 0], 2)
  await shot('pad-flight')
  await frame({ 9: 1 })
  await frame({ 9: 1 })
  await frame({})
  s = (await read()).flight
  assert.ok(s.heading < 0 && s.y > 280 && s.roll > 0 && s.boost, 'left stick, shoulder and trigger')
  assert.ok(await page.locator('.pause .primary:focus').count())
  await button(13)
  await button(13)
  await button(15)
  assert.ok(await page.locator('[data-photo]:focus').count())
  await button(0)
  await button(3)
  assert.ok(await page.locator('[data-view="Cockpit"][aria-pressed="true"]').count())
  await button(3)
  await frame({}, [0.8, 0, 0.4, 0.1], 2)
  await button(2)
  assert.ok(await page.locator('#studio.clean').count())
  await button(1)
  assert.deepEqual((await read()).flight, s)
  await button(12)
  await button(12)
  assert.ok(await page.locator('.pause .primary:focus').count())
  for (let i = 0; i < 4; i++) await button(13)
  assert.ok(await page.locator('[data-section="tuning"]:focus').count())
  await button(0)
  await frame({}, [0.6, -0.5, 0, 0])
  assert.equal(await page.textContent('#padStatus'), 'Connected')
  assert.ok(await page.locator('[data-device="gamepad"]:focus').count(), 'stick preview keeps focus')
  await shot('pad-settings')
  await frame({})
  await button(13)
  assert.ok(await page.locator('[data-setting="deadZone"]:focus').count())
  await button(15)
  assert.ok(await page.locator('[data-setting="deadZone"][data-value="0.25"]:focus').count())
  await button(0)
  assert.equal((await read()).controls.deadZone, 0.25)
  await button(1)
  await button(0)
  assert.equal(await page.locator('#overlay').isVisible(), false)
  await button(14)
  assert.ok(await page.locator('.intro .primary:focus').count())
  await button(0)
  assert.ok(await page.locator('.tour [data-chapter="0"]:focus').count())
  assert.ok(await page.isVisible('.tour footer .padHint'))
  await button(13)
  assert.ok(await page.locator('.tour [data-chapter="1"]:focus').count())
  await button(12)
  await button(1)
  await button(15)
  assert.ok(await page.locator('.hangar .primary:focus').count())
  await button(1)
  await frame({ 6: 1 }, [0, 0, 0, 0], 2)
  await frame(null)
  assert.ok(await page.locator('#padLost').isVisible())
  assert.ok((await read()).flight.speed < s.speed)
  await page.reload()
  await page.waitForSelector('#hud', { state: 'attached' })
  await frame()
  await continueFlight(page)
  const saved = (await read()).controls
  assert.equal(saved.mouseRange, 75)
  assert.equal(saved.mouseInvert, true)
  await page.keyboard.press('p')
  await click('[data-section="tuning"]')
  await click('[data-device="gamepad"]')
  await click('[data-device="mouse"]')
  await click('[data-setting="mouseMode"]:nth-child(2)')
  await click('.tuning .primary')
  await page.mouse.click(500, 450)
  await page.mouse.move(470, 410)
  await page.keyboard.press('c')
  assert.ok(await page.locator('#mouseStick').isVisible())
  await page.mouse.click(470, 410)
  assert.ok(await page.locator('#mouseStick').isHidden())
  await page.mouse.click(500, 450)
  await page.keyboard.press('a')
  assert.ok(await page.locator('#mouseStick').isHidden())
  await page.keyboard.press('p')
  await click('[data-section="tuning"]')
  await click('[data-device="gamepad"]')
  await page.setViewportSize({ width: 360, height: 760 })
  await frame({})
  await shot('controller-phone')
  assert.ok(await page.evaluate(() => document.querySelector('#overlay').scrollWidth <= innerWidth))

  // Use a fresh flight to isolate weather pulses from gate and stall cues.
  await page.reload()
  await page.waitForSelector('#hud', { state: 'attached' })
  await frame()
  await button(9)
  assert.ok(await page.locator('[data-choice=continue]:focus').count())
  await button(13)
  assert.ok(await page.locator('[data-choice=tour]:focus').count())
  await button(13)
  await button(13)
  await button(0)
  assert.ok(await page.isVisible('.challenges .padHint'))
  assert.equal(await page.locator('[data-race-region]').count(), 0)
  assert.ok(await page.isVisible('[data-event=run]:focus'))
  await button(15)
  assert.ok(await page.isVisible('[data-race="0"]:focus'))
  await button(13)
  assert.ok(await page.isVisible('[data-race="1"]:focus'))
  await button(14)
  assert.ok(await page.isVisible('[data-event=run]:focus'))
  await button(1)
  assert.ok(await page.isVisible('[data-choice=challenges]:focus'))
  await button(13)
  await button(13)
  await button(0)
  assert.ok(await page.isVisible('.free .padHint'))
  await button(15)
  assert.ok(await page.isVisible('[data-region="1"][aria-pressed=true]:focus'))
  const checkpoint = (await read()).flight
  await button(0)
  assert.ok(await page.isVisible('[data-fly]:focus'))
  assert.ok(await page.isVisible('.free .replaces'))
  assert.deepEqual((await read()).flight, checkpoint)
  await button(1)
  await button(0)
  await button(15)
  await button(13)
  await button(0)
  assert.ok(await page.isVisible('.hangar'))
  await button(1)
  await button(13)
  await button(15)
  assert.ok(await page.isVisible('[data-here="1"][aria-pressed=true]:focus'))
  await button(1)
  assert.ok(await page.isVisible('[data-choice=free]:focus'))
  await button(1)
  await button(0)
  await click('#conditions')
  await page.locator('[data-weather]', { hasText: 'Showers' }).evaluate((el) => el.click())
  await click('[data-section="flight"]')
  await click('.pause [data-launch]')
  await button(0)
  await frame({}, undefined, 4)
  const pulses = await page.evaluate(() => window.pulses)
  assert.equal(pulses.length, 1, 'sustained turbulence gives one short pulse in the first second')
  const [pulse] = pulses
  assert.equal(pulse.type, 'dual-rumble')
  assert.equal(pulse.duration, 45)
  assert.ok(pulse.weakMagnitude > 0 && pulse.weakMagnitude <= 0.16)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await frame({}, undefined, 10)
  assert.deepEqual(await page.evaluate(() => window.pulses), pulses)

  // Brake in a steep turn. Reduced motion silences weather, but keeps stall warnings.
  await frame({ 6: 1 }, [1, 0, 0, 0], 20)
  const warnings = await page.evaluate(() => window.pulses.slice(1))
  assert.ok(warnings.length >= 2)
  assert.ok(warnings.some((p) => p.duration === 90 && p.weakMagnitude === 0.21))
  for (let i = 1; i < warnings.length; i++) {
    assert.ok(warnings[i].time - warnings[i - 1].time >= 650, JSON.stringify(warnings))
  }
}
