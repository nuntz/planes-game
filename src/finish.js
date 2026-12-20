import * as T from 'three'
import { sunlight } from './lighting.js'

// Broad color bands keep the cockpit reflective without an environment map.
const glass = new T.ShaderMaterial({
  uniforms: { sunDir: sunlight.sunDir, dusk: sunlight.dusk, night: sunlight.night, cloud: sunlight.cloud },
  vertexShader: `
    varying vec3 eye, n;
    void main() {
      vec4 p=modelMatrix*vec4(position,1.);
      eye=cameraPosition-p.xyz;
      n=mat3(modelMatrix)*normal;
      gl_Position=projectionMatrix*viewMatrix*p;
    }`,
  fragmentShader: `
    varying vec3 eye, n;
    uniform vec3 sunDir;
    uniform float dusk, night, cloud;
    void main(){
      vec3 normal=normalize(n), view=normalize(eye);
      vec3 ref=reflect(-view,normal);
      float rim=1.-max(0.,dot(view,normal));
      vec3 sky=mix(vec3(.055,.51,.85),vec3(.8,.29,.38),dusk);
      vec3 color=mix(vec3(.008,.021,.065),sky,smoothstep(-.1,1.,ref.y)*.81);
      color+=vec3(.18,.36,.42)*smoothstep(.45,.9,rim);
      float stripe=abs(ref.x+.34*ref.z+.31);
      color+=vec3(.44,.59,.62)*(1.-smoothstep(.034,.056,stripe))*smoothstep(.1,.58,normal.y);
      color+=vec3(1.,.91,.68)*smoothstep(.943,.994,dot(ref,sunDir));
      color *= mix(vec3(1.),vec3(.2,.33,.61),night) * (1.-.48*cloud);
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }`,
})
export function canopy(root, x, y, z, w, h, d) {
  const mesh = new T.Mesh(new T.SphereGeometry(1, 30, 18).scale(w, h, d), glass)
  mesh.position.set(x, y, z)
  root.add(mesh)
}

let halo
export function lamp(root, x, y, z, color, size) {
  if (!halo) {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const ctx = c.getContext('2d')
    const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    glow.addColorStop(0, 'white')
    glow.addColorStop(0.13, '#ffffffea')
    glow.addColorStop(0.28, '#ffffff72')
    glow.addColorStop(1, '#ffffff00')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, 64, 64)
    halo = new T.CanvasTexture(c)
  }
  const light = new T.Sprite(
    new T.SpriteMaterial({ map: halo, color, blending: T.AdditiveBlending, depthWrite: false }),
  )
  light.position.set(x, y, z)
  light.scale.setScalar(size)
  root.add(light)
  return light
}

const lens = new T.SphereGeometry(1, 16, 10).scale(0.114, 0.114, 0.044)
const reflector = new T.MeshPhongMaterial({ color: 0xc2d9e4, emissive: 0xfff3d6, emissiveIntensity: 0 })
export function landingLamp(root, x, y, z) {
  const light = new T.Mesh(lens, reflector)
  light.name = 'landing'
  light.position.set(x, y, z)
  lamp(light, 0, 0, -0.048, 0xfff3d6, 2).visible = false
  root.add(light)
}

export function turbine(root, x, y, z) {
  const core = new T.Mesh(new T.CircleGeometry(0.27, 20), new T.MeshBasicMaterial({ color: 0xff8721 }))
  core.position.set(x, y, z)
  core.name = 'core'
  root.add(core)
  const glow = lamp(root, x, y, z + 0.12, 0xff8428, 1.2)
  glow.name = 'thrust'
}
