import assert from 'node:assert/strict'
import { launch, advance, freeFlight } from '../src/flight.js'
import { fields } from '../src/world.js'
import { control } from './pilot.js'

export default async function (p, shot) {
  const key = 'planes.airclub.v1'
  const start = async (flight) => {
    await p.addInitScript(
      ({ key, flight }) => {
        if (!sessionStorage.getItem('test' + flight.id)) {
          sessionStorage.setItem('test' + flight.id, '1')
          localStorage.setItem(key, JSON.stringify({ plane: flight.plane, records: {}, visited: [], flight }))
        }
      },
      { key, flight },
    )
    await p.reload()
    await p.waitForSelector('#count')
    await p.keyboard.press('Enter')
  }
  let s = launch(0)
  while (!s.done && s.time < 150) {
    let prev = { ...s }
    advance(s, control(s), 1 / 60)
    if (s.done) {
      await start(prev)
      await p.waitForSelector('.complete')
      await shot('reward')
      await p.click('[data-next]')
      await p.waitForSelector('#title:text("Bay Patrol")')
      const save = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)), key)
      await p.waitForSelector('#weather:text("Breeze")')
      await p.waitForSelector('#hint:text("Pause → Weather")')
      assert.equal(save.plane, 3)
      assert.ok(save.records[0].stars)
      break
    }
  }
  assert.ok(s.done)
  await start({ ...freeFlight(launch(0), 0), ...fields[0], y: 75 })
  await p.waitForSelector('#count:text("1 / 9")')
  await p.keyboard.press('h')
  await p.click('[data-select="57"]')
  await p.click('[data-plane="57"]')
  await p.keyboard.press('Escape')
  await p.waitForSelector('.currentFlight h2 small:text("Goldfinch")')

  await p.keyboard.press('m')
  await p.click('#chart [data-map="0"]')
  await p.click('[data-park="0"]')
  await p.waitForSelector('#title:text("On runway")')
  await shot('runway')
  await p.keyboard.down('w')
  await p.waitForFunction(() => Number(document.getElementById('alt').textContent) > 50)
  await p.keyboard.up('w')
  await p.keyboard.press('m')
  await p.click('#chart [data-map="6"]')
  await p.click('[data-launch="6"]')
  await p.waitForSelector('#title:text("Trade Winds")')
  await shot('sunset')
}
