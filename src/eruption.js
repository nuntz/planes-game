import * as T from 'three'
import { revealDuration } from './objectives.js'
import { clamp, random } from './math.js'
import { height } from './world.js'
import { fumaroles, mainVent, volcano } from './caldera.js'
import { airGLSL, sunlight } from './lighting.js'
import { brushMap } from './brushes.js'

const vertex = `
  attribute vec4 seed, source;
  uniform float time, visibility, pressure;
  uniform vec2 wind;
  varying vec2 disk;
  varying vec4 tint;
  ${airGLSL}
`

// Hot, backlit billows turn to blue-grey ash as they expand. The
// column drifts away from the centreline of the two delivery gates.
const ash = new T.ShaderMaterial({
  uniforms: { ...sunlight, brushMap },
  transparent: true,
  depthWrite: false,
  vertexShader: `
    ${vertex}
    varying vec3 noiseUV;
    void main(){
      float scale=source.w<1. ? source.w : mix(.16,1.,pressure);
      float age=fract(seed.x+time*(.032+.008*seed.y)/sqrt(scale));
      float angle=6.28*seed.z+age*2.;
      vec2 curl=vec2(cos(angle),sin(angle));
      vec3 p=vec3(0.,44.+age*903.,0.);
      p.xz+=curl*(13.+155.*age)*seed.w;
      p.xz+=(wind*23.+vec2(275.,-114.))*age*age;
      p.xz+=vec2(sin(age*18.-time*.58),cos(age*13.-time*.46))*age*33.;
      p=source.xyz+p*scale;
      float radius=(47.+age*182.)*(.59+.69*seed.y)*scale;
      if(scale<1.) radius*=1.54;
      vec4 eye=viewMatrix*vec4(p,1.);
      float d=length(eye.xyz);
      // Keep the high plume visible above distant islands in clear weather.
      float high=pressure*smoothstep(540.,1100.,p.y)*smoothstep(2400.,6200.,visibility);
      float fog=aerialDepth(d,p.y)*(1.-.68*high);
      float overhead=smoothstep(.43,.92,abs(p.y-cameraPosition.y)/max(1.,d));
      float alpha=smoothstep(.01,.29,age)*(1.-smoothstep(.62,1.,age));
      alpha*=smoothstep(.74,2.12,d/radius)*(1.-.95*overhead)*(1.-fog);
      float heat=pressure*(1.-smoothstep(.18,.5,age))*(1.+.32*sin(time*1.7+seed.z*5.));
      if(scale<1.) alpha*=.5;
      tint=vec4(heat,seed.y,age,alpha);
      disk=position.xy;
      noiseUV=vec3(disk*.24+seed.zw-time*.008, fog);
      eye.xy+=disk*radius;
      gl_Position=projectionMatrix*eye;
      // Like the sky, distant smoke can lie beyond the landscape far
      // plane. Keep its direction and still let nearer ridges occlude it.
      gl_Position.z=min(gl_Position.z,gl_Position.w);
    }`,
  fragmentShader: `
    varying vec2 disk;
    varying vec3 noiseUV;
    varying vec4 tint;
    uniform sampler2D brushMap;
    uniform vec3 skyShade, skyPearl, skyBeam, sunDir, mist;
    uniform float cloud;
    void main(){
      float r=dot(disk,disk);
      if(r>1. || tint.a<.002) discard;
      vec2 billow=texture2D(brushMap,noiseUV.xy).rb-.5;
      float detail=texture2D(brushMap,noiseUV.xy*3.3).r-.5;
      float density=1.-smoothstep(.09,.92,r+.58*billow.x+.23*detail);
      vec3 n=normalize(vec3(disk+.37*billow,sqrt(1.-r)));
      float lit=smoothstep(-.35,.98,dot(n,mat3(viewMatrix)*sunDir));
      float roll=.43+.36*disk.y+.34*billow.x+.22*detail;
      vec3 color=mix(skyShade*.23,skyPearl*.42,clamp(roll,0.,1.));
      color+=skyBeam*lit*(.13+.27*r)*(1.-cloud);
      color*=.34+.46*tint.y+.53*tint.z;
      color+=vec3(.98,.133,.018)*tint.x*(.81-.48*disk.y+.54*billow.x);
      gl_FragColor=vec4(mix(color,mist,noiseUV.z),.68*density*tint.a);
      #include <colorspace_fragment>
    }`,
})

