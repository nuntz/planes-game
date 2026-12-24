import * as T from 'three'
import { fogBanks } from './navigation.js'
import { brushMap } from './brushes.js'
import { mainVent, volcano } from './caldera.js'
import { ashBanks, demonstration, loopRadius, guidePose, lineCeiling, linePoint } from './objectives.js'
import { random, clamp, courseFor } from './world.js'

// A fixed reverse angle holds the growing column clear of the instruments.
// Keep the same vertical framing on portrait phones and widescreens.
export function cutaway(camera, s) {
  const m = courseFor(s)
  if (s.phase === 'cargo') {
    const { start, end } = s.drops.at(-1)
    const d = 105 / Math.min(1, camera.aspect)
    camera.position.set(end.x + d * .72, start.y + 42, end.z + d * .72)
    camera.fov = 55
    camera.lookAt(end.x, start.y * .33, end.z)
  } else if (m.figures) {
    const g = guidePose(s, m)
    const { angle, figure } = demonstration(s, m)
    const sin = Math.sin(g.heading), cos = Math.cos(g.heading)
    if (figure === 'loop') {
      // A side view keeps the full circle in frame, even in portrait.
      const x = g.x - loopRadius * Math.sin(angle) * sin
      const y = g.y + loopRadius * Math.cos(angle)
      const z = g.z + loopRadius * Math.sin(angle) * cos
      const offset = 105 / Math.min(1, camera.aspect)
      camera.position.set(x + offset * cos - 24 * sin, y + 12, z + offset * sin + 24 * cos)
      camera.fov = 48
      camera.lookAt(x, y, z)
    } else {
      camera.position.set(g.x - 39 * sin, g.y + 6, g.z + 39 * cos)
      camera.fov = 42
      camera.lookAt(g.x, g.y, g.z)
    }
  } else if (s.phase === 'eruption') {
    camera.position.set(s.x, Math.max(720, s.y), s.z)
    camera.fov = 39
    camera.lookAt(mainVent.x, volcano.level + 327, mainVent.z)
  } else {
    const guide = guidePose(s, m)
    camera.position.set(guide.x - 47, guide.y + 5, guide.z + 53)
    camera.fov = 36
    camera.lookAt(guide.x, guide.y, guide.z)
  }
}

