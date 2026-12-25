// Run with node tests/night-browser.js. Use the live app and its normal
// physics ticks, batching ticks between WebGL draws on software renderers.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { storageKey, exportBackup, parseBackup } from '../src/backup.js'
import { launch } from '../src/flight.js'
import { missions } from '../src/world.js'
import { skyVersion } from '../src/weather.js'

const server = await createServer({
  server: { host: '127.0.0.1', port: 0, hmr: false },
  plugins: [{
    name: 'tour-test-pilot',
    enforce: 'pre',
    transform(code, id) {
      // Avoid drawing identical idle frames between batches on SwiftShader.
      if (id.endsWith('/src/view.js')) return code.replace('    shadows(player.position,',
        '    if (!window.draw) return { active, path }; window.draw = false; shadows(player.position,')
      if (!id.endsWith('/src/main.js')) return
      return "import { control } from '/tests/pilot.js'\n" + code
        .replace('function frame(t) {', `window.flight = () => ({s, sky, ready, panel, crash: !!crash})
          function frame(t) {`)
        .replace('const duration = crossing(s) ? dt * crossingSpeed : dt', 'const duration = window.batch || 0; window.batch = 0')
        .replace("if (event === 'phase') {", "if (event === 'phase') { if (window.stopAtPhase) left = 0;")
        .replace('crash.age += dt', 'crash.age += 0.7')
        .replace('const controls = input(step)', 'const controls = window.dive && !s.parked && !s.takeoff ? {lift:-1} : control(s)')
    },
  }],
})
await server.listen()
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
try {
  const folder = 'node_modules/.cache/planes-check/night'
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
    await page.evaluate(([seconds, dive]) => { window.draw = true; window.dive = dive; window.batch = seconds }, [seconds, dive])
    await page.waitForFunction(() => !window.batch || window.flight().panel)
    return state()
  }
  await page.addInitScript(key => {
    if (!sessionStorage.seed) return
    localStorage.setItem(key, sessionStorage.seed)
    delete sessionStorage.seed
  }, storageKey)
  const url = server.resolvedUrls.local[0]
  await page.goto(url)
  await page.waitForSelector('.title')
  const args = process.argv.slice(2)
  let path
  for (const arg of args.length ? args : [34,35,'legacy','link','race',39,36,30,33,32,37,38,31,40,41]) {
    const id = Number(arg) || 35, m = missions[id]
    const phone = [33,36,39,35,37].includes(id)
    await page.setViewportSize(phone ? { width:390, height:844 } : { width:640, height:360 })
    const records = Object.fromEntries(missions.slice(0,id).map(m => [m.id, {stars:1, courseVersion:m.courseVersion}]))
    if (arg === 'legacy') records[34] = {stars:2, courseVersion:2, model:7, time:170}
    const seed = { audio:false, quality:'low', skyVersion, dayTime:400, weatherTime:0, records,
      flight:launch(-1), supplyPath:arg === 'legacy' ? undefined : path }
    if (arg === 'race') records[35] = {stars:1, courseVersion:2, model:7, time:190}
    if (Number(arg) === 35 && path) {
      await page.click('[data-next]')
    } else {
      await page.evaluate(seed => { sessionStorage.seed = JSON.stringify(seed) }, seed)
      await page.reload()
      await page.waitForSelector('.title')
      if (arg === 'link') {
        await page.evaluate(() => { location.hash = 'challenge=flight-35-20000-v3' })
        await page.click('[data-accept]')
      } else if (arg === 'race') {
        await press('m')
        await page.click('[data-choice=challenges]')
        await page.click('[data-race-region="5"]')
        await page.click('[data-race="35"]')
        await page.click('[data-launch="35"]')
      } else {
        await press('m')
        await page.click('[data-choice=tour]')
        if (id === 34) {
          await page.click('[data-chapter="6"]')
          assert.doesNotMatch(await page.innerText('.chapterStory'), /White Shadow|Night shift|Formation/)
          await page.click('[data-chapter="5"]')
        }
        await page.click('[data-launch="' + id + '"]')
        if (id === 30 || id === 36) {
          await page.waitForSelector('#caption')
          await press('Enter')
          await page.waitForSelector('#welcome')
        } else if (id % 6 === 0) await page.click('[data-intro]')
      }
    }
    const start = await state()
    console.log(arg, m.name, start.s.id, start.sky.name, start.sky.hour)
    assert.equal(start.s.id, id)
    assert.equal(start.s.courseVersion, 3)
    assert.equal(start.sky.hour, m.hour)
    assert.equal(start.sky.name, id < 36 ? 'Mist' : 'Clear')
    if (id === 35) assert.deepEqual(start.s.supplyPath, Number(arg) ? path : undefined)
    async function reload() {
      await press('p')
      await page.waitForSelector('.pause')
      const saved = await read()
      parseBackup(exportBackup(saved, {getItem:()=>null}))
      await page.reload()
      await page.waitForSelector('.title')
      await press('Enter')
      await page.waitForFunction(() => !window.flight().panel)
      const restored = (await state()).s
      for (const key of ['id','time','progress','phase','parked','drops','path','supplyPath','held','courseWind'])
        assert.deepEqual(restored[key], saved.flight[key], key)
      if (!restored.parked) await press('Enter')
      await page.waitForFunction(() => !window.flight().ready)
    }
    await press('Enter')
    if (m.runway) {
      assert.ok(start.s.parked)
      await reload()
      console.log('parked checkpoint')
    }
    if (Number(arg)) {
      const failed = await step(55,true)
      assert.equal(failed.s.crashes, 1, m.name)
      await page.waitForFunction(() => !window.flight().crash)
      await press('r')
      await page.waitForFunction(() => window.flight().ready)
      assert.equal((await state()).s.penalty, failed.s.penalty + 4)
      await press('Enter')
    }
    const duration = {30:51,31:38,32:25,33:40,34:26,35:28,36:37,37:27,38:18,39:38,40:45,41:75}[id]
    if (id === 35) {
      await step(2)
      await page.screenshot({path:folder+'/'+arg+'-convoy.png'})
    }
    let now = await step(duration - (id === 35 ? 2 : 0))
    console.log('checkpoint', now.s.time, now.s.progress, now.s.crashes, now.s.phase)
    assert.ok(now.s.progress > 0 && !now.s.done && !now.crash, m.name)
    if (m.drops) assert.ok(now.s.drops.length && now.s.drops.length < m.route.length)
    if (id === 33) assert.doesNotMatch(await page.textContent('#markerText'), /[0-9]/)
    if (id === 38) assert.match(await page.textContent('#hint'), /°/)
    if (phone || m.beams || m.survey || m.boats || m.pacer || m.peel) await page.screenshot({path:folder+'/'+arg+'.png'})
    assert.doesNotMatch(await page.innerText('#hud'), /undefined|NaN/)
    await reload()
    if (m.event === 'cargo' || m.peel) {
      // Inspect the last delivery and the departure before touchdown.
      await page.evaluate(() => { window.stopAtPhase = true })
      now = await step(260)
      assert.equal(now.s.phase, m.event)
      now = await step(1.5)
      await page.screenshot({path:folder+'/'+arg+'-final.png'})
    }
    now = await step(340)
    for (let i=0; now.crash && i<3; i++) {
      await page.waitForFunction(() => !window.flight().crash)
      now = await step(340)
    }
    console.log('finish',arg,now.panel, now.s.progress, now.s.time, now.s.crashes)
    assert.equal(now.panel,'complete',m.name)
    assert.equal(now.s.crashes, Number(arg) ? 1 : 0, m.name)
    if (m.event === 'final') assert.ok(now.s.parked && !now.s.speed)
    const result = await read()
    if (m.arch) assert.ok(result.cards.includes('ice'))
    if (id === 34) {
      path = result.supplyPath
      assert.ok(path.length > 30)
    }
    assert.equal(result.records[id].courseVersion,3)
    assert.deepEqual(errors,[])
  }
} finally {
  await browser.close()
  await server.close()
}