// The launch time determines how much pressure is behind each burst.
// Project a short stretch of the parabola to align each glowing tail.
const spatter = new T.ShaderMaterial({
  uniforms: sunlight,
  transparent: true,
  blending: T.AdditiveBlending,
  depthWrite: false,
  vertexShader: `
    ${vertex}
    void main(){
      float high=step(.36,seed.y);
      float period=mix(6.+9.*seed.y,14.+6.*seed.y,high)*sqrt(source.w);
      float age=fract(time/period+seed.x);
      float launch=time-age*period;
      float pulse=.5+.5*cos(launch*.83);
      float rise=mix(32.+seed.w*75.,227.+seed.y*142.+123.*pulse,high);
      float az=seed.z*6.283;
      vec2 radial=vec2(cos(az),sin(az));
      vec2 span=radial*(34.+seed.w*seed.w*(95.+212.*high))+.27*wind*period;
      vec3 p=source.xyz;
      if(high<.5 && source.w==1.) p.xz+=vec2(-133.,76.);
      rise*=source.w;
      span*=source.w;
      p.xz+=span*age+radial*6.;
      p.y+=4.*rise*age*(1.-age);
      vec3 velocity=vec3(span.x,4.*rise*(1.-2.*age),span.y)/period;
      vec4 eye=viewMatrix*vec4(p,1.);
      float d=length(eye.xyz);
      vec2 trail=(mat3(viewMatrix)*velocity).xy;
      float width=(1.6+4.9*pow(seed.w,4.))*(1.-.48*age)*sqrt(source.w);
      float opacity=smoothstep(4.,47.,d)*(1.-aerialDepth(d,p.y))*(1.-smoothstep(.58,.98,age));
      tint=vec4(mix(vec3(5.,1.35,.105),vec3(1.38,.043,.009),smoothstep(.08,.67,age)),opacity);
      vec2 axis=normalize(trail+vec2(.001));
      disk=position.xy;
      eye.xy+=vec2(axis.y,-axis.x)*width*disk.x+axis*width*disk.y;
      eye.xy+=trail*min(0.,disk.y)*(.26+.23*seed.y);
      gl_Position=projectionMatrix*eye;
    }`,
  fragmentShader: `
    varying vec2 disk;
    varying vec4 tint;
    void main(){
      vec2 flare=vec2(disk.x*(1.15-.68*disk.y),disk.y-.24);
      float r=dot(flare,flare);
      float glow=1.-smoothstep(.0,.55,r);
      float core=1.-smoothstep(.0,.135,r);
      gl_FragColor=vec4(tint.rgb,tint.a*(core+.18*glow)*(.92+.61*disk.y));
      #include <colorspace_fragment>
    }`,
})

// Use the existing campaign prefix, including manual and legacy finishes.
// An isolated challenge win must not give away the story in other modes.
export function plumeStrength(records, s, reduced) {
  if (s.phase === 'eruption') return reduced ? 1 : clamp(s.reveal / (revealDuration * 0.63))
  if (s.id === 24 && s.courseVersion === 3 && !s.done) return 0
  for (let id = 0; id <= 24; id++) if (!records[id]) return 0
  return 1
}

export function eruption(scene) {
  const rng = random(904)
  const plumes = []
  const vents = [
    [mainVent.x, volcano.level, mainVent.z, 1],
    ...fumaroles.map(({ x, z }) => [x, height(x, z), z, 0.14]),
  ]
  for (const [material, main, side] of [[ash, 62, 11], [spatter, 540, 36]]) {
    const count = main + side * fumaroles.length
    const g = new T.InstancedBufferGeometry()
    g.setIndex([0, 1, 2, 0, 2, 3])
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    const seeds = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4)
    const sources = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4)
    let i = 0
    for (const vent of vents) {
      const size = vent === vents[0] ? main : side
      for (let j = 0; j < size; j++, i++) {
        seeds.setXYZW(i, j / size, rng(), rng(), rng())
        sources.setXYZW(i, ...vent)
      }
    }
    g.setAttribute('source', sources)
    g.setAttribute('seed', seeds)
    g.instanceCount = count
    // Shader motion extends well outside the untransformed unit quad.
    g.boundingSphere = new T.Sphere(new T.Vector3(volcano.x, volcano.level + 490, volcano.z), 1150)
    const batch = new T.Mesh(g, material)
    batch.renderOrder = material === ash ? 0 : 1
    scene.add(batch)
    plumes.push(batch)
  }
  const [smoke, spray] = plumes
  // Keep the time override local to the vent. The other weather shaders
  // still share the world's wind and clock.
  smoke.material.uniforms.pressure = { value: 0 }
  smoke.material.uniforms.time = { value: 0 }
  scene.userData.volcano = (strength, reduced, t, dormant = false) => {
    smoke.visible = !dormant
    smoke.frustumCulled = !strength
    smoke.material.uniforms.pressure.value = strength
    smoke.material.uniforms.time.value = reduced ? 0 : t
    spray.visible = !dormant && strength > .3 && !reduced
  }
  scene.userData.volcano(0, false, 0)
}
