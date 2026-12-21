import assert from 'node:assert/strict'
import { launch } from '../src/flight.js'
import { dayLength, weatherStart } from '../src/weather.js'

// Reproducible views of effects that need specific weather or a brief pose.
export default async function effects(page, shot) {
  await page.setViewportSize({ width: 920, height: 575 })
  await page.addInitScript(() => {
    const save = sessionStorage.getItem('effect')
    if (save) localStorage.setItem('planes.airclub.v1', save)
    sessionStorage.removeItem('effect')
  })
  const views = [
    ['shafts', 6, 'Clear', { x: -770, y: 400, z: 1500, heading: 0.21, pitch: 0.24 }],
    ['hot-strip', 12, 'Clear', { x: -440, y: 23, z: 940, pitch: 0.06 }],
    ['jet-cone', 10, 'Breeze', { plane: 3, x: 0, y: 780, z: 450, speed: 106, boost: true, condensedAt: -0.22 }],
    ['snow', 10, 'Showers', { x: -1350, y: 760, z: -5320, pitch: -0.25 }],
    ['wet-strip', 0, 'Showers', { x: -440, y: 27, z: 942, pitch: 0.04 }],
    ['prop-wash', 11, 'Clear', { x: 0, y: 7, z: 450 }],
    ['oasis', 18, 'Clear', { x: 4510, y: 38, z: 112, heading: 3.14 }],
    ['sand', 10, 'Breeze', { x: 4940, y: 280, z: 825, heading: -0.69, pitch: -0.16 }],
    ['spray-bow', 9, 'Clear', { x: -6740, y: 143, z: -482, heading: -2.32, pitch: -0.44 }],
  ]
  for (const [name, hour, weather, pose] of views) {
    if (process.env.VIEWS && !process.env.VIEWS.split(',').includes(name)) continue
    const flight = { ...launch(-1), heading: 0, ...pose }
    const save = {
      flight,
      quality: 'high',
      audio: false,
      skyVersion: 2,
      dayTime: (dayLength * hour) / 24,
      weatherTime: weatherStart(weather),
    }
    await page.evaluate((s) => sessionStorage.setItem('effect', JSON.stringify(s)), save)
    await page.reload()
    await page.waitForSelector('#title:text("Free flight")')
    await shot(name)
    assert.equal(await page.locator('#world').evaluate((c) => c.getContext('webgl2').getError()), 0, name)
  }
}
