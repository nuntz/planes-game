import * as T from 'three'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createObstacles } from '../src/obstacles.js'
import { islandLife } from '../src/islandLife.js'
import { veil } from '../src/watersheds.js'
import { headwaters } from '../src/headwaters.js'
import { airfield } from '../src/airfield.js'
import { landscape } from '../src/land.js'
import { createSights } from '../src/sights.js'
import { landmarks } from '../src/explore.js'
import { launch, advance, freeFlight } from '../src/flight.js'
import { height, waterLevel, fields, missions, dist, bearing } from '../src/world.js'
import { conditions, pinnedSky, tickWeather } from '../src/weather.js'
import { control } from './pilot.js'
import { sailApproach, treeApproach } from './approaches.js'

const scene = new T.Scene()
const obstacles = createObstacles(landscape(scene).solids, createSights(scene))
const sky = conditions({ dayTime: 210, weatherTime: 0 })

function pass(approach, steps = 70, flight = freeFlight(launch(0))) {
  const s = Object.assign(flight, approach)
  const traffic = { check() {}, reset() {} }
  for (let i = 0; i < steps; i++) {
    const event = advance(s, {}, 1 / 60, traffic, sky, obstacles)
    if (event === 'crash') {
      assert.equal(s.crashes, 1)
      assert.equal(s.shield, 3)
      return traffic.impact.obstacle || 'Ground'
    }
    if (event === 'landed') return event
  }
}

test('trees, cabin roofs and rocks follow the streamed landscape', () => {
  assert.equal(pass(treeApproach), 'Tree')
  assert.equal(pass({ ...treeApproach, y: 170 }), undefined)
  assert.equal(pass({ x: 453, y: 90, z: 70 }, 34), 'Cabin')
  assert.equal(pass({ x: 1411, y: 14, z: 342 }, 34), 'Rock')
})

test('the lagoon bungalows and jetty are solid with room to fly between the roofs', () => {
  const approach = { x: -154, z: 5620, y: 11 }
  assert.equal(pass(approach, 30), 'Cabin')
  assert.equal(pass({ ...approach, y: 24 }, 30), undefined)
  assert.equal(pass({ ...approach, x: -138 }, 30), undefined)
  // Sweep just above the water, through the deck.
  const s = { ...launch(0), x: -138, z: 5612, y: 4.5 }
  obstacles.begin(s)
  s.z -= 6
  s.time += 1 / 60
  assert.equal(obstacles.check(s, sky), 'Cabin')
})

test('scenery collisions reach the scaled airliner cabin and wingtips', () => {
  const post = new T.Mesh(new T.BoxGeometry(0.1, 0.1, 0.1))
  const contact = createObstacles((s, sky, visit) => visit(post, 'Post'))
  const hit = (x, y, z) => {
    const s = { ...launch(-1, 7), x: 0, y: 100, z: 0, heading: 0 }
    post.position.set(x, s.y + y, z)
    contact.begin(s)
    return contact.check(s, sky)
  }
  assert.equal(hit(0, 2, 0), 'Post')
  assert.equal(hit(0, 3, 0), undefined)
  assert.equal(hit(18, 1.65, 4.5), 'Post')
  assert.equal(hit(20, 1.65, 4.5), undefined)
})

test('cutter collisions follow the moving rig, leaving room beside and above the sails', () => {
  assert.equal(pass(sailApproach()), 'Sailboat')
  assert.equal(pass(sailApproach(38, -3)), 'Sailboat')
  assert.equal(pass({ ...sailApproach(), y: 52 }), undefined)
  assert.equal(pass({ ...sailApproach(5, 18), y: 30 }), undefined)
  assert.equal(pass({ ...sailApproach(), time: 45 }), undefined)
  assert.equal(pass(sailApproach(), 70, launch(0)), undefined)
})