// Use the landscape's brush texture for the soft edges of both white
// vapour and dark banks. Billboards face the camera even in a steep bank.
function billows(scene) {
  const material = new T.ShaderMaterial({
    uniforms: { brushMap, shade: { value: new T.Color() } },
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 disk;
      varying float alpha;
      void main() {
        vec4 p=viewMatrix*instanceMatrix[3];
        p.xy+=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
        disk=position.xy;
        alpha=instanceMatrix[2].z*smoothstep(10.,90.,-p.z);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      uniform sampler2D brushMap;
      uniform vec3 shade;
      varying vec2 disk;
      varying float alpha;
      void main() {
        vec2 b=texture2D(brushMap,disk*.33).rb-.5;
        float edge=dot(disk,disk)+.55*b.x+.26*b.y;
        float a=1.-smoothstep(.13,1.,edge);
        gl_FragColor=vec4(shade*(1.+.28*disk.y+.32*b.x),alpha*a);
        #include <colorspace_fragment>
      }`,
  })
  const batch = new T.InstancedMesh(new T.PlaneGeometry(2, 2), material, 128)
  batch.frustumCulled = false
  batch.count = 0
  scene.add(batch)
  const matrix = new T.Matrix4()
  function puff(p, w, h, alpha) {
    matrix.makeScale(w, h, alpha).setPosition(p.x, p.y, p.z)
    batch.setMatrixAt(batch.count++, matrix)
  }
  return (m, s, along, reduced, rainFront) => {
    batch.count = 0
    const white = m?.guide === 'trail'
    material.uniforms.shade.value.set(m?.survey ? 0x778ea6 : white ? 0xe8faff : 0x514957)
    if (rainFront) {
      // Wisps over the river mouth, a gap, then a bank across the bend.
      material.uniforms.shade.value.set(0x9cb7cf)
      for (let i = -3; i <= 3; i++) {
        puff({ x: 5205 + i * 50, y: 56, z: 4360 + 12 * Math.sin(i * 5) }, 74, 48, .36)
        puff({ x: 5138 + i * 58, y: 93, z: 4520 + 19 * Math.sin(i * 4) }, 85, 48, .45)
      }
    } else if (white) {
      const p = linePoint(m, 690)
      for (let j = 0; j < 16; j++) puff({
        x: p.x + 140 * Math.cos(j * 4), y: p.y + 45 * Math.sin(j * 7), z: p.z + 143 * Math.sin(j * 4),
      }, 190, 115, .47)
      // A broken, feathered halo sits around the continuous white core.
      for (let j = Math.ceil((along + 35) / 10); j * 10 < Math.min(m.length, along + 710, 88 + 1.45 * along); j++) {
        const q = linePoint(m, j * 10)
        puff(q, 7 + 2 * Math.sin(j * 13), 6, .39)
      }
    } else if (m?.closing) {
      for (let j = Math.floor(along / 90); j <= Math.floor(along / 90) + 16; j++) {
        const p = linePoint(m, Math.min(m.length, j * 90))
        for (let i = -2; i <= 2; i++) puff({
          x: p.x, y: lineCeiling(m, j * 90) + 38 + Math.sin(j * 13 + i) * 7, z: p.z + i * 170,
        }, 180, 67, .54)
      }
    } else if (m?.survey || m?.guide === 'scout') {
      for (const p of m.survey ? fogBanks(s, m) : ashBanks(m, reduced ? 0 : s.time)) {
        puff(p, p.radius * 1.27, p.radius * (m.survey ? 2.2 : 1.27), .8)
        for (let j = 0; j < 12; j++) puff({
          x: p.x + 75 * Math.cos(j * 4), y: p.y + 58 * Math.sin(j * 7), z: p.z + 75 * Math.sin(j * 4),
        }, 111, 91, .67)
      }
    }
    batch.visible = batch.count > 0
    if (batch.visible) batch.instanceMatrix.needsUpdate = true
  }
}

function vapour(scene) {
  const lines = new T.Group()
  scene.add(lines)
  let course
  return (m, along) => {
    lines.visible = m?.guide === 'trail'
    if (!lines.visible) return
    // A pale core and shaded edge remain readable against white cloud,
    // rain and dark water without flicker, motion or a marker on the pilot.
    if (course !== m) {
      course = m
      const curve = new T.CatmullRomCurve3([m.start, ...m.route].map(p => new T.Vector3().copy(p)))
      for (const [radius, color, opacity] of [[3.4, 0x1d586c, .39], [1.85, 0xe2ffff, .91]]) {
        const tube = new T.Mesh(new T.TubeGeometry(curve, 600, radius, 6),
          new T.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, fog: false }))
        tube.renderOrder = 8 + lines.children.length
        lines.add(tube)
      }
    }
    const first = Math.floor(clamp((along + 18) / m.length) * 600)
    const lead = Math.min(710, 88 + along * .45)
    const last = Math.ceil(clamp((along + lead) / m.length) * 600)
    for (const line of lines.children) line.geometry.setDrawRange(first * 36, (last - first) * 36)
  }
}

export function storyWeather(scene) {
  const cloud = billows(scene), trail = vapour(scene)
  const rng = random(715)
  const specks = new T.BufferGeometry()
  specks.setAttribute('position', new T.BufferAttribute(Float32Array.from({ length: 1800 }, () => rng() - .5), 3))
  const flakes = new T.Points(specks, new T.ShaderMaterial({
    uniforms: { age: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: `
      uniform float age;
      void main(){
        vec3 p=fract(position+vec3(.036,-.12,0.)*age)-.5;
        gl_Position=projectionMatrix*vec4(p.xy*44.,-26.+p.z*42.,1.);
        gl_PointSize=1.4+3.*(position.z+.5);
      }`,
    fragmentShader: `
      void main(){
        float d=length(gl_PointCoord-.5);
        gl_FragColor=vec4(.17,.144,.158,.76*(1.-smoothstep(.2,.5,d)));
      }`,
  }))
  flakes.frustumCulled = false
  flakes.renderOrder = 12
  scene.add(flakes)
  return (s, m, reduced, strength, rainFront) => {
    flakes.visible = s.phase === 'eruption' && !reduced && strength > .55
    flakes.material.uniforms.age.value = s.time + (s.reveal || 0)
    const along = m?.corridor ? m.length * s.progress / 100 : 0
    cloud(m, s, along, reduced, rainFront)
    trail(m, along)
  }
}
