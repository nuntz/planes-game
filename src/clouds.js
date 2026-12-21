import * as T from 'three'
import { random, clamp, TAU } from './world.js'
import { sunlight } from './lighting.js'
import { cloudShapes, extent, origin } from './cloudShapes.js'
import { cloudMaterial, cloudPass } from './cloudMaterial.js'

const wrap = (x) => x - 16000 * Math.round(x / 16000)
const half = extent.clone().multiplyScalar(0.5)

function skyBanks() {
  const rng = random(4032)
  const banks = []
  function add(x, y, z, shape, scale, rise, yaw, fog = false) {
    const size = new T.Vector3(scale, scale * rise, scale * (0.73 + rng() * 0.44))
    const matrix = new T.Matrix4().makeRotationY(yaw).scale(size)
    const position = new T.Vector3(x, y + (half.y - 5) * size.y, z)
    const inverse = new T.Matrix3().setFromMatrix4(matrix).invert()
    banks.push({
      position,
      basis: matrix,
      matrix: matrix.clone(),
      inverse,
      offset: origin(shape),
      fog,
      distance: 0,
    })
  }
  // Frame the first flight with two taller banks and a gap out to sea.
  add(-1560, 865, -2680, 6, 16, 1.08, -0.24)
  add(1780, 848, -2260, 4, 14, 1, 0.31)
  add(-1689, 938, -4117, 5, 15, 1, 0.11)
  add(480, 1070, -3980, 1, 12, 0.77, 0.24)
  add(-530, 790, -3100, 0, 7.8, 0.63, -0.2)
  for (let i = 0; i < 360 && banks.length < 117; i++) {
    const x = (rng() - 0.5) * 16000,
      z = (rng() - 0.5) * 16000
    const y = 820 + rng() ** 2 * 1610
    if (Math.hypot(x, z) < 2500 || (Math.abs(x) < 2200 && z < 0 && z > -4900)) continue
    if (banks.some(({ position: p }) => wrap(p.x - x) ** 2 + wrap(p.z - z) ** 2 < 1090 ** 2)) continue
    const shape = Math.floor(rng() * 8)
    add(x, y, z, shape, 11 + rng() * 8, 0.71 + rng() * 0.64, rng() * TAU)
  }
  // Fragments peeling off the edges give the eye smaller landmarks for speed.
  for (const { position: p } of banks.slice(0, 75)) {
    const a = rng() * TAU
    add(
      p.x + 840 * Math.cos(a),
      p.y - 295,
      p.z + 840 * Math.sin(a),
      Math.floor(rng() * 3),
      4 + rng() * 5,
      0.52 + rng() * 0.4,
      a,
    )
  }
  for (const [x, y, z] of [
    [-7870, 241, -980],
    [-6820, 335, 75],
    [-480, 486, -7520],
    [-920, 582, -6030],
    [5220, 375, 5020],
    [-5480, 332, -7380],
  ])
    add(x, y, z, 0, 17, 0.18, 0.1, true)
  return banks
}

