import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { storageKey } from '../src/backup.js'
import { launch, advance } from '../src/flight.js'
import { ghostKey, goldTime, modelFor, recordPose } from '../src/racing.js'
import { openings } from '../src/openings.js'
import { chapters, closings, ending } from '../src/tour.js'
import { fr } from '../src/fr.js'
import { es } from '../src/es.js'
import { dayLength } from '../src/weather.js'
import { missions } from '../src/world.js'
import { control } from './pilot.js'

function approach(id) {
  const s = launch(id)
  while (s.time < 300) {
    recordPose(s)
    const before = { ...s, centers: s.centers?.slice(), splits: s.splits?.slice() }
    advance(s, control(s), 1 / 60)
    if (s.done) return before
  }
  assert.fail('Failed to reach final gate')
}

const records = count => Object.fromEntries(missions.slice(0, count).map(m => [m.id, {
  model: modelFor(false), stars: m.id % 3 ? 2 : 3, time: goldTime(m) + (m.id % 3 ? 5.4 : -1.2),
}]))

const captionStyle = (page, selector) => page.locator(selector).evaluate(el => {
  const { font, color, background, padding, borderRadius, textAlign } = getComputedStyle(el)
  return { font, color, background, padding, borderRadius, textAlign, bottom: el.getBoundingClientRect().bottom }
})

