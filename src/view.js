import { sunlight, shadowPass, aircraftLayer, sunlit, updateLandingLights } from './lighting.js'
import { exploring, guide, discoveryPosition } from './explore.js'
import { createSights, rainbowRibbon } from './sights.js'
import { floatWake } from './marine.js'
import { createTraffic, services } from './traffic.js'
import { createBurst } from './crash.js'
import * as T from 'three'
import { airplane, attachPropellers, fleet } from './planes.js'
import { arrivalLights, rainCurtain, trafficLights } from './atmosphere.js'
import { createObstacles } from './obstacles.js'
import { landscape } from './land.js'
import { attachGear, playerGear, trafficGear } from './gear.js'
import { missions, dist, TAU, clamp, mix, height } from './world.js'
import { target, runway } from './flight.js'
import { aimAtGate, ringCourse } from './racing.js'

function ring(action, active) {
  const group = new T.Group()
  const color = action === 'roll' ? 0xff3389 : action === 'boost' ? 0x00dcff : 0xffbe10
  function arc(radius, width, c, alpha, from = 0, angle = TAU) {
    const mesh = new T.Mesh(
      new T.TorusGeometry(radius, width, 8, Math.ceil((96 * angle) / TAU), angle),
      new T.MeshBasicMaterial({ color: c, opacity: alpha, transparent: alpha < 1, depthWrite: alpha === 1 }),
    )
    mesh.rotation.z = from
    group.add(mesh)
  }
  if (!active) {
    arc(1, 0.038, color, 0.84)
    arc(0.96, 0.009, 0xfffee0, 0.76)
    return group
  }
  arc(1, 0.047, color, 1)
  arc(1, 0.082, color, 0.24)
  arc(0.948, 0.009, 0xfffee0, 1)
  for (let i = 0; i < 8; i++) arc(1, 0.05, 0xffffed, 1, (i * TAU) / 8 - 0.067, 0.134)
  // Four inward pointers make the live ring distinct against cloud or snow.
  const positions = []
  for (let i = 0; i < 4; i++) {
    const a = (i * TAU) / 4
    for (const edge of [-0.105, 0.105])
      for (const [x, y] of [
        [edge, 1.19],
        [0, 1.085],
        [0, 1.155],
        [edge, 1.19],
        [0, 1.155],
        [edge, 1.26],
      ])
        positions.push(Math.cos(a) * x - Math.sin(a) * y, Math.sin(a) * x + Math.cos(a) * y, 0)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  const pointers = new T.Mesh(geometry, new T.MeshBasicMaterial({ color, side: T.DoubleSide }))
  group.add(pointers)
  group.userData.pointers = pointers
  return group
}
const v = new T.Vector3()
function trail(scene, w, opacity) {
  const g = new T.BufferGeometry(),
    a = new Float32Array(34 * 3),
    al = [],
    ix = []
  for (let i = 0; i <= 16; i++) {
    al.push(1, 1, 1, opacity * (1 - i / 16), 1, 1, 1, opacity * (1 - i / 16))
    if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 + 1, i * 2 - 1)
  }
  g.setIndex(ix)
  g.setAttribute('position', new T.BufferAttribute(a, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(al, 4))
  const m = new T.Mesh(
    g,
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, vertexColors: true }),
  )
  m.frustumCulled = false
  scene.add(m)
  // Keep the exhaust where it was emitted as an aircraft pitches over a ridge.
  const history = Array.from({ length: 17 }, () => new T.Vector3())
  const tip = new T.Vector3()
  let started = false
  return (obj, x, len, swell = 0) => {
    m.visible = obj.visible && len > 0
    if (!m.visible) {
      started = false
      return
    }
    m.material.opacity = (1 - 0.47 * sunlight.night.value) * (obj.userData.fade ?? 1)
    if (x) tip.set(x, obj.userData.tip[0], obj.userData.tip[1]).applyMatrix4(obj.matrixWorld)
    else tip.copy(obj.position)
    const spacing = len / 16
    if (!started || history[0].distanceToSquared(tip) > 100 ** 2) {
      history.forEach((point, i) =>
        point
          .set(0, 0, i * spacing)
          .applyQuaternion(obj.quaternion)
          .add(tip),
      )
      started = true
    }
    history[0].copy(tip)
    for (let i = 1; i < history.length; i++) {
      const distance = history[i].distanceTo(history[i - 1])
      if (distance > spacing) history[i].lerp(history[i - 1], 1 - spacing / distance)
    }
    for (let i = 0; i <= 16; i++) {
      const size = w * (1 + i * 0.24 + swell)
      v.copy(history[i])
      for (let j = 0; j < 2; j++)
        a.set([v.x + (j - 0.5) * size, v.y + (j - 0.5) * size * 0.55, v.z], 6 * i + j * 3)
    }
    g.attributes.position.needsUpdate = true
  }
}
export function createView(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(56, 1, 0.32, 11500)
  function resize() {
    camera.aspect = innerWidth / innerHeight
    renderer.setPixelRatio(Math.min(1.6, devicePixelRatio))
    renderer.setSize(innerWidth, innerHeight)
    camera.updateProjectionMatrix()
  }
  resize()
  addEventListener('resize', resize)
  const land = landscape(scene),
    traffic = createTraffic(),
    burst = createBurst(scene)
  scene.add(...traffic.all)
  const sights = createSights(scene)
  const rain = rainCurtain(scene)
  const beacons = trafficLights(scene, traffic.all)
  // Fade traffic into the haze without changing the route.
  const crossings = traffic.planes.map((plane) => {
    const mesh = plane.children[0],
      solid = mesh.material,
      faint = solid.clone()
    faint.transparent = true
    return (pilot) => {
      const d = plane.position.distanceToSquared(pilot)
      const fade = 1 - T.MathUtils.smoothstep(d, 3800 ** 2, 6100 ** 2)
      plane.userData.fade = fade
      mesh.material = fade === 1 ? solid : faint
      faint.opacity = fade
      mesh.visible = fade > 0
    }
  })
  const contrails = traffic.planes.map(() => trail(scene, 0.85, 0.62))
  const rings = Array.from({ length: 5 }, (_, i) => ['', 'roll', 'boost'].map((a) => ring(a, !i)))
  for (const g of rings.flat()) scene.add(g)
  const ribbons = [rainbowRibbon(scene, -1), rainbowRibbon(scene, 1)]
  const trails = [trail(scene, 0.134, 0.68), trail(scene, -0.134, 0.68)]
  const propellers = traffic.all.map(attachPropellers)
  const playerWash = floatWake(scene)
  const arrivals = traffic.planes.map((plane, i) => {
    const spec = fleet[services[i].id]
    const gear = attachGear(plane, spec)
    const lamps = arrivalLights(scene, plane)
    const wash = services[i].water ? floatWake(scene) : null
    const shadow = new T.Mesh(
      plane.children[0].geometry,
      new T.MeshBasicMaterial({
        color: 0x142c46,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    )
    scene.add(shadow)
    return (time, pilot) => {
      const { speed, water } = plane.userData
      const { x, y, z } = plane.position
      const near = plane.visible && plane.position.distanceToSquared(pilot) < 850 ** 2
      if (gear) gear(near ? trafficGear(pilot.itineraries[i], time) : 0, time, speed)
      wash?.(plane, speed, time)
      const floor = water ? 0.16 : 18.84
      lamps(camera, floor)
      const h = y - floor
      shadow.visible = near && h < 32
      if (shadow.visible) {
        const sun = sunlight.sunDir.value
        shadow.position.set(x - (h * sun.x) / sun.y, floor, z - (h * sun.z) / sun.y)
        shadow.rotation.y = plane.rotation.y
        shadow.scale.copy(plane.scale)
        shadow.scale.y = 0.001
        shadow.material.opacity = 0.18 * (1 - clamp(h / 32)) * (1 - sunlight.night.value * 0.83)
      }
    }
  })
  const rival = new T.Mesh(
    airplane(1, true).children[0].geometry,
    new T.MeshBasicMaterial({
      color: 0xffce30,
      transparent: true,
      opacity: 0.64,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  rival.userData.ghost = true
  rival.userData.id = 1
  scene.add(rival)
  const streaks = new T.BufferGeometry(),
    streak = new Float32Array(60 * 6)
  streaks.setAttribute('position', new T.BufferAttribute(streak, 3))
  const stream = new T.LineSegments(
    streaks,
    new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }),
  )
  stream.frustumCulled = false
  scene.add(stream)
  const shadows = shadowPass(renderer, scene, land.projector)
  const finishes = new Map()
  let player,
    bank = 0,
    angle = 0,
    pose = 1
  function project(point) {
    const a = v.copy(point).applyMatrix4(camera.matrixWorldInverse)
    if (a.z > 0) return null
    a.applyMatrix4(camera.projectionMatrix)
    return { x: (a.x + 1) * innerWidth * 0.5, y: (1 - a.y) * innerHeight * 0.5 }
  }
  function render(s, t, dt, ready, mode, orbit = 0, visited = [], crash = null, sky, alwaysRainbow, pace) {
    if (player?.userData.id !== s.plane) {
      if (player) scene.remove(player)
      player = airplane(s.plane)
      player.userData.id = s.plane
      scene.add(player)
      player.gear = attachGear(player, fleet[s.plane])
      player.propellers = attachPropellers(player)
      player.landingLights = player.children.filter((part) => part.name === 'landing')
      player.traverse((part) => {
        if (!part.isMesh || part.material.transparent) return
        part.layers.enable(aircraftLayer)
        // The hangar preview shares geometry but uses its own lighting.
        if (part.material.isShaderMaterial) return
        if (!finishes.has(part.material)) finishes.set(part.material, sunlit(part.material.clone()))
        part.material = finishes.get(part.material)
      })
    }
    player.visible = !crash
    burst(crash)
    const gear = player.gear && playerGear(s, ready)
    const altitude = gear?.altitude ?? s.y,
      pitch = gear?.pitch ?? s.pitch
    pose = s.parked || s.takeoff ? 0 : mix(pose, ready ? 1 : 0, 1 - Math.exp(-dt * 5))
    const roll = mix(-s.bank - s.roll, -0.195 + Math.sin(t * 0.72) * 0.035, pose)
    player.position.set(s.x, altitude + pose * 0.09 * Math.sin(t * 3), s.z)
    player.rotation.set(pitch + pose * 0.1, -s.heading + pose * 0.23, roll, 'YXZ')
    if (gear) player.gear(gear.travel, gear.time, s.speed, !!(s.parked || s.takeoff))
    const running = !s.parked || s.speed > 0
    player.propellers?.(dt, s.parked ? clamp(s.speed / 40) : s.boost ? 1.25 : 1)
    player.children.forEach((c) => {
      if (c.name === 'thrust' || c.name === 'core') c.visible = running
      if (c.name === 'thrust') c.scale.setScalar((s.boost ? 2.9 : 1.42) + 0.08 * Math.sin(47 * t))
      if (c.name === 'core') c.material.color.set(s.boost ? 0xfff1ba : 0xff8b27)
    })
    player.updateMatrixWorld()
    const span = player.userData.span
    const rainbow = !s.parked && exploring(s) && (alwaysRainbow || s.explore?.rainbow > s.time)
    for (const ribbon of ribbons) ribbon(player, rainbow)
    const length = s.parked || rainbow ? 0 : s.boost ? 47 : 12 * T.MathUtils.smoothstep(s.speed, 31, 48)
    trails.forEach((fn, i) => fn(player, i ? span : -span, length, s.boost ? 1 : 0))
    bank = mix(bank, -s.bank * 0.17, 1 - Math.exp(-4 * dt))
    angle = mix(angle, s.boost ? 7 : 0, 1 - Math.exp(-4 * dt))
    camera.fov = 56 + angle
    camera.updateProjectionMatrix()
    const back =
      (mode === 1 ? 27 : mode === 2 ? 15 : 17.6) *
        Math.max(1, 1.33 / camera.aspect) *
        Math.max(1, span / 6.5) +
      (crash?.age || 0) * 10
    let heading = s.heading + orbit,
      theta = 0.31 + (mode === 2 ? 0.38 : 0) - pitch * 0.85
    camera.position.set(
      s.x - Math.sin(heading) * back * Math.cos(theta),
      altitude + Math.sin(theta) * back,
      s.z + Math.cos(heading) * back * Math.cos(theta),
    )
    camera.position.y = Math.max(
      camera.position.y,
      Math.max(0, height(camera.position.x, camera.position.z)) + 3,
    )
    const look = Math.atan2(camera.position.y - altitude, back * Math.cos(theta))
    camera.rotation.set(-look + 0.166, -heading, bank, 'YXZ')
    camera.updateMatrixWorld()
    land(camera, t, sky, s.time)
    updateLandingLights(player, camera, altitude)
    for (const part of player.children) {
      if (part.name === 'navigation') part.material.opacity = 0.16 + 0.84 * sunlight.lamps.value
    }
    sights(s, sky)
    if (!crash) traffic.place(s, sky)
    for (const fade of crossings) fade(s)
    const trafficTime = s.time + (s.parkedTime || 0)
    for (const update of arrivals) update(trafficTime, s)
    playerWash(player, s.afloat ? s.speed : 0, trafficTime)
    rain(sky, dt)
    propellers.forEach((spin, i) => {
      const other = traffic.all[i]
      if (!spin || !other.visible) return
      const { phase } = other.userData
      spin(
        dt,
        phase === 'parked' ? 0 : phase === 'taxi' ? 0.4 : 1,
        other.position.distanceToSquared(s) < 850 ** 2,
      )
    })
    beacons()
    contrails.forEach((fn, i) => {
      const plane = traffic.planes[i]
      plane.updateMatrixWorld()
      fn(plane, 0, 120 * clamp((plane.position.y - 220) / 280))
    })
    const gap = pace ? dist(s, pace) : 0
    rival.visible = gap > 12 && gap < 2600
    if (rival.visible) {
      const id = pace.plane ?? 1
      if (rival.userData.id !== id) {
        rival.userData.id = id
        rival.geometry = airplane(id, true).children[0].geometry
      }
      rival.material.color.set(pace.plane === undefined ? 0xffce30 : 0x53ffe9)
      rival.material.opacity =
        0.62 * T.MathUtils.smoothstep(gap, 12, 40) * (1 - T.MathUtils.smoothstep(gap, 1700, 2600))
      rival.position.copy(pace)
      rival.rotation.set(pace.pitch, -pace.heading, -pace.bank, 'YXZ')
    }
    stream.visible = !crash && angle > 0.4
    if (stream.visible) {
      stream.material.opacity = angle * 0.062
      for (let i = 0; i < 60; i++) {
        const a = i * 2.4,
          r = 6 + (i % 10),
          z = (t * 88 + i * 23) % 58
        for (let j = 0; j < 2; j++) {
          v.set(r * Math.sin(a), r * Math.cos(a), -66 + z + j * 6).applyMatrix4(camera.matrixWorld)
          streak.set([v.x, v.y, v.z], 6 * i + 3 * j)
        }
      }
      streaks.attributes.position.needsUpdate = true
    }
    const m = missions[s.id]
    let active
    if (!m) {
      const g = s.run
        ? traffic.course.find((p) => p.position.z < s.z)?.position
        : guide(s) || runway(s, visited)
      if (g) {
        const point = discoveryPosition(g, s.time)
        active = { pos: project(point), radius: 6, g: point, d: dist(s, point) }
      }
    }
    rings.forEach((row, j) => {
      row.forEach((r) => (r.visible = false))
      if (!m || s.done) return
      const chase = m.kind === 3,
        tag = m.kind === 1
      if ((chase && j) || (tag && j > 2)) return
      const g = target(s, s.progress + j)
      if (!g) return
      let r = row[g.action === 'roll' ? 1 : g.action === 'boost' ? 2 : 0]
      r.visible = !chase
      r.position.copy(g)
      // Roundup uses proximity. Its marker must stay readable even when the
      // circling aircraft is flying across the pilot's view.
      if (tag) r.lookAt(camera.position)
      else r.rotation.set(0, -g.heading, 0)
      r.scale.setScalar(m.radius)
      if (!j) {
        r.userData.pointers.rotation.z = g.action === 'roll' ? s.time * 1.2 : Math.PI / 4
        let pos = project(g)
        const radius = chase ? 28 : pos ? Math.abs(project({ ...g, y: g.y + m.radius })?.y - pos.y) : 0
        active = { pos, radius, g, d: dist(s, g) }
      }
    })
    if (active && m) {
      const sight = ringCourse(m) && aimAtGate(s, active.g, sky, m.radius)
      active.centered = sight?.centered
      active.aim = project(
        sight?.point || {
          x: s.x + 300 * Math.sin(s.heading) * Math.cos(s.pitch),
          z: s.z - 300 * Math.cos(s.heading) * Math.cos(s.pitch),
          y: s.y + 300 * Math.sin(s.pitch),
        },
      )
    }
    shadows(player.position, exploring(s), sky.dayTime)
    renderer.render(scene, camera)
    return crash ? undefined : active
  }
  return { render, traffic, obstacles: createObstacles(land.solids, sights) }
}
