// Run with node tests/story-browser.js. Use the live app and its normal
// physics ticks, batching ticks between WebGL draws on software renderers.
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { storageKey, exportBackup, parseBackup } from '../src/backup.js'
import { launch } from '../src/flight.js'
import { missions, courseFor } from '../src/world.js'
import { skyVersion, weatherStart, missionWeather } from '../src/weather.js'

const server = await createServer({
  server: { host: '127.0.0.1', port: 0, hmr: false },
  plugins: [{
    name: 'tour-test-pilot',
    enforce: 'pre',
    transform(code, id) {
      if (id.endsWith('/src/view.js'))
        return code.replace('scene.userData.volcano(pressure,', 'scene.userData.volcano(window.pressure = pressure,')
      if (!id.endsWith('/src/main.js')) return
      return "import { control } from '/tests/pilot.js'\n" + code
        .replace('function frame(t) {', `window.flight = () => ({s, ready, panel, crash: !!crash})
          function frame(t) {`)
        .replace('const duration = crossing(s) ? dt * crossingSpeed : dt', 'const duration = window.batch || 0; window.batch = 0')
        .replace('crash.age += dt', 'crash.age += 0.7')
        .replace('const controls = input(step)', 'const controls = window.dive ? {lift:-1} : control(s)')
    },
  }],
})
await server.listen()
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
try {
  const folder = 'node_modules/.cache/planes-check/story'
  await mkdir(folder, { recursive: true })
  const page = await browser.newPage({ viewport: { width: 480, height: 270 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(45000)
  const errors = []
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message) })
  page.on('console', m => { if (m.type() === 'error') console.error(m.text().slice(0, 200)) })
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey)
  const state = () => page.evaluate(() => window.flight())
  const press = key => page.keyboard.press(key)
  async function step(seconds, dive = false) {
    await page.evaluate(([seconds, dive]) => { window.dive = dive; window.batch = seconds }, [seconds, dive])
    await page.waitForFunction(() => !window.batch || window.flight().panel)
    return state()
  }
  async function resume() {
    await page.waitForSelector('.title')
    await press('Enter')
    await page.waitForSelector('#launch')
    await press('Enter')
    await page.waitForFunction(() => !window.flight().ready)
  }
  await page.addInitScript(key => {
    if (sessionStorage.seed) {
      localStorage.setItem(key, sessionStorage.seed)
      delete sessionStorage.seed
    }
  }, storageKey)
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('.title')
  const args = process.argv.slice(2)
  for (const arg of args.length ? args : [6, 9, 12, 15, 10, 11, 13, 17, -6, 18, 20, 21, 23, 24, 25, 26, 27, 28, 29]) {
    if (String(arg).endsWith('.json')) {
      // Optional pre-update localStorage snapshots taken mid-flight.
      const snapshot = JSON.parse(await readFile(arg, 'utf8'))
      await page.evaluate(seed => { sessionStorage.seed = JSON.stringify(seed) }, snapshot)
      await page.reload()
      await resume()
      const { s } = await state()
      assert.equal(s.id, snapshot.flight.id)
      assert.equal(s.courseVersion, snapshot.flight.courseVersion)
      assert.equal(s.progress, snapshot.flight.progress)
      const strength = await page.evaluate(() => window.pressure)
      assert.equal(strength, Number(!!snapshot.records[24]))
      assert.ok((await step(15)).s.progress > s.progress)
      assert.deepEqual((await read()).records, snapshot.records)
      console.log('Resumed previous save', s.id, s.courseVersion, 'plume', strength)
      continue
    }
    const id = Number(arg)
    const old = id < 0, n = Math.abs(id)
    const records = Object.fromEntries(missions.slice(0, n).map(m => [m.id, { stars: 1 }]))
    const flight = launch(n, 0, old ? 2 : missions[n].courseVersion)
    if (old) {
      records[n] = { stars: 2, time: 200, model: 7, courseVersion: 2 }
      flight.progress = 1
      Object.assign(flight, courseFor(flight).route[0])
    }
    await page.evaluate(seed => { sessionStorage.seed = JSON.stringify(seed) }, {
      audio: false, quality: 'low', skyVersion, records, flight,
      weatherTime: weatherStart(missionWeather[n] || 'Clear'),
    })
    await page.reload()
    console.log('loaded', id)
    if (id === 24) {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.emulateMedia({ reducedMotion: 'no-preference' })
    }
    if (old) await resume()
    else {
      await page.waitForSelector('.title')
      await press('m')
      await page.click('[data-choice=tour]')
      await page.click('[data-launch="' + id + '"]')
      if (id % 6 === 0) {
        await page.waitForSelector('#opening')
        await press('Enter')
        await page.waitForSelector('#welcome')
      } else {
        await page.waitForSelector('#launch')
      }
      await press('Enter')
    }
    const m = missions[n]
    const started = await state()
    assert.equal(started.s.courseVersion, old ? 2 : m.courseVersion)
    if (old) {
      assert.equal((await read()).records[n].courseVersion, 2)
      assert.equal((await step(12)).s.progress, 2)
      console.log('Resumed v2 Sprint and passed its boost gate')
      continue
    }
    if (missionWeather[n]) {
      // A scene keeps the HUD hidden until the first frame after hand-over.
      await page.waitForSelector('#weather:not(:empty)')
      assert.equal(await page.textContent('#weather'), missionWeather[n])
    }
    const failed = await step(22, true)
    assert.ok(failed.s.crashes === 1, m.name + ' should recover after a dive')
    await page.waitForFunction(() => !window.flight().crash)
    await press('r')
    await page.waitForSelector('#launch')
    assert.equal((await state()).s.penalty, failed.s.penalty + 4)
    await press('Enter')
    const duration = { 6: 38, 9: 32, 10: 22, 11: 231, 12: 26, 13: 40, 15: 50.5, 17: 184,
      18: 32, 20: 8.1, 21: 35, 23: 259, 24: 43, 25: 13, 26: 79, 27: 31, 28: 75, 29: 175 }[id]
    if (id === 29) {
      await step(27)
      await page.screenshot({ path: folder + '/scout.png' })
    }
    let now = await step(id === 29 ? duration - 27 : duration)
    console.log(m.name, 'checkpoint', now.s.progress, now.s.phase, now.s.time, now.s.crashes)
    assert.ok(!now.s.done && now.s.progress > 0 && !now.crash)
    if (id === 12) {
      assert.equal(now.s.progress, m.radioAt)
      assert.match(await page.textContent('#markerText'), /°/)
      assert.match(await page.textContent('#hint'), /Find Pip/)
      now = await step(28)
      assert.ok(now.s.formation && !now.crash)
      assert.doesNotMatch(await page.textContent('#markerText'), /°/)
      assert.match(await page.textContent('#hint'), /Pip/)
      await page.screenshot({ path: folder + '/pip.png' })
    }
    if (m.event && !m.radio && !now.s.phase) now = await step(6)
    if (m.event && !m.radio) assert.equal(now.s.phase, m.event)
    if (id === 15) await page.emulateMedia({ reducedMotion: 'no-preference' })
    if (m.radio) assert.match(await page.textContent('#markerText'), /°/)
    if (id === 15) assert.match(await page.textContent('#hint'), /There! Follow that silver plane./)
    if (id === 27) {
      now = await step(92)
      assert.equal(now.s.phase, 'regroup')
    }
    if (id === 21) assert.ok(await page.isHidden('#marker'))
    if (id === 24) {
      assert.ok(now.s.reveal < 5)
      assert.ok(await page.evaluate(() => window.pressure > 0))
      assert.match(await page.innerText('#hint'), /return to base/i)
    }
    if ([20, 21, 23, 24, 25, 26, 29].includes(n))
      await page.screenshot({ path: folder + '/' + id + '.png' })
    assert.doesNotMatch(await page.innerText('#hud'), /undefined|NaN/)
    await press('p')
    await page.waitForSelector('.pause')
    const saved = await read()
    parseBackup(exportBackup(saved, { getItem: () => null }))
    await page.reload()
    await resume()
    const restored = (await state()).s
    assert.equal(restored.time, saved.flight.time)
    assert.equal(restored.progress, saved.flight.progress)
    assert.equal(restored.phase, saved.flight.phase)
    assert.equal(restored.reveal, saved.flight.reveal)
    assert.deepEqual(restored.matches, saved.flight.matches)
    if (id === 12) assert.deepEqual(restored.formation, saved.flight.formation)
    if (id === 24) {
      const after = await step(6)
      assert.ok(after.s.reveal >= 5 && !after.crash)
      assert.equal(await page.evaluate(() => window.pressure), 1)
      await page.screenshot({ path: folder + '/return.png' })
    }
    now = await step(320)
    for (let tries = 0; now.crash && tries < 3; tries++) {
      await page.waitForFunction(() => !window.flight().crash)
      now = await step(320)
    }
    console.log(m.name, now.panel, now.s.progress, now.s.time, now.s.crashes)
    if (m.flyby) assert.ok(now.s.flybys.some(Boolean))
    if (m.event === 'final') assert.ok(now.s.parked && now.s.speed === 0)
    assert.equal(now.panel, 'complete', m.name)
    if (id === 12) {
      const result = await page.innerText('.complete')
      assert.match(result, /All four pilots are safe/)
      assert.match(result, /In formation \d+%/)
    }
    if (id === 18) assert.ok((await read()).cards.includes('turtle'))
    if (m.figures) assert.ok(now.s.matches.every(Boolean))
    if (id === 24) {
      await page.setViewportSize({ width: 480, height: 270 })
      await page.emulateMedia({ reducedMotion: 'reduce' })
    }
    assert.equal((await read()).records[n].courseVersion, m.courseVersion)
    assert.deepEqual(errors, [])
  }
} finally {
  await browser.close()
  await server.close()
}
