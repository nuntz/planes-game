import * as T from 'three'
import { TAU, clamp } from './math.js'
import { ripples } from './ripples.js'
import { sunlight } from './lighting.js'

// A rolling surface shared by the hot core, cooling lobes and water jets.
// Filtered noise keeps the small curls from sparkling as the camera moves.
export function fireball(group, rng) {
  const pixels = Uint8Array.from({ length: 128 * 128 }, () => rng() * 256)
  const noise = new T.DataTexture(pixels, 128, 128, T.RedFormat)
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  noise.minFilter = noise.magFilter = T.LinearFilter
  noise.needsUpdate = true
  const quad = new T.PlaneGeometry(2, 2)
  const geometry = new T.InstancedBufferGeometry()
  geometry.setIndex(quad.index)
  geometry.setAttribute('position', quad.attributes.position)
  const lobes = Array.from({ length: 36 }, (_, i) => {
    const angle = i * 2.4
    const side = 0.46 + rng() * 0.64
    return {
      x: Math.sin(angle) * side, z: Math.cos(angle) * side,
      rise: rng(), size: 0.63 + rng() * 0.58,
      delay: i < 5 ? 0 : i < 21 ? rng() * 0.18 : 0.22 + rng() * 0.32,
    }
  })
  geometry.instanceCount = lobes.length
  const attribute = (name) => {
    const data = new T.InstancedBufferAttribute(new Float32Array(lobes.length * 4), 4)
    geometry.setAttribute(name, data)
    return data
  }
  const place = attribute('place'), state = attribute('state')
  const wet = { value: false }
  const mesh = new T.Mesh(geometry, new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { noiseMap: { value: noise }, wet, night: sunlight.night },
    vertexShader: `
      attribute vec4 place, state;
      varying vec2 disk;
      varying vec4 life;
      void main(){
        vec4 p=modelViewMatrix*vec4(place.xyz,1.);
        disk=position.xy;
        life=state;
        p.xy+=disk*place.w*length(modelMatrix[0].xyz);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      uniform sampler2D noiseMap;
      uniform bool wet;
      uniform float night;
      varying vec2 disk;
      varying vec4 life;
      float cloud(vec2 q){
        return texture2D(noiseMap,q/128.).r;
      }
      void main(){
        float r=dot(disk,disk);
        if(r>1.) discard;
        vec2 q=disk*(3.+r)+life.z;
        q.y-=life.x*2.;
        float curl=cloud(q);
        q+=curl*.86;
        float n=.46*curl+.29*cloud(q*2.2)+.17*cloud(q*4.7)+.08*cloud(q*10.);
        float density=.62-r+(n-.5)*1.38;
        float edge=smoothstep(-.12,.31,density);
        float sun=clamp(.51+.49*disk.y-.26*disk.x+(n-.5)*1.7,0.,1.);
        vec3 c;
        if(wet){
          c=mix(vec3(.066,.52,.72),vec3(1.26,1.44,1.55),sun);
          c*=1.-.78*night;
        }else{
          float heat=life.y+.39*density+(n-.5)*1.36;
          vec3 smoke=mix(vec3(.018,.012,.025),vec3(.23,.24,.28),sun*sun)*(1.-.73*night);
          c=mix(smoke,vec3(.68,.041,.006),smoothstep(.02,.37,heat));
          c=mix(c,vec3(3.,.26,.008),smoothstep(.34,.57,heat));
          c=mix(c,vec3(4.,1.48,.056),smoothstep(.54,.88,heat));
          c=mix(c,vec3(5.,3.6,1.58),smoothstep(.85,1.27,heat));
          edge+=.21*(1.-r)*max(0.,life.y)*(1.-edge);
        }
        gl_FragColor=vec4(c,life.w*edge);
        #include <colorspace_fragment>
      }`,
  }))
  mesh.userData.effect = true
  mesh.renderOrder = 2
  mesh.frustumCulled = false
  group.add(mesh)
  return (t, floor, drift, water, air, flip, reduced) => {
    wet.value = water
    geometry.instanceCount = sunlight.rich.value ? lobes.length : 25
    for (let i = 0; i < geometry.instanceCount; i++) {
      const { x, z, delay, size, rise } = lobes[i]
      const a = Math.max(0, t - delay)
      const f = 1 - Math.exp(-5 * a)
      const core = i < 5
      let radius, spread, height, alpha
      if (water) {
        radius = (0.48 + f * (flip ? 1.26 : 3.15)) * size
        spread = (core ? 1.3 : 3) + f * (flip ? 3 : 6)
        height = floor + (flip ? 0.57 : 1.19) * a * (9 + 24 * rise - a * 25)
        alpha = clamp((1.12 - t) * 2.1) * (flip ? 0.42 : 0.79)
      } else {
        radius = size * ((core ? 2.4 : 0.62) + 4.1 * f + 0.7 * a)
        spread = core ? f * 2 : 0.86 + f * (4 + 3 * rise)
        height = f * ((air ? -4.5 : Math.min(-1.4, floor)) + 8 * rise) + 4.2 * a
        alpha = clamp((1.33 - t) * 2.5)
      }
      const heat = (core ? 1.14 : 0.73) - a * 1.81 - rise * 0.29
      if (!core) alpha *= clamp(a * 12)
      place.setXYZW(i, x * spread, height, z * spread + drift, alpha ? radius : 0)
      state.setXYZW(i, a, reduced ? -0.4 : heat, i * 13.71, alpha)
    }
    place.needsUpdate = state.needsUpdate = true
  }
}

