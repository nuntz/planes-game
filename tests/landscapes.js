import assert from 'node:assert/strict'
import { launch } from '../src/flight.js'
import { regions, height } from '../src/world.js'
import { dayLength } from '../src/weather.js'

// Approach each formation from a reproducible point in free flight.
export default async function landscapes(page, shot) {
  const original = page.viewportSize()
  await page.setViewportSize({ width: 1100, height: 690 })
  await page.addInitScript(() => {
    const save = sessionStorage.getItem('landscape')
    sessionStorage.removeItem('landscape')
    if (save) localStorage.setItem('planes.airclub.v1', save)
  })
  const views = process.env.VIEWS?.split(',')
  for (const [region, name, x, y, z, heading, pitch, hour = 10] of [
    [8, 'lavender', 5080, 515, -6250, -0.23, -0.16],
    [0, 'chalk', 310, 95, 291, 0, 0],
    [1, 'dunes', 4940, 410, 825, -0.69, -0.19],
    [2, 'karst', 6150, 396, 5950, 0.14, -0.14],
    [3, 'reef', -235, 588, 6560, 0, -0.47],
    [4, 'mesas', -6850, 694, 6200, 0.07, -0.15],
    [5, 'basalt', -6470, 210, -27, -1.03, -0.13],
    [6, 'floes', -7080, 208, -5460, 0, -0.23],
    [6, 'aurora', -7080, 208, -5460, 0, 0.17, 0],
    [7, 'tarn', -1320, 840, -5200, -0.06, -0.46],
  ]) {
    if (views && !views.includes(name)) continue
    assert.ok(y > height(x, z) + 30, name)
    const flight = { ...launch(-1), x, y, z, heading, pitch }
    await page.evaluate((s) => sessionStorage.setItem('landscape', JSON.stringify(s)), {
      flight,
      dayTime: (dayLength * hour) / 24,
    })
    await page.reload()
    await page.waitForFunction(
      (r) => document.getElementById('location')?.textContent === r,
      regions[region].name,
    )
    const error = await page.locator('#world').evaluate((c) => c.getContext('webgl2').getError())
    assert.equal(error, 0, name)
    await shot(name)
  }
  await page.setViewportSize(original)
}