export default async function tour(page) {
  page.setDefaultTimeout(90000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const folder = 'node_modules/.cache/planes-check/tour'
  await mkdir(folder, { recursive: true })
  const desktop = { width: 1440, height: 900 }, phone = { width: 390, height: 844 }
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey)
  const press = key => page.keyboard.press(key)
  const click = selector => page.click(selector)
  const visible = selector => page.waitForSelector(selector)
  const text = selector => page.innerText(selector)
  const fit = async () => {
    const overflow = await page.locator('#overlay, #overlay *').evaluateAll(nodes => nodes
      .filter(n => n.clientWidth && n.scrollWidth > n.clientWidth + 2).map(n => n.outerHTML.slice(0, 110)))
    assert.deepEqual(overflow, [])
    assert.doesNotMatch(await text('#overlay'), /undefined|NaN|\{\w+\}/)
  }
  async function capture(name, focus) {
    await page.evaluate(() => document.fonts.ready)
    for (const size of [desktop, phone]) {
      await page.setViewportSize(size)
      const path = folder + '/' + name + '-' + size.width + 'x' + size.height
      await fit()
      if (await page.isVisible('.regionTabs')) {
        const grid = await page.locator('.regionTabs').evaluate(el => ({
          columns: getComputedStyle(el).gridTemplateColumns.split(' ').length,
          widths: [...el.children].map(button => button.offsetWidth),
        }))
        assert.equal(grid.columns, size === phone || [2, 4].includes(grid.widths.length) ? 2 : 3)
        assert.ok(Math.max(...grid.widths) - Math.min(...grid.widths) <= 1)
      }
      await page.locator('#overlay').evaluate(el => { el.scrollTop = 0 })
      if (size === phone && focus)
        await page.locator(focus).evaluate(el => el.scrollIntoView({ block: 'center' }))
      await page.screenshot({ path: path + '.png', animations: 'disabled' })
      if (size === phone && !focus && await page.isVisible('.campaign')) {
        await page.locator('#overlay').evaluate(el => { el.scrollTop = el.scrollHeight })
        await page.screenshot({ path: path + '-details.png', animations: 'disabled' })
      }
    }
    await page.setViewportSize(desktop)
  }

  await page.addInitScript(key => {
    if (location.protocol === 'about:' || !sessionStorage.tourTest) return
    localStorage.setItem(key, sessionStorage.tourTest)
    delete sessionStorage.tourTest
  }, storageKey)
  async function seed(state, key = 'm') {
    await page.evaluate(save => { sessionStorage.tourTest = JSON.stringify(save) }, {
      audio: false, quality: 'low', courier: { coins: 340, completed: 8 }, ...state,
    })
    await page.reload()
    await visible('.title')
    await press(key)
    // Continue holds a plane in the air until the player takes over.
    if (key === 'Enter' && !state.flight?.parked && await page.isHidden('#overlay')) await press(key)
  }

  await press('m')
  await press('ArrowDown')
  await press('Enter')
  await visible('.tour')
  const story = () => page.locator('.chapterStory .storyCaption').allTextContents()
  assert.deepEqual(await story(), [chapters[0][1]])
  assert.ok((await text('.radio .storyCaption')).includes(chapters[0][2]))
  assert.equal((await read()).tourIntros, undefined)
  assert.equal(await page.locator('.chapters .locked').count(), 8)
  assert.ok(await page.isVisible('.tour footer .keyboardHint'))
  assert.ok(await page.isHidden('.tour [data-attack]'))
  assert.equal(await page.getByRole('button', { name: /Sunset Keys.*Locked/ }).count(), 1)
  assert.equal(await page.locator('.flightRows .locked').count(), 5)
  await visible('[data-launch="0"]:focus, [data-chapter="0"]:focus')
  await press('ArrowDown')
  assert.ok(await page.isVisible('.tour footer .keyboardHint'))
  assert.match(await text('.chapterStory'), /Finish chapter 1/)
  assert.ok(await page.isHidden('[data-watch]'))
  assert.ok(!(await text('.chapterStory')).includes(chapters[1][1]))
  assert.equal(await page.locator('[data-launch]').count(), 0)
  await press('ArrowUp')
  await press('ArrowRight')
  await visible('[data-watch]:focus')
  await press('ArrowLeft')
  await visible('[data-chapter="0"]:focus')
  await press('Enter')
  await visible('#caption')
  assert.equal(await text('#caption'), openings[0][0].caption)
  const narration = await captionStyle(page, '#caption')
  assert.equal(await text('#skip'), 'Any key to skip')
  assert.ok(await page.isHidden('#hud'))
  assert.equal((await read()).flight.time, 0)
  await press('Escape')
  await visible('#welcome')
  assert.deepEqual(await captionStyle(page, '#welcome'), narration)
  assert.ok((await text('#welcome')).includes(chapters[0][2]))
  assert.equal(await page.textContent('#depart span'), 'Press Enter to start')
  await press('Enter')
  await visible('#clock')
  assert.deepEqual((await read()).tourIntros, [0])
  await press('h')
  await click('[data-select="55"]')
  await click('.hangar [data-panel=tour]')
  await visible('[data-launch="0"]')
  assert.equal((await read()).flight.id, 0)
  const checkpoint = await read()
  await click('[data-watch]')
  await visible('#caption')
  await page.tap('#opening')
  await visible('[data-watch]:focus')
  assert.deepEqual(await read(), checkpoint)
  await click('[data-launch="0"]')
  await visible('#launch')
  assert.deepEqual((await read()).tourIntros, [0])

  await checkOpening(page, folder, read, desktop, phone)
  await seed({ flight: approach(0), records: {} }, 'Enter')
  assert.equal((await read()).tourIntros, undefined)
  await visible('[data-next]')
  assert.match(await text('[data-next]'), /Next flight · Bay Patrol/)
  assert.ok((await text('.complete .storyCaption')).includes(chapters[0][3]))
  assert.ok(!(await text('.complete')).includes(closings[0]))
  assert.ok((await read()).records[0].stars > 0)
  await click('.complete [data-panel=tour]')
  await visible('[data-launch="1"]')
  await seed({ flight: approach(5), records: records(5), tourIntros: [0] }, 'Enter')
  await visible('.complete')
  assert.match(await text('.complete h1'), /chapter complete/i)
  assert.equal((await text('.complete .primary')).trim(), 'Continue')
  assert.ok((await text('.complete .storyCaption')).includes(closings[0]))
  assert.doesNotMatch(await text('.complete'), /Trade Winds|Next flight/i)
  await capture('chapter-complete')
  await click('[data-next]')
  await visible('[data-launch="6"]')
  assert.deepEqual(await story(), [chapters[1][1]])
  await click('[data-chapter="0"]')
  assert.deepEqual(await story(), [chapters[0][1], closings[0]])
  await click('.chapters [data-chapter="1"]')
  await click('[data-panel=flightSky]')
  await click('[data-hour="0"]')
  await click('.flightSky .primary')
  await click('[data-launch="6"]')
  await visible('#caption')
  assert.equal(await text('#caption'), openings[1][0].caption)
  await press('Escape')
  await visible('#welcome')
  assert.ok((await text('#welcome')).includes(chapters[1][2]))
  assert.equal(await page.textContent('#depart span'), 'Press Enter to start')
  assert.ok(await page.isHidden('#hud'))
  const launched = await read()
  assert.equal(launched.flight.id, 6)
  assert.equal(launched.flight.time, 0)
  assert.equal(launched.flight.trace, undefined)
  assert.equal(launched.flight.plane, 8)
  assert.equal(launched.dayTime, 0)
  assert.deepEqual(launched.tourIntros, [0, 1])

  // An existing save that saw the old card still goes straight to launch.
  await seed({ records: records(6), tourIntros: [0, 1] })
  await click('[data-choice=tour]')
  await click('[data-launch="6"]')
  await visible('#launch')
  assert.deepEqual((await read()).tourIntros, [0, 1])

  // Reaching Emerald Reach unlocks a replay for players who saw its old card.
  await seed({ records: records(12), tourIntros: [0, 1, 2] })
  await click('[data-choice=tour]')
  await visible('[data-watch]')
  await click('[data-launch="12"]')
  await visible('#launch')
  assert.deepEqual((await read()).tourIntros, [0, 1, 2])

  // Even a gap before the sixth flight can be the last record in the Tour.
  const gap = records(54)
  delete gap[0]
  await seed({ records: gap, flight: approach(0) }, 'Enter')
  await visible('.complete')
  assert.ok((await text('.complete')).includes(closings[0]))
  await click('[data-next]')
  await visible('.tour')
  assert.deepEqual(await story(), [chapters[8][1], ending])

  await seed({ records: records(21), visited: [0, 1, 2, 4, 7], tourIntros: [0, 1, 2] })
  await click('[data-choice=tour]')
  await visible('[data-launch="21"]')
  assert.deepEqual(await story(), [chapters[3][1]])
  assert.doesNotMatch(await text('.tour'), /★|Gold time|Ghost/)
  await capture('tour')
  await page.setViewportSize({ width: 768, height: 1024 })
  await fit()
  assert.ok(await page.locator('.chapters').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight))
  await page.setViewportSize(desktop)
  await click('.tour [data-panel=hangar]')
  await click('[data-select="2"]')
  await click('[data-plane="2"]')
  await click('[data-panel=flightSky]')
  await click('[data-hour="0"]')
  await click('.flightSky .primary')
  await click('[data-launch]')
  await visible('#launch')
  assert.deepEqual((await read()).tourIntros, [0, 1, 2])
  assert.equal((await read()).flight.plane, 2)
  assert.equal((await read()).dayTime, 0)
  await click('nav [data-panel=tour]')
  await visible('[data-launch="21"]')

  const past = records(21)
  delete past[4]
  delete past[5]
  const airshow = approach(2)
  past[2].time = airshow.time
  await page.evaluate(({ key, frames, time }) => localStorage.setItem(key, JSON.stringify({ time, frames })),
    { key: ghostKey(2), frames: airshow.trace.frames, time: airshow.time })
  await seed({ records: past, flybyBest: 1240, flybyBestStreak: 4 })
  await click('[data-choice=tour]')
  await visible('[data-launch="4"]')
  await click('[data-attack]')
  await click('[data-race="2"]')
  await visible('[data-launch="2"]')
  await visible('[data-replay="2"]')
  assert.match(await text('[data-ghost]'), /My best/)
  await capture('challenges-open')
  await press('ArrowRight')
  await visible('[data-race="6"]:focus')
  await press('ArrowLeft')
  await visible('[data-race="0"]:focus')
  await page.tap('[data-race="4"]')
  assert.equal(await page.locator('[data-launch]').count(), 0)
  assert.equal(await text('#raceUnlock'), 'Finish in the Tour')
  assert.equal(await page.locator('.timeAttack .locked[aria-describedby="raceUnlock"]').count(), 2)
  await capture('challenges-locked')
  await click('.flightDetail [data-panel=tour]')
  await visible('[data-launch="4"]')
  assert.deepEqual((await read()).records, past)
  await click('[data-attack]')
  await click('[data-paste]')
  await click('[data-check-link]')
  assert.match(await text('#linkError'), /Paste.*Copy challenge link/)
  assert.ok(await page.isVisible('#challengeLink:focus'))
  await page.fill('#challengeLink', 'not a link')
  await press('Enter')
  assert.match(await text('#linkError'), /Invalid/)
  await page.fill('#challengeLink', 'https://azureair.club/#challenge=flight-50-4021')
  await click('[data-check-link]')
  await click('[data-accept]')
  assert.equal((await read()).flight.id, 50)
  assert.equal((await read()).flight.targetTime, 4021)
  await press('p')
  await click('.pause [data-panel=main]')
  await click('[data-choice=challenges]')
  await click('[data-event=run]')
  assert.equal(await page.locator('.challenges .primary').count(), 1)
  assert.equal(await page.locator('.challenges .replaces').count(), 1)
  await click('[data-run]')
  await visible('#title:text("Flyby Run")')

  // Earlier chapters still gate the story even if a friend link earned a plane.
  const skipped = { ...records(18), 30: records(31)[30] }
  await seed({ records: skipped, tourIntros: [0, 1, 2, 3] })
  await click('[data-choice=tour]')
  await click('.chapters [data-chapter="5"]')
  assert.match(await text('.chapters [data-chapter="5"]'), /Locked[\s\S]*1 \/ 6/)
  assert.match(await text('.chapterStory'), /Finish chapter 5 to open this part of the story/)
  for (const line of [...chapters[5], closings[5]]) assert.ok(!(await text('.tour')).includes(line))
  assert.equal(await page.locator('.radio, [data-watch]').count(), 0)
  assert.equal(await page.locator('.flightRows .cleared').count(), 1)
  assert.equal(await page.locator('.flightRows .flightRow').count(), 1)
  await capture('unreached', '.chapterStory h2')
  await click('[data-attack]')
  await visible('[data-launch="30"]')
  assert.deepEqual((await read()).records, skipped)
  assert.ok(!(await read()).tourIntros.includes(5))
  await capture('replay-unreached', '.timeAttack')
  await seed({ records: records(31) })
  await click('[data-choice=tour]')
  await visible('[data-launch="31"]')
  assert.deepEqual(await story(), [chapters[5][1]])

  for (const language of ['en', 'fr', 'es']) {
    for (const count of [1, 5, 9]) {
      const scores = records(count * 6)
      scores[0] = { model: modelFor(false), stars: 1, time: goldTime(missions[0]) * 1.6 }
      scores[2] = { model: modelFor(false), stars: 3, time: goldTime(missions[2]) - 1 }
      await seed({ records: scores, language })
      await click('[data-choice=challenges]')
      const tabs = page.locator('[data-race-region]')
      assert.equal(await tabs.count(), count === 1 ? 0 : count)
      assert.equal((await page.textContent('.challenges .keyboardHint')).includes('← →'), count > 1)
      if (count === 1) {
        const region = { en: 'Azure Bay', fr: 'Baie d’Azur', es: 'Bahía Azul' }
        assert.ok((await page.textContent('.raceHeading')).includes(region[language]))
      }
      assert.ok(await page.isHidden('#raceUnlock'))
      const ratings = page.locator('.timeAttack .stars')
      for (let i = 0; i < 3; i++) {
        const row = ratings.nth(i)
        assert.equal(await row.locator('span').count(), 3)
        assert.equal(await row.locator('.lit').count(), i + 1)
        if (language === 'en') assert.equal(await row.getAttribute('aria-label'), (i + 1) + ' out of 3 stars')
      }
      const colors = await ratings.first().locator('span').evaluateAll(nodes => nodes.map(el => getComputedStyle(el).color))
      assert.notEqual(colors[0], colors[1])
      await capture('regions-' + language + '-' + count, '.timeAttack')
      if (count === 5) {
        await tabs.nth(2).focus()
        await press('ArrowRight')
        assert.ok(await page.isVisible('[data-race-region="3"]:focus'))
        await press('ArrowLeft')
        assert.ok(await page.isVisible('[data-race-region="2"]:focus'))
      }
    }
  }

  await seed({ records: { 0: { model: modelFor(false), stars: 1, time: 140 } } })
  await click('[data-choice=challenges]')
  await click('[data-ghost]')
  await click('[data-launch="0"]')
  const race = await read()
  assert.ok(race.flight.attack)
  assert.equal(race.pace, 'off')
  await seed({ ...race, flight: { ...approach(0), attack: true } }, 'Enter')
  await visible('.complete [data-share]')
  const best = (await read()).records[0]
  assert.ok(best.time < 140 && best.stars > 1)
  await click('[data-attack]')
  await click('[data-replay="0"]')
  await visible('#studio .timeline')
  await press('Escape')
  await visible('.challenges')

  await seed({ flight: approach(53), records: records(53) }, 'Enter')
  await visible('.ending')
  assert.equal(await text('.ending .storyCaption.glass'), ending)
  await capture('ending')
  await click('[data-ending]')
  assert.match(await text('.complete h1'), /tour complete/i)
  assert.ok(!(await text('.complete')).includes(ending))
  await click('.complete [data-panel=tour]')
  assert.deepEqual(await story(), [chapters[8][1], ending])
  assert.equal(await page.locator('.chapters .cleared').count(), 9)
  assert.equal(await page.locator('[data-launch]').count(), 0)

  // A pre-Tour save on a locked course cannot resume or restart it.
  await seed({ records: {}, flight: launch(35), tourIntros: [0] }, 'Enter')
  await visible('[data-launch="0"]')
  await press('Shift+r')
  await visible('[data-launch="0"]')
  await press('Escape')
  await visible('.main')

  await page.setViewportSize(phone)
  for (const [language, lang] of Object.entries({ fr, es })) {
    await seed({ records: records(11), flight: approach(11), language }, 'Enter')
    await visible('.complete')
    assert.ok((await text('.complete')).includes(lang[closings[1]]))
    assert.equal((await text('.complete .primary')).trim(), lang.Continue)
    await capture('chapter-complete-' + language)
    await page.setViewportSize(phone)
    await page.tap('[data-next]')
    assert.deepEqual(await story(), [lang[chapters[2][1]]])
    if (language === 'es') {
      await page.tap('[data-panel=flightSky]')
      await page.tap('[data-hour="18"]')
      await page.tap('[data-weather="0"]')
      await page.tap('.flightSky .primary')
    }
    await page.tap('[data-launch="12"]')
    await visible('#chapterTitle')
    assert.equal(await text('#chapterTitle'), lang['Chapter {n}'].replace('{n}', 3) + '\n' + lang[chapters[2][0]])
    await visible('#caption')
    assert.equal(await text('#caption'), lang[openings[2][0].caption])
    await page.tap('#opening')
    await visible('#welcome')
    assert.ok((await text('#welcome')).includes(lang[chapters[2][2]]))
    assert.equal(await page.textContent('#depart span'), lang['Tap to start'])
    const launched = await read()
    assert.equal(launched.flight.id, 12)
    assert.equal(launched.flight.time, 0)
    assert.equal(launched.flight.trace, undefined)
    assert.ok(launched.tourIntros.includes(2))
    if (language === 'es') {
      assert.equal(launched.weatherTime, 0)
      assert.equal(launched.dayTime, dayLength * 18 / 24)
    }
    await page.tap('#depart')
    await visible('#clock')

    await seed({ records: records(51), language })
    await page.tap('[data-choice=tour]')
    await fit()
    assert.ok(await page.isHidden('.tour footer'))
    const launchBox = await page.locator('.flightDetail .primary').boundingBox()
    assert.ok(launchBox.y >= 0 && launchBox.y + launchBox.height <= phone.height)
    assert.doesNotMatch(await text('.tour'), /Chapters|Locked|Start flight|Next flight|Formation is waiting/i)
    await page.tap('[data-attack]')
    await fit()
    assert.doesNotMatch(await text('.challenges'), /Time attack|Start run|Gold time|Finish in the Tour|Paste a challenge link/i)
    await page.tap('[data-race="53"]')
    await fit()
    assert.doesNotMatch(await text('.flightDetail'), /Finish this flight/)
  }
}

