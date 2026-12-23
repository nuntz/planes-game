import { reloadFlight } from './launch-browser.js'
import assert from 'node:assert/strict'
import { launch } from '../src/flight.js'
import { dayLength, weatherStart } from '../src/weather.js'
import { services } from '../src/traffic.js'
import { timetable } from '../src/itinerary.js'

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
  async function view(name, x, y, z, heading, hour = 0, weather = 'Clear') {
    const flight = { ...launch(-1), x, y, z, heading, itineraries: timetable(services, 139) }
    if (name === 'taxi') Object.assign(flight, { parked: true, speed: 0, y: 20.6 })
    const state = {
      flight,
      audio: false,
      skyVersion: 3,
      dayTime: (dayLength * hour) / 24,
      weatherTime: weatherStart(weather),
    }
    await page.evaluate((s) => sessionStorage.setItem('lighting', JSON.stringify(s)), state)
    await reloadFlight(page)
    await page.waitForSelector(flight.parked ? '#title:text("On runway")' : '#title:text("Free flight")')
    await check(name)
  }
  await view('runway', -440, 45, 1010, 0)
  await view('taxi', -440, 21, 702, 0)
  const { width, height } = page.viewportSize()
  await page.mouse.move(width * 0.18, height * 0.44)
  await page.keyboard.down('Alt')
  await page.mouse.down()
  for (const [angle, name] of [
    [1.8, 'side'],
    [2.4, 'quarter'],
    [Math.PI, 'front'],
  ]) {
    await page.mouse.move(width * (0.18 + angle / 5), height * 0.44)
    await check(name)
  }
  // In the head-on view each wing should have a bright white source.
  const lit = await page.locator('#world').evaluate(
    (canvas) =>
      new Promise((resolve) => {
        requestAnimationFrame(() => {
          const gl = canvas.getContext('webgl2')
          const h = gl.drawingBufferHeight
          const size = Math.round(0.05 * h)
          const pixels = new Uint8Array(size * size * 4)
          resolve(
            [-1, 1].map((side) => {
              const x = gl.drawingBufferWidth / 2 + side * h * 0.128 - size / 2
              gl.readPixels(x, h * 0.29, size, size, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
              let bright = 0
              for (let i = 0; i < pixels.length; i += 4)
                if (Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) > 220) bright++
              return bright > 0.02 * size * size
            }),
          )
        })
      }),
  )
  assert.deepEqual(lit, [true, true])
  await page.mouse.up()
  await page.keyboard.up('Alt')
  await view('departure', -418, 30, 303, -2.72)
  await view('apron', -461, 27, 666, -0.9, 10)
  await view('turbine', 565, 183, 702, -0.05, 10, 'Breeze')
  await view('western-islet', -3592, 111, -2794, 0)
  await view('eastern-islet', 3038, 95, -5194, 0)
  await view('tower', 210, 115, 720, 0.12)
  if (process.argv.includes('quick')) return
  await page.evaluate(() => {
    window.clockTarget = 6800
  })
  await page.waitForFunction(() => window.clockMs === 6800, null, { timeout: 90000 })
  await check('ridge')
  await view('bay', 0, 280, 1100, 0)
  await view('mist', 210, 115, 720, 0.12, 0, 'Mist')
  await view('dusk', 210, 115, 720, 0.12, 18)
  await view('day', 210, 115, 720, 0.12, 10)
}
