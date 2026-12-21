import * as T from 'three'
import { sunlight } from './lighting.js'
import { dunes, oasis } from './relief.js'
import { height, random, regionAt, runwayIndex } from './world.js'
import { puffGLSL } from './vapor.js'

const smooth = T.MathUtils.smoothstep
export function snowCover({ x, y, z }) {
  const north = smooth(-z, 2760, 3240)
  const polar = smooth(-x, 2720, 3280)
  const alpine = (1 - smooth(x, 2650, 3050)) * smooth(y, 235, 505)
  return north * Math.max(polar, alpine)
}

function particles(scene, count, vertex, fragment) {
  const geometry = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(count * 3), 3)
  geometry.setAttribute('position', position)
  geometry.setAttribute('seed', new T.BufferAttribute(new Float32Array(count), 1))
  const points = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms: { ...sunlight, strength: { value: 0 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `
      uniform float strength, time, night;
      uniform vec2 drift, wind;
      varying vec4 tint;
      varying vec2 flow;
      attribute float seed;
      void main(){
        ${vertex}
      }`,
      fragmentShader: `
      varying vec4 tint;
      varying vec2 flow;
      ${puffGLSL}
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        ${fragment}
      }`,
    }),
  )
  points.frustumCulled = false
  points.renderOrder = 2
  scene.add(points)
  return points
}

// Seed by cell, so re-entering an area and scrubbing a replay put the
// particles back on the same ridges. The outer cells are beyond the fade.
function groundSites(points, step, samples, place) {
  let lastX, lastZ
  return ({ x, z }) => {
    const cx = Math.round(x / step),
      cz = Math.round(z / step)
    if (cx === lastX && cz === lastZ) return
    lastX = cx
    lastZ = cz
    const { position, seed } = points.geometry.attributes
    let count = 0
    for (let i = cx - 2; i <= cx + 2; i++) {
      for (let j = cz - 2; j <= cz + 2; j++) {
        const rng = random(i * 31291 + j * 98317)
        for (let k = 0; k < samples; k++) {
          const x = (i + rng() - 0.5) * step,
            z = (j + rng() - 0.5) * step
          const y = height(x, z)
          const n = place(x, y, z)
          for (let a = 0; a < n; a++) {
            seed.setX(count, rng() * 500)
            position.setXYZ(count++, x, y, z)
          }
        }
      }
    }
    position.needsUpdate = seed.needsUpdate = true
    points.geometry.setDrawRange(0, count)
  }
}

