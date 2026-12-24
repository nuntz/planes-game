import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { storageKey } from '../src/backup.js'
import { launch } from '../src/flight.js'
import { fields, regions } from '../src/world.js'
import { conditions, dayLength, skyVersion, weatherStart } from '../src/weather.js'

export default async function freeSetup(page) {
  page.setDefaultTimeout(90000)
  const folder = 'node_modules/.cache/planes-check/free'
  await mkdir(folder, { recursive: true })
  const desktop = { width: 1440, height: 900 }, phone = { width: 390, height: 844 }
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey)
  const press = key => page.keyboard.press(key)
  const click = selector => page.click(selector)
  const selected = selector => page.waitForSelector('.free ' + selector + '[aria-pressed=true]')
  const fit = async () => {
    const overflow = await page.locator('#overlay, .free, .free *').evaluateAll(nodes => nodes
      .filter(n => n.clientWidth && n.clientWidth + 2 < n.scrollWidth).map(n => n.outerHTML.slice(0, 90)))
    assert.deepEqual(overflow, [])
    assert.doesNotMatch(await page.innerText('.free'), /undefined|NaN|\{\w+\}/)
  }
  async function capture(name) {
    const { width, height } = page.viewportSize()
    await page.evaluate(() => document.fonts.ready)
    await fit()
    const path = folder + '/free-' + name + '-' + width + 'x' + height
    const scroll = position => page.locator('#overlay').evaluate((el, end) => {
      el.scrollTop = end ? el.scrollHeight : 0
    }, position)
    await scroll(false)
    await page.screenshot({ path: path + '.png', animations: 'disabled' })
    if (width === phone.width) {
      await scroll(true)
      await page.screenshot({ path: path + '-details.png', animations: 'disabled' })
      await scroll(false)
    }
  }
  const fixture = {
    flight: launch(0), visited: [0, 3], cards: ['pier', 'kites', 'whale', 'lanterns'],
    records: { 0: { stars: 2 }, 1: { stars: 3 } }, courier: { coins: 240, completed: 4 },
    logbook: { seconds: 500, metres: 31000, landings: 4, regions: [0, 3], nights: [0] },
    audio: false, skyVersion, dayTime: dayLength * 10.25 / 24, weatherTime: weatherStart('Breeze') + 5,
  }
  await page.addInitScript(({ key, fixture }) => {
    if (sessionStorage.setupTest) return
    sessionStorage.setupTest = '1'
    localStorage.setItem(key, JSON.stringify(fixture))
  }, { key: storageKey, fixture })
  await page.reload()
  await page.waitForSelector('.title')
  await press('m')
  for (let i = 0; i < 5; i++) await press('ArrowDown')
  await page.waitForSelector('[data-open=free]')
  const original = await read()
  await press('Enter')
  await selected('[data-region="0"]')
  assert.ok(await page.isVisible('[data-region="0"]:focus'))
  await selected('[data-hour="10"]')
  await selected('[data-weather="1"]')
  assert.match(await page.innerText('#discover'), /Plane earned[\s\S]+Collected[\s\S]+3 \/ 9/)
  assert.equal(await page.textContent('#thermal'), 'Strong over sunlit land')
  await capture('visited')
  const fly = await page.locator('[data-fly]').boundingBox()
  const weather = await page.locator('[data-weather="1"]').boundingBox()
  assert.ok(fly.y > weather.y + weather.height && fly.x <= weather.x && fly.x + fly.width >= weather.x + weather.width)
  await press('ArrowRight')
  await selected('[data-region="1"]')
  assert.equal(await page.textContent('[data-here="0"]'), 'Fly there')
  assert.match(await page.innerText('#discover'), /below 110 m[\s\S]+Red sails/)
  await capture('unvisited')
  await press('ArrowDown')
  await press('Enter')
  await click('[data-select="1"]')
  await click('[data-plane="1"]')
  await selected('[data-region="1"]')
  assert.ok(await page.isVisible('.free [data-panel=hangar]:focus'))
  await press('ArrowDown')
  await press('ArrowRight')
  await selected('[data-here="1"]')
  await press('ArrowDown')
  await press('ArrowLeft')
  await selected('[data-hour="6"]')
  await press('ArrowDown')
  await press('ArrowRight')
  assert.equal(await page.innerText('.free [data-weather][aria-pressed=true]'), 'Showers')
  await click('[data-hour="0"]')
  assert.equal(await page.textContent('#thermal'), 'None at night')
  await click('.free [data-panel=album]')
  await click('[data-page="1"]')
  await press('Escape')
  await selected('[data-hour="0"]')
  await press('Escape')
  assert.deepEqual(await read(), original)

  await click('[data-choice=free]')
  await selected('[data-region="0"]')
  assert.equal(await page.innerText('.planeChoice h2').then(t => t.toLowerCase()), 'firefly')
  await page.setViewportSize(phone)
  await page.tap('[data-region="0"]')
  await capture('visited')
  await page.tap('[data-region="1"]')
  await capture('unvisited')
  await page.tap('.free [data-panel=main]')
  for (const lang of ['fr', 'es', 'en']) {
    await click('[data-choice=settings]')
    await click('[data-language=' + lang + ']')
    await press('Escape')
    await click('[data-choice=free]')
    await page.setViewportSize({ width: 667, height: 375 })
    await fit()
    const bar = await page.locator('.departure').boundingBox()
    const mapBottom = await page.locator('[data-region]').evaluateAll(nodes =>
      Math.max(...nodes.map(node => node.getBoundingClientRect().bottom)))
    assert.ok(mapBottom <= bar.y && bar.y + bar.height <= 375, 'all regions and Fly should be visible in landscape')
    for (const width of [320, 390]) {
      await page.setViewportSize({ ...phone, width })
      for (const region of regions) {
        await page.tap('[data-region="' + region.id + '"]')
        await fit()
      }
    }
    if (lang !== 'en')
      assert.doesNotMatch(await page.innerText('.free'), /Choose where|Fly there|Thermals|Not yet|Daytime rain|Any sky|Change plane|Free flight/i)
    await press('Escape')
  }
  await page.setViewportSize(desktop)
  await click('[data-choice=free]')
  await click('.free [data-panel=hangar]')
  await click('[data-select="1"]')
  await click('[data-plane="1"]')
  await click('[data-region="1"]')
  await click('[data-hour="0"]')
  await page.getByRole('button', { name: 'Mist', exact: true }).click()
  await click('[data-fly]')
  await page.waitForSelector('#launch')
  const tracking = await read()
  assert.equal(tracking.flight.id, -1)
  assert.equal(tracking.flight.field, 1)
  assert.equal(tracking.flight.plane, 1)
  for (const coord of ['x', 'y', 'z']) assert.equal(tracking.flight[coord], original.flight[coord])
  assert.equal(conditions(tracking).phase, 'Night')
  assert.equal(conditions(tracking).name, 'Mist')
  assert.deepEqual(tracking.visited, original.visited)

  async function reopen() {
    await press('p')
    await click('.pause [data-panel=main]')
    await click('[data-choice=free]')
    await selected('[data-region="0"]')
  }
  await reopen()
  await page.tap('[data-region="3"]')
  await page.tap('[data-here="1"]')
  await page.tap('[data-fly]')
  const here = (await read()).flight
  assert.equal(here.field, -1)
  assert.equal(here.x, original.flight.x)
  await reopen()
  await click('[data-region="3"]')
  await click('[data-hour="10"]')
  await click('[data-weather="0"]')
  await page.focus('[data-weather="0"]')
  await press('Enter')
  await page.waitForSelector('#title:text("On runway")')
  await press('p')
  const parked = await read()
  assert.ok(parked.flight.parked)
  assert.equal(parked.flight.x, fields[3].x)
  assert.ok(Math.abs(parked.flight.z - fields[3].z) < 440)
  assert.equal(conditions(parked).phase, 'Day')
  assert.equal(conditions(parked).name, 'Clear')
  console.log('Free flight setup, cancellation, phone layouts, tracking and runway starts passed')
}
