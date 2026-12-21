import * as T from 'three'
import { sunlight } from './lighting.js'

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

// A tapered exhaust with a string of compression diamonds. Attach to the
// nozzle so the plume stays aligned with twin engines and rolling wings.
const exhaust = new T.CylinderGeometry(0.055, 0.29, 3.4, 20, 12, true)
  .rotateX(Math.PI / 2)
  .translate(0, 0, 1.7)
const fire = new T.ShaderMaterial({
  uniforms: { time: sunlight.time },
  transparent: true,
  blending: T.AdditiveBlending,
  depthWrite: false,
  side: T.DoubleSide,
  forceSinglePass: true,
  vertexShader: `
    uniform float time;
    varying float along;
    void main(){
      along=uv.y;
      vec3 p=position;
      p.xy*=1.+.17*cos(27.*along);
      p.z*=1.+.038*sin(time*36.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
  fragmentShader: `
    varying float along;
    void main(){
      float hot=pow(.5+.5*cos(27.*along),4.);
      vec3 hue=mix(vec3(.36,.88,1.),vec3(.68,.18,1.),along);
      hue+=vec3(1.,.78,.32)*hot;
      gl_FragColor=vec4(hue,(.42+.31*hot)*(1.-along));
      #include <colorspace_fragment>
    }`,
})
export function turbine(root, x, y, z) {
  const core = new T.Mesh(new T.CircleGeometry(0.27, 20), new T.MeshBasicMaterial({ color: 0xff8721 }))
  core.position.set(x, y, z)
  core.name = 'core'
  const plume = new T.Mesh(exhaust, fire)
  plume.visible = false
  core.add(plume)
  root.add(core)
  const glow = lamp(root, x, y, z + 0.12, 0xff8428, 1.2)
  glow.name = 'thrust'
}
