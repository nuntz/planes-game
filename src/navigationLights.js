import * as T from 'three'
import { trafficLights } from './atmosphere.js'
import { supplyDrop, supplyModels, pontoon, distressFlare } from './airdrop.js'
import { model, enamel, gold as yellow, ink, cream } from './models.js'
import { halo } from './beacon.js'
import { lighthouses } from './airfield.js'
import { trawler } from './shipping.js'
import { wake, updateWake } from './marine.js'
import { pose } from './explore.js'
import { guidePose, linePoint } from './objectives.js'
import { airplane } from './planes.js'
import { approachFix, dropSite, boatCourse, supplyLine } from './navigation.js'
import { bearing, clamp, dist, flightSurface, missions } from './world.js'

const gold = 0xffcf32
function solid(group, geometry, color, x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ color, fog: false }))
  mesh.position.set(x, y, z)
  group.add(mesh)
  return mesh
}

function lamp(group, color = gold) {
  const glow = halo()
  group.add(glow)
  const bulb = solid(group, new T.SphereGeometry(1, 12, 8), color)
  return (camera, p, radius, power = 1) => {
    glow.position.copy(p)
    glow.quaternion.copy(camera.quaternion)
    glow.material.uniforms.intensity.value = power
    glow.scale.setScalar(radius * 9)
    bulb.scale.setScalar(radius)
    bulb.position.copy(p)
  }
}

function fleet(root) {
  let path, line
  const planes = [0, 1, 2].map(() => airplane(8, true))
  root.add(...planes)
  const lights = trafficLights(root, planes)
  return (s, m) => {
    if (!line || path !== s.supplyPath) {
      path = s.supplyPath
      line = supplyLine(missions[m.convoy], path)
    }
    for (const [i, plane] of planes.entries()) {
      const along = (300 + s.time * 54 - i * 85) % (line.length + 340)
      plane.visible = along < line.length
      if (!plane.visible) continue
      const a = linePoint(line, Math.max(0, along - 32))
      const b = linePoint(line, Math.min(line.length, along + 32))
      plane.position.copy(linePoint(line, along))
      plane.rotation.set(Math.atan2(b.y - a.y, 64), -bearing(a, b), 0, 'YXZ')
    }
    lights()
  }
}

function depot(root, m, i, supplies) {
  const group = new T.Group()
  root.add(group)
  let boat, trail, course
  if (m.boats) {
    const base = new T.Group()
    base.position.set(m.route[i].x, 0, m.route[i].z)
    root.add(base)
    course = boatCourse(i)
    boat = trawler(base, 0xe54e32)
    trail = wake(base)
  } else {
    group.add(supplies.deck.clone())
  }
  const beacon = lamp(group, m.flares ? 0xfff6bd : gold)
  const flare = m.flares && distressFlare(group)
  let load
  return (s, camera, still) => {
    const g = dropSite(m, i, s.time)
    const drop = s.drops.find(d => d.i === i)
    group.position.set(g.x, 0, g.z)
    if (boat) {
      const p = pose(course, s.time)
      boat.position.set(p.x, 0, p.z)
      boat.rotation.y = p.yaw
      updateWake(trail, course, s.time, p, 23, 8.6)
    }
    const size = drop ? 0 : clamp(dist(s, g) * .007, flare ? 1.25 : 2.2, 23)
    if (flare) flare(still ? 0 : s.time, size)
    beacon(camera, { x: 0, y: flare ? 32 : 20, z: 0 }, flare ? size * .48 : size, flare ? 2 : 1)
    if (drop && !load) load = supplyDrop(root, supplies.models ??= supplyModels())
    load?.(drop, s.time, still)
  }
}

