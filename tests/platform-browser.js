import { continueFlight } from './launch-browser.js'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { preview } from 'vite'
import { storageKey, parseBackup } from '../src/backup.js'
import { launch } from '../src/flight.js'
import { missions } from '../src/world.js'

export default async function platform(page, shot) {
  // Start one release behind. Switch to the real build for the update so
  // these checks exercise both worker versions without rewriting dist.
  const notes = JSON.parse(await readFile('src/release-notes.json', 'utf8'))
  const checkDialog = async language => {
    assert.deepEqual(await page.locator('#update li').allTextContents(), notes[language])
    for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size)
      await page.evaluate(() => document.fonts.ready)
      const fits = await page.locator('#update').evaluate(el =>
        el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth &&
        el.getBoundingClientRect().bottom <= innerHeight)
      assert.ok(fits, language + ' update should fit at ' + size.width)
      const name = 'update-' + language + '-' + size.width + 'x' + size.height
      await page.screenshot({ path: 'node_modules/.cache/planes-check/updates/' + name + '.png' })
    }
  }
  const previous = (await readFile('dist/sw.js', 'utf8'))
    .replace(/const version = '[^']+'/, "const version = 'previous'")
    .replace(/^const notes = .*$/m, 'const notes = {"en":["Old release"]}')
  let published = false
  const server = await preview({
    preview: { host: '127.0.0.1', port: 0 },
    plugins: [{
      name: 'previous-release',
      configurePreviewServer(server) {
        server.middlewares.use((req, res, next) => {
          if (published || req.url !== '/sw.js') return next()
          res.setHeader('Content-Type', 'application/javascript')
          res.end(previous)
        })
      },
    }],
  })
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/'
  const settings = async () => {
    await page.keyboard.press('p')
    await page.click('[data-section=settings]')
  }
  const read = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), storageKey)
  try {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.context().setOffline(false)
    // Simulate a slow laptop without waiting for a throttled GPU.
    await page.addInitScript(() => {
      const frame = window.requestAnimationFrame.bind(window)
      let time = 0,
        last
      window.requestAnimationFrame = (fn) =>
        frame((stamp) => {
          if (last !== stamp) time += 1000
          last = stamp
          fn(time)
        })
    })
    // Hold both game resources so a render-blocking stylesheet can't hide a
    // regression behind a fast localhost download.
    const assets = /\/assets\/.*\.(js|css)$/
    const { promise, resolve } = Promise.withResolvers()
    await page.route(assets, async (route) => {
      await promise
      await route.continue()
    })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(url, { waitUntil: 'commit' })
    await page.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length > 0)
    assert.equal(await page.textContent('#loading [role=status]'), 'Loading flight…')
    assert.equal(await page.title(), 'Azure Air Club')
    assert.equal(await page.getAttribute('.club img', 'alt'), 'Azure')
    assert.equal(await page.textContent('.club div'), 'Air Club')
    assert.equal(await page.locator('#hud').count(), 0)
    assert.ok(
      await page.locator('#loading img').evaluateAll((images) =>
        images.length === 3 && images.every((image) => image.naturalWidth > 0),
      ),
    )
    assert.equal(await page.locator('#loading').evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
    // Content blockers can reject an injected analytics script before the
    // game module arrives. Reproduce the capture-phase error without a request.
    await page.evaluate(() => {
      const optional = document.createElement('script')
      document.head.append(optional)
      optional.dispatchEvent(new Event('error'))
      optional.remove()
    })
    assert.equal(await page.textContent('#loading [role=status]'), 'Loading flight…')
    await page.evaluate(() => window.dispatchEvent(new ErrorEvent('error', {
      message: 'ResizeObserver loop completed with undelivered notifications.',
    })))
    assert.ok(await page.isHidden('#loading button'))
    await shot('platform-loading')
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    resolve()
    await page.waitForLoadState()
    await page.unroute(assets)
    assert.equal(await page.textContent('.title .brand'), 'Azure Air Club')
    await continueFlight(page)
    await page.waitForSelector('#marker[data-symbol=ring] svg')
    await page.waitForSelector('#loading', { state: 'detached' })
    assert.equal(await page.locator('#hud .brand').count(), 0)
    await page.evaluate(async () => {
      for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame)
    })
    await shot('platform-ring')
    await settings()
    assert.equal(await page.textContent('[data-quality=auto]'), 'Auto · Light')
    assert.equal((await read()).quality, 'auto')
    await page.waitForSelector('#offline:text("Ready to play offline")')
    assert.ok(await page.isHidden('#update'))
    assert.ok(await page.isHidden('#reviewUpdate'))
    const manifest = await page.evaluate(async () => {
      const link = document.querySelector('link[rel=manifest]')
      const data = await (await fetch(link.href)).json()
      for (const entry of data.icons) {
        const image = new Image()
        image.src = entry.src
        await image.decode()
        if (entry.sizes !== image.width + 'x' + image.height) throw new Error(entry.src)
      }
      return data
    })
    const devtools = await page.context().newCDPSession(page)
    const { installabilityErrors } = await devtools.send('Page.getInstallabilityErrors')
    assert.deepEqual(installabilityErrors, [])
    await devtools.detach()
    assert.equal(manifest.display, 'standalone')
    assert.equal(manifest.name, 'Azure Air Club')
    assert.equal(manifest.short_name, 'Azure Air Club')
    assert.equal(new URL(manifest.start_url, url).href, url)
    await page.evaluate(() => {
      const event = new Event('beforeinstallprompt', { cancelable: true })
      event.prompt = () => {
        window.promptShown = true
      }
      window.dispatchEvent(event)
    })
    await shot('platform-settings')
    assert.ok(await page.locator('#overlay').evaluate((el) => el.scrollWidth <= el.clientWidth))
    await page.click('#install')
    assert.ok(await page.evaluate(() => window.promptShown))
    await page.click('#fullscreen')
    await page.waitForFunction(() => !!document.fullscreenElement)
    await page.click('#fullscreen')
    await page.waitForFunction(() => !document.fullscreenElement)
    await page.click('[data-quality=low]')
    const downloaded = page.waitForEvent('download')
    await page.click('#exportSave')
    const download = await downloaded
    assert.match(download.suggestedFilename(), /^AzureAirClub-\d{4}-\d{2}-\d{2}\.json$/)
    const file = await download.path()
    const original = parseBackup(await readFile(file, 'utf8'))
    assert.equal(original.save.quality, 'low')
    await checkRecovery(page.context().browser(), original.save)
    await page.click('[data-quality=high]')
    await page.setInputFiles('#backupFile', {
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{}'),
    })
    await page.waitForSelector('#backupStatus:text("Invalid backup")')
    assert.equal((await read()).quality, 'high')
    page.once('dialog', (dialog) => dialog.dismiss())
    await page.setInputFiles('#backupFile', file)
    assert.equal((await read()).quality, 'high')
    await page.context().setOffline(true)
    page.once('dialog', (dialog) => dialog.accept())
    const reload = page.waitForEvent('response', (r) => r.request().isNavigationRequest())
    await page.setInputFiles('#backupFile', file)
    assert.ok((await reload).fromServiceWorker())
    await continueFlight(page)
    await page.waitForSelector('#marker[data-symbol=ring] svg')
    assert.equal((await read()).quality, 'low')
    assert.equal((await read()).flight.id, original.save.flight.id)

    await page.keyboard.press('Enter')
    await page.waitForSelector('#clock')
    published = true
    await page.context().setOffline(false)
    // Chromium's network emulation changes requests without firing online.
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await page.waitForSelector('#update[open]')
    await checkDialog('en')
    const clock = await page.textContent('#clock')
    await page.keyboard.press('m')
    await shot('platform-update')
    assert.equal(await page.textContent('#clock'), clock)
    assert.ok(await page.isHidden('#overlay'))

    // Refuse to leave a flight behind when even the smaller checkpoint fails.
    await page.evaluate(() => {
      window.originalSetItem = Storage.prototype.setItem
      Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError') }
    })
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Enter')
    await page.waitForSelector('#update [role=status]:text("Progress could not be saved")')
    await page.evaluate(() => { Storage.prototype.setItem = window.originalSetItem })
    assert.ok(await page.evaluate(async () => !!(await navigator.serviceWorker.ready).waiting))
    await page.keyboard.press('Escape')
    await page.waitForSelector('#update', { state: 'hidden' })
    await settings()
    await page.click('[data-language=es]')
    await page.click('#reviewUpdate')
    await checkDialog('es')
    await page.getByRole('button', { name: 'Más tarde' }).click()
    await page.click('[data-language=fr]')
    const checkpoint = (await read()).flight

    // A waiting release and its translations must survive offline reload.
    await page.context().setOffline(true)
    await page.reload()
    await page.waitForSelector('#update[open]')
    await checkDialog('fr')
    await shot('platform-update-fr')
    const updated = page.waitForEvent('response', (r) => r.request().isNavigationRequest())
    await page.getByRole('button', { name: 'Mettre à jour' }).click()
    assert.ok((await updated).fromServiceWorker())
    await page.waitForSelector('#update', { state: 'attached' })
    await page.waitForSelector('#loading', { state: 'detached' })
    assert.ok(await page.isHidden('#update'))
    assert.equal(await page.evaluate(() => caches.has('planes-airclub-previous')), false)
    assert.equal((await read()).flight.time, checkpoint.time)
    assert.equal((await read()).language, 'fr')
    for (const action of ['roll', 'boost']) {
      const m = missions[5]
      const progress = m.route.findIndex((g) => g.action === action)
      const flight = { ...launch(m.id), ...m.route[progress - 1], progress, time: 12 }
      await page.addInitScript(
        ({ storageKey, flight, action }) => {
          if (location.search === '?' + action)
            localStorage.setItem(storageKey, JSON.stringify({ flight, records: { 5: { stars: 1 } }, quality: 'low' }))
        },
        { storageKey, flight, action },
      )
      await page.goto(url + '?' + action)
      await continueFlight(page)
      await page.waitForSelector('#marker[data-symbol=' + action + '] svg', { state: 'attached' })
      assert.match(await page.textContent('#marker'), new RegExp(action, 'i'))
      await shot('platform-' + action)
    }
  } finally {
    await server.close()
  }
}

