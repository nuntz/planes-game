import * as T from 'three'
import { sunlight } from './lighting.js'
import { landmarks } from './explore.js'
import { plungePools } from './watersheds.js'

const mill = landmarks.find((p) => p.id === 'mill')
export const waterfalls = [
  ...plungePools,
  { x: mill.x - 44, y: mill.base - 34, z: mill.z + 85 },
  // Lower shelves of Cloudmill Falls and the east-facing basalt springs.
  { x: mill.x - 52, y: mill.base - 77, z: mill.z + 128 },
  { x: -6908, y: 0, z: -323 },
  { x: -7016, y: 100, z: -331 },
]

// A short, camera-facing bow inside each spray plume. Rotate only around
// the vertical so rolling the aircraft doesn't rotate the arc with it.
export function sprayBows(scene) {
  const points = [],
    coords = []
  for (const p of waterfalls) {
    for (const [u, v] of [
      [-1, 0],
      [1, 0],
      [-1, 1],
      [-1, 1],
      [1, 0],
      [1, 1],
    ]) {
      points.push(p.x, p.y, p.z)
      coords.push(u, v)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(coords, 2))
  const mesh = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: sunlight,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      uniform vec3 solar;
      uniform float cloud;
      varying float strength;
      varying vec2 arc;
      void main(){
        vec3 eye=cameraPosition-position;
        float d=length(eye);
        strength=smoothstep(.52,.9,dot(eye/max(.1,d),solar))*(1.-cloud);
        strength*=smoothstep(.02,.29,solar.y)*smoothstep(10.,55.,d)*(1.-smoothstep(360.,850.,d));
        vec3 right=vec3(eye.z,0.,-eye.x)/max(.01,length(eye.xz));
        arc=vec2(uv.x,uv.y+.26);
        vec3 p=position+right*uv.x*34.+vec3(0.,uv.y*34.+2.,0.);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `
      varying float strength;
      varying vec2 arc;
      void main(){
        float hue=(length(arc)-.85)*8.;
        vec3 spectrum=exp(-7.*pow(abs(vec3(hue)-vec3(.56,0.,-.56)),vec3(2.)));
        float veil=smoothstep(.27,.67,arc.y);
        gl_FragColor=vec4(spectrum,.52*strength*veil);
      }`,
    }),
  )
  mesh.renderOrder = 2
  scene.add(mesh)
  return (camera, sky) => {
    mesh.visible =
      sky.night < 0.5 &&
      sky.cloud < 0.85 &&
      waterfalls.some((p) => camera.position.distanceToSquared(p) < 850 ** 2)
  }
}
