import assert from 'node:assert/strict'
import { launch } from '../src/flight.js'
import { services } from '../src/traffic.js'
import { flightPose, timetable } from '../src/itinerary.js'

export default async function traffic(page, shot) {
  const key = 'planes.airclub.v1'
  await page.addInitScript((key) => {
    const save = sessionStorage.getItem('traffic')
    if (!save) return
    sessionStorage.removeItem('traffic')
    localStorage.setItem(key, save)
  }, key)
  async function approach(state) {
    const flight = { ...launch(-1, 6), ...state }
    const save = {
      plane: 6,
      flight,
      audio: false,
      dayTime: 205,
      weatherTime: 0,
      records: { 3: { time: 54, stars: 2 } },
    }
    await page.evaluate((data) => sessionStorage.setItem('traffic', JSON.stringify(data)), save)
    await page.reload()
    await page.waitForSelector('#title:text("Free flight")')
  }
  const slots = timetable(services, 139)
  if (process.argv.includes('arrivals')) {
    for (const [i, time, label] of [
      [0, 0, 'rotate'],
      [18, 0, 'float'],
      [18, 49, 'water-run'],
      [0, slots[0].end - 2, 'final'],
    ]) {
      const f = slots[i],
        spec = services[i]
      const pose = flightPose({}, f, spec.water, time, spec.size)
      await approach({
        x: pose.x + 49,
        y: pose.y + 16,
        z: pose.z + 43,
        heading: -0.32,
        time,
        itineraries: slots,
      })
      await shot('arrival-' + label)
      assert.equal(await page.locator('#world').evaluate((c) => c.getContext('webgl2').getError()), 0)
    }
    return
  }
  await approach({ x: 200, z: 1320, y: 14, heading: 0, speed: 35, itineraries: slots })
  await page.waitForSelector('#notice:text("Open water")')
  await page.keyboard.down('Space')
  await page.keyboard.down('s')
  await page.waitForSelector('#title:text("On water")', { timeout: 60000 })
  await page.keyboard.up('s')
  await page.keyboard.up('Space')
  await shot('splashdown')
  await page.waitForFunction(() => document.getElementById('speed').textContent === '0', null, {
    timeout: 60000,
  })
  await page.keyboard.press('p')
  await page.reload()
  await page.waitForSelector('#title:text("On water")')
  await page.keyboard.down('w')
  await page.waitForFunction(() => Number(document.getElementById('alt').textContent) > 48, null, {
    timeout: 90000,
  })
  await page.keyboard.up('w')
  await page.keyboard.press('p')
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).flight, key)
  assert.equal(saved.crashes, 0)
  assert.ok(!saved.parked && !saved.afloat && !saved.takeoff)
  assert.equal(saved.itineraries[0].to, slots[0].to)
  assert.equal(await page.locator('#world').evaluate((c) => c.getContext('webgl2').getError()), 0)
}
