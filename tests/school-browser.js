import { reloadFlight } from './launch-browser.js'
import assert from 'node:assert/strict'

// Only advance the clock. The lesson must wait for real controls and
// reach wheel contact without a position, save or payout being injected.
export default async function school(page, shot) {
  page.setDefaultTimeout(90000)
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('planes.airclub.v1')))
  const key = page.keyboard
  // On touch Chromium, fly the same route in French with the virtual stick.
  const touch = process.argv.includes('touch')
  const cdp = touch && (await page.context().newCDPSession(page))
  const small = { width: touch ? 580 : 360, height: touch ? 360 : 240 }
  async function hold(code, selector, direction = 0) {
    if (!touch) return key.down(code)
    const box = await page.locator(selector).boundingBox()
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    if (direction)
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y: y + direction * 32 }],
      })
  }
  const release = (code) =>
    touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : key.up(code)
  const cue = () => page.getAttribute('#coach', 'data-phase')
  await page.addInitScript(() => {
    const frame = requestAnimationFrame.bind(window)
    let time = performance.now(),
      last
    window.framesLeft = 0
    window.requestAnimationFrame = (fn) =>
      frame((stamp) => {
        if (window.framesLeft && last !== stamp) {
          time += 200
          window.framesLeft--
          last = stamp
        }
        fn(time)
      })
  })
  async function step(count, phase) {
    await page.evaluate((n) => (window.framesLeft = n), count)
    await page.waitForFunction(() => !window.framesLeft, null, { polling: 100, timeout: 600000 })
    console.log(await cue(), await page.textContent('#alt'), await page.textContent('#speed'))
    if (phase) assert.equal(await cue(), phase)
  }
  await page.setViewportSize({ width: 1040, height: 700 })
  await page.reload()
  await page.waitForSelector('.title')
  await key.press('Space')
  await page.click('[data-choice=tour]')
  await page.click('[data-intro]')
  await page.click('[data-launch="0"]')
  await page.waitForSelector('#school')
  if (touch) {
    await page.setViewportSize({ width: 390, height: 844 })
    await key.press('p')
    await page.click('[data-section="settings"]')
    await page.click('[data-language="fr"]')
    await key.press('p')
    await page.tap('#school')
    assert.match(await page.textContent('.school'), /pêches/)
  } else await page.click('#school')
  await shot('school-brief')
  const original = (await read()).flight
  if (touch) await page.tap('[data-lesson]')
  else await page.click('[data-lesson]')
  await page.waitForSelector('#coach[data-phase="takeoff"]')
  await shot('school-start')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('school-mobile')
  await page.setViewportSize(small)
  await step(3, 'takeoff')
  await hold('w', '#stick', -1)
  await step(75, 'level')
  await release('w')
  await step(34, 'boost')
  await hold('Shift', '[data-key="ShiftLeft"]')
  await step(10, 'recharge')
  await release('Shift')
  await key.press('p')
  const saved = await read()
  assert.deepEqual(saved.flight, original)
  await reloadFlight(page)
  await key.press('p')
  await page.waitForSelector('[data-leave]')
  assert.deepEqual((await read()).lesson.delivery, saved.lesson.delivery)
  await page.click('.pause [data-panel=main]')
  assert.ok(await page.isVisible('[data-choice=continue]'))
  const checkpoint = await read()
  await page.click('[data-choice=free]')
  await page.click('[data-hour="0"]')
  await key.press('Escape')
  assert.deepEqual(await read(), checkpoint)
  await page.click('[data-choice=deliveries]')
  await page.waitForSelector('[data-daily]')
  await key.press('Escape')
  assert.deepEqual((await read()).lesson.delivery, saved.lesson.delivery)
  assert.deepEqual((await read()).flight, original)
  await page.click('[data-choice=continue]')
  await step(152, 'descend')
  await page.setViewportSize({ width: 1040, height: 700 })
  await shot('school-descend')
  await page.setViewportSize(small)
  await hold('ArrowDown', '#stick', 1)
  await step(49, 'brake')
  await release('ArrowDown')
  await hold('Space', '[data-key="Space"]')
  await step(61)
  await release('Space')
  await page.setViewportSize({ width: 1040, height: 700 })
  await page.waitForSelector('.graduate')
  assert.ok(await page.locator('.graduate').evaluate((el) => el.scrollWidth <= el.clientWidth))
  await shot('school-finish')
  const paid = await read()
  assert.deepEqual(paid.flight, original)
  assert.equal(paid.lesson, undefined)
  assert.equal(paid.courier.completed, 1)
  assert.equal(paid.courier.coins, paid.courier.last.total)
  assert.equal(paid.courier.last.shortField, 25)
  assert.equal(paid.courier.bests, undefined)
  await page.click('[data-preview="lagoon"]')
  await page.waitForSelector('[data-buy="lagoon"]')
  await key.press('Escape')
  await page.reload()
  await page.waitForSelector('.title')
  await key.press('Space')
  await page.click('[data-choice=school]')
  await page.click('[data-lesson]')
  await key.press('Escape')
  await page.click('[data-leave]')
  assert.deepEqual((await read()).flight, original)
  assert.deepEqual((await read()).courier, paid.courier)
}
