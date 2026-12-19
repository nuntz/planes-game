import assert from 'node:assert/strict'
import { freeFlight, launch } from '../src/flight.js'
import { landmarks, visitors, pose, gullCourse } from '../src/explore.js'
import { sailingRoutes } from '../src/marine.js'

export default async function coast(page, shot) {
  await page.addInitScript(() => {
    const save = sessionStorage.getItem('coast')
    if (save) localStorage.setItem('planes.airclub.v1', save)
  })
  async function view(id, p, dx, dz, alt, aim, dayTime = 210, time = 5, events = []) {
    if (process.env.VIEWS && !process.env.VIEWS.split(',').includes(id)) return
    const flight = {
      ...freeFlight(launch(0)),
      x: p.x + dx,
      y: (p.base || 0) + alt,
      z: p.z + dz,
      heading: Math.atan2(-dx, dz) + 0.19,
      pitch: (0.144 - Math.atan2(alt - aim, Math.hypot(dx, dz))) / 0.85,
      time,
      explore: { next: 1000, events, seed: 3, launch: 0 },
    }
    await page.evaluate((save) => sessionStorage.setItem('coast', JSON.stringify(save)), {
      flight,
      dayTime,
      audio: false,
    })
    await page.reload()
    await page.waitForSelector('#album')
    assert.equal(await page.locator('#world').evaluate((c) => c.getContext('webgl2').getError()), 0)
    await shot('coast-' + id)
  }
  const r = sailingRoutes()[0]
  const b = pose(r.courses[1], 5)
  const focus = { x: r.x + b.x, z: r.z + b.z }
  await view('cutter', focus, -38, 56, 24, 12)
  await view('wake', focus, -63, 60, 79, 8)
  await view('fleet', focus, -80, 180, 124, 15)
  const tall = landmarks[1],
    point = pose(gullCourse, 5)
  await view('gull', { x: tall.x + point.x, z: tall.z + point.z }, -20, 198, 68, 51)
  const pier = landmarks[0]
  await view('shore', { x: -310, z: -175 }, 95, 228, 169, 23)
  await view('wheel', pier, 63, 149, 61, 65)
  await view('gate', { x: -396, z: -175 }, 61, 87, 57, 16)
  await view('night', pier, 23, 168, 85, 55, 0)
  await view('cascade', { ...landmarks[5], x: -6149, z: 102 }, -57, 108, 1, -33)
  await view('profile', { ...landmarks[5], x: -6144, z: 95 }, -179, 40, 24, -22)
  await view('stream', { ...landmarks[5], x: -6220, z: 119 }, -83, 138, 246, -37)
  await view('falls', landmarks[5], -137, 272, 113, -24)
  await view('lift', landmarks[7], 356, 422, 48, -149)
  await view('launch', landmarks[4], 181, 319, 109, 86, 210, 13)
  for (const p of landmarks.slice(1)) {
    await view(p.id, p, 155, 365, 193, 51)
  }
  const party = { x: 0, y: 850, z: -900, id: 'balloons', heading: 0, born: 0, seed: 17 }
  for (const distance of [4350, 3400, 2050, 800]) {
    await view('approach' + distance, party, 0, distance, 886, 850, 210, Math.round((5000 - distance) / 60), [
      party,
    ])
  }
  await view('outlet', { ...landmarks[5], x: -6370, z: 219 }, -210, 74, 58, -107)
  await view('pool', { ...landmarks[5], x: -6185, z: 164 }, -114, 100, 14, -64)
  for (const { id, when } of visitors) {
    const event = { x: 0, y: 370, z: 340, id, heading: 0, born: 0, seed: 21 }
    await view(id, event, 70, 510, 400, 370, when === 'dark' ? 0 : 210, 6, [event])
  }
}
