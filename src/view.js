import { sunlight, shadowPass, aircraftLayer, sunlit } from './lighting.js'
import { guide, discoveryPosition } from './explore.js'
import { createSights, rainbowRibbon } from './sights.js'
import { floatWake } from './marine.js'
import { createTraffic, services } from './traffic.js'
import { createBurst } from './crash.js'
import * as T from 'three'
import { airplane, fleet } from './planes.js'
import { rainCurtain, trafficLights } from './atmosphere.js'
import { createObstacles } from './obstacles.js'
import { landscape } from './land.js'
import { attachGear, playerGear, trafficGear } from './gear.js'
import { missions, dist, TAU, clamp, mix, height } from './world.js'
import { target, runway, pacePlane } from './flight.js'

function ring(action) {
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
  arc(1, 0.047, color, 1)
  arc(1, 0.082, color, 0.24)
  arc(0.948, 0.009, 0xfffee0, 1)
  for (let i = 0; i < 8; i++) arc(1, 0.05, 0xffffed, 1, (i * TAU) / 8 - 0.067, 0.134)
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
  let started = false
  return (obj, x, len, swell = 0) => {
    m.visible = obj.visible && len > 0
    if (!m.visible) {
      started = false
      return
    }
    m.material.opacity = (1 - 0.47 * sunlight.night.value) * (obj.userData.fade ?? 1)
    if (!x) {
      const spacing = len / 16
      if (!started || history[0].distanceToSquared(obj.position) > 100 ** 2) {
        history.forEach((point, i) =>
          point
            .set(0, 0, i * spacing)
            .applyQuaternion(obj.quaternion)
            .add(obj.position),
        )
        started = true
      }
      history[0].copy(obj.position)
      for (let i = 1; i < history.length; i++) {
        const distance = history[i].distanceTo(history[i - 1])
        if (distance > spacing) history[i].lerp(history[i - 1], 1 - spacing / distance)
      }
    }
    for (let i = 0; i <= 16; i++) {
      const size = w * (1 + i * 0.24 + swell)
      if (x) v.set(x, obj.userData.tip[0], (i * len) / 16 + obj.userData.tip[1]).applyMatrix4(obj.matrixWorld)
      else v.copy(history[i])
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
  const rings = Array.from({ length: 5 }, () => ['', 'roll', 'boost'].map((a) => ring(a)))
  for (const g of rings.flat()) scene.add(g)
  const ribbons = [rainbowRibbon(scene, -1), rainbowRibbon(scene, 1)]
  const trails = [trail(scene, 0.134, 0.68), trail(scene, -0.134, 0.68)]
  const rubber = new T.MeshPhongMaterial({ color: 0x1d2d3d })
  const propeller = new T.BoxGeometry(0.2, 3.2, 0.075)
  const playerWash = floatWake(scene)
  const arrivals = traffic.planes.map((plane, i) => {
    const spec = fleet[services[i].id]
    const gear = attachGear(plane, spec)
    const props = []
    if (spec.propulsion === 'prop') {
      const twin = spec.frame === 2 || spec.frame === 11
      for (const x of twin ? [-2.24, 2.24] : [0]) {
        const blade = new T.Mesh(propeller, rubber)
        blade.position.set(x, 0, twin ? -2.36 : -3.89)
        props.push(blade)
        plane.add(blade)
      }
    }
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
      for (const blade of props) {
        blade.visible = near
        blade.rotation.z = speed < 0.01 ? 0.6 : time * 41
      }
      wash?.(plane, speed, time)
      const floor = water ? 0.16 : 18.84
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
  const rival = airplane(1, true)
  rival.userData.ghost = true
  rival.children[0].material = new T.MeshBasicMaterial({
    color: 0xffce30,
    transparent: true,
    opacity: 0.64,
    depthWrite: false,
    side: T.DoubleSide,
  })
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
  function render(s, t, dt, ready, mode, orbit = 0, visited = [], crash = null, sky, alwaysRainbow) {
    if (player?.userData.id !== s.plane) {
      if (player) scene.remove(player)
      player = airplane(s.plane)
      player.userData.id = s.plane
      scene.add(player)
      player.gear = attachGear(player, fleet[s.plane])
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
    player.children.forEach((c) => {
      if (c.name === 'thrust') c.scale.setScalar((s.boost ? 2.9 : 1.42) + 0.08 * Math.sin(47 * t))
      if (c.name === 'core') c.material.color.set(s.boost ? 0xfff1ba : 0xff8b27)
      if (c.name === 'prop') c.rotation.z = t * 63
    })
    player.updateMatrixWorld()
    const span = player.userData.span
    const rainbow = !s.parked && s.explore && (alwaysRainbow || s.explore.rainbow > s.time)
    for (const ribbon of ribbons) ribbon(player, rainbow)
    trails.forEach((fn, i) =>
      fn(player, i ? span : -span, s.parked || rainbow ? 0 : s.boost ? 47 : 12, s.boost ? 1 : 0),
    )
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
    // Aim just below the nose. Use the rendered attitude through the flare,
    // so the pool settles onto the runway as the nose wheel comes down.
    sunlight.landingPower.value = crash
      ? 0
      : sunlight.lamps.value * (1 - T.MathUtils.smoothstep(altitude, 70, 145))
    if (sunlight.landingPower.value > 0) {
      player.localToWorld(sunlight.landingOrigin.value.set(0, -0.46, -3.5))
      sunlight.landingDir.value.set(0, -0.093, -1).normalize().applyQuaternion(player.quaternion)
    }
    const freeFlight = sights(s, sky)
    if (!crash) traffic.place(s)
    for (const fade of crossings) fade(s)
    const trafficTime = s.time + (s.parkedTime || 0)
    for (const update of arrivals) update(trafficTime, s)
    playerWash(player, s.afloat ? s.speed : 0, trafficTime)
    rain(sky, dt)
    beacons()
    contrails.forEach((fn, i) => {
      const plane = traffic.planes[i]
      plane.updateMatrixWorld()
      fn(plane, 0, 120 * clamp((plane.position.y - 220) / 280))
    })
    const pace = pacePlane(s)
    rival.visible = !!pace && !ready && dist(s, pace) > 18
    if (rival.visible) {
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
        let pos = project(g)
        const radius = chase ? 28 : pos ? Math.abs(project({ ...g, y: g.y + m.radius })?.y - pos.y) : 0
        active = { pos, radius, g, d: dist(s, g) }
      }
    })
    if (active) {
      active.aim = project({
        x: s.x + 300 * Math.sin(s.heading) * Math.cos(s.pitch),
        z: s.z - 300 * Math.cos(s.heading) * Math.cos(s.pitch),
        y: s.y + 300 * Math.sin(s.pitch),
      })
    }
    shadows(player.position, freeFlight, sky.dayTime)
    renderer.render(scene, camera)
    return crash ? undefined : active
  }
  return { render, traffic, obstacles: createObstacles(land.solids, sights) }
}
