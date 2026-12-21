import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { storageKey } from '../src/backup.js'
import { launch } from '../src/flight.js'
import { timetable } from '../src/itinerary.js'
import { services } from '../src/traffic.js'

export default async function benchmark(page, url) {
  await page.setViewportSize({ width: 1920, height: 1080 })
  // Seed game state directly. A changed mesh count also changes the number
  // of random IDs Three generates before the first aircraft is dispatched.
  const flight = {
    ...launch(0),
    itineraries: timetable(services, 12),
    explore: { seed: 5668, next: 0, events: [] },
  }
  // Fly low over the mixed woodland beside the Azure Bay railway.
  if (process.argv.includes('--forest')) Object.assign(flight, { x: 605, y: 145, z: 518, heading: -0.2 })
  await page.addInitScript(({ key, flight }) => {
    localStorage.setItem(key, JSON.stringify({ flight, quality: 'high', audio: false }))
    // Step the same flight independently of the monitor and the time spent
    // rendering. Read one pixel before presentation to wait for GPU completion.
    const queue = []
    const pixel = new Uint8Array(4)
    let frame = 0
    // Allow the loading screen to paint before taking control of the simulation.
    const request = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (fn) => document.getElementById('hud') ? queue.push(fn) : request(fn)
    window.stepFlight = (capture) => {
      const canvas = document.querySelector('#world')
      const gl = canvas.getContext('webgl2')
      if (!queue.length) throw new Error('Flight loop stopped')
      const start = performance.now()
      for (const callback of queue.splice(0)) callback(1000 + frame * (1000 / 60))
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      const duration = performance.now() - start
      if (gl.getError()) throw new Error('WebGL error')
      frame++
      return { duration, image: capture ? canvas.toDataURL() : null }
    }
  }, { key: storageKey, flight })
  const build = process.argv.slice(process.argv.indexOf('fps') + 1).find((arg) => arg !== '--forest')
  await page.goto(build ? pathToFileURL(build).href : url)
  await page.waitForSelector('#hud', { state: 'attached' })
  const renderer = await page.evaluate(() => {
    window.stepFlight()
    const gl = document.querySelector('#world').getContext('webgl2')
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    return ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
  })
  console.log(renderer)
  assert.ok(renderer && !/swiftshader|llvmpipe|software/i.test(renderer), 'Hardware WebGL required')
  await page.keyboard.press('Enter')
  const frames = []
  const warmup = 30, samples = 180
  for (let i = 1; i <= warmup + samples; i++) {
    const capture = i === warmup || i === warmup + samples
    const { duration, image } = await page.evaluate((save) => window.stepFlight(save), capture)
    if (image) console.log('Frame', i, createHash('sha256').update(image).digest('hex'))
    if (i > warmup) frames.push(duration)
  }
  assert.ok(await page.locator('#clock').isVisible(), 'Flight should be active')
  const mean = frames.reduce((sum, ms) => sum + ms, 0) / frames.length
  frames.sort((a, b) => a - b)
  const median = (frames[samples / 2 - 1] + frames[samples / 2]) / 2
  const p90 = frames[Math.ceil(samples * 0.9) - 1]
  console.log(`1080p High · ${samples} synchronized frames`)
  console.log(`${(1000 / mean).toFixed(1)} frames/s · median ${median.toFixed(2)} ms · p90 ${p90.toFixed(2)} ms`)
}
