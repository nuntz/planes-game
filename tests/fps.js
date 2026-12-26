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
    localStorage.setItem(key, JSON.stringify({ flight, tourIntros: [0], quality: 'high', audio: false }))
    // Step the same flight independently of the monitor and the time spent
    // rendering. Read one pixel before presentation to wait for GPU completion.
    const queue = []
    const pixel = new Uint8Array(4)
    let frame = 0
    // Allow the loading screen to paint before taking control of the simulation.
    const request = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (fn) => document.getElementById('hud') ? queue.push(fn) : request(fn)
    function advance() {
      if (!queue.length) throw new Error('Flight loop stopped')
      if (!frame) {
        // Title-screen traffic is separate from the saved flight.
        let seed = 1
        Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
      }
      // Start at zero so load time cannot change the first propeller angle.
      for (const callback of queue.splice(0)) callback(frame * (1000 / 60))
      frame++
    }
    window.flyUncapped = async (warmup, samples) => {
      const frames = []
      await new Promise(request)
      let previous = performance.now()
      for (let i = 0; i < warmup + samples; i++) {
        advance()
        await new Promise(request)
        const now = performance.now()
        if (i >= warmup) frames.push(now - previous)
        previous = now
      }
      if (document.querySelector('#world').getContext('webgl2').getError()) throw new Error('WebGL error')
      return frames
    }
    window.stepFlight = (capture) => {
      const canvas = document.querySelector('#world')
      const gl = canvas.getContext('webgl2')
      const start = performance.now()
      advance()
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      const duration = performance.now() - start
      if (gl.getError()) throw new Error('WebGL error')
      return { duration, image: capture ? canvas.toDataURL() : null }
    }
  }, { key: storageKey, flight })
  const build = process.argv.slice(process.argv.indexOf('fps') + 1).find((arg) => !arg.startsWith('--'))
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
  // Leave the title screen before warming up at the launch prompt.
  await page.keyboard.press('Enter')
  await page.evaluate(() => window.stepFlight())
  assert.ok(await page.locator('#count').isVisible(), 'Flight should be ready')
  // The short route never leaves the first landscape tiles. A longer flight
  // shows whether building the world ahead holds up any single frame.
  const journey = process.argv.includes('--journey')
  // A pilot takes a few seconds to start, which is when the scenery warms up.
  if (journey) await page.evaluate(() => { for (let i = 0; i < 300; i++) window.stepFlight() })
  await page.keyboard.press('Enter')
  const uncapped = process.argv.includes('--uncapped')
  const warmup = 30, samples = journey ? 5400 : 180
  const frames = uncapped ? await page.evaluate(([w, n]) => window.flyUncapped(w, n), [warmup, samples]) : []
  for (let i = 1; !uncapped && i <= warmup + samples; i++) {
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
  console.log(`1080p High · ${samples} ${uncapped ? 'uncapped' : 'synchronized'} frames`)
  console.log(`${(1000 / mean).toFixed(1)} frames/s · median ${median.toFixed(2)} ms · p90 ${p90.toFixed(2)} ms`)
  const slow = frames.filter((ms) => ms > 1000 / 60)
  const lost = slow.reduce((sum, ms) => sum + ms - 1000 / 60, 0)
  console.log(`${slow.length} frames over 16.7 ms · ${lost.toFixed(0)} ms lost · worst ${frames.at(-1).toFixed(1)} ms`)
}
