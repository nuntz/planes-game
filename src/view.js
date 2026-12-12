import * as T from 'three'
import { airplane, fleet } from './planes.js'
import { landscape } from './land.js'
import { fields, missions, dist, TAU, clamp, mix, random, height } from './world.js'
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
  return (obj, x, len, swell = 0) => {
    for (let i = 0; i <= 16; i++) {
      const size = w * (1 + i * 0.24 + swell)
      v.set(x, x ? obj.userData.tip[0] : 0.21, (i * len) / 16 + (x ? obj.userData.tip[1] : 0)).applyMatrix4(
        obj.matrixWorld,
      )
      for (let j = 0; j < 2; j++)
        a.set([v.x + (j - 0.5) * size, v.y + (j - 0.5) * size * 0.55, v.z], 6 * i + j * 3)
    }
    g.attributes.position.needsUpdate = true
  }
}
function traffic(scene) {
  const seed = random(139)
  let planes = []
  for (let i = 0; i < 52; i++) {
    const p = airplane((i * 5 + 1) % fleet.length, true)
    const size = i < 2 ? 1.16 : i < 7 ? 3.5 : 2.2 + seed() * 2.35
    p.scale.setScalar(size)
    scene.add(p)
    planes.push({
      p,
      size,
      x: seed() * 5700 - 2850,
      y: 80 + seed() * 740,
      z: seed() * 5700 - 2850,
      hd: seed() * TAU,
      tail: i < 18 ? trail(scene, i < 2 ? 0.49 : 2.4, i < 2 ? 0.68 : 0.64) : null,
    })
  }
  return (s, t) => {
    const sin = Math.sin(s.heading),
      cos = Math.cos(s.heading)
    const formation = missions[s.id]?.kind === 1 ? s.progress : 0
    const breakaway = clamp((75 - s.y) / 52)
    planes.forEach(({ p, size, x, y, z, hd, tail }, i) => {
      p.scale.setScalar(size)
      if (i < 2 + formation) {
        const side = i % 2 ? 1 : -1,
          j = i >> 1
        const dx = side * (26 + j * 14 + Math.sin(t * 0.63 + i) * 3),
          dz = 37 - j * 11 + Math.cos(t * 0.43 + i) * 6
        p.position.set(
          s.x + dx * cos + dz * sin,
          s.y + 5 + Math.sin(t * 0.8 + i) * 3 + j * 4,
          s.z + dx * sin - dz * cos,
        )
        p.rotation.set(s.pitch, -s.heading, -s.bank * 0.82 + Math.sin(t * 0.77 + i * 2) * 0.28, 'YXZ')
        if (breakaway > 0) {
          // Keep the escorts clear of the runway and circle above the apron while parked.
          const a = t * 0.32 + i * Math.PI
          p.position.lerp(v.set(s.x + 185 * Math.sin(a), s.y + 85, s.z - 185 * Math.cos(a)), breakaway)
          if (breakaway > 0.5) p.rotation.set(0, -a - Math.PI / 2, -0.4, 'YXZ')
        }
      } else {
        let wx = x + Math.sin(hd) * t * 65,
          wz = z - Math.cos(hd) * t * 65
        if (i < 7) {
          const [a, b, c, d] = [
            [-480, 431, 140, 1.78],
            [697, 472, -90, -1.76],
            [-200, 515, -580, 1.45],
            [230, 590, 240, -1.53],
            [345, 325, -960, -2.8],
          ][i - 2]
          hd = d
          y = b
          wx = a + Math.sin(hd) * t * 61
          wz = c - Math.cos(hd) * t * 61
        }
        const wrap = (k, p) => k - Math.round((k - p) / 5700) * 5700
        p.position.set(wrap(wx, s.x), y, wrap(wz, s.z))
        p.position.y = Math.max(y, height(p.position.x, p.position.z) + 65)
        p.rotation.set(0.035 * Math.sin(i), -hd, 0.22 * Math.sin(t * 0.55 + i), 'YXZ')
      }
      if (i < 2 + formation) {
        p.position.y = Math.max(p.position.y, height(p.position.x, p.position.z) + 10)
        if (i >= 2) p.scale.setScalar(1.14)
      }
      p.updateMatrixWorld()
      if (tail) tail(p, 0, i < 2 ? 43 : 238)
    })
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
    fly = traffic(scene)
  const rings = Array.from({ length: 5 }, () => ['', 'roll', 'boost'].map((a) => ring(a)))
  for (const g of rings.flat()) scene.add(g)
  const quarry = [airplane(3, true), airplane(7, true), airplane(9, true)]
  for (let p of quarry) {
    p.scale.setScalar(5)
    scene.add(p)
  }
  const trails = [trail(scene, 0.134, 0.68), trail(scene, -0.134, 0.68)]
  const wheelGeo = new T.CylinderGeometry(0.36, 0.36, 0.24, 12),
    legGeo = new T.BoxGeometry(0.13, 1.45, 0.13),
    rubber = new T.MeshPhongMaterial({ color: 0x1d2d3d })
  const rival = airplane(1, true)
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
  const shadow = new T.Mesh(
    new T.CircleGeometry(1, 30),
    new T.MeshBasicMaterial({ color: 0x101827, transparent: true, opacity: 0.3, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  scene.add(shadow)
  let player,
    bank = 0,
    angle = 0,
    pose = 1,
    trafficTime = 0
  function project(point) {
    const a = v.copy(point).applyMatrix4(camera.matrixWorldInverse)
    if (a.z > 0) return null
    a.applyMatrix4(camera.projectionMatrix)
    return { x: (a.x + 1) * innerWidth * 0.5, y: (1 - a.y) * innerHeight * 0.5 }
  }
  function render(s, t, dt, ready, mode, orbit = 0, visited = []) {
    if (player?.userData.id !== s.plane) {
      if (player) scene.remove(player)
      player = airplane(s.plane)
      player.userData.id = s.plane
      scene.add(player)
      player.gear = new T.Group()
      if (![1, 6, 9].includes(fleet[s.plane].frame)) {
        for (const [x, z] of [
          [-1.15, 0.31],
          [1.15, 0.31],
          [0, -2.7],
        ]) {
          const wheel = new T.Mesh(wheelGeo, rubber)
          wheel.rotation.z = Math.PI / 2
          wheel.position.set(x, -1.45, z)
          const strut = new T.Mesh(legGeo, rubber)
          strut.position.set(x, -0.78, z)
          player.gear.add(wheel, strut)
        }
      }
      player.add(player.gear)
    }
    shadow.visible = fields.some((p) => Math.abs(s.x - p.x) < 90 && Math.abs(s.z - p.z) < 476) && s.y < 110
    if (shadow.visible) {
      shadow.position.set(s.x, 18.96, s.z)
      shadow.scale.set(4.84, 2.9, 1)
      shadow.material.opacity = clamp((110 - s.y) / 220)
    }
    pose = mix(pose, ready && !s.parked ? 1 : 0, 1 - Math.exp(-dt * 5))
    const roll = mix(-s.bank - s.roll, -0.195 + Math.sin(t * 0.72) * 0.035, pose)
    player.position.set(s.x, s.y + 0.09 * Math.sin(t * 3), s.z)
    player.rotation.set(s.pitch + pose * 0.1, -s.heading + pose * 0.23, roll, 'YXZ')
    player.children.forEach((c) => {
      if (c.name === 'prop') c.rotation.z = t * 63
    })
    player.gear.visible = shadow.visible
    player.updateMatrixWorld()
    const span = player.userData.span
    trails.forEach((fn, i) => fn(player, i ? span : -span, s.parked ? 0 : s.boost ? 47 : 12, s.boost ? 1 : 0))
    bank = mix(bank, -s.bank * 0.17, 1 - Math.exp(-4 * dt))
    angle = mix(angle, s.boost ? 7 : 0, 1 - Math.exp(-4 * dt))
    camera.fov = 56 + angle
    camera.updateProjectionMatrix()
    const back =
      (mode === 1 ? 27 : mode === 2 ? 15 : 17.6) * Math.max(1, 1.33 / camera.aspect) * Math.max(1, span / 6.5)
    let heading = s.heading + orbit,
      theta = 0.31 + (mode === 2 ? 0.38 : 0) - s.pitch * 0.85
    camera.position.set(
      s.x - Math.sin(heading) * back * Math.cos(theta),
      s.y + Math.sin(theta) * back,
      s.z + Math.cos(heading) * back * Math.cos(theta),
    )
    camera.position.y = Math.max(
      camera.position.y,
      Math.max(0, height(camera.position.x, camera.position.z)) + 3,
    )
    const look = Math.atan2(camera.position.y - s.y, back * Math.cos(theta))
    camera.rotation.set(-look + 0.166, -heading, bank, 'YXZ')
    camera.updateMatrixWorld()
    land(camera, t)
    trafficTime += dt * (ready ? 0.075 : 1)
    fly(s, trafficTime)
    const pace = pacePlane(s)
    rival.visible = !!pace && !ready && dist(s, pace) > 18
    if (rival.visible) {
      rival.position.copy(pace)
      rival.rotation.set(pace.pitch, -pace.heading, -pace.bank, 'YXZ')
    }
    stream.visible = angle > 0.4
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
      const g = runway(s, visited)
      if (g) active = { pos: project(g), radius: 6, g, d: dist(s, g) }
    }
    quarry.forEach((p) => (p.visible = false))
    rings.forEach((row, j) => {
      row.forEach((r) => (r.visible = false))
      if (!m || s.done) return
      const chase = m.kind === 3,
        tag = m.kind === 1
      if ((chase && j) || (tag && j > 2)) return
      const g = target(s, s.progress + j)
      if (!g) return
      if (tag || chase) {
        const p = quarry[j]
        p.visible = true
        p.scale.setScalar(chase ? 1.86 : 3.75)
        p.position.copy(g)
        p.rotation.set(0, -g.heading, 0.24 * Math.cos(s.time + j), 'YXZ')
      }
      let r = row[g.action === 'roll' ? 1 : g.action === 'boost' ? 2 : 0]
      r.visible = !chase
      r.position.copy(g)
      r.rotation.y = -g.heading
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
    renderer.render(scene, camera)
    return active
  }
  return { render }
}
