import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { flyover } from '../src/formation.js'
import { chaseView } from '../src/camera.js'
import { trail, gateSparks } from '../src/flightEffects.js'
import { coastLayer, mirrorView, seaMirror, seaReflections } from '../src/reflections.js'
import { aircraftLayer } from '../src/lighting.js'
import { supplyModels, supplyDrop, distressFlare } from '../src/airdrop.js'

test('the parachute opens after release and clears the crate at deck height, including on replay', () => {
  const scene = new T.Group()
  const drop = { time: 10, duration: 4, start: { x: 10, y: 76, z: 0 }, end: { x: 30, y: 2, z: 10 } }
  const draw = supplyDrop(scene, supplyModels())
  const [load] = scene.children
  const rig = load.children.at(-1)
  draw(drop, 10)
  assert.ok(load.visible && !rig.visible)
  draw(drop, 12)
  assert.ok(rig.visible && load.rotation.z)
  const halfway = load.position.clone()
  draw(drop, 14)
  assert.ok(!rig.visible && load.visible)
  assert.equal(load.position.x, drop.end.x)
  assert.equal(load.position.z, drop.end.z)
  load.updateMatrixWorld()
  const base = new T.Box3().setFromObject(load.children[0]).min.y
  assert.ok(Math.abs(base - drop.end.y) < .01)
  draw(drop, 12, true)
  assert.ok(load.position.equals(halfway) && rig.visible && !load.rotation.z)
  draw(null, 0)
  assert.ok(!load.visible)
})

test('a flare clears when served and samples the same smoke and sparks when rewound', () => {
  const scene = new T.Group()
  const draw = distressFlare(scene)
  const [plume] = scene.children
  const points = plume.geometry.attributes.centerRadius.array
  draw(2, 1)
  const before = points.slice()
  draw(3, 1)
  assert.notDeepEqual(points, before)
  draw(4, 0)
  assert.ok(!plume.visible)
  draw(2, 1)
  assert.ok(plume.visible)
  assert.deepEqual(points, before)
})

test('a banked mirror sees the same sea-level point as a reflection of the coast', () => {
  const camera = new T.PerspectiveCamera(61, 1.76, 0.32, 11500)
  const mirror = new T.PerspectiveCamera()
  for (const bank of [-0.7, 0, 0.4]) {
    camera.position.set(75, 170, -44)
    camera.rotation.set(-0.27, 0.32, bank, 'YXZ')
    camera.updateMatrixWorld()
    mirrorView(camera, mirror)
    const peak = new T.Vector3(-36, 134, -686)
    const below = new T.Vector3(75, -170, -44)
    const point = below.clone().lerp(peak, -below.y / (peak.y - below.y))
    assert.ok(Math.abs(point.y) < 1e-9)
    const a = peak.project(mirror),
      b = point.project(mirror)
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 1e-9)
    assert.ok(Math.abs(mirror.matrixWorld.determinant() - 1) < 1e-9)
  }
})

test('the sea skips high flights and reuses a still projection without rendering the sea into itself', () => {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera()
  let draws = 0,
    target = null,
    alpha = 1
  const renderer = {
    setRenderTarget: (t) => (target = t),
    getClearAlpha: () => alpha,
    setClearAlpha: (a) => (alpha = a),
    render: (world, view) => {
      assert.ok(world.overrideMaterial)
      assert.ok(view.layers.isEnabled(coastLayer) && view.layers.isEnabled(aircraftLayer))
      assert.ok(!view.layers.isEnabled(0))
      assert.equal(alpha, 0)
      assert.equal(target.texture, seaMirror.coastImage.value)
      draws++
    },
  }
  const draw = seaReflections(renderer, scene)
  function at(y, t) {
    camera.position.y = y
    camera.updateMatrixWorld()
    draw(camera, t)
    assert.equal(scene.overrideMaterial, null)
    assert.equal(target, null)
    assert.equal(alpha, 1)
  }
  at(1100, 0)
  assert.equal(draws, 0)
  assert.equal(seaMirror.coastStrength.value, 0)
  at(14, 0.01)
  at(14, 0.15)
  assert.equal(draws, 1)
  at(21, 0.16)
  assert.equal(draws, 2)
})

