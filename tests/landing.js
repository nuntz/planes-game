import assert from 'node:assert/strict'
import { launch } from '../src/flight.js'
import { fields } from '../src/world.js'

export default async function landing(page, shot) {
  // Approach beyond the old cutoff, with First Flight still in progress.
  const key = 'planes.airclub.v1'
  const flight = { ...launch(0), ...fields[0], z: fields[0].z - 230, y: 43, heading: 0, progress: 1 }
  await page.addInitScript(
    ({ key, flight }) => {
      if (sessionStorage.getItem('approach')) return
      sessionStorage.setItem('approach', '1')
      localStorage.setItem(key, JSON.stringify({ flight, audio: false }))
    },
    { key, flight },
  )
  await page.reload()
  await page.waitForSelector('#notice:text("Clear to land")')
  await page.keyboard.down('Space')
  await page.keyboard.down('s')
  await page.waitForSelector('#title:text("On runway")')
  await page.keyboard.up('s')
  await page.keyboard.up('Space')
  await page.waitForFunction(() => document.getElementById('speed').textContent === '0')
  await shot('touchdown')
  await page.reload()
  await page.waitForSelector('#title:text("On runway")')
  await page.keyboard.down('w')
  await page.waitForFunction(() => Number(document.getElementById('alt').textContent) > 55)
  await page.keyboard.up('w')
  await page.keyboard.press('p')
  const resumed = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).flight, key)
  assert.equal(resumed.id, 0)
  assert.equal(resumed.progress, 1)
  assert.equal(resumed.crashes, 0)
  assert.equal(resumed.penalty, 0)
  assert.ok(!resumed.gear.down && resumed.gear.travel < 1)
  assert.ok(!resumed.parked && !resumed.takeoff)
}
