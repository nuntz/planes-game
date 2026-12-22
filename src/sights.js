import * as T from 'three'
import { regatta, sailingRoutes } from './marine.js'
import { landmarksArt } from './landmarks.js'
import { visitorArt } from './visitors.js'
import { exploring, landmarks, visitors, discoveryPosition, encounterVisibility } from './explore.js'
import { dist } from './world.js'

const art = { ...landmarksArt, ...visitorArt }
const models = new Map()
// Each party owns its haze settings. Keep the original opaque materials
// up close, including their depth sorting and sun/shadow shader hooks.
function haze(group) {
  const parts = []
  const misty = new Map()
  group.traverse((mesh) => {
    if (!mesh.isMesh || mesh.material.isShaderMaterial) return
    const normal = mesh.material
    if (!misty.has(normal)) {
      const distant = normal.clone()
      distant.onBeforeCompile = normal.onBeforeCompile
      distant.transparent = true
      distant.forceSinglePass = true
      misty.set(normal, distant)
    }
    parts.push({ mesh, normal, distant: misty.get(normal) })
  })
  return (opacity) => {
    for (const { mesh, normal, distant } of parts) {
      distant.opacity = normal.opacity * opacity
      mesh.material = opacity < 1 ? distant : normal
    }
  }
}
function sight(id) {
  if (!models.has(id)) {
    const group = new T.Group()
    const animate = art[id](group)
    models.set(id, { group, animate, fade: visitorArt[id] ? haze(group) : null })
  }
  return models.get(id)
}

export function createSights(scene, hulls) {
  const world = new T.Group()
  scene.add(world)
  const boats = sailingRoutes()
  const active = new Set()
  // Build the nearest missing landmark, or else a visitor, still hidden.
  // Returns the model and its fade, whose haze needs its own shaders.
  update.warm = (s) => {
    const away = (p) => Math.hypot(p.x - s.x, p.z - s.z)
    const next = [...landmarks].sort((a, b) => away(a) - away(b)).concat(visitors).find((p) => !models.has(p.id))
    if (!next) return
    const model = sight(next.id)
    world.add(model.group)
    model.group.visible = false
    return model
  }
  return update
  // Physics asks for just the nearby models at the current simulation time.
  // Only the render pass changes which distant sights are on screen.
  function update(s, sky, visit) {
    if (!visit) world.visible = !s.run
    if (s.run) return
    const log = s.explore
    const time = s.time
    if (!visit) active.clear()
    function draw(p, event) {
      if (event) p = discoveryPosition(p, time)
      const distance = event ? dist(p, s) : Math.hypot(p.x - s.x, p.z - s.z)
      const opacity = event ? encounterVisibility(distance) * (p.intensity ?? 1) : 1
      if (opacity === 0 || distance > 7050) return
      if (visit) {
        if (p.id === 'rainbow' || p.id === 'fireworks' || opacity < 0.1) return
        // Covers the full tramway and the launch arc up to the flight ceiling.
        if (distance > 750) return
      }
      const { group, animate, fade } = sight(p.id)
      if (group.parent !== world) world.add(group)
      if (!visit) active.add(group)
      group.visible = true
      group.position.set(p.x, event ? p.y : p.base, p.z)
      if (event) {
        group.rotation.y = -p.heading
        animate?.(time - p.born + (p.seed % 100), p)
        if (!visit) fade(opacity)
      } else if (p.id === 'rocket') animate(log?.launch === undefined ? 0 : time - log.launch, sky)
      else animate?.(time, sky)
      if (visit) visit(group, event ? visitors.find((v) => v.id === p.id).name : p.name)
    }
    landmarks.forEach((p) => draw(p, false))
    log?.events.forEach((p) => draw(p, true))
    if (exploring(s))
      boats.forEach((b, i) => {
        if (visit && (s.y > 70 || Math.abs(b.x - s.x) > 350 || Math.abs(b.z - s.z) > 350)) return
        const opacity = encounterVisibility(Math.hypot(b.x - s.x, b.z - s.z, s.y) + 430)
        if (!opacity) return
        b.fleet ??= regatta(world, b, i, hulls)
        b.fleet.animate(time, sky)
        if (visit) {
          b.fleet.group.visible = true
          visit(b.fleet.group, 'Sailboat')
        } else {
          b.fade ??= haze(b.fleet.group)
          b.fade(opacity)
          active.add(b.fleet.group)
        }
      })
    if (!visit) for (const g of world.children) g.visible = active.has(g)
  }
}

