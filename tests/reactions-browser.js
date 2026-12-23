import { reloadFlight } from './launch-browser.js'
import assert from 'node:assert/strict'
import { launch } from '../src/flight.js'
import { fields } from '../src/world.js'
import { meadows, gullColonies, lagoon } from '../src/reactions.js'

export default async function reactions(page, shot) {
  await page.setViewportSize({ width: 960, height: 600 })
  await page.addInitScript(() => {
    localStorage.setItem('planes.airclub.v1', sessionStorage.getItem('pass'))
    const request = window.requestAnimationFrame.bind(window)
    let clock = performance.now()
    window.steps = 0
    window.requestAnimationFrame = (fn) =>
      request(() => {
        if (window.steps > 0) {
          clock += 180
          window.steps--
        }
        fn(clock)
      })
  })
  for (const [name, site, distance, above, steps, offset = 0] of [
    ['tower', fields[0], -940, 125, 1],
    ['sheep', meadows[0], 155, 39, 10],
    ['flamingos', lagoon, 165, 48, 9, 34],
    ['gulls', gullColonies[0], 230, 50, 9],
  ]) {
    const flight = {
      ...launch(-1),
      x: site.x + offset,
      y: (site.y || 0) + above,
      z: site.z + distance,
      heading: distance > 0 ? 0 : Math.PI,
    }
    await page.evaluate((flight) => {
      sessionStorage.setItem('pass', JSON.stringify({ flight, language: 'fr', audio: false, quality: 'low' }))
    }, flight)
    await reloadFlight(page)
    await page.waitForSelector('#count')
    if (name !== 'tower') {
      await page.keyboard.press('c')
      await page.keyboard.press('c')
    }
    await page.evaluate(() => {
      const toast = document.getElementById('toast')
      new MutationObserver(() => {
        if (toast.textContent) window.caption = toast.textContent
      }).observe(toast, { childList: true })
    })
    await page.keyboard.press('Enter')
    await page.evaluate((n) => {
      window.steps = n
    }, steps)
    await page.waitForFunction(() => window.steps === 0, null, { timeout: 60000 })
    assert.doesNotMatch(await page.textContent('#notice'), /Accident|Collision/, name)
    if (name === 'tower') assert.match(await page.evaluate(() => window.caption || ''), /Piste 18/)
    assert.equal(await page.locator('#world').evaluate((c) => c.getContext('webgl2').getError()), 0)
    await shot('pass-' + name)
  }
}
