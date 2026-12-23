import { reloadFlight } from './launch-browser.js'
import assert from 'node:assert/strict'
import { park, launch } from '../src/flight.js'
import { fields } from '../src/world.js'

// Use the parked state to hold a fixed aerial view of the hangars. Advance
// in equal increments so that slow WebGL implementations see the same cycle.
export default async function shadows(page, shot) {
  const flight = {
    ...park(launch(-1), 1),
    x: fields[1].x + 37,
    z: fields[1].z + 70,
    y: 70,
    pitch: -0.62,
    heading: -Math.PI / 2,
  }
  await page.setViewportSize({ width: 800, height: 500 })
  await page.addInitScript(
    (state) => {
      localStorage.setItem('planes.airclub.v1', JSON.stringify(state))
      const frame = window.requestAnimationFrame.bind(window)
      let time = 0
      window.remaining = 0
      window.changes = []
      let prev
      window.requestAnimationFrame = (cb) =>
        frame(() => {
          if (!window.remaining) return cb(time)
          time += 50
          cb(time)
          window.remaining--
          const gl = document.querySelector('#world').getContext('webgl2')
          const width = gl.drawingBufferWidth,
            height = gl.drawingBufferHeight
          const w = Math.floor(width * 0.28),
            h = Math.floor(height * 0.56)
          const pixels = new Uint8Array(w * h * 4)
          gl.readPixels(
            Math.floor(width * 0.02),
            Math.floor(height * 0.17),
            w,
            h,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            pixels,
          )
          if (prev) {
            let change = 0
            for (let j = 0; j < pixels.length; j += 4) change += Math.abs(pixels[j] - prev[j])
            window.changes.push(change / (w * h))
          }
          prev = pixels
        })
    },
    { flight, dayTime: 340, weatherTime: 0, audio: false },
  )
  await reloadFlight(page)
  await page.waitForSelector('#title:text("On runway")')
  await shot('shadows-start')
  await page.keyboard.press('Enter')
  await page.evaluate(() => {
    window.remaining = 41
  })
  await page.waitForFunction(() => window.remaining === 0, null, { polling: 80, timeout: 90000 })
  const changes = await page.evaluate(() => window.changes)
  const total = changes.reduce((sum, x) => sum + x, 0)
  const peak = Math.max(...changes)
  console.log('Shadow change across 40 steps', { total, peak })
  assert.equal(changes.length, 40)
  assert.ok(total > 0.5 && peak < total * 0.22, 'the shadow should move throughout the sequence')
  await shot('shadows-end')
  assert.equal(await page.locator('#world').evaluate((c) => c.getContext('webgl2').getError()), 0)
}
