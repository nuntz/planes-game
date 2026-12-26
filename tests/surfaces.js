import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { launch } from '../src/flight.js'
import { surfaceContact } from '../src/clearance.js'
import { airfield } from '../src/airfield.js'
import { photoPlanes } from '../src/photoPlanes.js'
import { renderLayers } from '../src/renderLayers.js'
import { airplane, attachSurfaces, fleet } from '../src/planes.js'
import { build } from '../src/builds.js'
import { regatta, sailingRoutes } from '../src/marine.js'

// The full-size model uses a canvas only for wing paint and lamp halos.
function canvas(t) {
  if (!globalThis.document) {
    globalThis.document = {
      createElement: () => ({
        getContext: () => ({
          beginPath() {},
          arc() {},
          lineTo() {},
          fill() {},
          scale() {},
          translate() {},
          measureText: () => ({
            actualBoundingBoxLeft: -5,
            actualBoundingBoxRight: 154,
            actualBoundingBoxAscent: 90,
            actualBoundingBoxDescent: 2,
          }),
          fillText() {},
          fillRect() {},
          createRadialGradient: () => ({ addColorStop() {} }),
        }),
      }),
    }
    t.after(() => delete globalThis.document)
  }
}

function model(t, id) {
  canvas(t)
  return airplane(id)
}

test('photo mode shows detailed traffic and parked planes, then restores the original meshes', (t) => {
  canvas(t)
  const scene = new Group()
  const base = airfield({ x: 100, z: 0 }, 1)
  const parked = base.children.find((part) => part.userData.photoPlane === 7)
  const center = parked.position.clone().add(base.position)
  const airliner = airplane(7, true)
  const leader = airplane(3, true, 'silver')
  const hidden = airplane(0, true)
  hidden.visible = false
  for (const plane of [airliner, leader, hidden]) plane.position.copy(center)
  airliner.position.y += 16
  leader.position.x += 18
  scene.add(base, airliner, leader, hidden)
  scene.updateMatrixWorld()
  const camera = new PerspectiveCamera(50, 1, 0.32, 1000)
  camera.position.copy(center)
  camera.position.z += 60
  camera.updateMatrixWorld()
  const photos = photoPlanes(scene)
  const { layers, updateLayers } = renderLayers()
  const skin = airliner.children[0]
  // A tracking shot should detail only its subjects, even on the first frame.
  photos.update(null, [leader])
  assert.ok(leader.getObjectByName('canopy'))
  assert.ok(parked.visible && skin.visible)
  photos.restore()
  assert.equal(leader.getObjectByName('canopy'), undefined)
  photos.update(camera)
  assert.ok(!parked.visible && !skin.visible)
  assert.equal(hidden.children.length, 1)
  const detailed = airliner.getObjectByName('canopy').parent
  const apron = base.children.find((part) => part.userData.id === 7)
  assert.equal(leader.getObjectByName('canopy').parent.userData.livery, 'silver')
  assert.ok(detailed.matrixWorld.equals(airliner.matrixWorld))
  assert.ok(apron.position.equals(parked.position))
  assert.ok(apron.getObjectByName('tire'))
  updateLayers(scene)
  assert.ok(!layers.children.includes(parked))
  assert.ok(layers.children.includes(apron.getObjectByName('skin')))
  assert.ok(!apron.getObjectByName('core').visible)
  const paint = detailed.getObjectByName('skin').material.map
  assert.ok(paint && paint === apron.getObjectByName('skin').material.map)
  let released = false
  paint.addEventListener('dispose', () => {
    released = true
  })
  photos.restore()
  assert.ok(parked.visible && skin.visible)
  updateLayers(scene)
  assert.ok(layers.children.includes(parked))
  assert.ok(!layers.children.includes(apron.getObjectByName('skin')))
  assert.equal(airliner.children.length, 1)
  assert.equal(base.getObjectByName('canopy'), undefined)
  photos.update(camera)
  assert.ok(airliner.getObjectByName('canopy').parent === detailed)
  photos.restore()
  assert.ok(!released)
  camera.rotateY(Math.PI)
  camera.updateMatrixWorld()
  photos.update(camera)
  assert.ok(released && parked.visible && skin.visible)
  photos.restore()
  photos.update(null)
})

const panels = (plane) => plane.children.filter((c) => c.userData.hinge)
const aft = (mesh) => new Vector3(0, 0, 1).applyQuaternion(mesh.quaternion)

