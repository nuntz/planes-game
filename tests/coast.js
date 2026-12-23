import { reloadFlight } from './launch-browser.js'
import assert from 'node:assert/strict'
import { freeFlight, launch } from '../src/flight.js'
import { discoveryPosition, explore, landmarks, visitors, pose, gullCourse } from '../src/explore.js'
import { conditions, weatherStart } from '../src/weather.js'
import { fishingGrounds } from '../src/shipping.js'
import { settlements } from '../src/world.js'
import { sailingRoutes } from '../src/marine.js'

export default async function coast(page, shot, tour = false) {
  await page.addInitScript(() => {
    const save = sessionStorage.getItem('coast')
    sessionStorage.removeItem('coast')
    if (save === 'empty') localStorage.removeItem('planes.airclub.v1')
    else if (save) localStorage.setItem('planes.airclub.v1', save)
  })
  async function view(id, p, dx, dz, alt, aim, dayTime = 210, time = 5, events = []) {
    if (process.env.VIEWS && !process.env.VIEWS.split(',').includes(id)) return
    const flight = {
      ...freeFlight(launch(0)),
      x: p.x + dx,
      y: (p.base || 0) + alt,
      z: p.z + dz,
      heading: Math.atan2(-dx, dz) + (p.offset ?? (tour ? 0.34 : 0.19)),
      pitch: (0.144 - Math.atan2(alt - aim, Math.hypot(dx, dz))) / 0.85,
      time,
      explore: { next: 1000, events, seed: 3, launch: 0 },
    }
    await page.evaluate((save) => sessionStorage.setItem('coast', JSON.stringify(save)), {
      flight,
      dayTime,
      audio: false,
    })
    await reloadFlight(page)
    await page.waitForSelector('#album')
    assert.equal(await page.locator('#world').evaluate((c) => c.getContext('webgl2').getError()), 0)
    await shot('coast-' + id)
  }
  if (tour) {
    // Offset the chase camera to keep the aircraft clear of each subject.
    const original = page.viewportSize()
    const originalSave = await page.evaluate(() => localStorage.getItem('planes.airclub.v1'))
    await page.setViewportSize({ width: 1100, height: 690 })
    const [pier, ship, temple, lagoon, pad, mill, ice, castle, dome] = landmarks
    const gull = pose(gullCourse, 5)
    await view('sun', temple, 111, 244, 166, 55)
    await view('lagoon', { ...lagoon, z: lagoon.z - 22 }, -27, 101, 55, 2)
    await view('gantry', pad, 106, 245, 140, 75)
    await view('ignition', pad, 101, 303, 145, 107, 210, 13.5)
    await view('moonwatch', dome, 95, 133, 86, 38)
    await view('keep', castle, 88, 201, 117, 61)
    await view('passage', ice, 100, 430, 135, 46)
    await view('cloudmill', mill, 55, 116, 72, 34)
    await view('scarlet', { x: ship.x + gull.x, z: ship.z + gull.z }, 23, 142, 63, 29)
    await view('carousel', pier, 69, 215, 97, 58, 365)
    await page.setViewportSize(original)
    await page.evaluate((save) => sessionStorage.setItem('coast', save ?? 'empty'), originalSave)
    await reloadFlight(page)
    return
  }
  const r = sailingRoutes()[0]
  const b = pose(r.courses[1], 5)
  // Keep the hulls to the left of the aircraft during low passes.
  const focus = { x: r.x + b.x, z: r.z + b.z, offset: 0.56 }
  await view('cutter', focus, -38, 56, 24, 12)
  await view('wake', focus, -63, 60, 79, 8)
  await view('fleet', focus, -80, 180, 124, 15)
  const [x, z] = fishingGrounds[0]
  await view('trawler', { x: x + 297 * Math.sin(0.16), z: z + 191 * Math.cos(0.16), offset: 0.61 }, 14, 28, 15, 2)
  const quay = settlements.streets.find((way) => way.name === 'Sunset harbour').wharf
  const berth = { x: quay.x - 15, z: quay.z - 67 }
  await view('harbour-launch', { x: quay.x, z: berth.z, offset: 0.64 }, -10, -23, 10, 0)
  await view('quay-night', berth, -12, -56, 21, -5, 0)
  const tall = landmarks[1],
    point = pose(gullCourse, 5)
  await view('gull', { x: tall.x + point.x, z: tall.z + point.z, offset: 0.48 }, -20, 175, 68, 27)
  const pier = landmarks[0]
  await view('shore', { x: -310, z: -175 }, 95, 228, 169, 23)
  await view('wheel', pier, 63, 149, 61, 65)
  await view('gondola', { ...pier, x: pier.x + 55, offset: 0.78 }, 16, -19, 86, 85)
  await view('plaza', { ...pier, x: pier.x + 111 }, 19, 54, 35, 17)
  await view('plaza-pass', { ...pier, x: pier.x + 111 }, 36, 120, 55, 19)
  const colony = { ...landmarks[6], x: landmarks[6].x + 125, z: landmarks[6].z + 86 }
  await view('colony', colony, -13, 36, 21, 9)
  await view('colony-pass', colony, -35, 116, 50, 10)
  await view('gate', { x: -396, z: -175 }, 61, 87, 57, 16)
  await view('night', pier, 23, 168, 85, 55, 0)
  await view('cascade', { ...landmarks[5], x: -6149, z: 102 }, -57, 108, 1, -33)
  await view('profile', { ...landmarks[5], x: -6144, z: 95 }, -179, 40, 24, -22)
  await view('stream', { ...landmarks[5], x: -6220, z: 119 }, -83, 138, 246, -37)
  await view('falls', landmarks[5], -137, 272, 113, -24)
  await view('lift', landmarks[7], 356, 422, 48, -149)
  const crossing = { ...landmarks[7], x: landmarks[7].x + 277.5, offset: 0.715 }
  await view('cable-cars', crossing, 16, -31, -350, -350, 210, Math.PI / 0.124)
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
    const s = freeFlight(launch(0))
    s.explore = { events: [], next: 0, seed: 1283 }
    const cards = visitors.map((v) => v.id).filter((other) => other !== id)
    const night = when === 'dark'
    const sky = conditions({ dayTime: night ? 0 : 400, weatherTime: when === 'wet' ? weatherStart('Showers') : 0 })
    explore(s, { cards }, sky)
    const [event] = s.explore.events
    assert.equal(event.id, id)
    const { x, y, z } = discoveryPosition(event, 6)
    await view(id, { x, z }, -390, 280, y + 265, y - 100, night ? 0 : 210, 6, [event])
  }
}
