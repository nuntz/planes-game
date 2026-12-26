// Run with node tests/display-browser.js. Use the live app and its normal
// physics ticks, batching ticks between WebGL draws on software renderers.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { storageKey, exportBackup, parseBackup } from '../src/backup.js'
import { missions } from '../src/world.js'
import { skyVersion } from '../src/weather.js'
import { ending } from '../src/tour.js'
import { tr, setLanguage } from '../src/i18n.js'

const server = await createServer({
  server: { host: '127.0.0.1', port: 0, hmr: false },
  plugins: [{
    name: 'tour-test-pilot',
    enforce: 'pre',
    transform(code, id) {
      if (id.endsWith('/src/view.js'))
        return code.replace('scene.add(...lowGates)', 'scene.add(...lowGates); window.lowGates = lowGates')
      if (!id.endsWith('/src/main.js')) return
      return "import { control } from '/tests/pilot.js'\n" + code
        .replace('function frame(t) {', `window.loadFlight = data => {
            Object.assign(save, { flight: null }, data)
            setLanguage(data.language)
            view.setQuality(data.quality)
            s = data.flight || launch(firstUnfinished())
            ready = true
            crash = draft = null
            mainOrigin = ''
            earned = false
            view.traffic.reset(s)
            open('title')
          }
          window.quality = value => view.setQuality(value)
          window.flight = () => ({
            s, ready, panel, crash: !!crash, earned,
            slots: view.traffic.roundup.filter(p => p.visible).map(p => p.userData.livery),
          })
          function frame(t) {`)
        .replace('const duration = crossing(s) ? dt * crossingSpeed : dt', 'const duration = window.batch || 0; window.batch = 0')
        .replace('crash.age += dt', 'crash.age += 0.7')
        .replace('const controls = input(step)', `const controls = window.dive && !s.parked && !s.takeoff
          ? { lift: -1, boost: true }
          : !window.season && courseFor(s)?.judged ? input(step) : control(s)`)
    },
  }],
})
await server.listen()
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
try {
  const folder = 'node_modules/.cache/planes-check/display'
  await mkdir(folder, { recursive: true })
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  page.setDefaultTimeout(45000)
  const errors = []
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message) })
  page.on('console', m => { if (m.type() === 'error') console.error(m.text().slice(0, 200)) })
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey)
  const state = () => page.evaluate(() => window.flight())
  const press = key => page.keyboard.press(key)
  const click = selector => page.locator(selector).first().evaluate(el => el.click())
  async function step(seconds, dive = false) {
    await page.evaluate(([seconds, dive]) => { window.dive = dive; window.batch = seconds }, [seconds, dive])
    await page.waitForFunction(() => !window.batch || window.flight().panel)
    return state()
  }
  // Exercise the actual keyboard and multitouch combinations, including
  // the first action immediately after a saved figure.
  const cdp = await page.context().newCDPSession(page)
  const devices = process.argv.includes('--devices')
  async function figure(id, index) {
    const key = ['e', 'k', 'u'][index]
    if (devices && id === 44) {
      await page.mouse.move(210, 130)
      if (index) await page.keyboard.down('Alt')
      await page.mouse.wheel(0, index === 1 ? -120 : 120)
      if (index) await page.keyboard.up('Alt')
      await page.waitForFunction(() => document.querySelector('#hint').textContent.includes('Scroll'))
      await step(.05)
    } else if (devices) {
      await page.evaluate(button => {
        window.pressed = button
        navigator.getGamepads = () => [{
          index: 0, mapping: 'standard', axes: [0, 0, 0, 0],
          buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: window.pressed === i })),
        }]
      }, [5, 10, 11][index])
      await page.waitForFunction(key => document.querySelector('#hint').textContent.includes(key), ['RB', 'L3', 'R3'][index])
      await step(.05)
      await page.evaluate(() => { window.pressed = -1 })
    } else if (id === 44) {
      await page.keyboard.down(key)
      await step(.05)
      await page.keyboard.up(key)
    } else {
      const keys = [['KeyE'], ['ShiftLeft', 'KeyE'], ['Space', 'KeyE']][index]
      const points = await page.evaluate(keys => keys.map((code, id) => {
        const box = document.querySelector('[data-key="' + code + '"]').getBoundingClientRect()
        return { id, x: box.x + box.width / 2, y: box.y + box.height / 2 }
      }), keys)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points })
      await step(.05)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    let now = await state()
    assert.equal(now.s.copy, missions[id].figures[index])
    while (now.s.progress === index && !now.crash && now.s.time < 40) now = await step(1)
    assert.ok(now.s.marks[index] > 0)
    return now
  }
  async function resume() {
    await page.waitForSelector('.title')
    await press('Enter')
    await page.waitForFunction(() => window.flight().panel !== 'title')
    if ((await state()).ready) await press('Enter')
    await page.waitForFunction(() => !window.flight().ready)
  }

  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('.title')
  async function skipOpening(id) {
    if (id % 6 === 0) {
      await page.waitForSelector('#opening')
      if (id === 48) {
        await page.waitForSelector('#caption')
        assert.ok(await page.evaluate(() => window.lowGates.every(gate => !gate.visible)))
      }
      await press('Enter')
      await page.waitForSelector('#welcome')
      if (id === 48) assert.ok(await page.evaluate(() => window.lowGates.every(gate => !gate.visible)))
    }
  }
  const args = process.argv.slice(2)
  if (args[0] === '--season') {
    await page.setViewportSize({ width: 420, height: 256 })
    await page.evaluate(() => { window.season = true })
    await press('Enter')
    await skipOpening(0)
    for (const m of missions) {
      if (m.id) {
        await click('[data-next]')
        if (m.id % 6 === 0) {
          assert.equal((await state()).panel, 'tour')
          await click('[data-launch="' + m.id + '"]')
          await skipOpening(m.id)
        }
      }
      assert.equal((await state()).s.id, m.id)
      await press('Enter')
      if (m.id % 6 === 0) {
        await page.evaluate(() => new Promise(requestAnimationFrame))
        console.log('Opening', m.id, await page.innerText('#hint'))
      }
      let now = await step(390)
      for (let attempt = 0; !now.panel && attempt < 4; attempt++) {
        await page.waitForFunction(() => !window.flight().crash)
        await press('r')
        await press('Enter')
        now = await step(390)
      }
      console.log('Finished', m.id, now.panel, now.s.time, now.s.crashes)
      assert.equal(now.panel, m.finale ? 'ending' : 'complete')
      assert.equal(Object.keys((await read()).records).length, m.id + 1)
      assert.deepEqual(errors, [])
    }
  }
  const capture = name => page.screenshot({ path: folder + '/' + name + '.png' })
  async function measure(id, quality) {
    await page.evaluate(q => window.quality(q), quality)
    const result = await page.evaluate(async () => {
      const gl = document.querySelector('#world').getContext('webgl2')
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      const pixel = new Uint8Array(4)
      const samples = []
      for (let i = 0; i < 20; i++) {
        window.batch = 1 / 30
        await new Promise(requestAnimationFrame)
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
        if (i >= 4) samples.push(performance.now())
      }
      return [ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL), 15000 / (samples.at(-1) - samples[0])]
    })
    console.log(id, quality, result)
  }
  const flights = devices ? ['44', '50'] : args.length ? args.filter(arg => arg !== '--season')
    : ['53', '51', '47', '44', '42', '43', '45', '46', '48', '50', '52', '53fr', '53es', '0', '6', '12', '18', '24', '30', '36']
  for (const arg of flights) {
    const id = parseInt(arg)
    const language = arg.slice(2) || 'en', replay = language !== 'en'
    await page.setViewportSize([47,50,51,52,53].includes(id) ? { width: 390, height: 844 } : { width: 420, height: 256 })
    const records = Object.fromEntries(missions.slice(0, replay ? 54 : id).map(m => [m.id, { stars: 1 }]))
    if (replay) records[53] = { stars: 3, courseVersion: 2, time: 225, model: 7 }
    await page.evaluate(seed => window.loadFlight(seed), {
      audio: false, quality: 'low', skyVersion, language, records, tourIntros: [],
    })
    await page.waitForSelector('.title')
    await press('m')
    await click(replay ? '[data-choice=challenges]' : '[data-choice=tour]')
    if (replay) {
      await click('[data-race-region="8"]')
      await click('[data-race="53"]')
    }
    await click('[data-launch="' + id + '"]')
    if (!replay) await skipOpening(id)
    await press('Enter')
    await page.waitForFunction(id => window.flight().s.id === id && !window.flight().ready, id)
    await page.evaluate(() => new Promise(requestAnimationFrame))
    if (id === 48) assert.ok(await page.evaluate(() => window.lowGates.every(gate => gate.visible)))
    console.log('start',arg, (await state()).s.id, await page.innerText('#hint'))
    if (id < 42) {
      const now = await step(320)
      console.log(id,now.panel,now.s.progress,now.s.time,now.s.crashes)
      assert.equal(now.panel,'complete')
      continue
    }
    if (!replay) {
      const failed = await step(55,true)
      assert.equal(failed.s.crashes,1, arg + ' dive ' + failed.s.time)
      await page.waitForFunction(() => !window.flight().crash)
      await press('r')
      assert.equal((await state()).s.penalty,failed.s.penalty+4)
      if (missions[id].figures) await press('Shift+r')
      await press('Enter')
    }
    let now = missions[id].judged ? await figure(id, 0)
      : await step(({42: 38, 43: 52, 45: 71, 46: 45, 47: 54, 48: 7, 51: 39, 52: 77, 53: 65})[id])
    console.log('checkpoint',arg,now.s.progress,now.s.phase,now.s.swapTime,now.s.time,now.s.crashes,now.panel)
    assert.ok(!now.s.done && now.s.progress > 0 && !now.crash)
    if (id === 47 || id === 51) {
      while (now.s.time < 90 && now.s.swapTime == null && now.s.phaseStart == null) now = await step(2)
      const age = now.s.time - (now.s.swapTime ?? now.s.phaseStart)
      if (age < 5.8) now = await step(5.8 - age)
      await capture(arg)
      assert.ok(now.s.swapTime || now.s.swap)
      now = await step(3)
      if (id === 47) assert.equal(now.slots[0], 'silver')
    }
    if (id === 52 || id === 53 && !replay) {
      await capture(arg+'-approach')
      assert.equal(now.slots.length, missions[id].escorts)
      assert.ok(id === 52 ? now.s.progress >= 5 : now.s.phase === 'final')
      await measure(id, 'low')
      await measure(id, 'auto')
    }
    assert.doesNotMatch(await page.innerText('#hud'),/undefined|NaN/)
    await press('p')
    await page.waitForSelector('.pause')
    const saved = await read()
    parseBackup(exportBackup(saved,{getItem: () => null}))
    await page.reload()
    await resume()
    const restored = (await state()).s
    for (const key of ['progress','time','phase','formation','swap','swapTime','marks','beats','drops'])
      assert.deepEqual(restored[key],saved.flight[key],key)
    if (missions[id].judged) {
      await figure(id, 1)
      now = await figure(id, 2)
    } else now = await step(330)
    console.log('finish',arg,now.panel,now.s.progress,now.s.time,now.s.crashes,now.earned)
    if (id === 53) {
      assert.ok(now.s.parked && !now.s.speed)
      assert.equal(now.panel,'ending')
      assert.equal(now.earned,!replay)
      assert.equal(now.slots[0], 'silver')
      setLanguage(language)
      assert.equal(await page.innerText('.ending p'),tr(ending))
      await capture('ending-'+language)
      const after = await read()
      parseBackup(exportBackup(after,{getItem: () => null}))
      if (replay) assert.deepEqual(after.records[53].previous,records[53])
      await page.reload()
      await resume()
      assert.equal((await state()).panel,'ending')
      assert.deepEqual((await read()).records,after.records)
      await click('[data-ending]')
      assert.equal((await read()).flight,null)
    }
    assert.equal((await state()).panel,'complete')
    assert.equal((await read()).records[id].courseVersion,3)
    assert.deepEqual(errors,[])
  }
} finally {
  await browser.close()
  await server.close()
}
