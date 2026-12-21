import test from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three'
import { airplane, attachSurfaces, fleet } from '../src/planes.js'

// The full-size model uses a canvas only for number decals and lamp halos.
function model(t, id) {
  if (!globalThis.document) {
    globalThis.document = {
      createElement: () => ({
        getContext: () => ({
          fillText() {},
          fillRect() {},
          createRadialGradient: () => ({ addColorStop() {} }),
        }),
      }),
    }
    t.after(() => delete globalThis.document)
  }
  return airplane(id)
}

const panels = (plane) => plane.children.filter((c) => c.userData.hinge)
const aft = (mesh) => new Vector3(0, 0, 1).applyQuaternion(mesh.quaternion)

test('each canopy has a clear sightline and can be hidden independently of the hangar model', (t) => {
  for (const { frame, id, type } of fleet.slice(0, 13)) {
    const plane = model(t, id)
    const glass = plane.getObjectByName('canopy')
    plane.updateMatrixWorld()
    const parts = plane.children.filter((part) => part.isMesh)
    for (const side of [-1, 1]) {
      // Look across the cabin below the upper wing, or straight into
      // the airliner windscreen on either side of the centre post.
      const ray = frame === 7
        ? new Raycaster(new Vector3(side * 0.21, 0.64, -6), new Vector3(0, 0, 1))
        : new Raycaster(new Vector3(side * 0.7, 0.9, -0.73), new Vector3(-side, 0, 0))
      assert.equal(ray.intersectObjects(parts, false)[0]?.object.name, 'canopy', type)
    }
    glass.visible = false
    assert.ok(airplane(id).getObjectByName('canopy').visible, type)
    assert.equal(airplane(id, true).children.length, 1, type)
  }
})

test('all airframes bank, pitch and yaw in aircraft axes and lower both flaps on braking', (t) => {
  for (const { frame, id, type } of fleet.slice(0, 13)) {
    const plane = model(t, id)
    const move = attachSurfaces(plane)
    const parts = panels(plane)
    const tailless = frame === 3 || frame === 10
    const count = (name) => parts.filter((c) => c.name === name).length
    assert.equal(count('flap'), 2, type)
    assert.equal(count('elevator'), tailless ? 0 : 2, type)
    assert.equal(count('elevon'), tailless ? 2 : 0, type)
    assert.equal(count('aileron'), tailless ? 0 : frame === 1 ? 4 : frame === 12 ? 6 : 2, type)
    assert.equal(count('rudder'), [3, 8, 10, 11].includes(frame) ? 2 : 1, type)
    for (const sign of [1, -1]) {
      move({ steer: sign })
      for (const part of parts) {
        const dir = aft(part)
        if (part.name === 'rudder') assert.ok(dir.x * sign > 0.35, type)
        else if (['aileron', 'elevon'].includes(part.name))
          assert.ok(dir.y * sign * Math.sign(part.position.x) > 0.36, type)
        else assert.ok(Math.abs(dir.y) < 1e-6)
      }
      move({ lift: sign, brake: 1 })
      for (const part of parts) {
        const dir = aft(part)
        if (['elevator', 'elevon'].includes(part.name)) assert.ok(dir.y * sign > 0.35, type)
        else if (part.name === 'flap') assert.ok(dir.y < -0.48, type)
        else assert.ok(Math.abs(dir.y) + Math.abs(dir.x) < 1e-6)
      }
    }
    assert.ok(
      panels(airplane(id)).every((part) => aft(part).z === 1),
      'hangar clone stays neutral',
    )
    assert.deepEqual(plane.userData.hull, airplane(id, true).userData.hull)
  }
})

test('a latched roll overrides steering, then centres smoothly with slower flap travel', (t) => {
  const plane = model(t, 0)
  const move = attachSurfaces(plane)
  const right = panels(plane).find((part) => part.name === 'aileron' && part.position.x > 0)
  const flap = plane.getObjectByName('flap')
  const rudder = plane.getObjectByName('rudder')
  move({ steer: -0.5, brake: 1 }, 1, 1 / 60)
  assert.ok(aft(right).y > 0 && aft(right).y < 0.25 && aft(rudder).x < 0)
  assert.ok(-aft(flap).y < aft(right).y)
  move({}, 1, 0.5)
  assert.ok(aft(right).y > 0.5)
  move({}, 0, 0.05)
  assert.ok(aft(right).y > 0 && aft(right).y < 0.2)
  move({}, 0, 1)
  assert.ok(panels(plane).every((part) => aft(part).z > 0.99999))
})

test('elevons mix analog pitch with roll, limit travel and give the same pose at different frame rates', (t) => {
  const plane = model(t, 3)
  const move = attachSurfaces(plane)
  const [left, right] = panels(plane).filter((part) => part.name === 'elevon')
  move({ lift: 1, steer: 1 })
  assert.ok(Math.abs(aft(left).y) < 0.03 && aft(right).y > 0.5 && aft(right).y < 0.6)
  const command = { lift: 0.4, steer: 0.1, brake: 0.3 }
  move()
  move(command, 0, 0.1)
  const pose = panels(plane).map((part) => aft(part))
  move()
  for (let i = 0; i < 6; i++) move(command, 0, 1 / 60)
  panels(plane).forEach((part, i) => assert.ok(aft(part).distanceTo(pose[i]) < 1e-8))
  assert.ok(aft(right).y > aft(left).y && aft(left).y > 0)
})

test('a livery recolors the airframe and hinged panels without changing the hull or factory model', (t) => {
  const original = model(t, 0)
  const painted = airplane(0, false, 'lagoon')
  const stock = airplane(0)
  assert.equal(painted.userData.livery, 'lagoon')
  assert.equal(stock.userData.livery, 'factory')
  assert.deepEqual(painted.userData.hull, original.userData.hull)
  assert.equal(painted.userData.span, original.userData.span)
  assert.equal(painted.children.length, original.children.length)
  let wing = false, body = false
  for (const [i, part] of painted.children.entries()) {
    const base = original.children[i]
    if (!part.geometry?.attributes.color) continue
    assert.equal(stock.children[i].geometry, base.geometry)
    assert.deepEqual(part.geometry.attributes.position.array, base.geometry.attributes.position.array)
    const colors = part.geometry.attributes.color.array
    if (colors.some((n, k) => n !== base.geometry.attributes.color.array[k])) {
      if (part.userData.hinge) wing = true
      else body = true
    }
  }
  assert.ok(wing && body)
})
