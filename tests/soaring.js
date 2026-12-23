import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cloudAir, cumulus, thermalCore } from '../src/cloudBanks.js'
import { glideSink, minSink } from '../src/dynamics.js'
import { seabirds, soaringCore } from '../src/seabirds.js'
import { varioTone } from '../src/vario.js'
import { fields, flightSurface } from '../src/world.js'
import { conditions, tickWeather, weatherStart } from '../src/weather.js'

function overhead(bank, { x, z } = fields[0]) {
  return {
    driftX: x - bank.position.x + 16000,
    driftZ: z - bank.position.z - 32000,
    thermalPhase: 1 - bank.phase,
    night: 0, rain: 0,
  }
}

test('each flock circles the maximum lift at its altitude across wind speeds and world wraps', () => {
  const pilot = { ...fields[0], y: 430 }
  for (const bank of [cumulus[0], cumulus[17], cumulus[30]]) {
    for (const speed of [0, 4, 8, 11]) {
      const sky = { ...overhead(bank), speed, windX: 0.6 * speed, windZ: -0.8 * speed }
      const center = soaringCore(bank, sky, pilot)
      assert.ok(center)
      const axis = thermalCore(bank, sky, { ...pilot, y: center.y }, 0, 0)
      assert.ok(Math.abs(pilot.x + axis.dx - center.x) < 1e-8)
      assert.ok(Math.abs(pilot.z + axis.dz - center.z) < 1e-8)
      const peak = cloudAir(center, sky).lift
      assert.ok(Math.abs(peak - 6 * axis.strength) < 1e-8)
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const lift = (r) => cloudAir({ x: center.x + r * dx, y: center.y, z: center.z + r * dz }, sky).lift
        assert.ok(peak > lift(1))
        assert.ok(Math.abs(lift(axis.width / 2) - peak * 0.75 ** 2) < 1e-8)
      }
    }
  }
})

test('flocks leave for the lull, darkness, mist and weak water lift, and stay local', () => {
  const bank = cumulus[0]
  const pilot = { ...fields[0], y: 410 }
  const sky = overhead(bank)
  assert.ok(soaringCore(bank, sky, pilot))
  for (const off of [{ thermalPhase: 0.5 }, { night: 1 }, { mist: 1 }])
    assert.equal(soaringCore(bank, { ...sky, ...off }, pilot), undefined)
  assert.equal(soaringCore(bank, sky, { ...pilot, x: 5000 }), undefined)
  const sea = { x: 0, z: 0, y: 410 }
  const morning = { ...overhead(bank, sea), hour: 7 }
  assert.ok(cloudAir(sea, morning).lift < minSink)
  assert.equal(soaringCore(bank, morning, sea), undefined)
  // Enough to climb straight through the very centre, but not in a turn.
  const fading = { ...sky, thermalPhase: 0.438 }
  assert.ok(cloudAir(pilot, fading).lift > minSink)
  assert.equal(soaringCore(bank, fading, pilot), undefined)
})

test('a rain shaft can overwhelm an otherwise working thermal during a front', () => {
  const bank = cumulus[0]
  const pilot = { ...fields[0], y: 410 }
  const sky = { ...overhead(bank), speed: 8, windX: 0, windZ: 8, mist: 0.82, cloud: 1 }
  const showers = soaringCore(bank, { ...sky, rain: 0.62 }, pilot)
  assert.ok(showers)
  const front = { ...sky, rain: 0.9 }
  const air = cloudAir(showers, front)
  assert.ok(air.lift > glideSink(32, 0.65) && air.cell > 0)
  assert.equal(soaringCore(bank, front, pilot), undefined)
})

