import { reloadFlight } from './launch-browser.js'
import assert from 'node:assert/strict'
import { flybyRun, launch } from '../src/flight.js'
import { flybyScore } from '../src/flyby.js'

export default async function flyby(page, shot) {
  const key = 'planes.airclub.v1'
  const read = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key)
  // Resume three seconds before the final pass. Control the clock so a
  // slow renderer can't skip the intercept cue or the award.
  const flight = flybyRun(launch(0))
  const pass = { boost: true, gap: 2.34 }
  Object.assign(flight, {
    time: 50, z: -2510, x: 16, y: 1464, nearMisses: 6,
    flybys: [pass, null, pass, null, pass, pass, pass, pass],
  })
  await page.addInitScript(({ key, flight }) => {
    if (!sessionStorage.getItem('flyby')) {
      sessionStorage.setItem('flyby', '1')
      localStorage.setItem(key, JSON.stringify({ flight, nearMisses: 6, audio: false, quality: 'low' }))
    }
    const request = requestAnimationFrame.bind(window)
    let time = performance.now(), last
    window.steps = 0
    window.requestAnimationFrame = (cb) => request((stamp) => {
      if (stamp !== last && window.steps > 0) {
        window.steps--
        time += 200
        last = stamp
      }
      cb(time)
    })
  }, { key, flight })
  const step = async (n) => {
    await page.evaluate((n) => (window.steps = n), n)
    await page.waitForFunction(() => !window.steps, null, { timeout: 60000, polling: 80 })
  }
  await reloadFlight(page)
  await page.waitForSelector('#title:text("Flyby Run")')
  await page.keyboard.down('Shift')
  await step(5)
  await page.waitForSelector('#marker[data-approach="close"]')
  await shot('flyby-close')
  // The pass scores once the tails separate, a frame after closest approach.
  await step(9)
  await page.keyboard.up('Shift')
  await page.waitForSelector('#split strong:text("pts")')
  const run = (await read()).flight
  assert.equal(run.flybys.length, 9)
  assert.ok(run.flybys[8].boost)
  const { points } = flybyScore(run.flybys)
  await step(5)
  await page.waitForSelector('.runResult')
  assert.equal((await read()).flybyBest, points)
  assert.equal(await page.locator('.runPasses .scored').count(), 7)
  await shot('flyby-result')
  await page.click('.runResult [data-replay]')
  await step(3)
  await page.waitForSelector('#studio .timeline')
  await page.keyboard.press('Escape')
  assert.equal((await read()).flybyBest, points)
  await page.setViewportSize({ width: 360, height: 740 })
  await shot('flyby-phone')
  assert.ok(await page.locator('.runResult').evaluate((el) => el.scrollWidth <= el.clientWidth))
  await page.keyboard.press('r')
  await page.waitForSelector('#count:text("0 / 9")')
  assert.deepEqual((await read()).flight.flybys, [])
  await reloadFlight(page)
  await page.waitForSelector('#clock span:text("Best ' + points + '")')
}
