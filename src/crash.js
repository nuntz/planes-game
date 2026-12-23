import * as T from 'three'
import { random, TAU, clamp, flightSurface } from './world.js'
import { aircraftColors } from './planes.js'
import { sunlight, aircraftLayer } from './lighting.js'
import { vapor } from './vapor.js'
import { fireball, pressureWave } from './impactCloud.js'

// Split the actual painted skin, leaving the shared hangar model untouched.
// Only triangle indices are new. The wings keep their numbers and hinges.
function breakApart(plane) {
  const parts = new T.Group()
  const span = plane.userData.span
  const pieces = [
    [-0.55 * span, 0, 0, -17, 11, 2, -4, 2, 5],
    [0.55 * span, 0, 0, 18, 9, -2, 6, -3, -4],
    [0, 0.45, 3, 4, 15, 6, -5, 4, 2],
    [0, 0, -2.5, -5, 3, -9, 4, 7, -2],
    [0, 0, 0, 1, 1, -5, -3, -2, 3],
  ].map(([x, y, z, dx, dy, dz, rx, ry, rz]) => {
    const pivot = new T.Group(), center = new T.Vector3(x, y, z)
    parts.add(pivot)
    const shell = new T.Group()
    shell.position.copy(center).negate()
    pivot.add(shell)
    return { pivot, shell, center, velocity: new T.Vector3(dx, dy, dz), rx, ry, rz }
  })
  const section = (x, z) =>
    z > 2.15 && Math.abs(x) < 2.6 ? 2 : Math.abs(x) > 1 ? +(x > 0) : z < -1.5 ? 3 : 4
  const slices = []
  for (const part of plane.children) {
    if (part.userData.hinge) {
      const { x, z } = part.position
      const panel = part.clone()
      panel.quaternion.identity()
      pieces[section(x, z)].shell.add(panel)
    }
    if (part.name !== 'skin' && part.name !== 'wingPaint') continue
    const { position } = part.geometry.attributes
    const indices = pieces.map(() => [])
    for (let i = 0; i < position.count; i += 3) {
      const x = (position.getX(i) + position.getX(i + 1) + position.getX(i + 2)) / 3
      const z = (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3
      indices[section(x, z)].push(i, i + 1, i + 2)
    }
    indices.forEach((list, i) => {
      if (!list.length) return
      const g = new T.BufferGeometry()
      g.attributes = { ...part.geometry.attributes }
      g.setIndex(list)
      slices.push(g)
      const mesh = new T.Mesh(g, part.material)
      mesh.layers.enable(aircraftLayer)
      pieces[i].shell.add(mesh)
    })
  }
  return { parts, pieces, slices }
}

// Short streaks follow the tangent of each ballistic arc. Slower flakes
// tumble independently, catching the light on their painted faces.
function fragments(group, rng) {
  const metal = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshPhongMaterial(), 38)
  const sparks = new T.InstancedMesh(
    new T.ConeGeometry(1, 1, 5).rotateX(Math.PI),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending }),
    260,
  )
  sparks.renderOrder = 4
  // Compile the instance-colour variants during warmup, even though
  // there are no live sparks on the first frame of an impact.
  for (const mesh of [metal, sparks]) mesh.setColorAt(0, new T.Color())
  sparks.frustumCulled = metal.frustumCulled = false
  group.add(metal, sparks)
  const up = new T.Vector3(0, 1, 0), tangent = new T.Vector3()
  const dummy = new T.Object3D(), color = new T.Color()
  const debris = Array.from({ length: sparks.count + metal.count }, (_, i) => {
    const hot = i >= metal.count
    const angle = rng() * TAU, speed = (hot ? 42 : 19) * (0.55 + rng())
    const velocity = new T.Vector3(Math.sin(angle), rng() * 1.5 - 0.42, Math.cos(angle) * 0.76)
    velocity.multiplyScalar(speed)
    return {
      hot, velocity, delay: hot ? rng() ** 3 * 0.65 : 0,
      spin: 6 + rng() * 14, size: 0.4 + rng(), life: 0.28 + rng() * 0.84,
    }
  })
  const palette = [0, 0, 0x273044, 0x939eab]
  return (t, speed, water, airborne, floor, colors) => {
    palette[0] = colors.paint
    palette[1] = colors.trim
    let n = 0
    for (let i = 0; i < debris.length; i++) {
      const { hot, velocity, delay, spin, size, life } = debris[i]
      const a = t - delay
      if (a < 0 || (hot && a > life)) continue
      const drag = hot ? 2.15 : 0.85
      const d = Math.log1p(a * drag) / drag
      tangent.copy(velocity)
      if (!airborne) tangent.y = Math.abs(tangent.y) + (water ? 6 : 0)
      if (water) tangent.multiplyScalar(0.65)
      tangent.z -= speed
      dummy.position.copy(tangent).multiplyScalar(d)
      dummy.position.y -= 13 * a * a
      if (water) dummy.position.y += floor
      dummy.position.z -= delay * speed * 0.5
      if (hot) {
        const fade = clamp((life - a) * 5)
        tangent.y -= 26 * a * (1 + a * drag)
        dummy.quaternion.setFromUnitVectors(up, tangent.normalize())
        const r = 0.061 * size * fade
        dummy.scale.set(r, r * (water ? 8 : 50) / (1 + 6 * a), r)
        if (water) color.setRGB(0.39, 0.78, 1.1).multiplyScalar(1 - 0.73 * sunlight.night.value)
        else color.setRGB(5, 0.45 + size * 1.4 / (1 + 8 * a), 0.09)
        sparks.setColorAt(n, color)
        dummy.updateMatrix()
        sparks.setMatrixAt(n++, dummy.matrix)
      } else {
        dummy.position.x += Math.sign(velocity.x) * size
        dummy.rotation.set(i + spin * t, i + spin * t * 0.65, spin * t)
        dummy.scale.set(size * 0.73, size * 0.08, size * 0.31)
        dummy.updateMatrix()
        metal.setMatrixAt(i, dummy.matrix)
        metal.setColorAt(i, color.set(palette[i % 4]))
      }
    }
    sparks.count = n
    metal.instanceMatrix.needsUpdate = sparks.instanceMatrix.needsUpdate = true
    metal.instanceColor.needsUpdate = sparks.instanceColor.needsUpdate = true
  }
}

