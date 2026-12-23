import { reloadFlight } from './launch-browser.js'
import assert from 'node:assert/strict'
import { launch } from '../src/flight.js'
import { fields } from '../src/world.js'

// Freeze the clock over a wet runway (no heat shimmer) so that changing the blur setting is
// the only difference between frames. Read the canvas before discard.
export default async function blur(page, shot) {
  await page.setViewportSize({ width: 960, height: 600 })
  const flight = { ...launch(-1, 2), ...fields[0], heading: 0, y: 36, speed: 102, boost: true }
  await page.addInitScript((flight) => {
    localStorage.setItem(
      'planes.airclub.v1',
      JSON.stringify({ flight, records: {}, wetness: 1, audio: false, quality: 'high' }),
    )
    const frame = requestAnimationFrame
    window.requestAnimationFrame = (cb) =>
      frame(() => {
        cb(0)
        if (!window.readFrame) return
        const gl = document.querySelector('#world').getContext('webgl2')
        const w = gl.drawingBufferWidth,
          h = gl.drawingBufferHeight
        const data = new Uint8Array(w * h * 4)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
        window.readFrame({ data, w, h })
        window.readFrame = null
      })
  }, flight)
  await reloadFlight(page)
  await page.waitForSelector('#title:text("Free flight")')
  await page.keyboard.press('Enter')
  const compare = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          window.readFrame = ({ data, w, h }) => {
            let centre = 0,
              edges = 0
            if (window.previous) {
              for (let i = 0; i < w * h; i++) {
                const x = (i % w) / w,
                  y = Math.floor(i / w) / h
                const changed = Math.abs(data[i * 4] - window.previous[i * 4]) > 1
                if (!changed) continue
                if (Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)) < 0.33) centre++
                else edges++
              }
            }
            window.previous = data
            resolve({ centre, edges })
          }
        }),
    )
  await shot('boost-blur')
  await compare()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await shot('boost-sharp')
  const difference = await compare()
  console.log('Changed pixels during boost', difference)
  assert.equal(difference.centre, 0)
  assert.ok(difference.edges > 1000)
  await page.keyboard.press('v')
  await page.click('[data-action="lens"]')
  const slider = page.locator('[data-scale="shutter"]')
  assert.ok(await slider.isDisabled())
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.waitForSelector('[data-scale="shutter"]:enabled')
  await shot('shutter-off')
  await slider.fill('5')
  await shot('shutter-preview')
  assert.equal(await slider.getAttribute('aria-valuetext'), '1/15 s')
  const download = page.waitForEvent('download', { timeout: 120000 })
  await page.click('[data-action="capture"]')
  await (await download).saveAs('/tmp/shutter-photo.png')
  await page.click('[data-action="reset"]')
  assert.equal(await slider.inputValue(), '0')
  await page.keyboard.press('Escape')
  await page.keyboard.press('p')
  await page.click('[data-section=settings]')
  await page.click('[data-edgeblur=off]')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#overlay', { state: 'hidden' })
  await shot('boost-disabled')
  assert.equal(
    await page.evaluate(() => JSON.parse(localStorage.getItem('planes.airclub.v1')).edgeBlur),
    false,
  )
  // Compare adjacent draws again, since resuming from Pause can reposition traffic.
  await compare()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await shot('boost-disabled-reduced')
  assert.deepEqual(await compare(), { centre: 0, edges: 0 })
  assert.equal(await page.locator('#world').evaluate((c) => c.getContext('webgl2').getError()), 0)
}