test('every airliner is longer than the largest sailboat in both flight and traffic', (t) => {
  const boats = []
  regatta(new Group(), sailingRoutes()[0], 0, boats)
  const size = (object) => new Box3().setFromObject(object, true).getSize(new Vector3())
  // Boats face +X and aircraft face -Z before their first flight update.
  const longest = Math.max(...boats.map((boat) => size(boat).x))
  for (const { id, name, type } of fleet) {
    if (type !== 'Airliner') continue
    const player = model(t, id)
    // Box3 includes hidden exhaust plumes extending behind the tail.
    player.remove(...player.children.filter((part) => part.name === 'core' || part.name === 'thrust'))
    const traffic = airplane(id, true)
    assert.deepEqual(player.scale, traffic.scale)
    for (const plane of [player, traffic]) {
      const { x, z } = size(plane)
      assert.ok(z > longest && z < 33, name)
      assert.ok(x > 30 && x < 41, name)
    }
  }
})

test('each canopy has a clear sightline and can be hidden independently of the hangar model', (t) => {
  for (const { frame, id, name } of fleet) {
    const plane = model(t, id)
    const { cockpit } = build(name, frame)
    const glass = plane.getObjectByName('canopy')
    plane.updateMatrixWorld()
    const parts = plane.children.filter((part) => part.isMesh)
    for (const side of [-1, 1]) {
      // Look across the cabin below the upper wing, or straight into
      // the airliner windscreen on either side of the centre post.
      // The open cockpits are seen head on instead: the pilot must look out
      // below any upper wing with only the windscreen ahead.
      const ray = cockpit === 'open'
        ? new Raycaster(new Vector3(side * 0.08, 1.14, -6), new Vector3(0, 0, 1))
        : frame === 7
        ? new Raycaster(new Vector3(side * 0.21, 0.64, -6).multiply(plane.scale), new Vector3(0, 0, 1))
        // The flying wings' cockpits sit almost flush with their backs.
        : new Raycaster(new Vector3(side * 0.7, cockpit === 'flush' ? 0.66 : 0.9, -0.73), new Vector3(-side, 0, 0))
      assert.equal(ray.intersectObjects(parts, false)[0]?.object.name, 'canopy', name)
    }
    glass.visible = false
    assert.ok(airplane(id).getObjectByName('canopy').visible, name)
    assert.equal(airplane(id, true).children.length, 1, name)
  }
})

test('stars and numbers replace the upper wing skin and stay clear of the moving panels', (t) => {
  for (const id of [0, 5, 9]) {
    const plane = model(t, id)
    const paint = plane.getObjectByName('wingPaint')
    assert.ok(paint.material.map && !paint.material.transparent)
    const parts = plane.children.filter((part) => part.isMesh)
    const move = attachSurfaces(plane)
    for (const steer of [-1, 1]) {
      move({ steer, brake: 1 })
      plane.updateMatrixWorld()
      for (const side of [-1, 1]) {
        // Sample both edges and the centre of the printed area. A loose
        // decal would produce a third hit above the top and bottom skins.
        const center = plane.userData.span * 0.69 - 0.75
        for (const offset of [-0.54, 0, 0.54]) {
          const x = side * (center + offset)
          const ray = new Raycaster(new Vector3(x, 3, -0.55), new Vector3(0, -1, 0))
          const hits = ray.intersectObjects(parts, false)
          assert.equal(hits.length, 2, fleet[id].type)
          assert.equal(hits[0].object, paint)
          assert.ok(Math.abs(hits[0].uv.x - (0.5 + side * (0.25 + offset / 3))) < 1e-6)
          assert.ok(Math.abs(hits[0].uv.y - 0.5) < 0.05)
        }
      }
    }
  }
})

test('tail stripes lie flush on both sides of the fixed fin and rudder', (t) => {
  const plane = model(t, 0)
  plane.updateMatrixWorld()
  const parts = plane.children.filter((part) => part.isMesh)
  for (const z of [3.2, 3.6]) {
    const hits = (y) => new Raycaster(new Vector3(2, y, z), new Vector3(-1, 0, 0))
      .intersectObjects(parts, false)
    const bare = hits(1.1)
    assert.equal(bare.length, 2)
    for (const stripe of [1.31, 1.57]) {
      const band = hits(stripe)
      assert.equal(band.length, 2)
      for (const [i, hit] of band.entries()) {
        assert.ok(Math.abs(hit.distance - bare[i].distance) < 1e-6)
        assert.equal(hit.object.name === 'rudder', z > 3.4)
      }
    }
  }
})