test('airfield structures, the lighthouse and wind turbines are solid but the runway is clear', () => {
  const { x, z } = fields[0]
  const mission = launch(0)
  assert.equal(pass({ x: x - 65, z: z - 270, y: 70 }), undefined)
  assert.equal(pass({ x: x - 65, z: z - 270, y: 48 }, 70, mission), 'Control tower')
  assert.equal(mission.penalty, 4)
  assert.equal(pass({ x: x - 76, z: z + 50, y: 26 }), 'Hangar')
  assert.equal(pass({ x: x - 43, z: z + 30, y: 25, roll: Math.PI / 2 }), 'Parked plane')
  assert.equal(pass({ x: x + 43, z: z + 316, y: 28 }), 'Windsock')
  assert.equal(pass({ x: 317, z: 534, y: 45 }), 'Lighthouse')
  assert.equal(pass({ x: 539, z: 637, y: height(539, 601) + 66 }), 'Wind turbine')
  for (const heading of [0, Math.PI]) {
    assert.equal(pass({ x, z, heading, y: 26 }, 380), undefined)
    assert.equal(pass({ x, z, heading, y: 25, speed: 40 }), 'landed')
  }
})

test('the centre hangar is open to its back wall and the next bay is shut', () => {
  const { x, z } = fields[0]
  const enter = (bay, end) => {
    const s = { ...launch(-1), x: x - 52, y: 23, z: z + bay, heading: -Math.PI / 2 }
    obstacles.begin(s)
    s.x = x - end
    s.time += 1 / 60
    return obstacles.check(s, sky)
  }
  assert.equal(enter(0, 74), undefined)
  assert.equal(enter(0, 96), 'Hangar')
  assert.equal(enter(-100, 74), 'Hangar')
})

test('the tower radar tracks the airfield clock through a replay seek', () => {
  const field = airfield(fields[0], 0)
  const scanner = field.children.find((part) => part.userData.obstacle === 'Control tower')
  const pose = (time) => {
    field.update(sky, time)
    return scanner.localToWorld(new T.Vector3(4, 1, 0))
  }
  const first = pose(0)
  assert.ok(pose(1).distanceTo(first) > 2)
  assert.deepEqual(pose(0), first)
})

test('the same pass clears an open gap and hits a rotating blade a second later', () => {
  const aboveHub = { x: 539, z: 637, y: height(539, 601) + 102 }
  assert.equal(pass(aboveHub), undefined)
  assert.equal(pass({ ...aboveHub, time: 1 }), 'Wind turbine')
})

test('the ice arch has a flyable passage and the pier is solid in missions and free flight', () => {
  const { x, z } = landmarks.find((p) => p.id === 'ice')
  assert.equal(pass({ x, z: z + 95, y: 45 }, 190), undefined)
  assert.equal(pass({ x, z: z + 95, y: 106 }, 190), 'Penguin Passage')
  const wheel = { x: -218, z: -145, y: 75 }
  assert.equal(pass(wheel), 'Carousel Pier')
  assert.equal(pass(wheel, 70, launch(0)), 'Carousel Pier')
  assert.equal(pass({ ...wheel, shield: 3 }), undefined)
})

test('all 54 mission paths clear the landmark models from launch through the last gate', () => {
  const world = new T.Scene()
  const river = headwaters(world),
    life = islandLife(world)
  const sights = createObstacles(createSights(world), (s, sky, visit) => {
    river(s, visit)
    life.solids(s, visit)
  })
  for (const m of missions) {
    const s = launch(m.id)
    const path = [...m.route]
    if (m.kind === 3) path.push(m.route[0])
    let a = m.start
    for (const b of path) {
      const steps = Math.ceil(dist(a, b) / 40)
      s.heading = bearing(a, b)
      for (let j = 1; j <= steps; j++) {
        sights.begin(s)
        Object.assign(s, new T.Vector3().lerpVectors(a, b, j / steps))
        s.time += dist(a, b) / steps / 68
        assert.equal(sights.check(s, sky), undefined, m.name)
      }
      a = b
    }
  }
})

