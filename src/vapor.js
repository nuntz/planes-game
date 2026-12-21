import * as T from 'three'
import { sunlight, airGLSL } from './lighting.js'

// The same feathered outline for spray, steam and smoke. Vary the radius
// inside the disk so overlapping puffs melt into each other.
export const puffGLSL = `
float puff(vec2 q) {
  float radius=dot(q,q);
  float ripple=sin(7.*q.x+q.y)*sin(6.*q.y-q.x);
  return 1.-smoothstep(.015,.94,radius*(1.13+.17*ripple));
}
`

const material = new T.ShaderMaterial({
  uniforms: sunlight,
  transparent: true,
  depthWrite: false,
  vertexShader: `
    uniform float time, visibility;
    uniform vec2 wind;
    ${airGLSL}
    attribute vec4 centerRadius, tint;
    attribute float phase;
    varying vec4 color;
    varying vec2 disk;
    void main(){
      vec3 p=(modelMatrix*vec4(centerRadius.xyz,1.)).xyz;
      float radius=centerRadius.w*length(modelMatrix[0].xyz);
      color=tint;
      if(phase>=0.){
        float age=fract(.235*time+phase);
        p.y+=age*17.;
        p.xz+=age*(wind*2.+vec2(sin(p.x+time),cos(p.z+time)));
        radius*=.19+age;
        color.a*=smoothstep(0.,.09,age)*(1.-age)*(1.-smoothstep(390.,1100.,distance(cameraPosition,p)));
      }
      vec4 eye=viewMatrix*vec4(p,1.);
      color.a*=1.-aerialDepth(length(eye.xyz),p.y);
      disk=position.xy;
      eye.xy+=disk*radius;
      gl_Position=projectionMatrix*eye;
    }`,
  fragmentShader: `
    uniform vec3 skyPearl, skyShade, skyBeam, sunDir;
    uniform float cloud;
    varying vec4 color;
    varying vec2 disk;
    ${puffGLSL}
    void main(){
      float opacity=puff(disk);
      vec3 normal=vec3(disk,sqrt(max(0.,1.-dot(disk,disk))));
      float sun=clamp(.5+.5*dot(normal,mat3(viewMatrix)*sunDir),0.,1.);
      vec3 light=mix(skyShade,skyPearl,.5+.45*disk.y)+.38*skyBeam*sun*(1.-cloud);
      // Impact flames are emissive. Neutral ash and steam take the sky colour.
      float flame=smoothstep(.04,.46,color.r-color.b);
      gl_FragColor=vec4(color.rgb*mix(light,vec3(1.6),flame),color.a*opacity);
      #include <colorspace_fragment>
    }`,
})

// Billboard quads avoid point-size limits when flying through a plume.
export function vapor(count) {
  const geometry = new T.InstancedBufferGeometry()
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  const attribute = (name, size) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(count * size), size)
    geometry.setAttribute(name, a)
    return a
  }
  const center = attribute('centerRadius', 4),
    tint = attribute('tint', 4),
    phase = attribute('phase', 1)
  phase.array.fill(-1)
  geometry.instanceCount = count
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.userData.effect = true
  mesh.setPuff = (i, x, y, z, radius, color, alpha) => {
    center.setXYZW(i, x, y, z, radius)
    tint.setXYZW(i, color.r, color.g, color.b, alpha)
  }
  mesh.refresh = () => {
    center.needsUpdate = tint.needsUpdate = true
  }
  return mesh
}

export function chimneySmoke(stacks) {
  const count = 9
  const plume = vapor(stacks.length * count)
  const tint = new T.Color(0xdee2ed)
  stacks.forEach(([x, y, z], j) => {
    for (let i = 0; i < count; i++) {
      const k = j * count + i
      plume.setPuff(k, x, y, z, 3.6, tint, 0.46)
      plume.geometry.attributes.phase.setX(k, i / count + j * 0.38)
    }
  })
  return plume
}
