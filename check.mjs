import { chromium, webkit, devices } from 'playwright'
import assert from 'node:assert/strict'
import { storageKey } from './src/backup.js'
const french = process.argv.includes('french')
const delivery = process.argv.includes('delivery')
const ipad = process.argv.includes('ipad')
const fps = process.argv.includes('fps')
const hardware = fps || process.argv.includes('gpu')
const args = hardware ? ['--enable-gpu'] : ['--enable-unsafe-swiftshader']
if (fps && process.argv.includes('--uncapped')) args.push('--disable-frame-rate-limit', '--disable-gpu-vsync')
if (hardware && process.platform === 'linux')
  args.push('--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface')
const b = ipad ? await webkit.launch() : await chromium.launch({ args })
try {
  const errors = []
  const p = await b.newPage(
    ipad
      ? devices['iPad Pro 11 landscape']
      : { locale: french ? 'fr-CA' : 'en-US', viewport: { width: 1440, height: 900 }, hasTouch: ['touch', 'menus', 'free', 'tour', 'thermal'].some(mode => process.argv.includes(mode)) },
  )
  // Software rendering on a hosted runner can take seconds per full-size frame.
  if (process.env.GITHUB_ACTIONS) p.setDefaultTimeout(90000)
  p.on('response', (r) => {
    if (r.status() >= 400) console.log(r.status(), r.url())
  })
  p.on('pageerror', (e) => {
    errors.push(e)
    console.log(e)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text())
      console.log(m.text().slice(0, 700))
    }
  })
  const local = process.argv.includes('dev')
  const live = process.argv.includes('live')
  if (ipad && !local && !live) {
    await p.route('https://game.test/', (route) => route.fulfill({ path: 'dist/AzureAirClub.html' }))
  } else if (!local && !live) await p.context().setOffline(true)
  const url = live
    ? 'https://azureair.club/'
    : local
      ? 'http://localhost:5173'
      : ipad
        ? 'https://game.test/'
        : new URL('dist/AzureAirClub.html', import.meta.url).href
  if (process.argv.includes('clouds') || process.argv.includes('all')) await checkCloudOcclusion(p)
  if (process.argv.includes('effects') || process.argv.includes('all')) {
    const results = await renderTest(p, 'cockpit-rain')
    console.table(results)
    for (const { panel, glass, error } of results) {
      assert.equal(error, 0)
      assert.ok(glass > 0, 'no droplets on the canopy')
      assert.equal(panel, 0, 'droplets changed the instrument panel')
    }
  }
  if (process.argv.includes('water') || process.argv.includes('all')) {
    const { far, ahead, glints, error } = await renderTest(p, 'water')
    console.log('Water', { far, ahead, glints })
    assert.equal(error, 0)
    assert.ok(far < 2 && ahead < 3, 'distant water flickers under subpixel camera motion')
    assert.ok(glints > 100, 'nearby water lost its glints')
  }
  if (process.argv.includes('audio')) await checkEngines(p)
  if (fps) await (await import('./tests/fps.js')).default(p, url)
  else await checks(p, url)
  assert.deepEqual(errors, [])
  console.log('Browser checks passed')
} finally {
  await b.close()
}

