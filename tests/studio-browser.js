import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { advance, launch, score } from '../src/flight.js'
import { ghostKey, recordPose } from '../src/racing.js'
import { control } from './pilot.js'

export default async function studio(page, shot) {
  const press = (key) => page.keyboard.press(key)
  const click = (query) => page.locator(query).click()
  const read = () => page.evaluate(() => localStorage.getItem('planes.airclub.v1'))
  const action = (key) => click(`[data-action="${key}"]`)
  const fit = async () => {
    const overflow = await page.locator('#studio').evaluate((root) =>
      [...root.querySelectorAll('button,input,.studioDock,.timeline,.cameraBar')]
        .filter((node) => {
          const r = node.getBoundingClientRect()
          return (
            r.width &&
            (r.x < 0 ||
              r.right > innerWidth ||
              r.y < 0 ||
              r.bottom > innerHeight ||
              node.scrollWidth > node.clientWidth + 1)
          )
        })
        .map((node) => node.outerHTML.slice(0, 100)),
    )
    assert.deepEqual(overflow, [])
  }
  for (let i = 0; i < 3; i++) await press('c')
  await shot('cockpit')
  await press('v')
  await page.waitForSelector('#studio')
  assert.ok(await page.locator('#hud').isHidden())
  await shot('photo')
  await fit()
  await action('lens')
  await click('[data-sun="18"]')
  await action('grid')
  await shot('photo-lens')
  const aperture = page.locator('[data-scale="aperture"]')
  const miniature = page.locator('[data-scale="miniature"]')
  await aperture.fill('83')
  await shot('depth-of-field')
  await aperture.fill('0')
  await miniature.fill('92')
  await shot('tilt-shift')
  assert.equal(await page.locator('#world').evaluate((c) => c.getContext('webgl2').getError()), 0)
  await click('[data-view="Cockpit"]')
  await action('lens')
  await action('grid')
  await shot('photo-cockpit')
  await click('[data-view="Free"]')
  await page.keyboard.down('a')
  await page.waitForTimeout(450)
  await page.keyboard.up('a')
  await press('h')
  await page.waitForSelector('#studio.clean')
  await page.mouse.click(520, 420)
  await page.waitForSelector('#studio:not(.clean)')
  await action('reset')
  assert.equal(await miniature.inputValue(), '0')
  await action('lens')
  await aperture.fill('65')
  await click('[data-sun="18"]')
  await page.locator('[data-scale="exposure"]').evaluate((el) => {
    el.value = 0.5
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await action('grid')
  const download = page.waitForEvent('download')
  await action('capture')
  const file = await download
  const png = await readFile(await file.path())
  assert.equal(png.toString('ascii', 1, 4), 'PNG')
  assert.ok(png.length > 100000)
  assert.ok(png.readUInt32BE(16) * png.readUInt32BE(20) >= 2000000)
  await press('Escape')
  await page.waitForSelector('#launch')
  await press('c')
  await press('Enter')
  await page.waitForTimeout(1800)
  await press('p')
  await shot('studio-pause')
  const paused = await read()
  await click('[data-photo]')
  await click('[data-view="Free"]')
  await page.keyboard.down('w')
  await page.keyboard.down('Shift')
  await page.waitForTimeout(450)
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  await press('Escape')
  assert.ok(await page.locator('.pause').isVisible())
  assert.equal(await read(), paused)
  await click('[data-panel="replays"]')
  const before = await read()
  await click('[data-replay="recent"]')
  await page.waitForSelector('.timeline')
  await action('next')
  await click('[data-view="Fly-by"]')
  await shot('instant')
  await action('lens')
  assert.equal(await aperture.count(), 0)
  const shutter = page.locator('[data-scale="shutter"]')
  await shutter.fill('3')
  await action('previous')
  await shot('replay-shutter')
  assert.equal(await shutter.getAttribute('aria-valuetext'), '1/60 s')
  await action('play')
  await page.waitForFunction(() => document.querySelector('[data-action="play"]').title === 'Play')
  await action('exit')
  assert.equal(await read(), before)
  assert.ok(await page.locator('section.replays').isVisible())
  const s = launch(0, 1)
  for (let i = 0; i < 6000 && !s.done; i++) {
    recordPose(s)
    advance(s, control(s), 1 / 60)
  }
  assert.ok(s.done)
  recordPose(s)
  await page.addInitScript(
    ({ key, record, frames }) => {
      const save = JSON.parse(localStorage.getItem('planes.airclub.v1'))
      save.records[0] = record
      localStorage.setItem('planes.airclub.v1', JSON.stringify(save))
      localStorage.setItem(key, JSON.stringify({ time: record.time, frames }))
    },
    { key: ghostKey(0), record: score(s), frames: s.trace.frames },
  )
  await page.reload()
  await page.waitForSelector('#launch')
  await press('m')
  const saved = await read()
  await click('[data-replay="0"]')
  await press('Space')
  await action('rate')
  await action('loop')
  await page.locator('.timeline input').evaluate((el) => {
    el.value = 12
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await action('next')
  assert.equal(await page.locator('.timeline time').first().textContent(), '0:12.03')
  await action('previous')
  await shot('ghost-replay')
  await fit()
  await page.setViewportSize({ width: 375, height: 812 })
  await shot('phone-replay')
  await fit()
  await click('[data-view="Free"]')
  await action('lens')
  await shot('phone-lens')
  await fit()
  await page.setViewportSize({ width: 812, height: 375 })
  await shot('landscape-lens')
  assert.ok(await page.locator('.lensPanel').evaluate((panel) => panel.scrollHeight <= panel.clientHeight))
  await fit()
  await press('Escape')
  assert.ok(await page.locator('section.map').isVisible())
  assert.equal(await read(), saved)
}