// Serve the real recovery window and the standalone game on different origins.
// No requests leave the test browser.
async function checkRecovery(browser, save) {
  const { default: worker } = await import('../worker.js')
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    storageState: {
      cookies: [],
      origins: [{
        origin: 'https://planes-game.ca',
        localStorage: [{ name: storageKey, value: JSON.stringify({ ...save, language: 'fr' }) }],
      }],
    },
  })
  try {
    await context.route('**/*', async (route) => {
      const url = route.request().url()
      if (url === 'https://azureair.club/') return route.fulfill({ path: 'dist/AzureAirClub.html' })
      if (url !== 'https://planes-game.ca/recover') return route.abort()
      const response = await worker.fetch(new Request(url))
      await route.fulfill({ headers: Object.fromEntries(response.headers), body: await response.text() })
    })
    const page = await context.newPage()
    await page.goto('https://azureair.club/')
    await continueFlight(page)
    await page.waitForSelector('#count')
    await page.keyboard.press('p')
    await page.click('[data-section=settings]')
    page.once('dialog', (dialog) => dialog.dismiss())
    await page.click('#recoverSave')
    await page.waitForSelector('#recoverSave:enabled')
    assert.equal(await page.getAttribute('html', 'lang'), 'en')
    page.once('dialog', (dialog) => dialog.accept())
    await page.click('#recoverSave')
    await page.waitForSelector('html[lang=fr] .title')
    const imported = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), storageKey)
    assert.equal(imported.quality, save.quality)
    assert.equal(imported.flight.id, save.flight.id)
  } finally {
    await context.close()
  }
}
