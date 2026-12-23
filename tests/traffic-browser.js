import { reloadFlight } from './launch-browser.js'
import assert from 'node:assert/strict'
import { fields } from '../src/world.js'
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
  async function approach(state, manual = false) {
    const flight = { ...launch(-1, 6), ...state }
    const save = {
      plane: 6,
      flight,
      manual,
      audio: false,
      dayTime: 205,
      weatherTime: 0,
      records: { 3: { time: 54, stars: 2 } },
    }
    await page.evaluate((data) => sessionStorage.setItem('traffic', JSON.stringify(data)), save)
    await reloadFlight(page)
    await page.waitForSelector('#title:text("Free flight")')
  }
  if (process.argv.includes('amphibious')) {
    await approach({ ...fields[0], z: fields[0].z + 330, y: 60, heading: 0, speed: 35 })
    await page.waitForSelector('#notice:text("Clear to land")')
    await page.waitForSelector('#wheels:has-text("Wheels down")')
    assert.equal(await page.locator('#wheels kbd').textContent(), 'Auto')
    assert.ok(await page.locator('#wheels').isDisabled())
    await page.keyboard.press('g')
    await page.keyboard.down('Space')
    await page.keyboard.down('s')
    await page.waitForSelector('#title:text("On runway")')
    await page.keyboard.up('s')
    await page.keyboard.up('Space')
    assert.ok(await page.locator('#wheels').isDisabled())
    const { width, height } = page.viewportSize()
    await page.keyboard.down('Alt')
    await page.mouse.move(width * 0.28, height * 0.53)
    await page.mouse.down()
    await page.mouse.move(width * 0.58, height * 0.53)
    await shot('float-wheels')
    await page.mouse.up()
    await page.keyboard.up('Alt')

    const lake = { x: -1500, z: -5810, y: 403, heading: Math.PI / 2, speed: 35 }
    await approach(lake, true)
    assert.equal(await page.locator('#wheels kbd').textContent(), 'G')
    await page.click('#wheels')
    await page.waitForSelector('#notice:text("Raise wheels")')
    await page.waitForSelector('#wheels:has-text("Wheels down")')
    await page.keyboard.down('s')
    await page.waitForSelector('#notice:text("Flipped")')
    await page.keyboard.up('s')
    await shot('float-flip')

    await approach(lake)
    await page.waitForSelector('#notice:text("Open water")')
    await page.keyboard.down('Space')
    await page.keyboard.down('s')
    await page.waitForSelector('#title:text("On water")')
    await page.keyboard.up('s')
    await page.keyboard.up('Space')
    await shot('float-lake')
    assert.equal(await page.locator('#alt').textContent(), '390')
    assert.equal(await page.locator('#world').evaluate((c) => c.getContext('webgl2').getError()), 0)
    return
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
      const pose = flightPose({}, f, spec.water, time)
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
  await reloadFlight(page)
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
