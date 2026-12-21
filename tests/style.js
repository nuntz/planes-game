import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { slopeField } from '../src/biomes.js'
import { forest } from '../src/trees.js'
import { lightPalette, sunlight } from '../src/lighting.js'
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

test('impact smoke is one reusable transparent batch that cannot obstruct the plane', () => {
  const scene = new T.Scene()
  const burst = createBurst(scene)
  const pose = { x: 0, y: 10, z: 0, heading: 0, plane: 0 }
  burst({ pose, age: 0.08 })
  const group = scene.children[0]
  const clouds = group.children.filter((part) => part.userData.effect)
  assert.equal(clouds.length, 1)
  const { geometry, material } = clouds[0]
  assert.ok(material.transparent && !material.depthWrite)
  const { tint } = geometry.attributes
  assert.ok(tint.getW(0) > 0 && tint.getW(tint.count - 1) === 0)
  burst({ pose, age: 1.4 })
  for (let i = 0; i < tint.count; i++) assert.equal(tint.getW(i), 0)
  burst(null)
  assert.equal(group.visible, false)
})
