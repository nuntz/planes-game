import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cloudAir, cumulus, thermalCore } from '../src/cloudBanks.js'
import { glideSink, minSink } from '../src/dynamics.js'
import { seabirds, soaringCore } from '../src/seabirds.js'
import { varioTone } from '../src/vario.js'
import { fields } from '../src/world.js'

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
  const birds = scene.children.at(-1)
  const pilot = { position: new T.Vector3(fields[0].x, 410, fields[0].z) }
  const sky = { ...overhead(cumulus[0]), speed: 4, windZ: 4 }
  const center = soaringCore(cumulus[0], sky, pilot.position)
  const matrix = new T.Matrix4()
  const position = new T.Vector3()
  for (const phase of [0, 0.5, 0]) {
    const weather = { ...sky, thermalPhase: phase }
    draw(pilot, 13, weather)
    assert.ok(birds.isInstancedMesh && birds.visible)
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
  draw(pilot, 13, { ...sky, night: 1 })
  assert.equal(birds.count, 0)
  assert.ok(!birds.visible)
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