export function regionalWeather(scene) {
  const flakes = particles(
    scene,
    3700,
    `
    vec3 shift=vec3(drift.x+sin(time+seed),-time*(1.9+.75*cos(seed)),drift.y+cos(time*.83+seed));
    vec3 p=mod(position+shift-cameraPosition+33.,66.)-33.;
    float d=length(p);
    float alpha=strength*smoothstep(1.,6.,d)*(1.-smoothstep(19.,33.,d));
    tint=vec4(vec3(1.1,1.2,1.32)*(1.-night*.55),alpha);
    gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*p,1.);
    gl_PointSize=clamp((57.+26.*sin(seed))/max(1.,d),1.5,13.);
  `,
    'gl_FragColor=vec4(tint.rgb,tint.a*puff(q));',
  )
  const rng = random(622)
  const seeds = flakes.geometry.attributes.position.array
  for (let i = 0; i < seeds.length; i++) seeds[i] = rng() * 66

  const phases = flakes.geometry.attributes.seed.array
  for (let i = 0; i < phases.length; i++) phases[i] = rng() * 500

  const gusts = particles(
    scene,
    25 * 32 * 7,
    `
    bool sand=position.z> -3000.;
    float age=fract(time*(.21+.036*sin(seed))+seed);
    vec3 p=position;
    p.xz+=wind*age*(sand?10.:6.)+vec2(cos(seed),sin(seed))*age*13.;
    p.y+=4.+age*(sand?15.+7.*sin(seed):26.+11.*sin(seed));
    vec2 gust=(mat3(viewMatrix)*vec3(wind.x,1.+.4*sin(seed),wind.y)).xy;
    // gl_PointCoord grows down the screen. Flatten each wisp across the wind.
    flow=normalize(vec2(gust.x,-gust.y)+vec2(.001,0.));
    float d=distance(p,cameraPosition);
    float alpha=(sand?.27:.29)*strength*sin(3.14159*age)*(1.-smoothstep(470.,900.,d));
    vec3 color=sand?vec3(1.,.70,.34):vec3(.91,1.,1.3);
    tint=vec4(color*(1.-.78*night),alpha);
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    gl_PointSize=clamp((12.+age*(sand?54.:36.))*850./max(d,1.),1.,125.);
  `,
    `
    vec2 wisp=vec2(dot(flow,q),dot(vec2(-flow.y,flow.x),q));
    wisp.y=wisp.y*2.9+.13*sin(wisp.x*12.);
    gl_FragColor=vec4(tint.rgb,tint.a*puff(wisp));
  `,
  )
  const ridges = groundSites(gusts, 500, 32, (x, y, z) => {
    const sand = dunes(x, z) > 0.35 && oasis(x, z) > 1.7 && y > 48
    if (!sand && (snowCover({ x, y, z }) < 0.8 || y < 138)) return 0
    const ridge = (dx, dz) => y > Math.max(height(x + dx, z + dz), height(x - dx, z - dz)) + 2
    return ridge(64, 0) || (!sand && ridge(0, 64)) ? 7 : 0
  })

  const flies = particles(
    scene,
    25 * 24 * 5,
    `
    vec3 p=position+vec3(sin(seed)*8.,4.5,cos(seed)*8.);
    p+=vec3(sin(time+seed),sin(time*1.6+seed)*.68,cos(time*.77+seed))*2.;
    float d=distance(p,cameraPosition);
    float pulse=pow(.5+.5*cos(time*(2.+.7*sin(seed))+seed),3.);
    tint=vec4(1.24,1.43,.19,strength*pulse*(1.-smoothstep(105.,250.,d)));
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    gl_PointSize=clamp(1450./max(d,1.),3.,30.);
  `,
    'gl_FragColor=vec4(tint.rgb,tint.a*(.32*puff(q)+exp2(-42.*dot(q,q))));',
  )
  flies.material.blending = T.AdditiveBlending
  const meadows = groundSites(flies, 140, 24, (x, y, z) => {
    if (y < 7 || y > 295 || runwayIndex({ x, z }) >= 0) return 0
    const r = oasis(x, z)
    if (r > 1.04 && r < 1.52) return 5
    if (![0, 2, 3, 5, 7, 8].includes(regionAt(x, z).id)) return 0
    return Math.abs(height(x + 10, z) - y) + Math.abs(height(x, z + 10) - y) < 4 ? 3 : 0
  })
  return (camera, sky, motion) => {
    const p = camera.position
    const snow = snowCover(p)
    const flurry = snow * (0.37 + 0.63 * sky.cloud)
    flakes.visible = flurry > 0.01
    flakes.material.uniforms.strength.value = flurry * (motion ? 1 : 0.38)
    const arctic = p.z < -1900 && p.x < 4050
    const desert = p.x > 2250 && p.x < 6520 && Math.abs(p.z) < 2770
    const lift = smooth(sky.speed, 1.5, desert ? 4 : 6) * (desert ? 1 - sky.rain : 1)
    gusts.visible = (arctic || desert) && lift > 0.01
    if (gusts.visible) {
      gusts.material.uniforms.strength.value = lift
      ridges(p)
    }
    const dusk = sky.twilight * smooth(sky.angle, 0.1, 1) * (1 - sky.cloud)
    flies.visible = p.y < 550 && dusk > 0.01
    if (flies.visible) {
      flies.material.uniforms.strength.value = dusk
      meadows(p)
    }
    return snow
  }
}
