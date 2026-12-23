import { reloadFlight } from './launch-browser.js'
import assert from 'node:assert/strict'
import { launch } from '../src/flight.js'
import { fields } from '../src/world.js'

export default async function landing(page, shot) {
  if (process.argv.includes('peregrine')) return peregrine(page, shot)
  if (process.argv.includes('motion')) return motion(page, shot)
  // Approach beyond the old cutoff, with First Flight still in progress.
  const key = 'planes.airclub.v1'
  const flight = { ...launch(0), ...fields[0], z: fields[0].z - 230, y: 43, heading: 0, progress: 1 }
  await page.addInitScript(
    ({ key, flight }) => {
      if (sessionStorage.getItem('approach')) return
      sessionStorage.setItem('approach', '1')
      localStorage.setItem(key, JSON.stringify({ flight, audio: false }))
    },
    { key, flight },
  )
  await reloadFlight(page)
  await page.waitForSelector('#notice:text("Clear to land")')
  const inverted = process.argv.includes('inverted')
  const climbKey = inverted ? 'S' : 'W'
  const [up, down] = process.argv.includes('arrows') ? ['ArrowUp', 'ArrowDown'] : ['w', 's']
  const [takeoff, dive] = inverted ? [down, up] : [up, down]
  if (inverted) {
    await page.keyboard.press('p')
    await page.click('[data-section="tuning"]')
    const pitch = page.getByRole('group', { name: 'Keyboard pitch' })
    const selected = pitch.locator('[aria-pressed="true"]')
    assert.equal(await selected.getAttribute('data-climb'), 'W')
    await pitch.getByRole('button', { name: 'S or ↓ to climb' }).click()
    assert.equal(await selected.getAttribute('data-climb'), 'S')
    await shot('pitch')
    await page.keyboard.press('p')
  }
  await page.keyboard.down('Space')
  await page.keyboard.down(dive)
  await page.waitForSelector('#title:text("On runway")')
  await page.keyboard.up(dive)
  await page.keyboard.up('Space')
  await page.waitForFunction(() => document.getElementById('speed').textContent === '0')
  await shot('touchdown')
  await reloadFlight(page)
  await page.waitForSelector('#title:text("On runway")')
  await page.keyboard.press('p')
  await page.click('[data-section="tuning"]')
  assert.equal(await page.locator('[data-climb][aria-pressed="true"]').getAttribute('data-climb'), climbKey)
  await page.keyboard.press('p')
  await page.waitForSelector(`#hint:text("Press ${climbKey} or boost")`)
  await page.keyboard.down(takeoff)
  await page.waitForFunction(() => Number(document.getElementById('alt').textContent) > 55)
  await page.keyboard.up(takeoff)
  await page.keyboard.press('p')
  const resumed = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).flight, key)
  assert.equal(resumed.id, 0)
  assert.equal(resumed.progress, 1)
  assert.equal(resumed.crashes, 0)
  assert.equal(resumed.penalty, 0)
  assert.ok(!resumed.gear.down && resumed.gear.travel < 1)
  assert.ok(!resumed.parked && !resumed.takeoff)

  // The same 130 m of pavement can stop a cruising Firefly only when dry.
  await page.addInitScript(({ key, flight }) => {
    // With a level nose on short final, the slow manual wing should
    // settle on the runway without the assisted flare or a dive input.
    if (sessionStorage.getItem('manualFinal')) {
      Object.assign(flight, { y: 27, speed: 36, z: flight.z + 310, manual: true })
      localStorage.setItem(key, JSON.stringify({ flight, manual: true, audio: false }))
      return
    }
    const wetness = Number(sessionStorage.getItem('wetStrip') || 0)
    sessionStorage.setItem('wetStrip', '1')
    localStorage.setItem(key, JSON.stringify({ flight, audio: false, wetness }))
  }, { key, flight: { ...flight, z: fields[0].z - 310 } })
  await reloadFlight(page)
  await page.waitForSelector('#notice:text("Clear to land")')
  await reloadFlight(page)
  await page.waitForSelector('#notice:text("Runway too short")')
  await page.evaluate(() => sessionStorage.setItem('manualFinal', '1'))
  await reloadFlight(page)
  await page.waitForSelector('#hud')
  await page.keyboard.down('Space')
  await page.waitForSelector('#title:text("On runway")')
  await page.keyboard.up('Space')
  await page.keyboard.press('p')
  const manual = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).flight, key)
  assert.ok(manual.parked && !manual.crashes && manual.manual && !manual.penalty)
  assert.equal(manual.landing.drop, 0)
  assert.ok(manual.landing.speed > 30 && manual.landing.speed < 41)
}

