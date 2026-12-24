import * as T from 'three'
import { trafficLights } from './atmosphere.js'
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

function depot(root, i) {
  const group = new T.Group(), barge = new T.Group(), boatGroup = new T.Group()
  root.add(group, boatGroup)
  group.add(barge)
  let boat, trail
  const course = boatCourse(i)
  const box = (w, h, d, color, x, y, z) => solid(barge, new T.BoxGeometry(w, h, d), color, x, y, z)
  box(40, 2, 31, 0x193653, 0, .8, 0)
  for (const side of [-1, 1]) {
    box(40, .4, 2, gold, 0, 2, side * 14)
    for (const x of [-16, 16]) box(5, 3, 6, 0xd77832, x, 3, side * 8)
  }
  box(20, .2, 5, 0xffffff, 0, 2, 0)
  box(5, .3, 20, 0xffffff, 0, 2, 0)
  const beacon = lamp(group)
  const flare = solid(group, new T.CylinderGeometry(.5, 3, 28), 0xff7040, 0, 16)
  const load = new T.Group()
  root.add(load)
  solid(load, new T.BoxGeometry(4, 4, 4), gold)
  solid(load, new T.BoxGeometry(1, 4.1, 4.1), 0xffffff)
  for (const side of [-1, 1]) {
    const cord = solid(load, new T.CylinderGeometry(.06, .06, 6.5), 0xffffff, side * 2.5, 4)
    cord.rotation.z = -side * .81
  }
  const chute = solid(load, new T.SphereGeometry(5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xff8042, 0, 6)
  return (s, m, camera) => {
    const g = dropSite(m, i, s.time)
    const drop = s.drops.find(d => d.i === i)
    const age = drop && (s.time - drop.time) / drop.duration
    group.position.set(g.x, 0, g.z)
    boatGroup.visible = !!m.boats
    barge.visible = !m.boats
    flare.visible = !!m.flares && !drop
    if (m.boats) {
      boat ??= trawler(boatGroup, 0xe54e32)
      trail ??= wake(boatGroup)
      const p = pose(course, s.time)
      boatGroup.position.set(m.route[i].x, 0, m.route[i].z)
      boat.position.set(p.x, 0, p.z)
      boat.rotation.y = p.yaw
      updateWake(trail, course, s.time, p, 23, 8.6)
    }
    const size = clamp(dist(s, g) * .007, 2.2, 23)
    beacon(camera, { x: 0, y: m.flares ? 32 : 20, z: 0 }, drop ? 0 : size, m.flares ? 2 : 1)
    load.visible = !!drop && age <= 1.5
    if (load.visible) {
      load.position.lerpVectors(drop.start, drop.end, 1 - (1 - clamp(age)) ** 5)
      load.position.y = drop.start.y + (drop.end.y - drop.start.y) * clamp(age) ** 1.35 + 1
      chute.visible = age < 1
    }
  }
}

// Temporary stations use the landscape's single shadow projector. Aim
// the active lens along the incoming leg instead of sweeping the horizon.
function stations(root, m) {
  const tower = lighthouses()[0]
  const lamps = m.route.map((g, i) => {
    const site = new T.Group()
    root.add(site)
    const light = lamp(site)
    const village = m.lights && i > 0 && i < m.route.length - 1
    const x = g.x + (m.beams ? 96 * Math.cos(g.heading) : 0)
    const z = g.z + (m.beams ? 96 * Math.sin(g.heading) : 0)
    const y = flightSurface(x, z)
    if (!village) {
      const model = tower.clone()
      model.position.set(x, y, z)
      model.scale.setScalar(1)
      root.add(model)
      solid(root, new T.CylinderGeometry(17, 28, 18, 12), 0x47596a, x, y, z)
    }
    const origin = new T.Vector3(x, y + (village ? 28 : 68), z)
    const before = m.route[i - 1] ?? m.start
    const direction = new T.Vector3().copy(before).sub(origin).normalize()
    return { site, origin, direction, light }
  })
  return (s, camera) => {
    const active = lamps[s.progress]
    for (const l of lamps) l.site.visible = l === active
    if (!active) return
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

export function navigationLights(scene) {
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
      groups.set(m, { root, depots: m.finale ? [depot(root, 5)] : m.drops && m.route.map((_, i) => depot(root, i)),
        convoy: m.convoy && fleet(root), lights: (m.lights || m.beams) && stations(root, m),
        tips: m.guide === 'lights' ? wingLights(root) : undefined })
    }
    const group = groups.get(m)
    group.root.visible = true
    group.convoy?.(s, m)
    group.tips?.(s, m, camera)
    if (group.depots) for (const draw of group.depots) draw(s, m, camera)
    return group.lights?.(s, camera)
  }
}