const seenBefore = chapter => chapter ? Array.from({ length: chapter }, (_, i) => i) : undefined

// Step only the browser clock. The production scene, camera, save and input
// handlers run unchanged even on a renderer slower than a single caption.
async function checkOpening(page, folder, read, desktop, phone) {
  await page.addInitScript(key => {
    if (location.protocol === 'about:' || !sessionStorage.openingTest) return
    const seed = sessionStorage.openingTest
    delete sessionStorage.openingTest
    if (seed === 'empty') localStorage.clear()
    else if (seed !== 'reload') localStorage.setItem(key, seed)
    const request = requestAnimationFrame.bind(window)
    let stamp = 1000
    const queue = []
    window.requestAnimationFrame = fn => document.getElementById('hud') ? queue.push(fn) : request(fn)
    window.draw = ms => {
      stamp += ms
      for (const fn of queue.splice(0)) fn(stamp)
      return new Promise(resolve => request(() => request(() => resolve())))
    }
  }, storageKey)
  const draw = ms => page.evaluate(ms => window.draw(ms), ms)
  const url = page.url()
  async function load(seed) {
    await page.evaluate(seed => { sessionStorage.openingTest = seed }, seed)
    if (seed === 'reload') await page.reload()
    else {
      // Release the previous WebGL world before allocating the next one.
      // Keep actual reloads for the saved-flight checks below.
      await page.goto('about:blank')
      await page.requestGC()
      await page.goto(url)
    }
    await page.waitForSelector('#hud', { state: 'attached' })
    await draw(0)
    await page.waitForSelector('.title [data-continue]')
  }
  await checkContinue(page, load, draw, read)
  for (const chapter of chapters.keys()) {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await checkScene(chapter)
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize(desktop)

  async function checkScene(chapter) {
    await page.setViewportSize(desktop)
    const id = chapter * 6
    const prefix = chapter ? 'opening-' + (chapter + 1) + '-fr-' : 'opening-fr-'
    await load(JSON.stringify({ records: records(id), tourIntros: seenBefore(chapter), quality: 'high', language: 'fr', audio: false }))
    await page.evaluate(() => document.fonts.ready)
    await page.keyboard.press('m')
    await page.click('[data-choice=tour]')
    const checkpoint = await read()
    await page.click('[data-watch]')
    await draw(0)
    await firstShot(page, draw, chapter, fr)
    const still = await page.screenshot()
    await draw(2000)
    assert.ok(still.equals(await page.screenshot()), 'the reduced-motion frame moved')
    await draw(13000)
    await page.waitForSelector('[data-watch]:focus')
    assert.deepEqual(await read(), checkpoint)

    await page.emulateMedia({ reducedMotion: 'no-preference' })
    let lastCaption
    const sizes = [desktop, { width: phone.height, height: phone.width }, { width: 320, height: 568 }, phone]
    for (const size of sizes) {
      await page.setViewportSize(size)
      await draw(0)
      if (size === phone) await page.tap('[data-launch="' + id + '"]')
      else await page.click('[data-watch]')
      await draw(0)
      const before = await read()
      assert.equal(before.flight.time, 0)
      assert.equal(before.flight.trace, undefined)
      assert.equal(await page.innerText('#skip'), fr[size === phone ? 'Tap to skip' : 'Click to skip'])
      await firstShot(page, draw, chapter, fr, folder + '/' + prefix + 'title-' + size.width + 'x' + size.height + '.png')
      let step = 0
      for (const [i, shot] of openings[chapter].entries()) {
        await draw(step + shot.seconds * 500)
        step = shot.seconds * 500
        assert.ok(await page.isHidden('#hud') && await page.isHidden('#overlay'))
        assert.equal(await page.innerText('#caption'), fr[shot.caption])
        const box = await page.locator('#caption').boundingBox()
        assert.ok(box.x >= 0 && box.x + box.width <= size.width && box.y > size.height * .67)
        await page.screenshot({ path: folder + '/' + prefix + (i + 1) + '-' + size.width + 'x' + size.height + '.png', animations: 'disabled' })
      }
      assert.deepEqual(await read(), before)
      lastCaption = await captionStyle(page, '#caption')
      await draw(step + 50)
      if (size !== phone) {
        await page.waitForSelector('[data-watch]:focus')
        assert.deepEqual(await read(), before)
      }
    }
    await page.waitForSelector('#welcome')
    assert.deepEqual(await captionStyle(page, '#welcome'), lastCaption, 'French dialogue must wrap upward from the same caption position')
    assert.ok((await page.innerText('#welcome')).includes(fr[chapters[chapter][2]]))
    assert.equal(await page.textContent('#depart span'), fr['Tap to start'])
    const hold = await page.screenshot({ path: folder + '/' + prefix + 'welcome-390x844.png' })
    await draw(3000)
    assert.ok(hold.equals(await page.screenshot()), 'the last frame moved while waiting to start')
    assert.ok(await page.isHidden('#hud'))
    await page.tap('#depart')
    await draw(0)
    await page.waitForSelector('#clock')
    await page.keyboard.press('p')
    const after = await read()
    assert.equal(after.flight.time, 0)
    // Only ring courses record a race ghost.
    if (chapter === 0) assert.deepEqual(after.flight.trace.frames.map(frame => frame[0]), [0])
    else assert.equal(after.flight.trace, undefined)
    assert.deepEqual(after.tourIntros, seenBefore(chapter + 1))
  }
}

// Pin the animation clock, allowing a full draw for the first frame
// behind the title even on software WebGL.
async function firstShot(page, draw, chapter, lang, path) {
  const number = (lang?.['Chapter {n}'] ?? 'Chapter {n}').replace('{n}', chapter + 1)
  const title = chapters[chapter][0]
  assert.equal(await page.innerText('#chapterTitle'), number + '\n' + (lang ? lang[title] : title))
  assert.ok(await page.isHidden('#caption'))
  await draw(1000)
  assert.ok(await page.isVisible('#chapterTitle'))
  if (path) await page.screenshot({ path })
  await draw(2100)
  await draw(0)
  assert.ok(await page.isHidden('#chapterTitle'))
  const caption = openings[chapter][0].caption
  assert.equal(await page.innerText('#caption'), lang ? lang[caption] : caption)
}

// Inspect the first activation separately. A second Enter would skip the
// opening and make a direct jump to the controls look like a passing test.
async function checkContinue(page, load, draw, read) {
  await page.setViewportSize({ width: 640, height: 360 })
  // Pause on the first controllable frame, before a single physics tick.
  // Compare the actual saved flight, never the disposable camera pose.
  function startState({ id, plane, x, y, z, heading, speed, parked, takeoff, parkedTime, time, trace }) {
    return { id, plane, x, y, z, heading, speed, parked, takeoff, parkedTime, time, trace }
  }
  for (const chapter of chapters.keys()) {
    const progress = { records: records(chapter * 6), flight: null }
    const completed = JSON.stringify({ ...progress, tourIntros: seenBefore(chapter) })
    await load(JSON.stringify({ ...progress, tourIntros: seenBefore(chapter + 1) }))
    await page.keyboard.press('Enter')
    await draw(0)
    assert.ok(await page.isHidden('#chapterTitle'))
    assert.ok(await page.isHidden('#opening'))
    // Continue gives a parked pilot control immediately, without a launch prompt.
    if (missions[chapter * 6].runway) {
      assert.ok(await page.isHidden('#launch'))
      assert.ok((await read()).flight.parked)
    } else {
      assert.ok(await page.isVisible('#launch'))
      await page.keyboard.press('Enter')
      await draw(0)
    }
    assert.ok(await page.isVisible('#clock'))
    await page.keyboard.press('p')
    const direct = startState((await read()).flight)
    assert.equal(direct.time, 0)
    for (const device of ['mouse', 'keyboard', 'touch', 'gamepad']) {
      const reducedMotion = device === 'touch' || device === 'gamepad' ? 'reduce' : 'no-preference'
      await page.emulateMedia({ reducedMotion })
      for (const main of [false, true]) {
        const label = [chapter + 1, device, main ? 'main skip' : 'title play', reducedMotion].join(' ')
        await load(chapter ? completed : 'empty')
        if (!chapter) {
          const title = await page.textContent('[data-continue]')
          assert.match(title, /Start flight/)
          assert.doesNotMatch(title, /Continue|Rings/)
        }
        if (device === 'gamepad') await page.evaluate(() => {
          const buttons = Array.from({ length: 17 }, () => ({ pressed: false }))
          navigator.getGamepads = () => [{ index: 0, mapping: 'standard', axes: [0, 0, 0, 0], buttons }]
          window.button = async index => {
            buttons[index].pressed = true
            await window.draw(0)
            buttons[index].pressed = false
            await window.draw(0)
          }
        })
        async function activate(selector, menu = false) {
          if (device === 'gamepad') return page.evaluate(i => window.button(i), menu ? 1 : 0)
          if (device === 'keyboard') return page.keyboard.press(menu ? 'm' : 'Enter')
          if (device === 'touch') return page.tap(selector)
          return page.click(selector)
        }
        await draw(1000)
        if (main) await activate('.title .secondary', true)
        assert.ok(await page.isHidden('#opening'), label)
        assert.deepEqual((await read()).tourIntros, seenBefore(chapter), label)
        await activate(main ? '[data-choice=continue]' : '[data-continue]')
        await draw(0)
        assert.ok(await page.isHidden('#hud'), label)
        const before = await read()
        assert.equal(before.flight.id, chapter * 6, label)
        assert.equal(before.flight.time, 0, label)
        assert.equal(before.flight.trace, undefined, label)
        assert.deepEqual(before.tourIntros, seenBefore(chapter + 1), label)
        assert.ok(await page.isVisible('#chapterTitle'), label)
        assert.ok(await page.isHidden('#caption'), label)
        if (main) await activate('#opening')
        else {
          await firstShot(page, draw, chapter)
          // Draw each shot, including the run-in that moves the scene plane.
          for (const shot of openings[chapter]) {
            await draw(shot.seconds * 500)
            assert.equal(await page.innerText('#caption'), shot.caption, label)
            await draw(shot.seconds * 500)
          }
          await draw(100)
        }
        await draw(0)
        await draw(7000)
        assert.ok(await page.isVisible('#welcome'), label)
        assert.ok((await page.innerText('#welcome')).includes(chapters[chapter][2]), label)
        assert.ok(await page.isHidden('#hud'), label)
        assert.ok(await page.isHidden('#caption'), label)
        assert.equal(await page.textContent('#depart span'), {
          mouse: 'Click to start', touch: 'Tap to start', keyboard: 'Press Enter to start', gamepad: 'Press A to start',
        }[device], label)
        assert.deepEqual(await read(), before)
        await activate('#depart')
        await draw(0)
        assert.ok(await page.isVisible('#clock'), label)
        // Style flights show lift or line offset in place of the stopwatch.
        const mission = missions[before.flight.id]
        const value = mission.climb ? '0 m' : mission.style && mission.runway ? '24 m' : '0:00.0'
        assert.equal(await page.innerText('#clock b'), value, label)
        await page.keyboard.press('p')
        const after = await read()
        assert.equal(after.flight.time, 0, label)
        assert.deepEqual(startState(after.flight), direct, label)
        assert.deepEqual(after.tourIntros, seenBefore(chapter + 1), label)
        console.log('Continue', label, 'passed')
      }
    }
  }
  // Reload before taking control, then reload again during the scene.
  await load('empty')
  await load('reload')
  await page.keyboard.press('Enter')
  await draw(0)
  await firstShot(page, draw, 0)
  await load('reload')
  await page.keyboard.press('Enter')
  await draw(0)
  assert.ok(await page.isVisible('#launch'))
  assert.equal((await read()).flight.time, 0)
}
