import { reloadFlight } from './launch-browser.js'
import assert from 'node:assert/strict'
import { freeFlight, launch } from '../src/flight.js'
import { sailApproach, treeApproach } from './approaches.js'

export default async function obstacles(page, shot) {
  const key = 'planes.airclub.v1'
  await page.addInitScript((key) => {
    const save = sessionStorage.getItem('approach')
    if (save) localStorage.setItem(key, save)
  }, key)
  for (const [name, approach] of [
    ['Tree', treeApproach],
    ['Sailboat', sailApproach()],
  ]) {
    const flight = { ...freeFlight(launch(0)), ...approach }
    await page.evaluate((save) => sessionStorage.setItem('approach', JSON.stringify(save)), {
      flight,
      dayTime: 210,
      weatherTime: 0,
      audio: false,
    })
    await reloadFlight(page)
    await page.waitForSelector('#title:text("Free flight")')
    await shot('approach-' + name)
    await page.keyboard.press('Enter')
    await page.waitForSelector('#notice:text("Crash · ' + name + '")')
    const save = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key)
    assert.equal(save.flight.crashes, 1)
    assert.equal(save.flight.shield, 3)
    assert.ok(save.flight.y > flight.y)
    await page.waitForSelector('#notice:text("Traffic shield")')
    assert.equal(await page.locator('#world').evaluate((c) => c.getContext('webgl2').getError()), 0)
  }
}