export function createBurst(scene) {
  const group = new T.Group(), wreck = new T.Group()
  const rng = random(655)
  scene.add(group)
  group.add(wreck)
  const flakes = fragments(wreck, rng)
  const plume = fireball(group, rng)
  const wave = pressureWave(group)
  const jets = Array.from({ length: 12 }, (_, i) => {
    const angle = (i + rng() * 0.65) * TAU / 12
    const speed = 29 + rng() * 22
    return new T.Vector3(Math.sin(angle) * speed, 7 + rng() * 34, Math.cos(angle) * speed * 0.62)
  })
  const trails = vapor(60 + jets.length * 22)
  trails.renderOrder = 1
  wreck.add(trails)
  const initial = new T.Quaternion(), pointRotation = new T.Quaternion(), spin = new T.Euler(), point = new T.Vector3()
  const tint = new T.Color(), ash = new T.Color(0x343040), coal = new T.Color(3, 0.38, 0.025)
  let model, last, floor, colors
  return (crash, player, reduced) => {
    const light = sunlight.blast.value
    light.w = 0
    group.visible = !!crash
    if (!crash) {
      last = null
      return
    }
    const { pose, age } = crash
    const scale = player.scale.x
    const water = pose.splashLevel !== undefined, flip = pose.flipLevel !== undefined
    const air = crash.midair || !!pose.obstacle
    group.position.copy(flip ? pose : player.position)
    group.rotation.y = -pose.heading
    group.scale.setScalar(scale)
    if (crash !== last) {
      last = crash
      floor = ((pose.splashLevel ?? flightSurface(pose.x, pose.z)) - group.position.y) / scale
      colors = aircraftColors(pose.plane, player.userData.livery)
      initial.copy(group.quaternion).invert().multiply(player.quaternion)
    }
    // A sharp opening, a little hang time, then gravity takes over.
    const t = reduced ? 0.29 : age * (0.56 + 0.27 * age) + 0.09 * (1 - Math.exp(-18 * age))
    const speed = clamp(pose.speed * 0.13, 4, 15)
    wreck.visible = !flip && !reduced
    const drift = -speed * t / (1 + t)
    if (!water && !reduced && t < 0.91) {
      const radius = scale * (20 + 5 * Math.sin(t * 19)) * (1 - t / 0.91)
      light.set(pose.x - Math.sin(pose.heading) * drift * scale, group.position.y,
        pose.z + Math.cos(pose.heading) * drift * scale, 1 / (radius * radius))
    }
    wave(t, air ? 0 : water ? floor : Math.min(0, floor + 0.65), water, air, reduced)
    plume(t, floor, drift, water, air, flip, reduced)
    if (!wreck.visible) return
    if (model?.player !== player) {
      if (model) {
        wreck.remove(model.parts)
        for (const g of model.slices) g.dispose()
      }
      model = { player, ...breakApart(player) }
      wreck.add(model.parts)
    }
    flakes(t, speed, water, air, floor, colors)
    // Sample earlier positions analytically. Pause and photo mode can
    // redraw a frame any number of times without lengthening the trails.
    const locate = (piece, a) => {
      point.copy(piece.center).applyQuaternion(initial)
      point.addScaledVector(piece.velocity, a)
      point.z -= speed * Math.log1p(a)
      point.y -= (air ? 9 : 12) * a * a
      if (water) point.y += floor * clamp(a * 6)
      else if (point.y < floor) point.y = floor + Math.min(0.65, (floor - point.y) * 0.22)
      return point
    }
    model.pieces.forEach((piece, i) => {
      const { pivot, rx, ry, rz } = piece
      pivot.position.copy(locate(piece, t))
      pivot.quaternion.copy(initial).multiply(pointRotation.setFromEuler(spin.set(rx * t, ry * t, rz * t)))
      for (let j = 0; j < 12; j++) {
        const lag = j * 0.034, a = t - lag
        const { x, y, z } = locate(piece, Math.max(0, a))
        if (water) tint.set(0xc8f5ff)
        else tint.copy(coal).lerp(ash, clamp(5.5 * lag + t * 0.9))
        trails.setPuff(12 * i + j, x, y + lag * 3, z, 0.56 + lag * 2.8, tint,
          clamp(a * 9) * (1 - j / 12) * clamp(1.35 - t) * 0.83)
      }
    })
    // Each jet of incandescent fragments leaves a widening trail. Drag
    // slows the tips while the older smoke hangs near the ignition point.
    const count = water ? 0 : sunlight.rich.value ? jets.length : 7
    trails.geometry.instanceCount = 60 + count * 22
    for (let i = 0; i < count; i++) {
      const v = jets[i]
      for (let j = 0; j < 22; j++) {
        const u = j / 22
        const a = Math.max(0, t - (i % 3) * 0.068) * (1 - u)
        const d = a / (1 + 1.37 * a)
        const x = v.x * d
        const y = (air && i % 3 === 0 ? -v.y : v.y) * d - 11 * a * a
        const z = (v.z - speed) * d
        tint.copy(coal).lerp(ash, clamp(4 * u + 1.55 * t - 0.48))
        if (j === 0) tint.setRGB(5, 2.1, 0.31)
        const alpha = clamp(a * 15) * clamp((1.16 - t) * 2) * (1 - u)
        trails.setPuff(60 + i * 22 + j, x, y, z, 0.33 + u * 1.25 + a * 0.27, tint, alpha)
      }
    }
    trails.refresh()
  }
}
