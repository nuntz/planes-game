import * as T from 'three'
import { random, TAU, clamp } from './world.js'
import { fleet } from './planes.js'

// Reuse the same pieces for every impact. Local axes follow the incoming plane.
export function createBurst(scene) {
  const group = new T.Group(),
    seed = random(655)
  scene.add(group)
  const shard = new T.BoxGeometry(1, 1, 1)
  const cloud = new T.IcosahedronGeometry(1, 1)
  const pieces = Array.from({ length: 28 }, (_, i) => {
    const mesh = new T.Mesh(
      shard,
      new T.MeshPhongMaterial({ color: [0xff8931, 0x213344, 0xfff6de, 0x829aad][i % 4] }),
    )
    group.add(mesh)
    const angle = seed() * TAU,
      speed = 13 + seed() * 13
    const velocity = new T.Vector3(
      Math.sin(angle) * speed,
      Math.cos(angle) * speed * 0.8 + 4,
      seed() * 18 - 12,
    )
    const size = 0.48 + seed() ** 2 * 1.65
    mesh.scale.set(size, size * 0.15, size * 0.5)
    return { mesh, velocity, spin: seed() * 14 + 3 }
  })
  const smoke = Array.from({ length: 14 }, (_, i) => {
    const mesh = new T.Mesh(
      cloud,
      new T.MeshLambertMaterial({ transparent: true, depthWrite: false, flatShading: true }),
    )
    group.add(mesh)
    const angle = i * 2.4
    return {
      mesh,
      x: Math.sin(angle) * (0.6 + seed() * 0.4),
      z: Math.cos(angle) * seed(),
      rise: seed() * 14 - 3,
      size: 0.65 + seed() * 0.6,
      delay: i * 0.024,
    }
  })
  const fire = new T.Color(0xffe46b),
    amber = new T.Color(0xff531a),
    ash = new T.Color(0x354055)
  return (crash) => {
    group.visible = !!crash
    if (!crash) return
    const { pose, age: t } = crash
    group.position.copy(pose)
    group.rotation.y = -pose.heading
    pieces.forEach(({ mesh, velocity, spin }, i) => {
      if (i % 4 === 0) mesh.material.color.set(fleet[pose.plane].paint)
      mesh.position.copy(velocity).multiplyScalar(t)
      mesh.position.y -= 9.8 * t * t
      mesh.position.x += Math.sign(velocity.x) * 1.8
      mesh.rotation.set(spin * t, i + spin * t * 0.6, i + spin * t)
    })
    for (const { mesh, x, z, rise, delay, size } of smoke) {
      const a = t - delay
      mesh.visible = a >= 0
      if (!mesh.visible) continue
      mesh.position.set(x * (1.1 + 6 * a), rise * a, z * (1 + 4 * a) - a * 5)
      mesh.scale.setScalar(size * (0.8 + Math.sqrt(a) * 2.6))
      mesh.material.color.copy(ash)
      mesh.material.emissive
        .copy(fire)
        .lerp(amber, clamp(a * 4))
        .multiplyScalar(1 - clamp((a - 0.2) * 4))
      mesh.material.opacity = clamp(1 - t * 0.76)
    }
  }
}