// A portable searchlight on splayed legs. The yoke pans around the
// vertical axis, while the barrel tilts on its two side bearings.
function searchlight(root, site, pivot, incoming) {
  const stand = model(root, pivot.x, pivot.y - 11, pivot.z)
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    stand.box(ink, 3 * x, .22, 3 * z, 1.6, .65, 1.6)
    stand.beam(yellow, [3 * x, .45, 3 * z], [x, 6.2, z], .32)
    stand.beam(cream, [2.6 * x, 1.55, 2.6 * z], [-x, 6, z], .12)
  }
  stand.box(ink, 0, 1.2, 0, 4, 2.4, 3)
  stand.drum(ink, 0, 6.3, 0, 2, 2.5, .8)
  stand.drum(yellow, 0, 6.9, 0, 1.9, 1.9, .45)
  stand.finish(false, enamel)

  const yoke = model(stand.group, 0, 11, 0)
  yoke.box(yellow, 0, -3.7, 0, 7, .7, 1)
  for (const side of [-1, 1]) {
    yoke.box(yellow, side * 3.25, -1.8, 0, .55, 4.2, 1)
    yoke.drum(ink, side * 3.1, 0, 0, .84, .84, 1.3, 16, Math.PI / 2)
    yoke.drum(cream, side * 3.8, 0, 0, .49, .49, .2, 16, Math.PI / 2)
  }
  yoke.finish(false, enamel)
  const barrel = model(yoke.group)
  barrel.drum(ink, 0, 0, 0, 2.8, 2.45, 5, 24, 0, Math.PI / 2)
  barrel.drum(yellow, 0, 0, -1.7, 2.62, 2.62, .65, 24, 0, Math.PI / 2)
  barrel.drum(cream, 0, 0, 2.45, 2.94, 2.94, .55, 24, 0, Math.PI / 2)
  barrel.drum(0x6095ab, 0, 0, 2.74, 2.54, 2.54, .08, 24, 0, Math.PI / 2)
  barrel.finish(false, enamel)
  const glass = solid(site, new T.CircleGeometry(2.52, 32), 0xfff7cf)
  const glow = halo()
  site.add(glow)
  const origin = new T.Vector3()
  const direction = new T.Vector3()
  const station = { origin, direction, searchlight: true }
  const yaw = Math.atan2(incoming.x, incoming.z)
  const elevation = Math.asin(incoming.y)
  yoke.group.rotation.y = yaw
  barrel.group.rotation.x = -elevation
  return (camera, sweep = 0) => {
    const tilt = elevation + sweep * .46
    yoke.group.rotation.y = yaw + sweep
    barrel.group.rotation.x = -tilt
    glass.rotation.set(-tilt, yaw + sweep, 0, 'YXZ')
    direction.set(0, 0, 1).applyQuaternion(glass.quaternion)
    origin.copy(pivot).addScaledVector(direction, 2.8)
    glass.position.copy(origin)
    glow.position.copy(origin).addScaledVector(direction, .15)
    glow.quaternion.copy(camera.quaternion)
    glow.scale.setScalar(Math.max(9, (camera.position.distanceTo(origin) - 260) * .065))
    glow.material.uniforms.intensity.value = 1.25
    return station
  }
}

// Aim along the incoming leg in flight. Only the village close-up pans.
function stations(root, m) {
  const tower = lighthouses()[0]
  const lamps = m.route.map((g, i) => {
    const site = new T.Group()
    root.add(site)
    const village = m.lights && i > 0 && i < m.route.length - 1
    const x = g.x + (m.beams ? 96 * Math.cos(g.heading) : 0)
    const z = g.z + (m.beams ? 96 * Math.sin(g.heading) : 0)
    const y = flightSurface(x, z)
    const origin = new T.Vector3(x, y + (village ? 11 : 68), z)
    const before = m.route[i - 1] ?? m.start
    const direction = new T.Vector3().copy(before).sub(origin).normalize()
    if (village) return { site, aim: searchlight(root, site, origin, direction) }
    const model = tower.clone()
    model.scale.setScalar(1)
    model.position.set(x, y, z)
    root.add(model)
    solid(root, new T.CylinderGeometry(17, 28, 18, 12), 0x47596a, x, y, z)
    return { site, origin, direction, light: lamp(site) }
  })
  return (s, camera) => {
    const active = lamps[s.progress]
    for (const l of lamps) l.site.visible = l === active
    if (!active) return
    if (active.aim) return active.aim(camera, s.sweep)
    const d = camera.position.distanceTo(active.origin)
    active.light(camera, active.origin, Math.max(5, d * .009), 2)
    return active
  }
}

function wingLights(root) {
  const tips = [0xff583c, 0xffffff, 0x70ffe1].map(c => lamp(root, c))
  return (s, m, camera) => {
    const g = guidePose(s, m)
    const size = clamp(dist(s, g) * .008, .9, 2.8)
    tips.forEach((light, i) => {
      const r = (i - 1) * 8
      light(camera, { x: g.x + r * Math.cos(g.heading), y: g.y + (r ? r * Math.sin(g.bank) : 2),
        z: g.z + r * Math.sin(g.heading) }, size, 1.5)
    })
  }
}

export function navigationLights(scene, reducedMotion) {
  const supplies = {}
  const groups = new Map()
  const fix = new T.Group()
  scene.add(fix)
  const approach = lamp(fix)
  return (s, m, camera, studio) => {
    const light = m?.finale && s.progress === 6
    fix.visible = !studio && (!!s.joining || light) && !s.done
    if (fix.visible) approach(camera, light ? m.route[6] : approachFix(s), 6)
    for (const { root } of groups.values()) root.visible = false
    if (studio || s.done || !(m?.finale || m?.drops || m?.lights || m?.beams || m?.guide === 'lights')) return
    if (!groups.has(m)) {
      const root = new T.Group()
      scene.add(root)
      if ((m.drops || m.finale) && !m.boats) supplies.deck ??= pontoon(new T.Group())
      const depots = m.finale ? [depot(root, m, 5, supplies)] : m.drops && m.route.map((_, i) => depot(root, m, i, supplies))
      groups.set(m, { root, depots,
        convoy: m.convoy && fleet(root), lights: (m.lights || m.beams) && stations(root, m),
        tips: m.guide === 'lights' ? wingLights(root) : undefined })
    }
    const group = groups.get(m)
    group.root.visible = true
    group.convoy?.(s, m)
    group.tips?.(s, m, camera)
    if (group.depots) for (const draw of group.depots) draw(s, camera, reducedMotion.matches)
    return group.lights?.(s, camera)
  }
}
