import { reloadFlight } from './launch-browser.js'
import assert from 'node:assert/strict'
import { flybyPrize } from '../src/planes.js'

export default async function (page, shot) {
  const key = 'planes.airclub.v1'
  await page.keyboard.press('p')
  await page.click('[data-panel=main]')
  await page.click('[data-choice=challenges]')
  await page.click('[data-run]')
  await page.waitForSelector('#title:text("Flyby Run")')
  await page.keyboard.press('h')
  await page.click('[data-select="' + flybyPrize + '"]')
  await page.click('.hangar [data-panel=challenges]')
  await page.click('[data-run]')
  await page.addInitScript((k) => {
    if (sessionStorage.getItem('seededRun')) return
    sessionStorage.setItem('seededRun', '1')
    const save = JSON.parse(localStorage.getItem(k))
    save.nearMisses = 4
    // Skip three seconds of level flight. Moving only the pilot forward
    // would intercept the first challenger before it reaches its lane.
    save.flight.time = 3
    save.flight.z -= 3 * save.flight.speed
    localStorage.setItem(k, JSON.stringify(save))
  }, key)
  await reloadFlight(page)
  await page.waitForSelector('#count:text("4 / 5")')
  // Freeze the burst for a screenshot, even with slow software rendering.
  await page.evaluate(() => {
    let frames = 0
    const notice = document.getElementById('notice')
    function watch() {
      if (notice.textContent.includes('Midair collision') && ++frames === 3) {
        document.querySelector('nav [data-panel="pause"]').click()
        return
      }
      requestAnimationFrame(watch)
    }
    watch()
  })
  await page.keyboard.press('Enter')
  await page.waitForSelector('#total:text("4 / 67")', { state: 'attached' })
  await page.waitForSelector('#notice:text("Midair collision")', { timeout: 60000 })
  await page.waitForSelector('.pause')
  const hideMenu = await page.addStyleTag({ content: '#overlay { visibility: hidden }' })
  await shot('collision')
  await hideMenu.evaluate((el) => el.remove())
  await page.keyboard.press('p')
  await page.waitForSelector('#notice:text("Traffic shield")')
  await shot('respawn')
  await page.waitForSelector('#notice:text("Traffic shield")', { state: 'hidden' })
  await page.keyboard.press('p')
  await reloadFlight(page)
  await page.waitForSelector('#title:text("Flyby Run")')
  await page.keyboard.press('h')
  const save = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key)
  assert.equal(save.nearMisses, 5)
  assert.equal(save.flight.crashes, 1)
  assert.ok(save.flight.time > 10)
  await page.click('[data-select="' + flybyPrize + '"]')
  await page.click('[data-plane="' + flybyPrize + '"]')
  await page.keyboard.press('p')
  await page.waitForSelector('.currentFlight h2 small:text("Sundog")')
  await page.click('[data-retry]')
  await page.waitForSelector('#title:text("Flyby Run")')
  await page.keyboard.press('p')
  await page.click('[data-panel=main]')
  await page.click('[data-choice=free]')
  await page.click('[data-here="1"]')
  await page.click('[data-fly]')
  await page.waitForSelector('#title:text("Free flight")')
}
