import * as T from 'three'
import { random, clamp } from './world.js'
import { sunlight } from './lighting.js'
import { cloudShapes, extent, origin } from './cloudShapes.js'
import { cloudMaterial, cloudPass } from './cloudMaterial.js'

import { banks as layout, wrap, cellRadius, cellStrength } from './cloudBanks.js'

const half = extent.clone().multiplyScalar(0.5)

function skyBanks() {
  return layout.map(({ position, shape, scale, rise, yaw, depth, fog }) => {
    const size = new T.Vector3(scale, scale * rise, depth)
    const matrix = new T.Matrix4().makeRotationY(yaw).scale(size)
    const inverse = new T.Matrix3().setFromMatrix4(matrix).invert()
    return {
      position: new T.Vector3().copy(position),
      basis: matrix,
      matrix: matrix.clone(),
      inverse,
      offset: origin(shape),
      fog,
      distance: 0,
    }
  })
}

// One soft curtain per rain core, facing the eye. Fade it out as we
// enter the shaft and the close streaks and glass take over.
function rainShafts(scene) {
  const sheet = new T.InstancedMesh(new T.PlaneGeometry(2, 1), new T.ShaderMaterial({
    uniforms: sunlight,
    depthWrite: false,
    transparent: true,
    vertexShader: `
      varying vec2 v;
      varying float fade;
      void main(){
        v=uv;
        float d=distance(instanceMatrix[3].xz,cameraPosition.xz);
        fade=smoothstep(140.,620.,d)*(1.-smoothstep(1250.,3150.,d));
        gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float rain, night, flash;
      varying vec2 v;
      varying float fade;
      void main(){
        float x=v.x+.044*v.y+.006*sin(8.*v.y+19.*v.x);
        float streak=.53+.11*sin(37.*x+sin(83.*x))+.06*sin(243.*x)+.04*sin(691.*x);
        float edge=1.-smoothstep(.18,.48,abs(x-.51));
        float a=edge*fade*smoothstep(.65,1.,rain)*smoothstep(0.,.38,v.y)*(1.-smoothstep(.78,1.,v.y));
        vec3 ink=mix(vec3(.044,.095,.17),vec3(.005,.01,.04),night);
        gl_FragColor=vec4(ink+flash,a*streak);
      }`,
  }), layout.length)
  sheet.frustumCulled = false
  scene.add(sheet)
  return sheet
}

export function cloudLayer(scene) {
  const banks = skyBanks()
  const valley = banks.find(bank => bank.fog)
  const { sample } = cloudShapes()
  const box = new T.BoxGeometry(extent.x, extent.y, extent.z).translate(half.x, half.y, half.z)
  const cells = new T.InstancedBufferAttribute(new Float32Array(banks.length * 4), 4)
  box.setAttribute('cell', cells)
  const clouds = new T.InstancedMesh(box, cloudMaterial(), banks.length)
  clouds.frustumCulled = false
  update.render = cloudPass(scene, clouds)
  sunlight.cloudMask.value = shadowMask(banks)
  const storm = lightning(scene)
  const shafts = rainShafts(scene)
  const curtain = new T.Matrix4()
  const delta = new T.Vector3()
  const visible = []
  const size = new T.Vector3()
  return update
  function update(camera, t, weather) {
    update.strike = storm(camera, t, weather)
    let opacity = 0
    visible.length = shafts.count = 0
    for (const [i, bank] of banks.entries()) {
      const { basis, matrix, inverse, offset, fog } = bank
      // Reposition one valley bank for the shot without moving the
      // flight's clouds or changing the wind that drives them.
      const p = bank === valley && weather.fog || bank.position
      // Rain fronts broaden and lower the cloud base. Use exactly the
      // same stretch in the world-to-density transform below.
      const rain = fog ? 0 : weather.rain
      const spread = 1 + 0.47 * rain
      const y = p.y - 105 * rain
      const x = wrap(p.x - camera.x + weather.driftX),
        z = wrap(p.z - camera.z + weather.driftZ)
      const source = layout[i]
      if (source.phase != null && cellStrength(rain) && x * x + z * z < 3150 ** 2) {
        const height = source.base - 105 * rain + 115
        curtain.makeRotationY(Math.atan2(-x, -z))
          .scale(size.set(cellRadius(source), height, 1))
          .setPosition(camera.x + x, height / 2, camera.z + z)
        shafts.setMatrixAt(shafts.count++, curtain)
      }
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
    shafts.visible = shafts.count > 0
    if (shafts.visible) shafts.instanceMatrix.needsUpdate = true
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