async function checks(p, url) {
  const tour = process.argv.includes('tour'), menus = process.argv.includes('menus')
  // Flight checks start at the launch prompt. Tour and menu checks exercise
  // the actual first visit with empty storage.
  const setup = !tour && !menus && await p.addInitScript(key => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ tourIntros: [0] }))
  }, storageKey)
  const r = await p.goto(url)
  if (setup) await setup.dispose()
  assert.ok(r.ok())
  await p.waitForSelector('.title [data-continue]')
  if (menus) return (await import('./tests/menus-browser.js')).default(p, url)
  if (tour) return (await import('./tests/tour-browser.js')).default(p)
  await p.keyboard.press('Enter')
  await p.waitForSelector('#count:text("0 / 8")')
  if (process.argv.includes('free')) return (await import('./tests/free-browser.js')).default(p)
  if (process.argv.includes('thermal')) return (await import('./tests/thermal-browser.js')).default(p)
  const localShots = delivery || french || process.argv.includes('clouds')
  if (localShots) {
    const { mkdir } = await import('node:fs/promises')
    await mkdir('node_modules/.cache/planes-check', { recursive: true })
  }
  const shot = async (name) => {
    await p.waitForTimeout(450)
    await p.screenshot({ path: (localShots ? 'node_modules/.cache/planes-check/' : '/tmp/') + name + '.jpg', quality: 91 })
  }
  await shot('game')
  if (process.argv.includes('platform')) await (await import('./tests/platform-browser.js')).default(p, shot)
  if (french) await (await import('./tests/french-browser.js')).default(p, shot)
  if (process.argv.includes('school')) await (await import('./tests/school-browser.js')).default(p, shot)
  if (process.argv.includes('career')) await (await import('./tests/career-browser.js')).default(p, shot)
  if (delivery) await (await import('./tests/delivery-browser.js')).default(p, shot)
  if (process.argv.includes('coast')) await (await import('./tests/coast.js')).default(p, shot)
  if (process.argv.includes('landmarks')) await (await import('./tests/coast.js')).default(p, shot, true)
  if (process.argv.includes('explore')) await (await import('./tests/explore.js')).default(p, shot)
  if (process.argv.includes('weather')) await (await import('./tests/weather.js')).default(p, shot)
  if (process.argv.includes('effects')) await (await import('./tests/effects-browser.js')).default(p, shot)
  if (process.argv.includes('beacon')) await (await import('./tests/beacon-browser.js')).default(p, shot)
  if (process.argv.includes('shadows')) await (await import('./tests/shadows-browser.js')).default(p, shot)
  if (process.argv.includes('scenery')) await (await import('./tests/scenery.js')).default(p, shot)
  for (const kind of ['landscapes', 'houses', 'transport', 'network', 'streets', 'clouds']) {
    if (process.argv.includes(kind)) await (await import('./tests/landscapes.js')).default(p, shot, kind)
  }
  if (process.argv.includes('audio')) await (await import('./tests/audio.js')).default(p)
  if (process.argv.includes('reactions')) await (await import('./tests/reactions-browser.js')).default(p, shot)
  if (process.argv.includes('inputs')) await (await import('./tests/input-browser.js')).default(p, shot)
  if (process.argv.includes('dynamics')) await (await import('./tests/dynamics-browser.js')).default(p, shot)
  if (process.argv.includes('keyboard')) await (await import('./tests/keyboard.js')).default(p)
  if (process.argv.includes('all')) await (await import('./tests/browser.js')).default(p, shot)
  if (process.argv.includes('studio')) await (await import('./tests/studio-browser.js')).default(p, shot)
  if (process.argv.includes('blur')) await (await import('./tests/blur-browser.js')).default(p, shot)
  if (process.argv.includes('race')) await (await import('./tests/race-browser.js')).default(p, shot)
  if (process.argv.includes('reward')) await (await import('./tests/reward.js')).default(p, shot)
  if (process.argv.includes('collision')) await (await import('./tests/collisions.js')).default(p, shot)
  if (process.argv.includes('flyby')) await (await import('./tests/flyby-browser.js')).default(p, shot)
  if (process.argv.includes('traffic')) await (await import('./tests/traffic-browser.js')).default(p, shot)
  if (process.argv.includes('obstacles'))
    await (await import('./tests/obstacles-browser.js')).default(p, shot)
  if (process.argv.includes('gear')) await (await import('./tests/gear-browser.js')).default(p, shot)
  if (process.argv.includes('landing')) await (await import('./tests/landing.js')).default(p, shot)
}

async function renderTest(page, name) {
  const { build } = await import('vite')
  const [{ output }] = await build({
    logLevel: 'error',
    build: {
      write: false,
      lib: { entry: `tests/${name}.js`, name: 'renderTest', formats: ['iife'] },
    },
  })
  return page.evaluate(output[0].code + '\nrenderTest()')
}

async function checkEngines(page) {
  const { results, peak } = await renderTest(page, 'engines')
  console.log('Engine renders', results.length, 'peak', peak)
  assert.ok(peak < 1)
  const sample = (name, mode = 'cruise') => results.find((r) => r.name === name && r.mode === mode)
  // Rounded RMS levels in dBFS from the original mix with wind at 48 kHz.
  const reference = {
    prop: { idle: -34.5, cruise: -32.6, boost: -31.2 },
    jet: { idle: -41, cruise: -34.1, boost: -30.1 },
    glider: { idle: -59, cruise: -47.8, boost: -43.6 },
  }
  for (const { name, mode, db, propulsion } of results) {
    const label = name + ' ' + mode + ' ' + db.toFixed(1) + ' dB'
    assert.ok(Math.abs(db - (reference[propulsion][mode] ?? reference[propulsion].cruise)) < 2, label)
  }
  for (const flight of ['assisted', 'manual']) {
    for (const name of ['Firefly', 'Typhoon', 'Cyclone']) {
      const hz = (path) => sample(name, flight + ' ' + path).hz
      const climb = hz('climb'), level = hz('level'), dive = hz('dive')
      const label = `${name} ${flight} climb/level/dive ${climb}/${level}/${dive} Hz`
      const spread = Math.max(climb, level, dive) - Math.min(climb, level, dive)
      if (name === 'Firefly') assert.ok(climb < level * 0.96 && dive > level * 1.04, label)
      else if (name === 'Typhoon') assert.ok(spread < level * 0.05, label)
      else if (flight === 'assisted') assert.ok(climb > level * 1.04 && dive < level * 0.96, label)
      else assert.ok(spread < level * 0.01, label)
    }
  }
  // These four biplanes have different engines despite their common frame.
  assert.ok(sample('Rocket').hz > sample('Sunbeam').hz * 1.25)
  assert.ok(sample('Sunbeam').high > sample('Wren').high)
  assert.ok(sample('Typhoon', 'boost').hz < sample('Typhoon', 'idle').hz * 1.2)
  assert.ok(sample('Cyclone', 'idle').hz > sample('Raven', 'idle').hz)
  assert.ok(sample('Cyclone').high > sample('Marlin').high)
  assert.ok(sample('Gull').high > sample('Peregrine').high)
}

async function checkCloudOcclusion(page) {
  const results = await renderTest(page, 'cloud-occlusion')
  console.table(results)
  for (const { leaks, visible, foreground, error } of results) {
    assert.equal(error, 0)
    assert.ok(visible > 0 && foreground > 0, 'both distant clouds and foreground fog should be visible')
    assert.equal(leaks, 0, 'a cloud behind the peak changed its pixels')
  }
}