test('the chalk arch is open over the water and solid at the crown and pillars', () => {
  for (const id of [-1, 0]) {
    const approach = { x: 310, z: -68, y: 62 }
    assert.equal(pass(approach, 230, launch(id)), undefined)
    const reverse = { x: 310, z: -395, y: 60, heading: Math.PI }
    assert.equal(pass(reverse, 230, launch(id, 7)), undefined)
    assert.equal(pass({ ...approach, y: 132 }, 180, launch(id)), 'Chalk arch')
    assert.equal(pass({ ...approach, x: 204 }, 180, launch(id)), 'Chalk arch')
  }
})

test('both Bridal Veil curtains block the aircraft below the lip and leave room to cross above it', () => {
  assert.equal(veil.drops.length, 2)
  for (const { lip, pool } of veil.drops) {
    const cross = (y) => {
      const s = { ...launch(-1), x: pool.x - 10, y, z: (pool.z + lip.z) / 2, heading: Math.PI / 2 }
      obstacles.begin(s)
      s.x = lip.x + 5
      s.time += 1
      return obstacles.check(s, sky)
    }
    assert.equal(cross((lip.y + pool.y) / 2), veil.name)
    assert.equal(cross(lip.y + 35), undefined)
  }
})

test('low passes strike coastal formations while higher passes clear them', () => {
  const channel = { x: -6800, z: -300, y: 56, heading: -Math.PI / 2 }
  assert.equal(pass(channel, 210), 'Basalt falls')
  assert.equal(pass({ ...channel, z: -380 }, 210), 'Basalt columns')
  assert.equal(pass({ ...channel, y: 320 }, 210), undefined)
  const sound = { x: -7100, z: -5940, y: 47 }
  assert.equal(pass(sound, 270), 'Pack ice')
  assert.equal(pass({ ...sound, y: 174 }, 270), undefined)
})

test('farm roofs and sandstone spires are solid beneath a clear flight path', () => {
  const farm = { x: 5184, z: -6728, y: 264 }
  assert.equal(pass(farm, 100), 'Farmstead')
  assert.equal(pass({ ...farm, y: 310 }, 100), undefined)
  const cap = { x: -6415, z: 5200, y: 551 }
  assert.equal(pass(cap, 135), 'Sandstone spires')
  assert.equal(pass({ ...cap, y: 605 }, 135), undefined)
})

test('physical visitors can be hit, but fireworks and rainbows are harmless', () => {
  function approach(id, x = 0, y = 580) {
    const event = { x: 0, y: 580, z: 0, heading: 0, id, born: 0, seed: 0 }
    return pass({ x, y, z: 76, explore: { events: [event] } }, 140)
  }
  assert.equal(approach('balloons', -10, 569), 'Balloon Jubilee')
  assert.equal(approach('balloons'), undefined)
  assert.equal(approach('whale', -7), 'Cloud Whales')
  assert.equal(approach('fireworks'), undefined)
  assert.equal(approach('rainbow'), undefined)
})

test('a thin object can strike a wing between samples; gaps and effects stay clear', () => {
  const panel = new T.Mesh(new T.PlaneGeometry(0.25, 2))
  const detector = createObstacles((s, sky, visit) => visit(panel, 'Panel'))
  const s = { ...launch(0), x: 0, y: 0, z: 0 }
  function sweep(start, end) {
    s.z = start
    detector.begin(s)
    s.z = end
    s.time += 1 / 60
    return detector.check(s, sky)
  }
  panel.position.x = 5.85
  assert.equal(sweep(10, -10), 'Panel')
  panel.position.x = 6.8
  assert.equal(sweep(10, -10), undefined)
  panel.position.set(5.85, 0, 4)
  assert.equal(sweep(0, 0), undefined)
  panel.position.z = -4
  assert.equal(sweep(0, 0), 'Panel')
  panel.userData.effect = true
  assert.equal(sweep(10, -10), undefined)
})

test('a level flight clears the Copper Narrows tunnel but the roof is solid', () => {
  const line = { x: -6800, y: 175, z: 4756, heading: 1.62 }
  assert.equal(pass(line, 226), undefined)
  assert.equal(pass({ ...line, y: 266 }, 125), 'Sandstone tunnel')
})

