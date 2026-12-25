import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright'
import { storageKey } from '../src/backup.js'

function budget(name, value, limit, unit) {
  console.log(`${name} · ${Math.round(value)} / ${limit} ${unit}`)
  assert.ok(value <= limit, name + ' exceeded budget')
}

const url = new URL('../dist/AzureAirClub.html', import.meta.url)
const build = await readFile(url)
budget('Offline build', build.length, 2000000, 'bytes')
budget('Offline build (gzip)', gzipSync(build).length, 825000, 'bytes')
if (process.argv.includes('--size')) process.exit()

// SwiftShader runs on the host CPU. On ubuntu-24.04 runners the initial
// median was 1.94 s. Allow about 35% headroom and keep the local limits.
const hosted = process.argv.includes('--github-runner')
const medianLimit = hosted ? 2600 : 1800
const p90Limit = hosted ? 3500 : 2500
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript((key) => {
    const records = Object.fromEntries(Array.from({ length: Number(sessionStorage.completed || 0) }, (_, i) => [i, { stars: 1 }]))
    localStorage.setItem(key, JSON.stringify({ quality: 'high', audio: false, records }))
    // Wait for the GPU before the canvas is presented. Otherwise queued WebGL
    // commands make several slow frames look like one outlier and many fast ones.
    const pixel = new Uint8Array(4)
    const request = window.requestAnimationFrame.bind(window)
    window.renderTimes = []
    window.captions = new Set()
    window.requestAnimationFrame = (fn) => request((stamp) => {
      // Sample the whole opening even if this machine takes longer to
      // draw ten frames than the duration of the scene.
      fn(window.openingTime ?? stamp)
      if (window.openingTime != null) {
        window.openingTime += 1000
        const caption = document.getElementById('caption').textContent
        if (caption) window.captions.add(caption)
      }
      // Start the eleven samples with the first shot, after the title.
      if (window.openingTime != null && !window.captions.size) return
      // Ignore the poster paint. Creating a WebGL context here would also
      // override the renderer's own context options during startup.
      if (document.querySelector('#loading:not(.ready)')) return
      const gl = document.getElementById('world')?.getContext('webgl2')
      if (gl) {
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
        window.renderTimes.push(performance.now())
      }
    })
  }, storageKey)
  await page.goto(url.href)
  // This returns several frames after the first one. On a slow runner that can
  // pass the default 30 s even when the cold start is within its own limit.
  await page.waitForSelector('.title [data-continue]', { timeout: 60000 })
  const load = await page.evaluate(() => window.renderTimes[0])
  await page.keyboard.press('Enter')
  await page.waitForSelector('#opening')
  await page.keyboard.press('Enter')
  await page.waitForSelector('#welcome')
  await page.keyboard.press('Enter')
  await page.waitForSelector('#clock')
  async function measure(name, warmup) {
    await page.waitForFunction(n => window.renderTimes.length >= n, warmup + 11, { timeout: 120000, polling: 200 })
    const times = await page.evaluate(n => window.renderTimes.slice(n, n + 11), warmup)
    const frames = times.slice(1).map((end, i) => end - times[i])
    assert.deepEqual(errors, [])
    console.log(name + ' frame intervals (ms)', frames.map(Math.round).join(', '))
    frames.sort((a, b) => a - b)
    budget(name + ' median frame', (frames[4] + frames[5]) / 2, medianLimit, 'ms')
    budget(name + ' p90 frame', frames[8], p90Limit, 'ms')
  }
  budget('Cold start to rendered frame', load, 20000, 'ms')
  await page.evaluate(() => { window.renderTimes.length = 0 })
  await measure('High quality', 5)
  await page.keyboard.press('m')
  async function measureOpening(selector, name) {
    await page.locator(selector).evaluate(button => {
      window.openingTime = performance.now()
      window.renderTimes.length = 0
      button.click()
    })
    await measure(name, 0)
    assert.equal(await page.evaluate(() => window.captions.size), 3, name + ' must sample all three shots')
  }
  await measureOpening('[data-watch]', 'Tour opening')
  // Start the first flight after Sunset Keys, with its default sky.
  await page.evaluate(() => { sessionStorage.completed = 12 })
  await page.reload()
  await page.waitForSelector('.title [data-continue]', { timeout: 60000 })
  await measureOpening('[data-continue]', 'Emerald Reach opening')
} finally {
  await browser.close()
}