export function cloudLayer(scene) {
  const banks = skyBanks()
  const { sample } = cloudShapes()
  const box = new T.BoxGeometry(extent.x, extent.y, extent.z).translate(half.x, half.y, half.z)
  const cells = new T.InstancedBufferAttribute(new Float32Array(banks.length * 4), 4)
  box.setAttribute('cell', cells)
  const clouds = new T.InstancedMesh(box, cloudMaterial(), banks.length)
  clouds.frustumCulled = false
  update.render = cloudPass(scene, clouds)
  sunlight.cloudMask.value = shadowMask(banks)
  const storm = lightning(scene)
  const delta = new T.Vector3()
  const visible = []
  const size = new T.Vector3()
  return update
  function update(camera, t, weather) {
    update.strike = storm(camera, t, weather)
    let opacity = 0
    visible.length = 0
    for (const bank of banks) {
      const { position: p, basis, matrix, inverse, offset, fog } = bank
      // Rain fronts broaden and lower the cloud base. Use exactly the
      // same stretch in the world-to-density transform below.
      const rain = fog ? 0 : weather.rain
      const spread = 1 + 0.47 * rain
      const y = p.y - 105 * rain
      const x = wrap(p.x - camera.x + weather.driftX),
        z = wrap(p.z - camera.z + weather.driftZ)
      delta.set(-x, camera.y - y, -z)
      bank.distance = delta.lengthSq()
      if (bank.distance >= 7900 ** 2) continue
      size.set(spread, 1, spread)
      matrix
        .copy(basis)
        .scale(size)
        .setPosition(camera.x + x, y, camera.z + z)
      visible.push(bank)
      if (bank.distance > 2000 ** 2) continue
      const q = delta.divide(size).applyMatrix3(inverse).add(half)
      const density = T.MathUtils.smoothstep(sample(offset, q.x, q.y, q.z), -2.2, 4.5)
      opacity = Math.max(opacity, density * (fog ? 0.48 : 1))
    }
    // Back-to-front alpha compositing, still a single instanced draw.
    visible.sort((a, b) => b.distance - a.distance)
    clouds.count = visible.length
    for (let i = 0; i < visible.length; i++) {
      const { matrix, offset, fog } = visible[i]
      clouds.setMatrixAt(i, matrix)
      cells.setXYZW(i, offset.x, offset.y, offset.z, Number(fog))
    }
    clouds.instanceMatrix.needsUpdate = cells.needsUpdate = true
    return opacity
  }
}

// Project the same density field into two soft, wrapping shadow layers.
// The lighting shader moves these with the wind and the sun.
function shadowMask(banks) {
  const size = 256,
    unit = 16000 / size
  const data = new Uint8Array(size * size * 2)
  const { sample } = cloudShapes()
  const q = new T.Vector3()
  for (const { position: p, inverse, offset, fog } of banks) {
    if (fog) continue
    const layer = p.y > 1650 ? 1 : 0
    const x = p.x / unit,
      z = p.z / unit
    for (let i = Math.floor(x) - 18; i <= x + 18; i++)
      for (let j = Math.floor(z) - 18; j <= z + 18; j++) {
        q.set((i + 0.5 - x) * unit, 0, (j + 0.5 - z) * unit)
          .applyMatrix3(inverse)
          .add(half)
        if (q.x < 0 || q.x > extent.x || q.z < 0 || q.z > extent.z) continue
        const index = ((i & 255) + size * (j & 255)) * 2 + layer
        let depth = 0
        for (let y = 9; y < 60; y += 6) depth += clamp((sample(offset, q.x, y, q.z) + 2.4) / 6)
        data[index] = Math.max(data[index], 255 * clamp(depth * 0.38))
      }
  }
  const texture = new T.DataTexture(data, size, size, T.RGFormat)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.minFilter = texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}

function lightning(scene) {
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
  const rng = random(58294)
  const points = []
  function branch(x, y, z, n, drift) {
    for (let i = 0; i < n; i++) {
      points.push(x, y, z)
      x += drift + 102 * (rng() - 0.5)
      y -= 32 + rng() * 38
      z += 79 * (rng() - 0.5)
      points.push(x, y, z)
      if (!drift && i % 5 === 1) branch(x, y, z, 6, i % 2 ? 55 : -52)
    }
  }
  branch(0, 1200, 0, 26, 0)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  const bolt = new T.LineSegments(
    g,
    new T.LineBasicMaterial({ color: 0xe1f9ff, transparent: true, depthWrite: false, fog: false }),
  )
  scene.add(bolt)
  let previous = -1
  return (camera, t, weather) => {
    const strike = Math.floor(t / 13)
    const phase = (t % 13) - 4 - 2.8 * Math.sin(13.41 * strike)
    bolt.visible = weather.rain > 0.88 && !reduced?.matches && phase > 0 && phase < 0.58
    sunlight.flash.value = 0
    if (!bolt.visible) return
    const fresh = previous !== strike
    if (fresh) {
      previous = strike
      const a = 2.4 * strike
      bolt.position.set(camera.x + 1380 * Math.sin(a), 0, camera.z - 1380 * Math.cos(a))
      bolt.rotation.y = a
    }
    const intensity = Math.sin((Math.PI * phase) / 0.58) ** 2
    bolt.material.opacity = intensity
    sunlight.flash.value = intensity * 0.26
    if (fresh) return bolt.position
  }
}
