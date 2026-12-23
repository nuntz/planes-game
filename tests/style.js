import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { slopeField } from '../src/biomes.js'
import { forest } from '../src/trees.js'
import { lightPalette, sunlight } from '../src/lighting.js'
import { airplane } from '../src/planes.js'
import { advance, launch } from '../src/flight.js'
import { createBurst } from '../src/crash.js'

test('terrain normals follow the height gradient even between grid samples', () => {
  const slope = slopeField(-1500, 0, 1500, (x, z) => 0.25 * x - 0.5 * z + 13)
  const expected = new T.Vector3(-0.25, 1, 0.5).normalize()
  for (const [x, z] of [
    [-1500, 0],
    [-653.78, 23.98],
    [0, 1500],
  ])
    assert.ok(slope(x, z).distanceTo(expected) < 1e-6)
})

test('neighbouring terrain tiles sample identical normals across the alpine summit', () => {
  const west = slopeField(-1500, -6000, 1500)
  const east = slopeField(0, -6000, 1500)
  for (let i = 0; i <= 96; i++) {
    const z = -6000 + (1500 * i) / 96
    assert.deepEqual(west(0, z), east(0, z))
    assert.ok(west(0, z).y > 0)
  }
})

test('the canopies reuse three smooth low-detail lobes with independent bark', () => {
  const group = new T.Group(),
    trees = forest(new T.MeshLambertMaterial())
  trees.plant(0, 0, 0, 22, 2, 0.4, 'canopy')
  trees.addTo(group, () => false)
  const { index, attributes } = group.children[0].geometry
  const { lobe, normal } = attributes
  assert.ok(lobe.count < index.count)
  let leaves = 0
  for (const i of index.array) {
    const v = new T.Vector3().fromBufferAttribute(lobe, i)
    if (v.length() === 0) continue
    assert.ok(Math.abs(v.length() - 1) < 1e-5)
    assert.ok(v.dot(new T.Vector3().fromBufferAttribute(normal, i)) > 0.95)
    leaves++
  }
  assert.equal(leaves, 3 * 20 * 3)
  assert.ok(index.count > leaves)
})

test('cloud and ground light uniforms keep their references through sunset and moonrise', () => {
  lightPalette(0, 0)
  const { value: beam } = sunlight.skyBeam
  const day = beam.clone()
  lightPalette(1, 0)
  assert.ok(beam.r > day.r && beam.b < day.b)
  lightPalette(1, 1)
  assert.ok(beam.b > beam.r)
  lightPalette(0, 0)
  assert.deepEqual(beam, day)
})

test('impact smoke is one reusable transparent batch that cools and clears before respawn', () => {
  const scene = new T.Scene()
  const burst = createBurst(scene)
  const player = airplane(0, true)
  const pose = launch(-1)
  player.position.copy(pose)
  const crash = { pose, age: 0.08 }
  burst(crash, player)
  const group = scene.children[0]
  const clouds = group.children.filter((part) => part.userData.effect && !part.isInstancedMesh)
  assert.equal(clouds.length, 1)
  const { geometry, material } = clouds[0]
  assert.ok(material.transparent && !material.depthWrite)
  const { state } = geometry.attributes
  assert.ok(state.getW(0) > 0 && state.getW(state.count - 1) === 0)
  assert.ok(sunlight.blast.value.w > 0)
  crash.age = 1.35
  burst(crash, player)
  for (let i = 0; i < state.count; i++) assert.equal(state.getW(i), 0)
  assert.equal(sunlight.blast.value.w, 0)
  burst(null)
  assert.equal(group.visible, false)
})

test('breakup preserves the aircraft skin and gives the same pose on a paused redraw', () => {
  const scene = new T.Scene(), burst = createBurst(scene)
  for (const id of [0, 4, 7, 10]) {
    const player = airplane(id, true)
    const pose = { ...launch(-1, id), y: 400, pitch: -0.3, bank: 0.68 }
    player.position.copy(pose)
    player.rotation.set(pose.pitch, -pose.heading, -pose.bank, 'YXZ')
    player.updateMatrixWorld()
    const skin = player.getObjectByName('skin')
    const { position } = skin.geometry.attributes
    const original = position.array.slice()
    const crash = { pose, age: 0, midair: true }
    burst(crash, player)
    scene.updateMatrixWorld()
    const pieces = []
    scene.traverseVisible((o) => {
      if (o.geometry?.attributes.position === position) pieces.push(o)
    })
    assert.equal(pieces.length, 5)
    const indices = pieces.flatMap((o) => Array.from(o.geometry.index.array))
    assert.equal(indices.length, position.count)
    assert.equal(new Set(indices).size, position.count)
    for (const part of pieces)
      for (let i = 0; i < 16; i++)
        assert.ok(Math.abs(part.matrixWorld.elements[i] - skin.matrixWorld.elements[i]) < 1e-8)
    const sample = (age) => {
      crash.age = age
      burst(crash, player)
      scene.updateMatrixWorld()
      return pieces.map((part) => part.matrixWorld.toArray())
    }
    const split = sample(0.35)
    assert.ok(split.every((m) => m.every(Number.isFinite)))
    assert.notDeepEqual(split[0], split[1])
    sample(1)
    assert.deepEqual(sample(0.35), split)
    assert.deepEqual(position.array, original)
    burst(null)
    assert.equal(sunlight.blast.value.w, 0)
  }
})

test('water impacts follow the surface and reduced motion suppresses shrapnel, waves and flash', () => {
  const scene = new T.Scene(), burst = createBurst(scene)
  const player = airplane(0, true)
  for (const [x, z, level] of [[0, 700, 0], [-1350, -5810, 388]]) {
    const s = { ...launch(-1), x, z, y: level + 5, pitch: -0.3 }
    const traffic = { reset() {}, check() {} }
    assert.equal(advance(s, {}, 1 / 60, traffic), undefined)
    s.y = level + 2.4
    assert.equal(advance(s, {}, 1 / 60, traffic), 'crash')
    assert.equal(traffic.impact.splashLevel, level)
    const crash = { pose: traffic.impact, age: 0.27 }
    player.position.copy(crash.pose)
    burst(crash, player)
    assert.equal(sunlight.blast.value.w, 0)
    const group = scene.children[0]
    const foam = group.children.find((o) => o.isInstancedMesh)
    assert.equal(foam.getWorldPosition(new T.Vector3()).y, level)
    burst(crash, player, true)
    const visible = []
    scene.traverseVisible((o) => { if (o.isMesh) visible.push(o) })
    assert.equal(visible.length, 1)
    assert.equal(visible[0].material.uniforms.wet.value, true)
  }
})
