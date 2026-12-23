import { reloadFlight } from './launch-browser.js'
import assert from 'node:assert/strict'
import { launch } from '../src/flight.js'
import { fields } from '../src/world.js'

// Stop at known points in the stroke, even on slow software WebGL.
export default async function gear(page, shot) {
  const key = 'planes.airclub.v1'
  const flight = { ...launch(-1), ...fields[0], y: 85, z: fields[0].z + 928, heading: 0 }
  await page.addInitScript(
    ({ key, flight }) => {
      localStorage.setItem(key, JSON.stringify({ flight, audio: false }))
      const request = window.requestAnimationFrame.bind(window)
      let now = performance.now()
      window.stepGear = 0
      window.requestAnimationFrame = (fn) =>
        request(() => {
          if (window.stepGear > 0) {
            now += 100
            window.stepGear--
          }
          fn(now)
        })
    },
    { key, flight },
  )
  await reloadFlight(page)
  await page.waitForSelector('#title:text("Free flight")')
  async function step(n) {
    await page.evaluate((n) => {
      window.stepGear = n
    }, n)
    await page.waitForFunction(() => window.stepGear === 0, null, { timeout: 60000 })
  }
  await page.keyboard.press('Enter')
  await step(16)
  await shot('gear-half')
  await page.keyboard.press('p')
  const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)).flight, key)
  const midway = await saved()
  assert.ok(midway.gear.travel > 0.4 && midway.gear.travel < 0.65)
  await page.keyboard.press('p')
  await step(16)
  await shot('gear-down')
  const { width, height } = page.viewportSize()
  await page.mouse.move(width * 0.32, height * 0.48)
  await page.keyboard.down('Alt')
  await page.mouse.down()
  await page.mouse.move(width * 0.59, height * 0.48)
  await shot('gear-side')
  await page.mouse.up()
  await page.keyboard.up('Alt')
  await page.keyboard.press('p')
  assert.equal((await saved()).gear.travel, 1)
  await page.keyboard.press('p')
  await page.keyboard.down('w')
  await step(14)
  await page.keyboard.up('w')
  await page.keyboard.press('p')
  const abort = await saved()
  assert.ok(abort.gear.travel > 0 && abort.gear.travel < 0.6)
  assert.equal(abort.crashes, 0)
}
