import assert from 'node:assert/strict'
import { storageKey } from '../src/backup.js'
import { launch, advance } from '../src/flight.js'
import { control } from './pilot.js'
import { modelFor } from '../src/racing.js'
import { dayLength, weatherStart, skyVersion } from '../src/weather.js'
import { mkdir } from 'node:fs/promises'

export default async function menus(page, url) {
  page.setDefaultTimeout(90000)
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey)
  const press = (key) => page.keyboard.press(key)
  const click = (selector) => page.click(selector)
  const path = 'node_modules/.cache/planes-check/menus/'
  await mkdir(path, { recursive: true })
  const fit = async () => {
    const overflow = await page.locator('#overlay, #overlay section, #overlay button').evaluateAll(
      nodes => nodes.filter(node => node.clientWidth + 2 < node.scrollWidth).map(node => node.innerText.slice(0, 60)))
    assert.deepEqual(overflow, [])
    const top = await page.locator('#overlay > section').evaluate(node => node.getBoundingClientRect().top + node.parentNode.scrollTop)
    assert.ok(top >= -1, 'the top of the menu must be reachable')
    assert.doesNotMatch(await page.innerText('#overlay'), /undefined|NaN|\{\w+\}/)
  }
  async function capture(name) {
    await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    })
    await fit()
    const { width, height } = page.viewportSize()
    await page.screenshot({ path: path + name + '-' + width + 'x' + height + '.png' })
  }
  async function checkTitle(menu, key, other) {
    await fit()
    assert.equal(await page.innerText('.title .secondary span'), menu)
    assert.deepEqual(await page.locator('.title .primary kbd:visible').allInnerTexts(), key ? [key] : [])
    assert.deepEqual(await page.locator('.title .secondary small:visible').allInnerTexts(), other ? [other] : [])
    const wrapped = await page.locator('.title button').evaluateAll(buttons => {
      const range = document.createRange()
      return buttons.flatMap(button => [...button.children].filter(child => {
        range.selectNodeContents(child)
        return range.getClientRects().length > 1 && child.textContent.trim()
      }).map(child => child.textContent))
    })
    assert.deepEqual(wrapped, [])
  }
  // Move the stick without pressing a button, so the title stays open.
  async function controller() {
    await page.evaluate(async () => {
      const pad = {
        index: 0, mapping: 'standard', connected: true, axes: [0.8, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
      }
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] })
      await new Promise(requestAnimationFrame)
      pad.axes[0] = 0
      await new Promise(requestAnimationFrame)
    })
  }
  async function titleScreens() {
    assert.ok(await page.isVisible('.title .primary[data-continue]:focus'))
    await press('Tab')
    assert.ok(await page.isVisible('.title .secondary:focus'))
    await press('Shift+Tab')
    assert.ok(await page.isVisible('.title .primary:focus'))
    await checkTitle('Main menu', 'Enter', 'Any other key')
    await capture('title-keyboard')
    await controller()
    await checkTitle('Main menu', 'A / ×', 'Any other button')
    await capture('title-controller')
    await page.mouse.move(15, 15)
    assert.equal(await page.getAttribute('body', 'data-input'), 'mouse')
    await checkTitle('Main menu')
    await page.dispatchEvent('.title', 'pointerdown', { pointerType: 'touch' })
    assert.equal(await page.getAttribute('body', 'data-input'), 'touch')
    await checkTitle('Main menu')
    await capture('title-touch')
  }
  await page.waitForSelector('#launch')
  assert.equal(await page.textContent('#title'), 'First Flight')
  assert.ok(await page.isHidden('#overlay'))
  const flight = { ...launch(6), manual: false }
  for (let i = 0; flight.progress < 4 && i < 6000; i++) advance(flight, control(flight), 1 / 60)
  assert.equal(flight.progress, 4)
  const fixture = {
    flight, audio: false, records: Object.fromEntries([0,1,2,3,4,5,15].map(id =>
      [id, { stars: 2, time: 61, model: modelFor(false) }])),
    visited: [0], courier: { completed: 2, coins: 205 }, skyVersion,
    dayTime: dayLength * .75, weatherTime: weatherStart('Breeze'),
  }
  await page.addInitScript(({ key, fixture }) => {
    if (sessionStorage.menuTest) return
    sessionStorage.menuTest = '1'
    localStorage.setItem(key, JSON.stringify(fixture))
  }, { key: storageKey, fixture })
  await page.reload()
  await page.waitForSelector('.title')
  await page.waitForSelector('#loading', { state: 'detached' })
  assert.ok(await page.isHidden('#hud'))
  await titleScreens()
  assert.deepEqual((await read()).flight, flight)
  for (const key of ['Space', 'Shift']) {
    await press(key)
    assert.ok(await page.isVisible('[data-choice=continue]:focus'))
    await press('Escape')
  }
  await press('Enter')
  await page.waitForSelector('#clock b:not(:empty)')
  await press('Escape')
  await capture('pause')
  const paused = await read()
  assert.ok(paused.flight.time > flight.time && paused.flight.progress === flight.progress)
  for (let i = 0; i < 6; i++) await press('ArrowDown')
  assert.ok(await page.isVisible('.pause [data-panel=main]:focus'))
  await press('Enter')
  await capture('main')
  assert.ok(await page.isVisible('[data-choice=continue]:focus'))
  assert.match(await page.innerText('.profile'), /205 coins.*11 \/ 67 planes.*14/s)
  assert.equal(await page.textContent('[data-choice=deliveries] b'), 'New')
  await press('ArrowDown')
  assert.ok(await page.isVisible('[data-open=tour]'))
  await press('Enter')
  await click('[data-intro]')
  await page.waitForSelector('.tour')
  await press('Escape')
  assert.ok(await page.isVisible('[data-choice=tour]:focus'))
  await press('ArrowUp')
  assert.deepEqual((await read()).flight, paused.flight)
  await press('Enter')
  await page.waitForSelector('#clock b:not(:empty)')
  await press('p')
  const resumed = await read()
  assert.equal(resumed.flight.id, paused.flight.id)
  assert.equal(resumed.flight.progress, paused.flight.progress)
  assert.ok(resumed.flight.time >= paused.flight.time)
  assert.deepEqual(resumed.records, paused.records)
  await page.setViewportSize({ width: 390, height: 844 })
  await capture('pause')
  await page.tap('.pause [data-panel=main]')
  await capture('main')
  await page.tap('[data-choice=logbook]')
  await page.tap('[data-open=logbook]')
  await click('.logbook [data-panel=album]')
  await press('Escape')
  await press('Escape')
  await titleScreens()
  await page.tap('.title .secondary')
  for (const [lang, label, menu, enter, otherKey, otherButton, quit] of [
    ['fr', 'Continuer', 'Menu principal', 'Entrée', 'Toute autre touche', 'Tout autre bouton', 'Quitter vers le menu principal'],
    ['es', 'Continuar', 'Menú principal', 'Intro', 'Cualquier otra tecla', 'Cualquier otro botón', 'Salir al menú principal'],
  ]) {
    await click('[data-choice=settings]')
    await click('[data-language=' + lang + ']')
    await press('Escape')
    for (const row of await page.locator('[data-choice]').all()) {
      await row.hover()
      await fit()
      assert.equal(await row.getAttribute('data-choice'), await page.getAttribute('[data-open]', 'data-open'))
      assert.doesNotMatch(await page.innerText('.main'), /Continue\b|Flight school|New\b|Daily contract|Press any|Resume flight|Tap to|Move focus|Point to|Settings|Sky\b|Chapter|Challenges/)
    }
    for (const size of [{ width: 320, height: 568 }, { width: 844, height: 390 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size)
      await fit()
    }
    assert.match(await page.textContent('[data-choice=continue]'), new RegExp(label))
    await press('Escape')
    assert.match(await page.innerText('.title .primary'), new RegExp(label + ' · '))
    await checkTitle(menu, enter, otherKey)
    await page.setViewportSize({ width: 320, height: 568 })
    await checkTitle(menu, enter, otherKey)
    await controller()
    await checkTitle(menu, 'A / ×', otherButton)
    await page.setViewportSize({ width: 390, height: 844 })
    await checkTitle(menu, 'A / ×', otherButton)
    await page.tap('[data-continue]')
    await page.waitForSelector('#clock b:not(:empty)')
    await press('p')
    await fit()
    assert.equal((await page.innerText('[data-panel=main]')).trim(), quit)
    await click('[data-panel=main]')
  }
  await page.goto(url + '?briefing#challenge=flight-2-6532')
  await page.waitForSelector('[data-accept]')
  assert.ok(await page.isHidden('.title'))
  assert.equal((await read()).flight.id, paused.flight.id)
  console.log('Launch, resume, navigation, localized layouts and challenge briefing passed')
}
