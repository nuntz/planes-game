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
    kind === 'streets'
      ? [
          [3, 'ferry', -344, 68, 5500, 0.85, -0.32],
          [0, 'pier-road', -345, 173, 198, -0.55, -0.43],
          [0, 'station-road', 850, 237, 940, -0.72, -0.43],
          [1, 'oasis-village', 4510, 112, 136, 3.14, -0.41],
          [2, 'temple-rail', 6540, 764, 7840, -0.83, -0.46, 10, 23],
          [2, 'parrot-village', 6520, 254, 7244, 0.55, -0.51],
          [3, 'island-jetty', -256, 78, 5640, 0.42, -0.35],
          [4, 'launch-rail', -5491, 563, 6661, -0.65, -0.49, 10, 24],
          [4, 'incline', -5668, 403, 6322, -0.78, -0.4, 10, 24],
          [5, 'mill-road', -5514, 413, 561, -0.85, -0.39],
          [6, 'sound-road', -6200, 269, -5770, -1.12, -0.43],
          [7, 'castle-rail', 894, 570, -5108, -0.52, -0.41, 10, 26],
          [7, 'tarn-village', -1150, 523, -5876, 3.05, -0.49],
          [8, 'dome-road', 6674, 453, -6400, -2.17, -0.43],
          [8, 'farm-lane', 5360, 392, -6554, -0.44, -0.45],
        ]
      : kind === 'network'
        ? [
            [8, 'cape-halt', 5110, 207, -6410, -0.08, -0.44, 10, 169],
            [1, 'keys-express', 7260, 157, 150, 1.19, -0.24],
            [1, 'keys-station', 7280, 184, 1010, -0.21, -0.43, 10, 77],
            [5, 'mist-station', -6430, 203, 1580, -1.31, -0.42, 10, 218],
            [0, 'steam-fork', 810, 216, 725, 0.22, -0.48, 10, 190],
            [0, 'coast-arches', 1260, 153, 849, -0.38, -0.24, 10, 240],
            [4, 'canyon-crossing', -6800, 247, 6270, 0.38, -0.42, 10, 255],
            [2, 'emerald-road', 5470, 242, 5710, 0.15, -0.32],
            [6, 'polar-road', -6320, 170, -5550, 2.25, -0.35],
            [0, 'bay-junction', -923, 222, 700, 0.22, -0.42],
            [8, 'village-road', 5430, 355, -6600, -0.42, -0.45],
          ]
        : kind === 'transport'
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
                [0, 'bay-houses', -430, 80, 226, -0.98, -0.3],
                [1, 'oasis-houses', 4488, 54, 244, 3.0, -0.17],
                [2, 'jungle-houses', 6234, 128, 5518, -0.57, -0.225],
                [3, 'lagoon-houses', -80, 51, 5625, -0.81, -0.202],
                [4, 'mesa-houses', -7860, 201, 6341, -0.47, -0.37],
                [5, 'moor-houses', -5611, 201, 511, -0.46, -0.36],
                [6, 'polar-houses', -6341, 142, -5991, -2.19, -0.29],
                [7, 'lake-houses', -1139, 443, -5770, 2.37, -0.15],
                [8, 'cape-houses', 5260, 318, -6590, 0, -0.34],
                [6, 'polar-night', -6341, 142, -5991, -2.19, -0.29, 0],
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
  if (kind === 'network') {
    await page.keyboard.press('m')
    await page.waitForSelector('#atlas')
    await shot('network-map')
    await page.keyboard.press('m')
  }
  await page.setViewportSize(original)
}
