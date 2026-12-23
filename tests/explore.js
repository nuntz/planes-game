import { reloadFlight } from './launch-browser.js'
import assert from 'node:assert/strict'
import { freeFlight, launch } from '../src/flight.js'
import { landmarks, postcards } from '../src/explore.js'

export default async function exploration(page, shot) {
  const key = 'planes.airclub.v1'
  const read = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key)
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0)
  const press = (selector) => (touch ? page.tap(selector) : page.click(selector))
  assert.equal(await page.locator('#album').isVisible(), false)
  await page.keyboard.press('p')
  await press('[data-panel=main]')
  await press('[data-choice=free]')
  if (touch) await press('[data-open=free]')
  await press('[data-here="1"]')
  await press('[data-fly]')
  await page.waitForSelector('#album')
  const save = await read()
  assert.equal(save.flight.explore.events.length, 1)
  await shot('explore')
  await press('#album')
  await page.waitForSelector('.album .postcard')
  await shot('postcard-hints')
  await press('[data-guide="0"]')
  await page.waitForSelector('#hint:text("Explore Azure Bay")')
  await page.addInitScript((k) => {
    const fixture = sessionStorage.getItem('fixture')
    if (fixture) {
      sessionStorage.removeItem('fixture')
      localStorage.setItem(k, fixture)
    }
  }, key)
  async function capture(name, flight, options = {}) {
    await page.evaluate((save) => sessionStorage.setItem('fixture', JSON.stringify(save)), {
      flight,
      audio: false,
      ...options,
    })
    await reloadFlight(page)
    await page.waitForSelector(flight.id === -1 ? '#album' : '#title:text("First Flight")')
    assert.equal(await page.locator('#world').evaluate((c) => c.getContext('webgl2').getError()), 0)
    await shot(name)
  }
  const pier = landmarks[0]
  const mission = {
    ...launch(0),
    x: pier.x,
    y: pier.y,
    z: pier.z + 335,
    time: 10,
    progress: 3,
    charge: 0.1,
    explore: {
      events: [{ id: 'balloons', x: -970, y: 670, z: -1370, heading: 0, born: 0, seed: 7 }],
      next: 150,
    },
  }
  await capture('mission-pier', mission)
  await page.keyboard.press('Enter')
  await page.waitForSelector('#toast:text("New postcard · Carousel Pier")')
  await page.keyboard.press('j')
  await page.waitForSelector('.album .found img')
  assert.equal(await page.locator('[data-guide]').count(), 0)
  assert.equal(await page.locator('#album').isVisible(), false)
  const collected = await read()
  assert.deepEqual(collected.cards, ['pier'])
  assert.ok(collected.flight.charge < 0.9)
  assert.equal(collected.flight.explore.rainbow, undefined)
  assert.equal(collected.flight.progress, 3)
  await reloadFlight(page)
  await page.waitForSelector('#count:text("3 / 8")')
  await page.keyboard.press('p')
  await press('[data-panel=main]')
  await press('[data-choice=free]')
  if (touch) await press('[data-open=free]')
  await press('[data-here="1"]')
  await press('[data-fly]')
  await page.waitForSelector('#album b:text("1 / 18")')
  assert.deepEqual((await read()).flight.explore.events, mission.explore.events)
  const base = {
    ...freeFlight(launch(0)),
    x: pier.x - 8,
    y: pier.y,
    z: pier.z + 520,
    heading: 0,
    guide: 0,
    charge: 0.1,
    explore: { events: [], next: 55, seed: 3 },
  }
  await capture('pier', base)
  await page.keyboard.down('Shift')
  await page.waitForSelector('#album b:text("1 / 18")', { timeout: 60000 })
  await page.keyboard.up('Shift')
  await shot('earned-card')
  await page.keyboard.press('j')
  await page.waitForSelector('.album .found')
  const stamped = await read()
  assert.deepEqual(stamped.cards, ['pier'])
  assert.equal(stamped.flight.guide, undefined)
  assert.ok(stamped.flight.explore.rainbow > stamped.flight.time)
  await reloadFlight(page)
  await page.waitForSelector('#album b:text("1 / 18")')
  const event = (id, x = 0) => ({ x, y: 280, z: 480, heading: 0, born: 0, seed: 19, id })
  await capture('balloons', {
    ...base,
    x: 0,
    y: 280,
    z: 1100,
    explore: { next: 60, events: [event('balloons', 110)] },
  })
  await capture(
    'whale',
    { ...base, x: 0, y: 280, z: 970, explore: { next: 60, events: [event('whale', 96)] } },
    { dayTime: 360 },
  )
  await capture(
    'visitors',
    { ...base, x: 0, y: 280, z: 1050, explore: { next: 60, events: [event('saucers')] } },
    { dayTime: 0, cards: postcards.map((p) => p.id) },
  )
  await press('#album')
  await page.waitForSelector('.album .found img')
  await shot('album')
  await press('[data-page="1"]')
  await page.waitForSelector('.album .found img')
  await shot('encounters')
  assert.equal(await page.locator('.album .found img').count(), 9)
  await press('[data-ribbons]')
  assert.equal((await read()).rainbow, true)
  await press('.album .primary')
  await shot('rainbow-trails')
  await page.keyboard.press('m')
  await press('[data-intro]')
  await press('[data-launch="0"]')
  await page.waitForSelector('#title:text("First Flight")')
  assert.equal(await page.locator('#album').isVisible(), false)
}
