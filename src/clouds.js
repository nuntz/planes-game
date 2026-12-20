import * as T from 'three'
import { random, clamp, TAU } from './world.js'
import { sunlight } from './lighting.js'

export function cloudLayer(scene) {
  const rng = random(4032)
  const cloudMat = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
  })
  cloudMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sunlight)
    // Wrap an entire bank at once. As the outside shell softens,
    // the camera samples the same ellipsoids for interior visibility.
    const varyings = 'varying vec3 puff, ray; varying float cloudFade, fogBank; varying vec3 localEye;\n'
    shader.vertexShader =
      varyings +
      'attribute vec3 bank; uniform vec2 drift;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
        vec2 relative = bank.xz + drift - cameraPosition.xz;
        vec2 offset = drift - 16000. * floor(relative / 16000. + .5);
        vec4 center = instanceMatrix * vec4(transformed,1.);
        center.xz += offset;
        ray = center.xyz-cameraPosition;
        puff = position;
        if(bank.y>=800.)puff.y = mix(position.y, (center.y-bank.y)/260.-.88, .52);
        vec4 mvPosition = viewMatrix * center;
        gl_Position = projectionMatrix * mvPosition;
        float d = length(ray);
        cloudFade = smoothstep(24.,214.,d)*(1.-smoothstep(5900.,7050.,d));
        fogBank=1.-step(800.,bank.y);
        // In unit-sphere space the chord length falls to zero at the
        // silhouette, even on the long, flattened valley banks.
        localEye=ray/vec3(instanceMatrix[0].x,instanceMatrix[1].y,instanceMatrix[2].z);
      `,
      )
    shader.fragmentShader =
      varyings +
      'uniform float cloud, night, dusk, immersion; uniform vec3 mist; uniform vec3 sunDir;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      if(cloudFade < .01) discard;
      vec3 face=normalize(cross(dFdx(ray),dFdy(ray)));
      vec3 n=normalize(mix(puff,face,.38));
      vec3 v=normalize(ray);
      float light=smoothstep(-.82,.77,dot(n,sunDir)*.72+puff.y*.74);
      float rim=pow(1.-clamp(dot(-v,n),0.,1.),3.);
      vec3 base=mix(vec3(.27,.43,.69),vec3(.31,.14,.36),dusk);
      vec3 crown=mix(vec3(1.17,1.13,1.04),vec3(1.65,.71,.36),dusk);
      base=mix(base,vec3(.014,.024,.075),night);
      crown=mix(crown,vec3(.15,.25,.5),night);
      float back=pow(max(0.,dot(v,sunDir)),5.);
      outgoingLight=mix(base,crown,light);
      outgoingLight+=crown*(.12+back*.71)*rim;
      outgoingLight*=1.-.72*cloud;
      float alpha=cloudFade*(1.-.62*immersion);
      if(fogBank>.5){
        float chord=abs(dot(normalize(localEye),normalize(puff)));
        alpha*=.35*smoothstep(.04,.93,chord);
        outgoingLight=mix(mist,crown*(1.-.6*cloud),.33);
      }
      diffuseColor.a *= alpha;
      #include <opaque_fragment>
    `,
      )
  }
  const shape = new T.IcosahedronGeometry(1, 1)
  const banks = []
  const volumes = []
  const lowBanks = [
    [-7870, 241, -980],
    [-6820, 335, 75],
    [-480, 486, -7520],
    [-920, 582, -6030],
    [5220, 375, 5020],
    [-5480, 332, -7380],
  ]
  const clouds = new T.InstancedMesh(shape, cloudMat, (85 + lowBanks.length) * 10)
  for (let i = 0; i < 85 + lowBanks.length; i++) {
    let a = rng() * TAU,
      d = 3000 + rng() * 2800,
      y = 880 + rng() ** 2 * 1800
    if (i === 44) {
      a = -1.96
      d = 4450
      y = 938
    }
    let bx = i < 45 ? Math.cos(a) * d : (rng() - 0.5) * 16000
    let bz = i < 45 ? Math.sin(a) * d : (rng() - 0.5) * 16000
    const low = lowBanks[i - 85]
    if (low) [bx, y, bz] = low
    const bank = new T.Vector3(bx, y, bz)
    for (let j = 0; j < 10; j++) {
      banks.push(bx, y, bz)
      let c = new T.Object3D(),
        size = (j < 7 ? 85 : 122) + rng() * 162
      c.scale.set(
        size * (1.03 + rng() * 0.64),
        size * (j < 7 ? 0.51 : 0.99 + 0.25 * Math.sin(i * 7 + j)),
        size,
      )
      c.position.set(bx + (j < 7 ? j - 3 : j - 8) * 145, y + size * (j < 7 ? 0.37 : 1.07), bz + rng() * 125)
      if (low) {
        c.scale.set(size * 1.12, size * 0.24, size * 0.69)
        c.position.y = y + size * 0.11
      }
      volumes.push({ position: c.position, scale: c.scale, bank })
      c.updateMatrix()
      clouds.setMatrixAt(10 * i + j, c.matrix)
    }
  }
  shape.setAttribute('bank', new T.InstancedBufferAttribute(new Float32Array(banks), 3))
  clouds.frustumCulled = false
  clouds.renderOrder = -1
  scene.add(clouds)

  sunlight.cloudMask.value = shadowMask(volumes)
  const storm = lightning(scene)
  return (camera, t, weather) => {
    storm(camera, t, weather)
    let opacity = 0
    for (const { position: p, scale: r, bank } of volumes) {
      const dx =
        p.x - camera.x + weather.driftX - 16000 * Math.round((bank.x - camera.x + weather.driftX) / 16000)
      if (Math.abs(dx) > r.x * 1.5) continue
      const dz =
        p.z - camera.z + weather.driftZ - 16000 * Math.round((bank.z - camera.z + weather.driftZ) / 16000)
      const distance = (dx / r.x) ** 2 + ((p.y - camera.y) / r.y) ** 2 + (dz / r.z) ** 2
      const density = clamp((1.8 - distance) / 1.46)
      opacity = Math.max(opacity, density * density * (3 - 2 * density) * (bank.y < 800 ? 0.48 : 1))
    }
    return opacity
  }
}

// Bake two soft cloud footprints for the two main altitude bands. The
// projection tracks the sun and drift in the lighting shader.
function shadowMask(volumes) {
  const size = 256,
    unit = 16000 / size
  const data = new Uint8Array(size * size * 2)
  for (const { position: p, scale: r, bank } of volumes) {
    if (bank.y < 800) continue
    const layer = p.y > 1650 ? 1 : 0
    const x = p.x / unit,
      z = p.z / unit
    const sx = r.x / unit,
      sz = r.z / unit
    for (let i = Math.floor(x - 2 * sx); i <= x + 2 * sx; i++)
      for (let j = Math.floor(z - 2 * sz); j <= z + 2 * sz; j++) {
        const q = ((i + 0.5 - x) / sx) ** 2 + ((j + 0.5 - z) / sz) ** 2
        const index = ((i & (size - 1)) + size * (j & (size - 1))) * 2 + layer
        data[index] = Math.max(data[index], 255 * clamp(1 - q * 0.29))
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
    if (previous !== strike) {
      previous = strike
      const a = 2.4 * strike
      bolt.position.set(camera.x + 1380 * Math.sin(a), 0, camera.z - 1380 * Math.cos(a))
      bolt.rotation.y = a
    }
    const intensity = Math.sin((Math.PI * phase) / 0.58) ** 2
    bolt.material.opacity = intensity
    sunlight.flash.value = intensity * 0.26
  }
}
