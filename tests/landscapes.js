import { reloadFlight } from './launch-browser.js'
import assert from 'node:assert/strict'
import { launch } from '../src/flight.js'
import { regions, height } from '../src/world.js'
import { dayLength, weatherStart } from '../src/weather.js'

// Approach each formation from a reproducible point in free flight.
export default async function landscapes(page, shot, kind = 'landscapes') {
  const original = page.viewportSize()
  if (kind !== 'clouds') await page.setViewportSize({ width: 1100, height: 690 })
  await page.addInitScript(() => {
    const save = sessionStorage.getItem('landscape')
    sessionStorage.removeItem('landscape')
    if (save) localStorage.setItem('planes.airclub.v1', save)
  })
  async function waitForSky(portrait = false) {
    // WebKit can paint the HUD while the first WebGL frame is still
    // queued. Read back the sky and ground before capturing the canvas.
    await page.waitForFunction((portrait) => {
      const gl = document.querySelector('#world').getContext('webgl2')
      if (portrait && gl.drawingBufferWidth >= gl.drawingBufferHeight) return false
      function sample(y) {
        const color = new Uint8Array(4)
        const x = Math.floor(gl.drawingBufferWidth / 2)
        gl.readPixels(x, Math.floor(gl.drawingBufferHeight * y), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, color)
        return color
      }
      const sky = sample(0.8)
      const ground = sample(0.2)
      return sky.some((value, i) => value !== ground[i])
    }, portrait)
    // A resize replaces the backing store. Allow the completed frame to
    // reach the compositor before taking the portrait screenshot.
    if (portrait)
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      )
  }
  const views = process.env.VIEWS?.split(',')
  const routes =
    kind === 'clouds' ? [
      [0, 'cloud-dawn', -770, 400, 1500, 0.21, 0.24, 6],
      [0, 'cloud-noon', 690, 930, 1300, -0.16, 0.93, 12],
      [0, 'cloud-sunset', 1000, 640, 550, -0.29, 0.38, 18],
      [0, 'cloud-tower', -1370, 1050, -1370, -0.16, 0.32],
      [7, 'cloud-approach', -1640, 405, -6556, 1.95, 0.26],
      [7, 'cloud-peak', -1070, 565, -6328, 1.95, 0.26],
      [0, 'cloud-glory', -1640, 1790, -2790, -2.52, -0.76],
      [7, 'cloud-interior', -1689, 1042, -4040, 0.57, -0.22],
      [0, 'cloud-squall', -1560, 810, -1900, -0.03, 0.3, 10, 0, weatherStart('Squall')],
      [1, 'moon-trail', 3080, 96, 1510, 0.29, 0.17, 0],
      [0, 'cloud-moon', -700, 770, -380, 0.22, 0.36, 0],
    ] : kind === 'streets'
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
                [4, 'estuary', -4360, 280, 4760, -1.44, -0.24],
                [0, 'bay-mouth', 396, 208, -910, 2.26, -0.45],
                [5, 'pod', -3100, 62, 401, 0.66, -0.49, 10, 1.2],
                [3, 'notch', 2740, 747, 3730, 0.07, -0.13],
                [7, 'cloud-interior', -1689, 1042, -4040, 0.57, -0.22],
                [0, 'wind-farm', 573, 166, 683, -0.035, 0.04, 10, 0, 72],
                [0, 'wind-farm-night', -1110, 198, 494, 0.08, 0.04, 0, 4],
                [0, 'vineyard', -621, 241, 1152, -0.44, -0.53],
                [0, 'squall', -300, 453, 1680, 0.12, 0.03, 18, 4.29, weatherStart('Squall')],
                [1, 'crane', 6660, 96, 858, 2.32, -0.46],
                [1, 'flamingos', 4530, 54, 141, -0.71, -0.31],
                [0, 'sheep', -913, 151, 515, 0.94, -0.43],
                [5, 'chapel', -5800, 211, 1610, 0.81, -0.38],
                [5, 'beacon-isle', -3480, 188, -2700, -0.18, -0.26],
                [5, 'fleet', -3070, 65, 510, 0.16, -0.26],
                [2, 'sandbar', 5890, 164, 3200, 1.29, -0.41],
                [8, 'horses', 5080, 164, -6420, 0.91, -0.43],
                [4, 'ruins', -5680, 174, 6340, 1.23, -0.41],
                [7, 'dam', -600, 388, -7500, 0.2, -0.34],
                [6, 'ice-sound', -5890, 292, -8340, 2.44, -0.31],
                [5, 'berg', -5160, 187, -2750, -0.32, -0.46],
                [4, 'narrows', -7010, 221, 4680, 1.99, -0.09],
                [4, 'slot', -6800, 172, 4756, 1.62, 0],
                [4, 'copper-river', -5680, 451, 5080, -1.2, -0.42],
                [4, 'copper-mouth', -4590, 70, 4835, -1.26, -0.34],
                [4, 'copper-outflow', -4960, 128, 4760, 1.73, -0.42],
                [2, 'kingfisher-mouth', 5240, 298, 3990, 3.13, -0.69],
                [0, 'caldera', 2450, 1050, 2990, 1.39, -1.01],
                [3, 'volcano', 2130, 893, 4420, 0.57, -0.13],
                [3, 'volcano-night', 1420, 765, 4630, 0.78, -0.05, 0],
                [0, 'lava-lake', 2520, 921, 2930, 1.42, -1.3, 17],
                [3, 'caldera-pass', 2650, 688, 3315, 0.12, -0.16, 14],
                [0, 'veil', 541, 343, -298, 1.27, -0.21],
                [7, 'mirror', -942, 504, -7980, 2.24, -0.56],
                [5, 'fjord', -8150, 169, -919, 1.57, 0.07],
                [2, 'kingfisher', 4940, 403, 4250, 2.55, -0.32],
                [8, 'lavender', 5080, 515, -6250, -0.23, -0.16],
                [1, 'camels', 4424, 58, -58, -0.08, -0.74],
                [2, 'macaws', 6490, 190, 7154, 0.07, -0.25],
                [4, 'condors', -5890, 418, 4700, 0.37, -0.4],
                [5, 'puffins', -6770, 106, 95, 0.09, -0.26],
                [6, 'orcas', -6360, 33, -4501, 0.2, -0.35, 10, 2],
                [0, 'chalk-ridge', -170, 258, 20, 1.1, -0.12],
                [0, 'chalk-north', 237, 188, -649, 2.97, -0.2],
                [0, 'chalk-sunset', 65, 115, 188, 0.58, -0.04, 17.5],
                [0, 'veil-upper', 973, 355, -695, 1.22, -0.12],
                [0, 'veil-lower', 644, 187, -782, 2.28, -0.11],
                [0, 'chalk', 310, 95, 291, 0, 0],
                [1, 'dunes', 4940, 410, 825, -0.69, -0.19],
                [2, 'karst', 6150, 396, 5950, 0.14, -0.14],
                [3, 'reef', -235, 588, 6560, 0, -0.47],
                [4, 'mesas', -6850, 694, 6200, 0.07, -0.15],
                [5, 'basalt', -6470, 210, -27, -1.03, -0.13],
                [5, 'basalt-night', -6510, 171, -225, -1.39, -0.07, 0],
                [5, 'basalt-spring', -6890, 365, -24, -0.61, -0.51],
                [6, 'floes', -7080, 208, -5460, 0, -0.23],
                [6, 'aurora', -7080, 208, -5460, 0, 0.17, 0],
                [7, 'tarn', -1320, 840, -5200, -0.06, -0.46],
              ]
  for (const [region, name, x, y, z, heading, pitch, hour = 10, time = 0, weatherTime = 0] of routes) {
    if (views && !views.includes(name)) continue
    assert.ok(y > height(x, z) + 30, name)
    const flight = { ...launch(-1), x, y, z, heading, pitch, time }
    await page.evaluate((s) => sessionStorage.setItem('landscape', JSON.stringify(s)), {
      flight,
      weatherTime,
      skyVersion: 3,
      dayTime: (dayLength * hour) / 24,
    })
    await reloadFlight(page)
    await page.waitForFunction(
      (r) => document.getElementById('location')?.textContent === r,
      regions[region].name,
    )
    if (kind === 'clouds') await waitForSky()
    const error = await page.locator('#world').evaluate((c) => c.getContext('webgl2').getError())
    assert.equal(error, 0, name)
    await shot(name)
    if (kind === 'clouds' && name === 'cloud-interior') {
      await page.setViewportSize({ width: 390, height: 844 })
      await waitForSky(true)
      await shot('cloud-portrait')
      assert.equal(await page.locator('#world').evaluate((c) => c.getContext('webgl2').getError()), 0)
      await page.setViewportSize(original)
    }
  }
  if (kind === 'network' || views?.includes('watersheds')) {
    await page.keyboard.press('p')
    await page.click('.pause [data-panel=main]')
    await page.click('[data-choice=free]')
    await page.waitForSelector('#atlas')
    await shot(kind === 'network' ? 'network-map' : 'watersheds')
    await page.keyboard.press('Escape')
    await page.click('[data-choice=continue]')
    await page.keyboard.press('Enter')
  }
  await page.setViewportSize(original)
}
