import assert from 'node:assert/strict'
import { launch } from '../src/flight.js'
import { dayLength, weatherLength } from '../src/weather.js'

export default async function beacon(page, shot) {
  async function check(name) {
    await shot('beam-' + name)
    assert.equal(await page.locator('#world').evaluate((c) => c.getContext('webgl2').getError()), 0, name)
  }
  await check('initial')
  await page.addInitScript(() => {
    const state = sessionStorage.getItem('lighting')
    if (!state) return
    localStorage.setItem('planes.airclub.v1', state)
    const frame = window.requestAnimationFrame.bind(window)
    window.clockMs = 0
    window.clockTarget = 0
    let last
    window.requestAnimationFrame = (cb) =>
      frame((t) => {
        if (t !== last) window.clockMs = Math.min(window.clockTarget, window.clockMs + 200)
        last = t
        cb(window.clockMs)
      })
  })
  async function view(name, x, y, z, heading, hour = 0, weather = 0) {
    const flight = { ...launch(-1), x, y, z, heading }
    if (name === 'taxi') Object.assign(flight, { parked: true, speed: 0, y: 20.6 })
    const state = {
      flight,
      audio: false,
      dayTime: (dayLength * hour) / 24,
      weatherTime: weatherLength * weather,
    }
    await page.evaluate((s) => sessionStorage.setItem('lighting', JSON.stringify(s)), state)
    await page.reload()
    await page.waitForSelector(flight.parked ? '#title:text("On runway")' : '#title:text("Free flight")')
    await check(name)
  }
  await view('runway', -440, 45, 1010, 0)
  await view('taxi', -440, 21, 702, 0)
  await view('tower', 210, 115, 720, 0.12)
  if (process.argv.includes('quick')) return
  await page.evaluate(() => {
    window.clockTarget = 6800
  })
  await page.waitForFunction(() => window.clockMs === 6800, null, { timeout: 90000 })
  await check('ridge')
  await view('bay', 0, 280, 1100, 0)
  await view('mist', 210, 115, 720, 0.12, 0, 4)
  await view('dusk', 210, 115, 720, 0.12, 18)
  await view('day', 210, 115, 720, 0.12, 10)
}
