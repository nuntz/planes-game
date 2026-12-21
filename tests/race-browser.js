import assert from 'node:assert/strict'
import { launch, advance } from '../src/flight.js'
import { recordPose } from '../src/racing.js'
import { control } from './pilot.js'

export default async function race(page, shot) {
  const key = 'planes.airclub.v1'
  const read = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key)
  const s = launch(0)
  recordPose(s)
  for (let i = 0; i < 4800 && s.progress < 7; i++) {
    advance(s, control(s), 1 / 60)
    recordPose(s)
  }
  // Resume a recorded flight on the final approach. Keep the browser clock
  // still between input steps so split feedback can be inspected on slow GPUs.
  while (!s.done && s.time < 80) {
    const before = { ...s, centers: s.centers.slice(), splits: s.splits.slice() }
    advance(s, control(s), 1 / 60)
    if (s.done) {
      await page.addInitScript(
        ({ key, flight }) => {
          if (!sessionStorage.getItem('race')) {
            sessionStorage.setItem('race', '1')
            localStorage.setItem(
              key,
              JSON.stringify({ flight, records: { 0: { model: flight.model, time: 72, stars: 1 } }, audio: false }),
            )
          }
          const frame = window.requestAnimationFrame.bind(window)
          let time = performance.now(),
            last
          window.ticks = 0
          window.requestAnimationFrame = (fn) =>
            frame((stamp) => {
              if (window.ticks > 0 && last !== stamp) {
                time += 200
                window.ticks--
                last = stamp
              }
              fn(time)
            })
        },
        { key, flight: before },
      )
    } else recordPose(s)
  }
  assert.ok(s.done)
  async function step(count) {
    await page.evaluate((n) => (window.ticks = n), count)
    await page.waitForFunction(() => !window.ticks, null, { timeout: 60000, polling: 60 })
  }
  await page.reload()
  await page.waitForSelector('#count:text("7 / 8")')
  await page.keyboard.press('Enter')
  await step(1)
  await page.waitForSelector('.resultTime b:text("New best")')
  await shot('new-best')
  assert.equal(await page.textContent('.complete h1'), 'Perfect flight')
  assert.equal((await read()).records[0].longest, 8)
  assert.equal((await read()).records[0].splits.length, 8)
  const reward = await read()
  await page.click('[data-replay="finish"]')
  await step(2)
  await page.waitForSelector('#studio .timeline')
  await page.keyboard.press('Space')
  await page.click('[data-action="lens"]')
  await page.click('[data-action="rings"]')
  await page.keyboard.press('Escape')
  assert.equal(await page.textContent('.complete h1'), 'Perfect flight')
  assert.deepEqual(await read(), reward)
  await page.keyboard.press('r')
  await page.keyboard.press('Escape')
  await page.click('[data-section="settings"]')
  await page.waitForSelector('[data-pace="best"][aria-pressed="true"]')
  await shot('race-settings')
  await page.click('[data-pace="off"]')
  assert.equal((await read()).pace, 'off')
  await page.click('[data-pace="best"]')
  await page.click('.pause .primary')
  await page.keyboard.down('Shift')
  await step(17)
  await page.keyboard.up('Shift')
  await page.waitForSelector('#split strong:text("Perfect")')
  assert.equal(await page.textContent('#refill'), '+10%')
  assert.equal(await page.locator('#segments .perfect').count(), 1)
  assert.match(await page.textContent('#split'), /Best/)
  assert.match(await page.textContent('#clock'), /Best/)
  await shot('perfect')
  await page.keyboard.press('Escape')
  await page.click('[data-section="settings"]')
  await page.click('[data-pace="gold"]')
  await page.waitForSelector('#clock span:text("★")', { state: 'attached' })
  await page.click('[data-pace="off"]')
  await page.waitForSelector('#clock span:text("Best")', { state: 'attached' })
  await page.click('.pause .primary')
  await page.keyboard.press('Shift+r')
  await page.waitForSelector('#count:text("0 / 8")')
  assert.equal((await read()).flight.penalty, 0)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await page.waitForSelector('#launch')
  await shot('race-phone')
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0)
  const press = (selector) => (touch ? page.tap(selector) : page.click(selector))
  await press('#launch')
  const stick = await page.locator('#stick').boundingBox()
  await page.mouse.move(stick.x + 0.9 * stick.width, stick.y + stick.height / 2)
  await page.mouse.down()
  await step(14)
  await page.mouse.up()
  await page.waitForSelector('#recover')
  await shot('miss-phone')
  await press('#recover')
  await page.waitForSelector('#launch')
  assert.equal((await read()).flight.penalty, 4)
  await press('[data-key="KeyE"] svg')
  await step(1)
  await press('[data-panel="pause"]')
  await page.waitForSelector('.pause')
  assert.ok((await read()).flight.roll > 0)
}
