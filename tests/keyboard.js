import assert from 'node:assert/strict'

export default async function keyboard(page) {
  async function snapshot() {
    await page.keyboard.press('Escape')
    await page.waitForSelector('.pause')
    return page.evaluate(() => JSON.parse(localStorage.getItem('planes.airclub.v1')).flight)
  }
  // Force a short physical keypress to fit between two simulation frames.
  await page.evaluate(() => {
    const frame = window.requestAnimationFrame
    const queue = []
    window.requestAnimationFrame = (cb) => queue.push(cb)
    window.resumeFrames = () => {
      window.requestAnimationFrame = frame
      for (const cb of queue) frame(cb)
    }
    return new Promise((resolve) => frame(resolve))
  })
  await page.keyboard.press('d')
  await page.keyboard.press('w')
  await page.keyboard.press('q')
  await page.evaluate(() => window.resumeFrames())
  await page.waitForFunction(() => !document.getElementById('clock').hidden)
  const tapped = await snapshot()
  console.log('Tapped', tapped.heading, tapped.y, tapped.rollReady)
  await page.keyboard.press('Escape')
  await page.keyboard.down('ArrowLeft')
  await page.keyboard.down('ArrowUp')
  await page.waitForFunction(() => Number(document.getElementById('alt').innerText) > 292)
  await page.keyboard.up('ArrowLeft')
  await page.keyboard.up('ArrowUp')
  const held = await snapshot()
  console.log('Held', held.heading, held.y)
  assert.ok(held.heading < tapped.heading && held.y > tapped.y)
  assert.ok(tapped.heading > 0 && tapped.y > 280 && tapped.rollReady > 0, 'short taps must affect flight')
  assert.ok(tapped.heading < 0.015 && tapped.y < 280.5, 'a tap should make only a small correction')

  await page.click('.pause .primary')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'world')
  await page.keyboard.press('h')
  await page.waitForSelector('#fleet')
  await page.click('[data-plane="0"]')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'world')
  const before = Number(await page.textContent('#alt'))
  await page.evaluate(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', code: 'Unidentified', bubbles: true }))
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  })
  await page.waitForFunction((y) => Number(document.getElementById('alt').innerText) < y - 8, before)
  await page.evaluate(() => {
    for (const key of ['s', 'ArrowRight'])
      document.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }))
  })
  const fallback = await snapshot()
  assert.ok(fallback.heading > held.heading && fallback.y < held.y)
  await page.keyboard.press('Escape')
  await page.keyboard.down('Space')
  await page.waitForFunction(() => Number(document.getElementById('speed').innerText) < 165)
  await page.keyboard.up('Space')
  await page.keyboard.down('Shift')
  await page.waitForFunction(() => Number(document.getElementById('speed').innerText) > 270)
  await page.keyboard.up('Shift')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.waitForSelector('.pause')
  await page.click('[data-section="tuning"]')
  assert.ok(await page.locator('.keys').isVisible())
}