test('all airframes bank, pitch and yaw in aircraft axes and lower both flaps on braking', (t) => {
  for (const { frame, id, type } of fleet) {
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

test('each aircraft has a distinct wing outline with lights and trails on the modeled tips', (t) => {
  const outlines = new Map()
  for (const { id, name } of fleet) {
    const plane = model(t, id)
    const traffic = airplane(id, true)
    const { span, tip: [y, z], hull } = plane.userData
    const lights = plane.children.filter((part) => part.name === 'navigation')
    assert.equal(lights.length, 2, name)
    assert.deepEqual(traffic.userData.tip, [y, z], name)
    const lens = new Vector3(...traffic.userData.lens)
    const lamp = plane.children.find((part) => part.name === 'landing' && part.position.x > 0)
    assert.ok(lens.distanceTo(lamp.position) < 0.01, name)
    for (const light of lights) {
      const point = light.position
      assert.equal(Math.abs(point.x), span, name)
      assert.ok(point.distanceTo(new Vector3(point.x, y, z)) < 1, name)
      assert.ok(hull.some(([x, y, z, r]) => point.distanceTo(new Vector3(x, y, z)) <= r), name)
    }

    // Compare the actual leading and trailing edges in the traffic mesh,
    // ignoring paint, cockpit details and sub-decimetre differences.
    const positions = traffic.children[0].geometry.attributes.position
    const edges = []
    for (const t of [0.96, 1]) {
      const zs = []
      for (let i = 0; i < positions.count; i++) {
        if (Math.abs(positions.getX(i) - t * span) < 1e-5) zs.push(positions.getZ(i))
      }
      assert.ok(zs.length, name)
      edges.push(Math.min(...zs), Math.max(...zs))
    }
    assert.ok(Math.abs(edges.at(-1) - z) < 0.1, name)
    const key = [span, ...edges].map((n) => n.toFixed(1)).join(',')
    assert.ok(!outlines.has(key), name + ' shares the outline of ' + outlines.get(key))
    outlines.set(key, name)
  }
})

test('landing lamps shine clear of the airframe ahead of every aircraft', (t) => {
  for (const { id, name } of fleet) {
    const plane = model(t, id)
    plane.updateMatrixWorld(true)
    const airframe = plane.children.filter((part) => part.isMesh && part.name !== 'landing' && !part.material.transparent)
    const lamps = plane.children.filter((part) => part.name === 'landing')
    assert.equal(lamps.length, 2, name)
    // The halo sits just ahead of the glass. Pilots see it from below and ahead.
    for (const { children: [halo] } of lamps)
      for (const pitch of [0, -0.1, -0.3]) {
        const beam = new Raycaster(halo.getWorldPosition(new Vector3()), new Vector3(0, pitch, -1).normalize())
        assert.equal(beam.intersectObjects(airframe, false).length, 0, name)
      }
  }
})

test('browsing the hangar releases the paint of planes seen earlier and keeps the latest', (t) => {
  const skin = (id) => model(t, id).children.find((part) => part.material?.map && part.material.isMeshPhongMaterial)
  const [first, last] = [20, 21].map((id) => skin(id))
  const released = new Set()
  for (const [i, part] of [first, last].entries()) part.material.map.addEventListener('dispose', () => released.add(i))
  for (const id of [22, 23, 24]) {
    skin(id)
    // The plane being flown is asked for again, so it stays.
    assert.ok(skin(21).geometry === last.geometry)
  }
  assert.deepEqual([...released], [0])
  assert.ok(skin(20).geometry !== first.geometry)
})

test('Peregrine surface contact follows the detailed player mesh within ten centimetres', (t) => {
  const plane = model(t, 10)
  for (const [pitch, bank] of [[0, 0], [-0.45, 0], [0, 0.6], [0.1, -1.2], [0, Math.PI]]) {
    plane.rotation.set(pitch, 0, -bank, 'YXZ')
    plane.updateMatrixWorld()
    const v = new Vector3()
    let bottom = Infinity
    plane.traverseVisible(part => {
      if (!part.isMesh || part.material.transparent) return
      const pos = part.geometry.attributes.position
      for (let i = 0; i < pos.count; i++)
        bottom = Math.min(bottom, v.fromBufferAttribute(pos, i).applyMatrix4(part.matrixWorld).y)
    })
    const s = { ...launch(-1, 10), x: 3150, z: -3000, y: 0, pitch, bank, heading: 0 }
    s.y = -bottom + 0.1
    assert.equal(surfaceContact(s), undefined)
    s.y = -bottom - 0.1
    assert.equal(surfaceContact(s).level, 0)
  }
})