test('wingtip vapor stays attached in a roll and never draws a line back to a crash', () => {
  const scene = new T.Scene(),
    player = new T.Group()
  const vapor = trail(scene, 0.13, 0.68)
  player.userData.tip = [0.3, 0.1]
  const mesh = scene.children[0]
  const path = mesh.geometry.getAttribute('position')
  player.rotation.z = Math.PI / 2
  player.updateMatrixWorld()
  vapor(player, 6, 12)
  const tip = new T.Vector3().fromBufferAttribute(path, 0)
  assert.ok(tip.distanceTo(new T.Vector3(-0.3, 6, 0.1)) < 0.0001)
  player.visible = false
  vapor(player, 6, 12)
  assert.ok(!mesh.visible)
  player.visible = true
  player.position.x = 5400
  player.updateMatrixWorld()
  vapor(player, 6, 47, 1)
  assert.ok(mesh.visible)
  for (let i = 0; i < path.count; i++) assert.ok(path.getX(i) > 5399)
})

test('only a centered pass emits wing sparks, which stay at the passing pose and expire on retry', () => {
  const scene = new T.Scene()
  const effect = gateSparks(scene)
  const plane = new T.Group()
  plane.userData = { span: 6, tip: [0.2, 0.5] }
  plane.scale.setScalar(2.5)
  const s = { x: 80, y: 90, z: 10, time: 7, heading: 0.4, pitch: 0, bank: 0, roll: 0, speed: 62 }
  const sparks = scene.children[0]
  effect.emit(s, plane, '')
  effect.update(s, true)
  assert.equal(sparks.visible, false)
  s.streak = 1
  effect.emit(s, plane, 'roll')
  s.x += 5
  s.time += 0.2
  effect.update(s, true)
  assert.equal(sparks.visible, true)
  assert.equal(sparks.position.x, 80)
  assert.deepEqual(sparks.material.uniforms.tip.value.toArray(), [15, 0.5, 1.25])
  effect.update(s, false)
  effect.update(s, true)
  assert.equal(sparks.visible, false)
  effect.emit(s, plane, 'boost')
  s.time += 0.7
  effect.update(s, true)
  assert.equal(sparks.visible, false)
})

test('the display jets lead their smoke through a climb and replay seeks restore the full trail', () => {
  const scene = new T.Scene()
  const draw = flyover(scene)
  const group = scene.children[0]
  const jets = group.children.filter((part) => part.isGroup)
  const trails = group.children.filter((part) => part.isMesh)
  const sky = { rain: 0 }
  const frame = (time) => {
    draw({ id: 0, time }, sky)
    assert.ok(group.visible)
    return jets.map((jet, i) => {
      const smoke = trails[i].geometry.attributes.position
      const start = new T.Vector3().fromBufferAttribute(smoke, 0)
      const exhaust = new T.Vector3(0, 0, 1).applyQuaternion(jet.quaternion)
      assert.ok(start.sub(jet.position).normalize().dot(exhaust) > 0.999)
      return [jet.position.clone(), smoke.array.slice()]
    })
  }
  assert.equal(jets.length, 3)
  const first = frame(0)
  const climbing = frame(1)
  for (const [i, [position]] of climbing.entries()) assert.ok(position.y > first[i][0].y)
  draw({ id: 0, time: 12 }, sky)
  assert.ok(trails.every((mesh) => !mesh.visible))
  assert.deepEqual(frame(0), first)
  assert.ok(trails.every((mesh) => mesh.visible))
  for (const args of [
    [{ id: 0, time: 30 }, sky],
    [{ id: 1, time: 0 }, sky],
    [{ id: 0, time: 0 }, { rain: 1 }],
    [{ id: 0, time: 0 }, sky, true],
  ]) {
    draw(...args)
    assert.equal(group.visible, false)
  }
})

test('chase camera shifts into a turn but keeps its heading and centres on landing', () => {
  const camera = new T.PerspectiveCamera(56, 1.6)
  const plane = new T.Group()
  plane.userData.span = 6
  const s = { x: 0, z: 1100, plane: 0 }
  function look(altitude, bank, orbit = 0) {
    const gear = { altitude, heading: 0, pitch: 0 }
    chaseView(camera, plane, gear, s, 'Chase', orbit, 0, bank)
    return camera.position.clone()
  }
  const forward = look(280, 0)
  const right = look(280, -0.17)
  assert.ok(right.x > forward.x)
  assert.ok(Math.abs(camera.getWorldDirection(new T.Vector3()).x) < 1e-6)
  assert.equal(look(280, 0.17).x, -right.x)
  assert.deepEqual(look(22, -0.17), look(22, 0))
  assert.deepEqual(look(280, 0.17, 1.2), look(280, 0, 1.2))
})