test('inland water and lava stop a descent above the carved floor', () => {
  for (const [x, z, level] of [[1338, -810, 408], [2650, 2930, 467]]) {
    assert.equal(pass({ x, z, y: level + 4 }, 1), undefined)
    assert.equal(pass({ x, z, y: level + 1.5 }, 1), 'Ground')
  }
})

test('the dam, chapel, outlying beacons and harbour crane have physical silhouettes', () => {
  assert.equal(pass({ x: -600, z: -7695, y: 310, heading: Math.PI }, 55), 'Dam')
  assert.equal(pass({ x: -5712, z: 1530, y: 143 }, 50), 'Hill chapel')
  assert.equal(pass({ x: -3550, z: -2860, y: 111 }, 50), 'Lighthouse')
  assert.equal(pass({ x: 3080, z: -5260, y: 95 }, 50), 'Lighthouse')
  assert.equal(pass({ x: 6759, z: 977, y: 12 }, 38), 'Harbour')
})

test('floats ride the Cloudmill and basalt pools without colliding with their water meshes', () => {
  for (const [x, z, heading] of [[-6150, 144, Math.PI], [-7120, -334, Math.PI / 2]]) {
    const s = { ...launch(-1, 6), x, z, heading, speed: 31, pitch: -0.19, y: waterLevel(x, z) + 3 }
    for (let i = 0; i < 200; i++)
      advance(s, { lift: -1, brake: true }, 1 / 60, null, sky, obstacles)
    assert.ok(s.afloat && s.parked && !s.speed && !s.crashes)
    assert.equal(s.y, waterLevel(s.x, s.z) + 1.85)
    // Both sheltered pools have a clear exit to the west.
    for (let i = 0; i < Math.round((1.5 * Math.PI - heading) * 60 / 0.95); i++)
      advance(s, { steer: 1 }, 1 / 60, null, sky, obstacles)
    for (let i = 0; i < 240; i++)
      advance(s, { lift: 1 }, 1 / 60, null, sky, obstacles)
    assert.ok(!s.afloat && !s.takeoff && !s.crashes)
  }
})

test('low passes follow the visible hillside between terrain vertices', () => {
  const x = 357, z = 500
  const floor = obstacles.terrain(x, z)
  assert.ok(height(x, z) > floor + 6)
  const ray = new T.Raycaster(new T.Vector3(x, 100, z), new T.Vector3(0, -1, 0))
  const tile = scene.children.find(part => part.terrain && part.terrain(x, z) === floor)
  const hits = ray.intersectObject(tile.children.find(part => part.geometry.attributes.region))
  assert.ok(hits.some(hit => Math.abs(hit.point.y - floor) < 0.001))
  const pilot = { ...launch(-1, 10), x, z, y: floor + 6, heading: 0, shield: 1 }
  assert.equal(advance(pilot, {}, 1 / 60, undefined, undefined, obstacles), undefined)
  pilot.y = floor
  assert.equal(advance(pilot, {}, 1 / 60, undefined, undefined, obstacles), 'crash')
})

test('every order of the three relief drops leaves a clear approach to the runway', () => {
  for (const order of ['012', '021', '102', '120', '201', '210']) {
    const s = launch(35)
    const clock = {}, wind = {}
    const traffic = { check() {}, reset() {} }
    for (let i = 0; i < 300 * 60 && !s.done && !s.crashes; i++) {
      const destination = missions[35].route[order[s.progress]]
      tickWeather(clock, 1 / 60, wind, pinnedSky(s, clock))
      advance(s, control(s, destination), 1 / 60, traffic, wind, obstacles)
    }
    assert.equal(s.crashes, 0, order + ' · ' + traffic.impact?.obstacle)
    assert.equal(s.drops.map(d => d.i).join(''), order)
    assert.ok(s.done && s.parked, order)
  }
})
