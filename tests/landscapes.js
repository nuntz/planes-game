import assert from 'node:assert/strict'
import { launch } from '../src/flight.js'
import { regions, height } from '../src/world.js'
import { dayLength } from '../src/weather.js'

// Approach each formation from a reproducible point in free flight.
export default async function landscapes(page, shot, kind = 'landscapes') {
  const original = page.viewportSize()
  await page.setViewportSize({ width: 1100, height: 690 })
  await page.addInitScript(() => {
    const save = sessionStorage.getItem('landscape')
    sessionStorage.removeItem('landscape')
    if (save) localStorage.setItem('planes.airclub.v1', save)
  })
  const views = process.env.VIEWS?.split(',')
  const routes =
    kind === 'transport'
      ? [
          [0, 'bay-steam', 361, 120, 624, 1.38, -0.28],
          [4, 'canyon-freight', -6985, 157, 5852, -1.07, -0.23],
          [0, 'bay-road', -910, 119, 872, 2.12, -0.38],
          [8, 'cape-road', 5320, 293, -6740, 0.04, -0.38],
          [0, 'rail-overlook', 260, 365, 975, 0.8, -0.42],
          [0, 'bay-station', 741, 137, 1010, -0.26, -0.29, 10, 99],
          [4, 'freight-yard', -8175, 177, 6286, 0.52, -0.33, 10, 91],
          [0, 'evening-express', 361, 119, 624, 1.38, -0.28, 19],
          [8, 'cape-night', 5320, 293, -6740, 0.04, -0.38, 21],
        ]
      : kind === 'houses'
        ? [
            [0, 'bay-houses', -186, 72, 555, -1.08, -0.095],
            [1, 'oasis-houses', 4488, 54, 244, 3.0, -0.17],
            [2, 'jungle-houses', 6234, 128, 5518, -0.57, -0.225],
            [3, 'lagoon-houses', -80, 51, 5625, -0.81, -0.202],
            [4, 'mesa-houses', -6680, 156, 6184, 0.53, -0.165],
            [5, 'moor-houses', -6850, 181, -1030, -1.04, -0.154],
            [6, 'polar-houses', -6410, 103, -6040, 2.96, -0.202],
            [7, 'lake-houses', -1139, 443, -5770, 2.37, -0.15],
            [8, 'cape-houses', 5260, 260, -6608, 0, -0.175],
            [6, 'polar-night', -6410, 103, -6040, 2.96, -0.202, 0],
          ]
        : [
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
          ]
  for (const [region, name, x, y, z, heading, pitch, hour = 10, time = 0] of routes) {
    if (views && !views.includes(name)) continue
    assert.ok(y > height(x, z) + 30, name)
    const flight = { ...launch(-1), x, y, z, heading, pitch, time }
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