test('one instanced mesh keeps the circling birds in climbable air and drops resting banks', () => {
  const scene = new T.Scene()
  const draw = seabirds(scene, new T.MeshBasicMaterial())
  const [wisps, birds] = scene.children.slice(-2)
  const pilot = { position: new T.Vector3(fields[0].x, 410, fields[0].z) }
  const sky = { ...overhead(cumulus[0]), speed: 4, windZ: 4 }
  const center = soaringCore(cumulus[0], sky, pilot.position)
  const matrix = new T.Matrix4()
  const position = new T.Vector3()
  for (const phase of [0, 0.5, 0]) {
    const weather = { ...sky, thermalPhase: phase }
    draw(pilot, 13, weather)
    assert.ok(birds.isInstancedMesh && birds.visible)
    assert.equal(wisps.geometry.instanceCount, birds.count / 6)
    assert.ok(wisps.visible)
    let group = 0
    for (let i = 0; i < birds.count; i++) {
      birds.getMatrixAt(i, matrix)
      position.setFromMatrixPosition(matrix)
      if (position.distanceTo(center) < 100) group++
      assert.ok(cloudAir(position, weather).lift > glideSink(32, 0.65))
    }
    assert.equal(group, phase ? 0 : 6)
  }
  draw(pilot, 13, sky, 13, null, true)
  assert.equal(birds.count, 0)
  assert.ok(!wisps.visible)
  draw(pilot, 13, { ...sky, night: 1 })
  assert.equal(birds.count, 0)
  assert.ok(!birds.visible && !wisps.visible)
})

test('wisps dissipate and birds fade individually when the source crosses the shore and back', () => {
  const scene = new T.Scene()
  const draw = seabirds(scene, new T.MeshBasicMaterial())
  const [wisps, birds] = scene.children.slice(-2)
  const { flow } = wisps.geometry.attributes
  const pilot = { position: new T.Vector3(fields[0].x, 410, fields[0].z) }
  const bank = cumulus[0]
  const sky = (x) => ({ ...overhead(bank, { x, z: 321.2 }), hour: 8 })
  const land = sky(-261.75), sea = sky(-261.5)
  assert.ok(soaringCore(bank, land, pilot.position))
  assert.equal(soaringCore(bank, sea, pilot.position), undefined)

  function sample(t, weather) {
    draw(pilot, t, weather)
    if (!wisps.visible || flow.getW(0) !== bank.phase) return Array(7).fill(0)
    return [flow.getZ(0), ...birds.geometry.attributes.visibilityFactor.array.slice(0, 6)]
  }
  const full = sample(0, land)
  assert.ok(full.every((v) => v > 0.7))
  let last = full
  for (let i = 1; i <= 600; i++) {
    const weather = i <= 300 ? sea : land
    const values = sample(i / 60, weather)
    assert.ok(values.every((v, j) => Math.abs(v - last[j]) < 0.03), String(i))
    if (i === 90 || i === 390) {
      assert.ok(values[0] > 0 && values[0] < full[0])
      assert.ok(new Set(values.slice(1)).size > 2)
      const matrix = new T.Matrix4()
      birds.getMatrixAt(2, matrix)
      const distance = new T.Vector3().setFromMatrixPosition(matrix).distanceTo(pilot.position)
      assert.ok(Math.abs(matrix.getMaxScaleOnAxis() - (0.61 + distance / 305)) < 1e-5)
      assert.deepEqual(sample(i / 60, weather), values)
    }
    if (i === 300) assert.ok(values.every((v) => v === 0))
    last = values
  }
  assert.deepEqual(last, full)
  assert.ok(sample(10.1, sea)[0] < full[0])
  assert.deepEqual(sample(0, land), full)
})

test('a gust bringing back a fading thermal does not teleport its flock or wisps', () => {
  const scene = new T.Scene()
  const draw = seabirds(scene, new T.MeshBasicMaterial())
  const [wisps, birds] = scene.children.slice(-2)
  const { column, flow } = wisps.geometry.attributes
  const pilot = { position: new T.Vector3(fields[0].x, 250, fields[0].z) }
  const bank = cumulus[0]
  const save = { ...overhead(bank, { x: -10, z: 255 }), dayTime: 320, weatherTime: weatherStart('Breeze') }
  const sky = conditions(save)
  const matrix = new T.Matrix4()
  let last, lull = false
  for (let i = 0; i < 160; i++) {
    tickWeather(save, 1 / 60, sky)
    draw(pilot, i / 60, sky)
    if (!soaringCore(bank, sky, pilot.position)) lull = true
    assert.ok(wisps.visible && flow.getW(0) === bank.phase)
    birds.getMatrixAt(0, matrix)
    const bird = new T.Vector3().setFromMatrixPosition(matrix)
    const foot = new T.Vector3().fromBufferAttribute(column, 0)
    if (last) {
      assert.ok(bird.distanceTo(last.bird) < 1, String(i))
      assert.ok(foot.distanceTo(last.foot) < 2, String(i))
    }
    last = { bird, foot }
  }
  assert.ok(lull && soaringCore(bank, sky, pilot.position))
})