// Photograph the same geometry for the logbook, with neutral studio lighting.
// One small renderer serves the entire album, and only earned images are drawn.
let studio
const prints = new Map()
export function postcard(id) {
  if (prints.has(id)) return prints.get(id)
  if (!studio) {
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setSize(224, 200, false)
    const scene = new T.Scene()
    const sun = new T.DirectionalLight(0xffedcd, 2.8)
    sun.position.set(4, 7, 5)
    scene.add(sun, new T.HemisphereLight(0xeefaff, 0xc0d5ff, 2))
    studio = {
      renderer,
      scene,
      mat: new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true }),
    }
  }
  const { scene, renderer, mat } = studio
  const { group, animate, fade } = sight(id)
  animate?.(3.3)
  fade?.(1)
  const copy = group.clone()
  copy.visible = true
  copy.position.set(0, 0, 0)
  copy.scale.setScalar(1)
  copy.rotation.y = id === 'ship' ? -0.3 : 0
  const site = []
  copy.traverse((part) => {
    if (part.userData.site) site.push(part)
  })
  for (const part of site) part.removeFromParent()
  copy.traverse((child) => {
    if (child.isMesh && (child.material.isMeshLambertMaterial || child.material.isMeshPhongMaterial))
      child.material = mat
  })
  scene.add(copy)
  const bounds = new T.Box3().setFromObject(copy)
  const center = bounds.getCenter(new T.Vector3())
  const size = bounds.getSize(new T.Vector3())
  const radius = Math.max(size.x * 0.5 + size.z * 0.065, size.y * 0.53 + size.z * 0.115)
  const w = (radius * 224) / 200
  const camera = new T.OrthographicCamera(-w, w, radius, -radius, 1, 4000)
  camera.position.copy(center).add(new T.Vector3(240, 420, 1550))
  camera.lookAt(center)
  renderer.render(scene, camera)
  const data = renderer.domElement.toDataURL()
  scene.remove(copy)
  prints.set(id, data)
  return data
}

// Save world-space wingtip positions so the stripes follow a bank or roll.
export function rainbowRibbon(scene, side) {
  const shades = [0xff4660, 0xff943b, 0xffdf42, 0x4dff92, 0x3bdfff, 0x8873ff]
  const colors = [],
    indices = [],
    points = []
  const n = 28,
    stride = shades.length * 2
  for (let i = 0; i < n; i++) {
    points.push(new T.Vector3())
    for (const color of shades) {
      const k = colors.length / 4,
        rgb = new T.Color(color).toArray()
      for (let j = 0; j < 2; j++) colors.push(...rgb, 0.93 * (1 - i / n))
      if (i) indices.push(k - stride, k - stride + 1, k, k, k - stride + 1, k + 1)
    }
  }
  const g = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(n * stride * 3), 3)
  g.setIndex(indices)
  g.setAttribute('position', pos)
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  const mesh = new T.Mesh(
    g,
    new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide }),
  )
  mesh.frustumCulled = false
  mesh.visible = false
  scene.add(mesh)
  const v = new T.Vector3(),
    up = new T.Vector3()
  return (plane, visible) => {
    if (!visible || !plane.visible) {
      mesh.visible = false
      return
    }
    const { span, tip } = plane.userData
    v.set(span * side, tip[0], tip[1]).applyMatrix4(plane.matrixWorld)
    if (!mesh.visible || points[0].distanceToSquared(v) > 45 ** 2) {
      points.forEach((p, i) =>
        p
          .set(0, 0, 2 * i)
          .applyQuaternion(plane.quaternion)
          .add(v),
      )
    }
    mesh.visible = true
    points[0].copy(v)
    up.set(0.45 * side, 1, 0).applyQuaternion(plane.quaternion)
    for (let i = 0; i < n; i++) {
      const p = points[i]
      if (i) {
        const d = p.distanceTo(points[i - 1])
        if (d > 2) p.lerp(points[i - 1], 1 - 2 / d)
      }
      for (let j = 0; j < stride; j++) {
        const fraction = (Math.floor(j / 2) + (j % 2)) / shades.length
        v.copy(p).addScaledVector(up, (0.5 - fraction) * Math.min(1.2, 0.22 + i * 0.19))
        pos.setXYZ(i * stride + j, v.x, v.y, v.z)
      }
    }
    pos.needsUpdate = true
  }
}
