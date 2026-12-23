import * as T from 'three'
import { sunlight, airGLSL } from './lighting.js'
import { cumulus } from './cloudBanks.js'
import { random } from './math.js'

// One draw for all active columns. Each strip traces a short stretch of
// a rising spiral. Stagger their lifetimes so the air never forms a tube.
export function thermalWisps(scene) {
  const geometry = new T.InstancedBufferGeometry()
  const rng = random(382)
  const positions = [], seeds = [], indices = []
  for (let i = 0; i < 78; i++) {
    const seed = [rng(), rng(), rng(), rng()]
    for (let j = 0; j <= 10; j++) {
      const k = positions.length / 3
      for (const side of [-1, 1]) {
        positions.push(side, j / 10, i / 78)
        seeds.push(...seed)
      }
      if (j) indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
    }
  }
  const column = new T.InstancedBufferAttribute(new Float32Array(cumulus.length * 4), 4)
  const flow = new T.InstancedBufferAttribute(new Float32Array(cumulus.length * 4), 4)
  geometry.setIndex(indices)
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('seed', new T.Float32BufferAttribute(seeds, 4))
  geometry.setAttribute('column', column)
  geometry.setAttribute('flow', flow)
  const mesh = new T.Mesh(geometry, new T.ShaderMaterial({
    uniforms: sunlight,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `
      uniform float time, visibility;
      ${airGLSL}
      attribute vec4 seed, column, flow;
      varying vec3 trace;
      void main(){
        float age=fract(seed.x+flow.w+time*(.056+.034*seed.y));
        float t=position.y;
        float trail=5.+52.*seed.z*seed.z;
        float h=position.z*column.w+184.*(age-.5)+(t-.6)*trail;
        float twist=.009+.009*seed.x;
        float a=seed.w*6.28+flow.w*17.+h*twist;
        float r=13.+51.*seed.y+18.*age;
        vec2 radial=vec2(sin(a),cos(a));
        vec3 p=column.xyz;
        p.y+=h;
        p.xz+=flow.xy*h+radial*r;
        vec2 slope=flow.xy+vec2(radial.y,-radial.x)*(twist*r);
        vec3 ray=cameraPosition-p;
        float d=length(ray);
        vec3 side=normalize(cross(vec3(slope.x,1.,slope.y),ray));
        float width=(.35+.0024*d)*(1.+seed.z);
        p+=side*position.x*width;
        float fade=smoothstep(26.,150.,d)*(1.-smoothstep(950.,2450.,d))*(1.-aerialDepth(d,p.y));
        fade*=smoothstep(58.,115.,h)*smoothstep(90.,210.,column.w-h);
        fade*=smoothstep(0.,.26,age)*smoothstep(0.,.34,1.-age);
        // The inner strands form first and linger as the outer ones disperse.
        float start=.42*seed.y;
        float presence=mix(flow.z,smoothstep(start,start+.58,flow.z),.6);
        trace=vec3(position.x,t,fade*presence);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 trace;
      void main(){
        float t=clamp(trace.y,0.,1.);
        float taper=4.*t*(1.-t);
        float edge=trace.x*trace.x/(.15+taper);
        float glow=.65*exp2(-edge*11.)+.35*exp2(-edge*3.);
        gl_FragColor=vec4(mix(vec3(.32,1.,.94),vec3(1.,1.,.79),t*t),glow*taper*t*clamp(trace.z,0.,1.));
        #include <colorspace_fragment>
      }`,
  }))
  mesh.material.forceSinglePass = true
  mesh.userData.effect = true
  mesh.frustumCulled = false
  scene.add(mesh)
  return {
    reset() {
      mesh.visible = false
      geometry.instanceCount = 0
    },
    add(center, phase) {
      const { x, y, z, ground, ceiling, slopeX, slopeZ, strength, fade } = center
      const i = geometry.instanceCount++
      column.setXYZW(i, x - (y - ground) * slopeX, ground, z - (y - ground) * slopeZ, ceiling - ground)
      flow.setXYZW(i, slopeX, slopeZ, fade * (0.35 + 0.65 * strength), phase)
      column.needsUpdate = flow.needsUpdate = true
      mesh.visible = true
    },
  }
}