// The same expanding front becomes a curling crown at the waterline.
// Keep the inner edge anchored while the torn crest rises and collapses.
export function pressureWave(group) {
  const age = { value: 0 }, wet = { value: false }
  const foam = ripples(group, [[0, 0, 1]])
  const sheet = new T.Mesh(new T.PlaneGeometry(1, 1, 192, 12), new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
    uniforms: { age, wet, night: sunlight.night },
    vertexShader: `
      uniform float age;
      uniform bool wet;
      varying vec2 coord;
      varying float spray;
      void main(){
        coord=uv;
        float a=uv.x*${TAU};
        spray=.45+.25*sin(11.*a)+.19*cos(23.*a)+.13*sin(41.*a);
        float u=uv.y;
        float front=1.-exp(-age*4.);
        float r=(2.+front*23.)*(.78+.22*u);
        float y=0.;
        if(wet){
          float lift=max(0.,age*(1.-age));
          r=1.+front*6.+u*u*(2.+spray*lift*21.);
          y=lift*29.*u*(.45+spray)-.22;
        }
        vec3 p=vec3(sin(a)*r,y,cos(a)*r);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      uniform float age, night;
      uniform bool wet;
      varying vec2 coord;
      varying float spray;
      void main(){
        float u=coord.y;
        vec3 c;
        float alpha;
        if(wet){
          float x=coord.x*710.;
          float chop=sin(x+sin(3.*x)-u*6.)*.5+.5*sin(2.*x+u*9.);
          float foam=smoothstep(.39,1.,u+spray*.22+chop*.28);
          c=mix(vec3(.03,.48,.68),vec3(1.1,1.31,1.42),foam)*(1.-.76*night);
          alpha=(.24+.44*foam)*(1.-smoothstep(.48,1.,u+chop*.24))*(1.-smoothstep(.49,1.,age));
        }else{
          c=vec3(2.,1.4,.76);
          alpha=(.22*pow(u,3.)+.49*pow(u,21.))*(1.-smoothstep(.07,.55,age));
        }
        gl_FragColor=vec4(c,alpha);
        #include <colorspace_fragment>
      }`,
  }))
  sheet.frustumCulled = false
  group.add(sheet)
  return (t, floor, water, air, reduced) => {
    foam.visible = water && !reduced
    foam.position.y = floor
    foam.scale.set(3 + 23 * t, 1, 3 + 23 * t)
    age.value = t
    wet.value = water
    sheet.visible = !reduced && t < (water ? 1 : 0.55)
    sheet.position.y = floor
    sheet.rotation.x = air ? 0.46 : 0
  }
}
