import { continueFlight, reloadFlight } from './launch-browser.js'
import assert from 'node:assert/strict'
import { launch, freeFlight } from '../src/flight.js'
import { chapters } from '../src/tour.js'
import { fields, flightSurface, missions } from '../src/world.js'
import { dayLength, weatherLength, forecast, conditions, windExposure } from '../src/weather.js'

export default async function weather(page, shot) {
  const key = 'planes.airclub.v1'
  const read = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key)
  const check = async (name) => {
    await shot(name)
    assert.equal(await page.locator('#world').evaluate((c) => c.getContext('webgl2').getError()), 0)
  }
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0)
  const press = (button) => (touch ? button.tap() : button.click())
  const choose = async (...labels) => {
    await press(page.locator('#conditions'))
    await page.waitForSelector('.conditions')
    for (const label of labels) {
      const button = page.locator('.conditions button', { hasText: label })
      await press(button)
      assert.equal(await button.getAttribute('aria-pressed'), 'true')
    }
    if (labels.includes('Night')) await shot('weather-panel')
    await press(page.locator('.pause .primary'))
  }
  await choose('Night', 'Clear')
  await page.waitForSelector('#localTime:text("00:00")')
  await check('night')
  await choose('Squall')
  await page.waitForSelector('#weather:text("Squall")')
  await page.waitForSelector('#wind')
  await check('squall')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.querySelector('#localTime').textContent >= '00:03')
  await check('gust')
  await page.keyboard.press('p')
  const saved = await read()
  assert.ok(saved.dayTime >= 1 && saved.weatherTime > 0)
  assert.ok(Math.abs(saved.flight.x) > 1)
  assert.ok(saved.windTravel > 5 && Math.hypot(saved.driftX, saved.driftZ) > 5)
  assert.ok(Math.abs(saved.flight.bank) + Math.abs(saved.flight.pitch) > 0.001)
  await page.waitForTimeout(530)
  assert.equal((await read()).dayTime, saved.dayTime)
  assert.equal((await read()).windTravel, saved.windTravel)
  await page.reload()
  await page.waitForSelector('.title')
  const resumed = await read()
  for (const key of ['weatherTime', 'windTravel', 'driftX', 'driftZ'])
    assert.equal(resumed[key], saved[key])
  await continueFlight(page)
  await page.waitForSelector('#weather:text("Squall")')
  const { flight: plane } = resumed
  const exposure = windExposure(plane, plane.y - flightSurface(plane.x, plane.z))
  assert.equal(await page.textContent('#wind'), Math.round(conditions(resumed).speed * exposure * 3.6) + ' km/h')
  await choose('Dawn', 'Clear')
  assert.ok(await page.isHidden('#wind'))
  await check('dawn')
  await choose('Day', 'Showers')
  await check('rain')
  await choose('Mist')
  await check('mist')
  await choose('Sunset', 'Clear')
  await check('evening')
  // Watch a front pass while flying toward a runway at night.
  const flight = { ...freeFlight(launch(-1, 4)), ...fields[0], z: fields[0].z + 565, y: 83, heading: 0 }
  await page.addInitScript(({ key, state }) => localStorage.setItem(key, JSON.stringify(state)), {
    key,
    state: { flight, skyVersion: 2, dayTime: dayLength - 0.55, weatherTime: weatherLength - 8.5, audio: false },
  })
  await reloadFlight(page)
  await page.waitForSelector('#weather:text("Clear")')
  await check('night-approach')
  await page.keyboard.press('Enter')
  await page.waitForSelector('#localTime:text("00:0")')
  await page.waitForSelector(`#weather:text("${forecast[1].name}")`)
  await check('wind')

  // The objective stays the same while the soaring advice changes.
  assert.match(await page.textContent('#hint'), /No thermals at night/)
  await choose('Day', 'Clear')
  await page.waitForSelector('#hint:text("sunlit land")')
  await choose('Breeze')
  await page.waitForSelector('#hint:text("upwind")')
  await choose('Mist')
  await page.waitForSelector('#hint:text("windward slopes")')
  await choose('Squall')
  await page.waitForSelector('#hint:text("downdraughts")')
  for (const [id, name] of [[12, 'Showers'], [18, 'Squall'], [24, 'Breeze'], [30, 'Mist'], [48, 'Clear']]) {
    await page.addInitScript(({ key, id }) => {
      const save = JSON.parse(localStorage.getItem(key))
      save.records = Object.fromEntries(Array.from({ length: id }, (_, i) => [i, { stars: 1 }]))
      localStorage.setItem(key, JSON.stringify(save))
    }, { key, id })
    await reloadFlight(page)
    await page.keyboard.press('m')
    await press(page.locator(`[data-launch="${id}"]`))
    await press(page.locator('#opening'))
    await page.waitForSelector(`#welcome:text("${chapters[id / 6][2]}")`)
    if (id === 24) assert.equal((await read()).dayTime, dayLength * 17 / 24)
    await press(page.locator('#depart'))
    await page.waitForSelector(`#weather:text("${name}")`)
    if (id === 12) assert.match(await page.innerText('#hint'), /Kingfisher River/)
    else if (id === 24) assert.match(await page.innerText('#hint'), /Aim into the wind/)
    else if (missions[id].runway) {
      // A clear sky can also match the HUD from before the chapter opening.
      await page.waitForSelector(`#localTime:text-is("${id === 30 ? '06:00' : '15:00'}")`)
      assert.match(await page.innerText('#hint'), /boost to take off/)
    } else await page.waitForSelector(`#hint:text("${missions[id].description}")`)
    await check('mission-' + name)
    if (id === 24) {
      await choose('Clear')
      await page.keyboard.press('Shift+r')
      await page.waitForSelector('#weather:text("Clear")')
    }
  }
}
