import { reloadFlight } from './launch-browser.js'
import assert from 'node:assert/strict'
import { launch, park, freeFlight, target } from '../src/flight.js'
import { regions } from '../src/world.js'

// Check several lighting conditions from reproducible positions in the real game.
export default async function scenery(page, shot) {
  const key = 'planes.airclub.v1'
  await page.addInitScript((key) => {
    const flight = JSON.parse(sessionStorage.getItem('view'))
    if (!flight) return
    sessionStorage.removeItem('view')
    const records = flight.plane < 3 ? {} : { [flight.plane - 3]: { time: 60, stars: 2 } }
    if (flight.id >= 0) records[flight.id] = { stars: 1 }
    localStorage.setItem(key, JSON.stringify({ flight, records, plane: flight.plane, audio: false }))
  }, key)
  async function capture(name, flight, region) {
    await page.evaluate((state) => sessionStorage.setItem('view', JSON.stringify(state)), flight)
    await reloadFlight(page)
    await page.waitForFunction(
      (expected) => document.getElementById('location')?.textContent === expected,
      regions[region].name,
    )
    assert.equal(await page.locator('#alt').textContent(), String(Math.round(flight.y)))
    const error = await page.locator('#world').evaluate((canvas) => canvas.getContext('webgl2').getError())
    assert.equal(error, 0, name)
    await shot(name)
  }
  await capture('airfield', park(launch(0), 0), 0)
  await capture('approach', { ...freeFlight(launch(0, 1)), x: -409, y: 65, z: 980, heading: -0.22 }, 0)
  await capture('dusk', launch(6, 8), 1)
  await capture('polar', launch(36, 2), 6)
  await capture('ridge', { ...freeFlight(launch(0)), x: 16, z: -4750, y: 970, heading: 0 }, 7)
  const roundup = launch(1)
  const first = target(roundup)
  await capture('roundup', { ...roundup, x: first.x, z: first.z + 125, y: first.y - 8, heading: 0 }, 0)
  await page.keyboard.press('Enter')
  await page.waitForSelector('#count:text("1 / 16")')
  await shot('join')
  await page.keyboard.press('p')
  const tagged = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).flight, key)
  assert.equal(tagged.crashes, 0)
  await capture('pursuit', launch(3), 0)
  await capture('tropics', launch(18, 6), 3)
  await capture('low', { ...freeFlight(launch(0)), x: 25, y: 11, z: 310, heading: 0 }, 0)
  await capture('water-shadow', { ...freeFlight(launch(0, 8)), x: 25, y: 12, z: -72, heading: -2.5 }, 0)
  await page.keyboard.down('Shift')
  await shot('jet-boost')
  await page.keyboard.up('Shift')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => Number(document.getElementById('speed').textContent) > 0)
  await page.keyboard.down('w')
  await page.waitForFunction(() => Number(document.getElementById('alt').textContent) > 65)
  await page.keyboard.up('w')
  await page.keyboard.press('h')
  await page.waitForSelector('#showroom canvas')
  await shot('plane-preview')
}
