import assert from 'node:assert/strict'
import { storageKey } from '../src/backup.js'

export default async function thermal(page) {
  page.setDefaultTimeout(90000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(key => {
    if (!sessionStorage.climb) {
      sessionStorage.climb = '1'
      localStorage.setItem(key, JSON.stringify({ records: {}, plane: 1, audio: false, quality: 'low' }))
    }
    let time = performance.now()
    const frames = []
    const request = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = fn => document.getElementById('hud') ? frames.push(fn) : request(fn)
    window.tick = count => {
      for (let i = 0; i < count; i++) {
        time += 200
        for (const fn of frames.splice(0)) fn(time)
      }
    }
  }, storageKey)
  const tick = (count = 1) => page.evaluate(n => window.tick(n), count)
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey)
  const click = selector => page.locator(selector).evaluate(el => el.click())
  const shot = name => page.screenshot({ path: '/tmp/thermal-' + name + '.jpg' })
  const reload = async () => {
    await page.reload()
    await page.waitForSelector('#hud', { state: 'attached' })
    await tick()
  }
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await reload()
    await click('.title [data-panel=main]')
    if (width === 390) {
      await click('[data-choice=settings]')
      await click('[data-runway=manual]')
      await click('.settings .backMain')
    }
    assert.equal((await read()).manual, width === 390)
    await click('[data-choice=challenges]')
    await shot('cards-' + width)
    await click('[data-event=thermal]')
    await click('.flightDetail [data-thermal]')
    await tick()
    assert.equal(await page.textContent('#title'), 'Thermal climb')
    assert.match(await page.textContent('#clock'), /3:00.*0 m/)
    assert.equal(await page.isVisible('#power'), false)
    assert.equal((await read()).flight.plane, 4)
    assert.equal((await read()).plane, 1)
    await shot('start-' + width)
    if (width === 390) await page.touchscreen.tap(195, 430)
    else await page.keyboard.press('Enter')
    await tick(60)
    await shot('lift-' + width)
    await click('#hud nav [data-panel=pause]')
    const flight = (await read()).flight
    console.log(width, flight.time, flight.thermal)
    assert.ok(flight.thermal.gain > 5)
    await click('[data-section=weather]')
    assert.equal(await page.locator('[data-weather]:disabled').count(), 5)
    await reload()
    await click('[data-continue]')
    await tick()
    assert.equal((await read()).flight.thermal.gain, flight.thermal.gain)
    await page.keyboard.down('s')
    await tick(25)
    await page.keyboard.up('s')
    await shot('result-' + width)
    const save = await read()
    assert.ok((save.manual ? save.manualThermalBest : save.thermalBest) >= flight.thermal.gain)
    assert.equal(save.flight.plane, 1)
    assert.match(await page.textContent('.runResult'), /Crash.*Height gained.*Previous best/s)
    if (width === 390) assert.ok(save.thermalBest > save.manualThermalBest)
    await click('.runResult [data-thermal]')
    assert.equal((await read()).flight.thermal.gain, 0)
  }
}
