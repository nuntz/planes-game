import { continueFlight } from './launch-browser.js'
import assert from 'node:assert/strict'
import { launch, park } from '../src/flight.js'
import { weatherStart } from '../src/weather.js'
import { fields } from '../src/world.js'

// Keep the game clock stopped between inputs on slow WebGL renderers.
export default async function dynamics(page, shot) {
  await page.addInitScript(
    (flight) => {
      if (!sessionStorage.getItem('groundRoll')) {
        sessionStorage.setItem('groundRoll', '1')
        localStorage.setItem('planes.airclub.v1', JSON.stringify({ flight, audio: false, quality: 'low' }))
      }
      let time = performance.now()
      const frames = []
      // Allow the loading screen to paint before taking control of the simulation.
      const request = window.requestAnimationFrame.bind(window)
      window.requestAnimationFrame = (fn) => document.getElementById('hud') ? frames.push(fn) : request(fn)
      window.tick = (count) => {
        for (let i = 0; i < count; i++) {
          time += 200
          for (const fn of frames.splice(0)) fn(time)
        }
      }
    },
    park(launch(-1), 0),
  )
  const tick = (count) => page.evaluate((n) => window.tick(n), count)
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('planes.airclub.v1')))
  const click = (selector) => page.locator(selector).evaluate((el) => el.click())
  const key = (code) => page.keyboard.press(code)
  await page.reload()
  await page.waitForSelector('#hud', { state: 'attached' })
  await tick(1)
  await continueFlight(page)
  await key('p')
  await click('[data-section=settings]')
  assert.equal(await page.getAttribute('[data-runway=assist]', 'aria-pressed'), 'true')
  assert.equal(await page.getAttribute('[data-flightpath=on]', 'aria-pressed'), 'true')
  await click('[data-runway=manual]')
  await key('p')
  await page.keyboard.down('Shift')
  await tick(11)
  assert.match(await page.textContent('#notice'), /Rotate/)
  assert.equal(await page.textContent('#alt'), '21')
  assert.equal(await page.isVisible('#flightPath'), false)
  await shot('manual-rotation')
  await page.keyboard.down('w')
  await tick(8)
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  await tick(4)
  assert.ok(await page.isVisible('#flightPath'))
  await key('k')
  await tick(6)
  await key('p')
  const save = await read()
  assert.ok(save.manual && save.flight.arc && save.flight.y > 60 && !save.flight.crashes)
  await page.reload()
  await page.waitForSelector('#hud', { state: 'attached' })
  await tick(1)
  await continueFlight(page)
  await key('Enter')
  await tick(4)
  await key('p')
  assert.ok((await read()).flight.arc.angle > save.flight.arc.angle)
  await key('h')
  await click('[data-select="4"]')
  assert.match(await page.textContent('.stats'), /Min. sink/)
  await shot('glider-envelope')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('glider-phone')
  assert.ok(await page.evaluate(() => document.querySelector('#overlay').scrollWidth <= innerWidth))

  // Start clear of terrain and hold a braking climb through the break.
  await page.addInitScript((flight) => {
    if (sessionStorage.getItem('stall')) return
    sessionStorage.setItem('stall', '1')
    localStorage.setItem('planes.airclub.v1', JSON.stringify({ flight, audio: false, quality: 'low' }))
  }, { ...launch(-1), y: 1300 })
  await page.reload()
  await page.waitForSelector('#hud', { state: 'attached' })
  await tick(1)
  await continueFlight(page)
  await page.keyboard.down('w')
  await page.keyboard.down('Space')
  await tick(15)
  assert.match(await page.textContent('#notice'), /Stall risk/)
  await tick(4)
  assert.match(await page.textContent('#notice'), /Stall · Lower the nose/)
  await shot('stall')
  await page.keyboard.up('w')
  await page.keyboard.up('Space')
  await tick(15)
  assert.doesNotMatch(await page.textContent('#notice'), /Stall|Release back pressure/)
  await key('p')
  const recovered = (await read()).flight
  assert.ok(!recovered.crashes && !recovered.stalled && recovered.speed > 40)

  // Fly north with a crosswind from the left and no remaining runway
  // targets. A marker tied to the nose or to a waypoint would fail here.
  await page.addInitScript((save) => {
    if (sessionStorage.getItem('drift')) return
    sessionStorage.setItem('drift', '1')
    localStorage.setItem('planes.airclub.v1', JSON.stringify(save))
  }, {
    flight: launch(-1), visited: fields.map((_, i) => i), audio: false,
    skyVersion: 3, weatherTime: weatherStart('Breeze'), language: 'fr',
  })
  await page.setViewportSize({ width: 1120, height: 700 })
  await page.reload()
  await page.waitForSelector('#hud', { state: 'attached' })
  await tick(1)
  await continueFlight(page)
  assert.equal(await page.isVisible('#flightPath'), false)
  await key('Enter')
  await tick(2)
  const drift = () => page.locator('#flightPath').evaluate((el) => {
    const box = el.getBoundingClientRect()
    return box.x + box.width / 2 - innerWidth / 2
  })
  assert.equal(await page.isVisible('#marker'), false)
  assert.ok(await drift() > 10)
  await shot('path-chase')
  for (let i = 0; i < 3; i++) await key('c')
  await tick(1)
  assert.ok(await page.isVisible('#hud.cockpit #flightPath'))
  assert.ok(await drift() > 10)
  await shot('path-cockpit')
  await key('p')
  await click('[data-section=settings]')
  assert.equal(await page.textContent('#flightpathLabel'), 'Vecteur vitesse')
  await click('[data-flightpath=off]')
  await key('p')
  await tick(1)
  assert.equal(await page.isVisible('#flightPath'), false)
  assert.equal((await read()).flightPath, false)
  await page.reload()
  await page.waitForSelector('#hud', { state: 'attached' })
  await tick(1)
  await continueFlight(page)
  await key('Enter')
  await tick(1)
  assert.equal(await page.isVisible('#flightPath'), false)
}