test('wisps trace the wind-leaning core from near the surface to below cloud base', () => {
  const bank = cumulus[0]
  const scene = new T.Scene()
  const draw = seabirds(scene, new T.MeshBasicMaterial())
  const pilot = { position: new T.Vector3(fields[0].x, 430, fields[0].z) }
  const { column, flow } = scene.children.at(-2).geometry.attributes
  for (const speed of [0, 4, 8]) {
    const sky = { ...overhead(bank), speed, windX: speed * 0.8, windZ: speed * 0.6 }
    draw(pilot, 7, sky)
    assert.ok(flow.getZ(0) > 0)
    assert.ok(Math.abs(column.getY(0) + column.getW(0) - bank.base) < 0.001)
    for (const h of [110, 270, column.getW(0) - 150]) {
      const point = {
        x: column.getX(0) + flow.getX(0) * h,
        y: column.getY(0) + h,
        z: column.getZ(0) + flow.getY(0) * h,
      }
      const axis = thermalCore(bank, sky, point, fields[0].x - point.x, fields[0].z - point.z)
      assert.ok(Math.hypot(axis.dx, axis.dz) < 0.001)
    }
  }
})

test('low birds bank independently and change relative spacing over a turn', () => {
  const scene = new T.Scene()
  const draw = seabirds(scene, new T.MeshBasicMaterial())
  const pilot = { position: new T.Vector3(fields[0].x, 300, fields[0].z) }
  const birds = scene.children.at(-1)
  const sky = overhead(cumulus[0])
  function sample(time) {
    draw(pilot, time, sky)
    return Array.from({ length: 6 }, (_, i) => {
      const matrix = new T.Matrix4()
      birds.getMatrixAt(i, matrix)
      const p = new T.Vector3().setFromMatrixPosition(matrix)
      const height = p.y - flightSurface(p.x, p.z)
      assert.ok(height > 95 && height < 265)
      return { p, bank: new T.Euler().setFromRotationMatrix(new T.Matrix4().extractRotation(matrix), 'YXZ').z }
    })
  }
  const flock = sample(0)
  const heights = flock.map(({ p }) => p.y)
  assert.ok(Math.max(...heights) - Math.min(...heights) > 30)
  assert.equal(new Set(birds.geometry.attributes.phase.array.slice(0, 6)).size, 6)
  const later = sample(4)
  assert.ok(flock.some(({ bank }, i) => Math.abs(bank - later[i].bank) > 0.1))
  const separation = (group, i) => group[0].p.distanceTo(group[i].p)
  assert.ok(flock.some((_, i) => Math.abs(separation(flock, i) - separation(later, i)) > 10))
  assert.deepEqual(sample(0), flock)
})

test('birds ride out gusts without sliding across the core or leaving lift', () => {
  const bank = cumulus[0]
  const pilot = { ...fields[0], y: 200 }
  const weather = { ...overhead(bank), dayTime: 520 }
  weather.driftX += 185
  weather.driftZ -= 55
  let last
  for (let i = 0; i < 12; i++) {
    weather.weatherTime = weatherStart('Breeze') + i / 10
    const sky = conditions(weather)
    const c = soaringCore(bank, sky, pilot)
    const x = c.x + c.offsetX, z = c.z + c.offsetZ
    if (last) assert.ok(Math.hypot(x - last.x, z - last.z) < 1)
    last = { x, z }
    for (let a = 0; a < 6.28; a += 0.3) {
      const p = { x: x + 80 * Math.sin(a), y: c.y, z: z + 80 * Math.cos(a) }
      assert.ok(cloudAir(p, sky).lift > glideSink(32, 0.65))
    }
  }
})

test('the vario is quiet near zero, steady and low in sink, higher and faster with climb', () => {
  for (const rate of [-1, -0.1, 0, 0.1]) assert.equal(varioTone(rate), undefined)
  const sink = varioTone(-3)
  assert.equal(sink.beats, 0)
  let last = sink
  for (const rate of [0.2, 1, 2, 4, 6]) {
    const tone = varioTone(rate)
    assert.ok(tone.pitch > last.pitch && tone.beats > last.beats)
    last = tone
  }
})