// Hold the side view and advance on the flight clock rather than wall time.
// This also exercises landing assist with several physics ticks per render.
async function motion(page, shot) {
  const flight = { ...launch(0), ...fields[0], y: 30.6, pitch: -0.27, speed: 39, heading: 0 }
  await page.addInitScript((flight) => {
    localStorage.setItem('planes.airclub.v1', JSON.stringify({ flight, audio: false }))
    const request = window.requestAnimationFrame.bind(window)
    let now = performance.now()
    window.steps = 0
    window.requestAnimationFrame = (fn) =>
      request(() => {
        if (window.steps > 0) {
          now += 100
          window.steps--
        }
        fn(now)
      })
  }, flight)
  await reloadFlight(page)
  await page.waitForSelector('#notice:text("Clear to land")')
  async function step(n, name) {
    await page.evaluate((n) => {
      window.steps = n
    }, n)
    await page.waitForFunction(() => window.steps === 0, null, { timeout: 90000 })
    await shot(name)
  }
  await page.keyboard.press('Enter')
  const { width, height } = page.viewportSize()
  await page.mouse.move(width * 0.28, height * 0.53)
  await page.keyboard.down('Alt')
  await page.mouse.down()
  await page.mouse.move(width * 0.58, height * 0.53)
  await step(7, 'flare')
  assert.equal(await page.locator('#title').textContent(), 'Landing')
  assert.ok(Number(await page.locator('#alt').textContent()) > 21)
  await step(4, 'mains')
  assert.equal(await page.locator('#title').textContent(), 'On runway')
  await step(6, 'nose')
  await step(17, 'rollout')
  assert.equal(await page.locator('#speed').textContent(), '0')
  await page.keyboard.up('Alt')
  await page.keyboard.down('w')
  await step(13, 'rotation')
  await step(5, 'liftoff')
  await page.keyboard.up('w')
  await page.mouse.up()
  await step(13, 'climb')
  assert.ok(Number(await page.locator('#alt').textContent()) > 34)
}

// Check both low passes in the built game, including streamed terrain,
// aircraft rendering, real keyboard input and the saved flight.
async function peregrine(page, shot) {
  const key = 'planes.airclub.v1'
  await page.addInitScript(key => {
    localStorage.setItem(key, sessionStorage.getItem('peregrine'))
  }, key)
  for (const runway of [false, true]) {
    const position = runway ? { ...fields[0], y: 21.4, speed: 57, pitch: -0.05 } : { x: 3150, z: -3000, y: 3 }
    const flight = { ...launch(-1, 10), ...position, heading: 0, manual: true }
    await page.evaluate(flight => {
      sessionStorage.setItem('peregrine', JSON.stringify({
        flight, plane: 10, manual: true, audio: false, quality: 'low', weatherTime: 0, dayTime: 205,
        records: { 7: { time: 54, stars: 2 } },
      }))
    }, flight)
    await reloadFlight(page)
    await page.waitForSelector('#title:text("Free flight")')
    if (runway) {
      await page.waitForSelector('#notice:text("Ease back to flare")')
      await page.keyboard.down('Space')
      await page.waitForSelector('#title:text("On runway")')
      await page.keyboard.up('Space')
    } else {
      await page.keyboard.press('Enter')
      await page.waitForFunction(() => {
        window.lowFrames = (window.lowFrames || 0) + 1
        return window.lowFrames >= 12
      })
      assert.equal(await page.textContent('#alt'), '3')
    }
    await shot(runway ? 'peregrine-rollout' : 'peregrine-sea')
    await page.keyboard.press('p')
    const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).flight, key)
    assert.equal(saved.plane, 10)
    assert.ok(saved.manual && !saved.crashes && saved.z < flight.z - 5)
    if (runway) assert.ok(saved.parked && saved.landing.speed > 49)
    else assert.ok(!saved.parked && saved.y > 2 && saved.y < 4)
  }
}
