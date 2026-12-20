import assert from 'node:assert/strict'
import { launch } from '../src/flight.js'
import { fields } from '../src/world.js'

export default async function landing(page, shot) {
  // Approach beyond the old cutoff, with First Flight still in progress.
  const key = 'planes.airclub.v1'
  const flight = { ...launch(0), ...fields[0], z: fields[0].z - 230, y: 43, heading: 0, progress: 1 }
  await page.addInitScript(
    ({ key, flight }) => {
      if (sessionStorage.getItem('approach')) return
      sessionStorage.setItem('approach', '1')
      localStorage.setItem(key, JSON.stringify({ flight, audio: false }))
    },
    { key, flight },
  )
  await page.reload()
  await page.waitForSelector('#notice:text("Clear to land")')
  const inverted = process.argv.includes('inverted')
  const climbKey = inverted ? 'S' : 'W'
  const [up, down] = process.argv.includes('arrows') ? ['ArrowUp', 'ArrowDown'] : ['w', 's']
  const [takeoff, dive] = inverted ? [down, up] : [up, down]
  if (inverted) {
    await page.keyboard.press('p')
    const pitch = page.getByRole('group', { name: 'Keyboard pitch' })
    const selected = pitch.locator('[aria-pressed="true"]')
    assert.equal(await selected.getAttribute('data-climb'), 'W')
    await pitch.getByRole('button', { name: 'S or ↓ to climb' }).click()
    assert.equal(await selected.getAttribute('data-climb'), 'S')
    await shot('pitch')
    await page.keyboard.press('p')
  }
  await page.keyboard.down('Space')
  await page.keyboard.down(dive)
  await page.waitForSelector('#title:text("On runway")')
  await page.keyboard.up(dive)
  await page.keyboard.up('Space')
  await page.waitForFunction(() => document.getElementById('speed').textContent === '0')
  await shot('touchdown')
  await page.reload()
  await page.waitForSelector('#title:text("On runway")')
  await page.keyboard.press('p')
  assert.equal(await page.locator('[data-climb][aria-pressed="true"]').getAttribute('data-climb'), climbKey)
  await page.keyboard.press('p')
  await page.waitForSelector(`#hint:text("Press ${climbKey} or boost")`)
  await page.keyboard.down(takeoff)
  await page.waitForFunction(() => Number(document.getElementById('alt').textContent) > 55)
  await page.keyboard.up(takeoff)
  await page.keyboard.press('p')
  const resumed = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).flight, key)
  assert.equal(resumed.id, 0)
  assert.equal(resumed.progress, 1)
  assert.equal(resumed.crashes, 0)
  assert.equal(resumed.penalty, 0)
  assert.ok(!resumed.gear.down && resumed.gear.travel < 1)
  assert.ok(!resumed.parked && !resumed.takeoff)
}
