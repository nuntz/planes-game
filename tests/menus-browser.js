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
  async function fullScreen(mode) {
    const screen = page.locator('#overlay > section.' + mode)
    const { width, height } = page.viewportSize()
    const box = await screen.boundingBox()
    assert.ok(box.width >= Math.min(width, 1600) - 1 && box.height >= height - 1, mode + ' should fill the screen')
    assert.ok(await screen.locator('header .backMain').isVisible())
    assert.ok(await screen.locator('header .profile').isHidden())
    assert.ok(await screen.locator('footer').isHidden())
    await fit()
  }
  // One top heading per screen, and rows that describe a selection, not a switch.
  async function outline(title) {
    assert.deepEqual(await page.locator('#overlay h1').allTextContents(), [title])
    const rows = page.locator('#overlay :is(.flightRow, [data-contract], [data-daily], [data-study])')
    assert.equal(await rows.and(page.locator('[aria-pressed]')).count(), 0)
    assert.ok(await rows.and(page.locator('[aria-current]')).count() > 0)
    assert.equal(await page.locator('#overlay svg:not([aria-hidden])').count(), 0)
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
  const flight = { ...launch(6, 0, 2), manual: false }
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
  for (const key of ['m', 'Shift']) {
    await press(key)
    assert.ok(await page.isVisible('[data-choice=continue]:focus'))
    await press('Escape')
  }
  for (const key of ['F2', 'CapsLock', 'PageDown', 'End']) {
    await press(key)
    assert.ok(await page.isVisible('.title'), key + ' belongs to the browser')
  }
  for (const key of ['Enter', 'Space']) {
    await page.focus('.title .secondary')
    await press(key)
    assert.ok(await page.isVisible('.main'), key + ' must press the focused button')
    await press('Escape')
  }
  for (const [lang, label] of [['fr', 'Continuer'], ['es', 'Continuar'], ['en', 'Continue']]) {
    await click('.title [data-language=' + lang + ']')
    assert.ok(await page.isVisible('.title [data-language=' + lang + '][aria-pressed=true]:focus'))
    assert.match(await page.innerText('[data-continue]'), new RegExp('^' + label + ' · ', 'm'))
    assert.equal(await page.getAttribute('html', 'lang'), lang)
    await fit()
  }
  assert.equal(await page.locator('[role=heading][aria-level="1"]').innerText().then(t => t.replace(/\s+/g, ' ').toLowerCase()), 'azure air club')
  assert.ok(await page.evaluate(() => document.querySelector('#world').inert), 'the hidden game must stay out of the tab order')

  // Continue holds the plane until the player takes over. Pause does not.
  await page.focus('[data-continue]')
  await press('Space')
  await page.waitForSelector('#launch:visible')
  await page.waitForTimeout(500)
  await press('p')
  assert.equal((await read()).flight.time, flight.time)
  await press('p')
  await page.waitForSelector('#launch:visible')
  await press('Enter')
  await page.waitForSelector('#clock b:not(:empty)')
  await press('p')
  await press('p')
  await page.waitForSelector('#overlay', { state: 'hidden' })
  assert.ok(await page.isHidden('#launch'))
  await press('Escape')
  await capture('pause')
  assert.equal(await page.textContent('.pause h2'), 'Trade Winds')
  const paused = await read()
  assert.ok(paused.flight.time > flight.time && paused.flight.progress === flight.progress)
  for (let i = 0; i < 6; i++) await press('ArrowDown')
  assert.ok(await page.isVisible('.pause [data-panel=main]:focus'))
  await press('Enter')
  await capture('main')
  assert.ok(await page.isVisible('[data-choice=continue]:focus'))
  assert.ok(await page.isVisible('.main footer .keyboardHint'))
  assert.match(await page.innerText('.profile'), /205 coins.*11 \/ 67 planes.*14/s)
  assert.equal(await page.textContent('[data-choice=deliveries] b'), 'New')
  assert.equal(await page.locator('#overlay h1').textContent(), 'Main menu')
  assert.equal(await page.locator('[data-choice][aria-pressed], #summary[aria-live]').count(), 0)
  assert.equal(await page.locator('[data-choice][aria-current]').count(), 1)

  // Head for the button at the pace of a real mouse, across the rows below.
  // Hands move in arcs, so bow the path both ways as well.
  const preview = await page.evaluate(async () => {
    const middle = (selector) => {
      const box = document.querySelector(selector).getBoundingClientRect()
      return [box.x + box.width / 2, box.y + box.height / 2]
    }
    const move = (x, y) => document.elementFromPoint(x, y)
      .dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: x, clientY: y }))
    const shown = () => document.querySelector('[data-open]').dataset.open
    const travel = (from, to, bow = 0) => {
      const crossed = new Set()
      for (let i = 0; i <= 40; i++) {
        const x = from[0] + (to[0] - from[0]) * i / 40, y = from[1] + (to[1] - from[1]) * i / 40 + Math.sin(i / 40 * Math.PI) * bow
        const row = document.elementFromPoint(x, y).closest('[data-choice]')
        if (row) crossed.add(row.dataset.choice)
        move(x, y)
      }
      return crossed.size
    }
    const row = middle('[data-choice=tour]')
    move(row[0] + 60, row[1])
    move(...row)
    const crossed = travel(row, middle('[data-open]'))
    const kept = [shown()]
    for (const bow of [-60, 90]) {
      move(row[0], row[1] - 24)
      move(row[0], row[1] - 12)
      move(...row)
      travel(row, middle('[data-open]'), bow)
      kept.push(shown())
    }
    move(row[0], row[1] - 24)
    move(...row)
    travel(row, middle('[data-choice=hangar]'))
    const down = shown()
    // Stopping on the way to the button is a choice as well.
    move(...row)
    const free = middle('[data-choice=free]')
    move(free[0] + 90, free[1])
    await new Promise(resolve => setTimeout(resolve, 400))
    return { crossed, kept, down, rested: shown() }
  })
  assert.ok(preview.crossed > 1, 'the path to the button must cross other rows')
  assert.deepEqual({ ...preview, crossed: 0 }, { crossed: 0, kept: ['tour', 'tour', 'tour'], down: 'hangar', rested: 'free' })
  assert.equal(await page.locator('.main footer span:visible:not(#offline)').count(), 0)
  await page.focus('[data-choice=continue]')
  await press('ArrowDown')
  assert.ok(await page.isVisible('[data-open=tour]'))
  await press('Enter')
  await page.waitForSelector('.tour')
  await outline('Tour')
  assert.ok(await page.isVisible('.tour footer .keyboardHint'))
  await page.mouse.move(5, 5)
  await fullScreen('tour')
  assert.match(await page.innerText('.flightDetail .primary'), /^Resume flight · Previous course · 4 \/ 21/)
  assert.equal((await page.innerText('.flightDetail [data-launch]')).trim(), 'Restart flight')
  await capture('tour-resume')
  await click('.tour [data-panel=hangar]')
  await fullScreen('hangar')
  await click('.hangar .backMain[data-panel=tour]')
  assert.ok(await page.isVisible('.tour [data-panel=hangar]:focus'))
  // Another sky needs a new start, with the same warning as other flights.
  await click('.tour [data-panel=flightSky]')
  await click('[data-hour="0"]')
  await click('.flightSky .primary')
  assert.ok(await page.isVisible('.flightDetail .primary[data-launch="6"]'))
  assert.match(await page.innerText('.flightDetail'), /Starting replaces your current flight/)
  const back = async (selector) => {
    await page.evaluate(() => history.back())
    await page.waitForSelector(selector)
  }
  await page.focus('.chapters [aria-current]')
  await press('Enter')
  assert.ok(await page.isVisible('.flightDetail [data-launch]:focus'))
  assert.deepEqual((await read()).flight, paused.flight)
  await back('.main')
  assert.ok(await page.isVisible('[data-choice=tour]:focus'))
  await back('.title')
  await press('m')
  for (const mode of ['deliveries', 'challenges', 'school', 'free']) {
    await click('[data-choice=' + mode + ']')
    await fullScreen(mode)
    if (mode !== 'school') assert.match(await page.innerText('#overlay'), /Starting replaces your current flight/)
    if (mode === 'school') {
      assert.equal(await page.locator('.lessonSteps li').count(), 4)
      assert.ok(await page.isVisible('.school [data-lesson]:focus'))
      await click('[data-study=show]')
      assert.ok(await page.isVisible('[data-study=show][aria-current]'))
      assert.ok(await page.isVisible('[data-lesson=show]:focus'))
    }
    if (mode !== 'free') await outline({ deliveries: 'Courier', challenges: 'Challenges', school: 'Flight school' }[mode])
    assert.equal(await page.locator('footer :is(.mouseHint, .touchHint)').count(), 0)
    await press('Tab')
    assert.ok(await page.isVisible('footer .keyboardHint'))
    await controller()
    assert.ok(await page.isVisible('footer .padHint'))
    await page.dispatchEvent('.' + mode, 'pointerdown', { pointerType: 'touch' })
    assert.ok(await page.isHidden('footer'))
    await back('.main')
  }
  for (const [mode, title] of [['hangar', 'Hangar'], ['logbook', 'Pilot'], ['settings', 'Settings']]) {
    await click('[data-choice=' + mode + ']')
    assert.equal(await page.textContent('#overlay h1'), title)
    await fullScreen(mode)
    if (mode === 'settings')
      assert.deepEqual(await page.locator('.settings h2').allTextContents(), ['Game', 'Flight', 'Sound', 'Backup'])
    if (mode === 'logbook')
      assert.deepEqual(await page.locator('.logbook h2').allTextContents(), ['Logbook', 'Achievements 0 / 7', 'Regions 2 / 9'])
    if (mode === 'logbook' || mode === 'settings') {
      assert.equal(await page.locator('footer :is(.mouseHint, .touchHint)').count(), 0)
      await press('Tab')
      assert.ok(await page.isVisible('footer .keyboardHint'))
      await controller()
      assert.ok(await page.isVisible('footer .padHint'))
      await page.mouse.move(5, 5)
      assert.ok(await page.isHidden('footer'))
    }
    if (mode === 'hangar') {
      assert.match(await page.innerText('.hangar header'), /11 \/ 67 planes/)
      assert.equal(await page.locator('footer :is(.mouseHint, .touchHint)').count(), 0)
      await page.focus('.hangar .primary')
      await press('ArrowLeft')
      assert.ok(await page.isVisible('#fleet [aria-current]:focus'))
      assert.ok(await page.isVisible('footer .keyboardHint'))
      await press('ArrowDown')
      await press('Enter')
      assert.ok(await page.isVisible('.hangar [data-plane="1"]:focus'))
      await controller()
      assert.ok(await page.isVisible('footer .padHint'))
    }
    await capture(mode)
    await click('.backMain[data-panel=main]')
  }
  await page.focus('[data-choice=continue]')
  assert.deepEqual((await read()).flight, paused.flight)
  await press('Enter')
  await page.waitForSelector('#launch:visible')
  await press('Enter')
  await page.waitForSelector('#clock b:not(:empty)')
  await back('.pause')
  await page.evaluate(() => history.back())
  await page.waitForSelector('#overlay', { state: 'hidden' })
  await page.waitForSelector('#clock b:not(:empty)')
  await press('p')
  const resumed = await read()
  assert.equal(resumed.flight.id, paused.flight.id)
  assert.equal(resumed.flight.progress, paused.flight.progress)
  assert.ok(resumed.flight.time >= paused.flight.time)
  assert.deepEqual(resumed.records, paused.records)
  await page.setViewportSize({ width: 390, height: 844 })
  await capture('pause')
  await page.dispatchEvent('.pause', 'pointerdown', { pointerType: 'touch' })
  assert.match(await page.innerText('.flightArt'), /Hold Boost/)
  assert.doesNotMatch(await page.innerText('.flightArt'), /Shift/)
  await page.tap('.pause [data-panel=main]')
  await capture('main')
  assert.ok(await page.isHidden('#summary'))
  assert.equal(await page.locator('.main footer span:visible:not(#offline)').count(), 0)
  assert.match(await page.getAttribute('meta[name=viewport]', 'content'), /viewport-fit=cover$/, 'menus must allow pinch zoom')
  await page.tap('[data-choice=hangar]')
  await fullScreen('hangar')
  await page.tap('[data-select="1"]')
  await capture('hangar')
  await page.setViewportSize({ width: 640, height: 360 })
  await capture('hangar')
  const fleet = await page.locator('#fleet').boundingBox()
  const planePreview = await page.locator('.hangar .preview').boundingBox()
  assert.ok(fleet.x + fleet.width <= planePreview.x, 'landscape keeps the fleet to the left of the preview')
  assert.ok(planePreview.y + planePreview.height <= 360, 'plane controls fit on a landscape phone')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.tap('[data-fleet=owned]')
  assert.equal(await page.locator('#fleet button').count(), 11)
  await page.tap('[data-fleet=current]')
  assert.ok(await page.isVisible('[data-select="0"][aria-current]'))
  await page.tap('[data-fleet=all]')
  assert.equal(await page.locator('#fleet button').count(), 67)
  await page.tap('[data-select="58"]')
  await page.tap('[data-free]')
  assert.ok(await page.isVisible('[data-region="1"][aria-pressed=true]'))
  assert.match(await page.innerText('.replaces'), /Trade Winds.*4 \/ 21/)
  await page.tap('[data-here="1"]')
  await page.tap('[data-region="2"]')
  assert.ok(await page.isVisible('[data-here="0"][aria-pressed=true]'))
  assert.match(await page.innerText('[data-fly]'), /Emerald Reach/)
  await page.focus('[data-region="2"]')
  await press('Enter')
  assert.ok(await page.isVisible('[data-fly]:focus'))
  for (const selector of ['.replaces', '[data-fly]']) {
    const box = await page.locator(selector).boundingBox()
    assert.ok(box.y >= 0 && box.y + box.height <= 844)
  }
  assert.deepEqual((await read()).flight, resumed.flight)
  await press('Escape')
  assert.ok(await page.isVisible('.hangar [data-free]:focus'))
  await page.tap('.hangar .backMain')
  await page.tap('[data-choice=settings]')
  await fullScreen('settings')
  assert.ok(await page.isVisible('.soundOptions [role=status]'))
  await page.tap('[data-audio=on]')
  assert.ok(await page.isHidden('.soundOptions [role=status]'))
  await page.tap('[data-audio=off]')
  await page.tap('[data-panel=tuning]')
  await page.tap('[data-device=keyboard]')
  await page.tap('[data-climb=S]')
  assert.equal((await read()).climbKey, 'S')
  await press('Escape')
  assert.ok(await page.isVisible('.settings [data-panel=tuning]:focus'))
  await press('Escape')
  await page.tap('[data-choice=logbook]')
  await fullScreen('logbook')
  await capture('logbook')
  for (const child of ['album', 'replays']) {
    await click(`.logbook [data-panel=${child}]`)
    await press('Escape')
    assert.ok(await page.isVisible(`.logbook [data-panel=${child}]:focus`))
  }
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
    await fullScreen('settings')
    assert.ok(await page.isVisible('.settings [data-language=' + lang + ']:focus'))
    await capture('settings-' + lang)
    await press('Escape')
    await page.setViewportSize({ width: 1280, height: 800 })
    for (const row of await page.locator('[data-choice]').all()) {
      await row.hover()
      await page.waitForSelector('[data-open=' + await row.getAttribute('data-choice') + ']')
      await fit()
      assert.doesNotMatch(await page.innerText('.main'), /Continue\b|Flight school|New\b|Daily contract|Press any|Resume flight|Tap to|Move focus|Point to|Settings|Sky\b|Chapter|Challenges/)
    }
    for (const size of [{ width: 320, height: 568 }, { width: 844, height: 390 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size)
      await fit()
      const small = await page.locator('.main').evaluate(node => [...node.querySelectorAll('*')]
        .filter(el => el.getClientRects().length && (parseFloat(getComputedStyle(el).fontSize) < 12
          || (el.matches('button') && el.getBoundingClientRect().height < 43.5))).map(el => el.textContent.trim().slice(0, 40)))
      assert.deepEqual(small, [], 'text and rows must stay large enough at ' + size.width + 'x' + size.height)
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
    assert.match(await page.getAttribute('meta[name=viewport]', 'content'), /maximum-scale=1$/)
    await page.tap('#launch')
    await page.waitForSelector('#clock b:not(:empty)')
    await press('p')
    await fit()
    assert.equal((await page.innerText('[data-panel=main]')).trim(), quit)
    await click('[data-panel=main]')
  }
  await page.evaluate(() => {
    window.write = Storage.prototype.setItem
    Storage.prototype.setItem = () => { throw new Error('Storage is full') }
  })
  await click('[data-choice=continue]')
  await press('p')
  assert.match(await page.innerText('.pause #saveHint'), /No se pudo guardar.*Ajustes/)
  await click('.pause [data-panel=main]')
  await press('Escape')
  assert.match(await page.innerText('.title #saveError'), /No se pudo guardar.*Ajustes/)
  await fit()
  await page.evaluate(() => { Storage.prototype.setItem = window.write })
  await press('m')
  assert.equal(await page.textContent('.main #saveError'), '')
  await page.goto(url + '?briefing#challenge=flight-2-6532')
  await page.waitForSelector('[data-accept]')
  assert.ok(await page.isHidden('.title'))
  assert.equal((await read()).flight.id, paused.flight.id)
  await click('[data-accept]')
  await press('p')
  await click('[data-section=settings]')
  await click('[data-runway=manual]')
  assert.ok(await page.isVisible('[data-cancel-mode]:focus'))
  await press('Escape')
  assert.equal((await read()).flight.targetTime, 6532)
  assert.equal((await read()).manual, false)
  await click('[data-runway=manual]')
  await click('[data-accept-mode]')
  assert.equal((await read()).flight.targetTime, undefined)
  assert.equal((await read()).manual, true)
  console.log('Launch, resume, navigation, localized layouts and challenge briefing passed')
}
