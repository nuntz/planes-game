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
    localStorage.setItem(key, JSON.stringify({ quality: 'high', audio: false }))
    // Wait for the GPU before the canvas is presented. Otherwise queued WebGL
    // commands make several slow frames look like one outlier and many fast ones.
    const pixel = new Uint8Array(4)
    const request = window.requestAnimationFrame.bind(window)
    window.renderTimes = []
    window.requestAnimationFrame = (fn) => request((stamp) => {
      fn(stamp)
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
  await page.waitForSelector('#count:text("0 / 8")', { timeout: 60000 })
  const load = await page.evaluate(() => window.renderTimes[0])
  await page.keyboard.press('Enter')
  await page.waitForSelector('#clock')
  await page.evaluate(() => { window.renderTimes.length = 0 })
  await page.waitForFunction(() => window.renderTimes.length >= 16, null, { timeout: 120000, polling: 200 })
  // Discard five warm-up frames, then measure ten full frame intervals.
  const times = await page.evaluate(() => window.renderTimes.slice(5, 16))
  const frames = times.slice(1).map((end, i) => end - times[i])

  assert.deepEqual(errors, [])
  console.log('Frame intervals (ms)', frames.map(Math.round).join(', '))
  frames.sort((a, b) => a - b)
  budget('Cold start to rendered frame', load, 20000, 'ms')
  budget('High quality median frame', (frames[4] + frames[5]) / 2, medianLimit, 'ms')
  budget('High quality p90 frame', frames[8], p90Limit, 'ms')
} finally {
  await browser.close()
}
