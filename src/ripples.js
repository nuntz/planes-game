import * as T from 'three'
import { sunlight } from './lighting.js'

const waterline = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
const foam = new T.ShaderMaterial({
  uniforms: sunlight,
  transparent: true,
  depthWrite: false,
  vertexShader: `
    varying vec2 sheet,sea;
    void main(){
      vec4 world=modelMatrix*instanceMatrix*vec4(position,1.);
      sea=world.xz;
      sheet=position.xz;
      gl_Position=projectionMatrix*viewMatrix*world;
    }
  `,
  fragmentShader: `
    varying vec2 sheet,sea;
    uniform float time,night,cloud,visibility;
    void main(){
      float d=length(cameraPosition-vec3(sea.x,0.,sea.y));
      float wave=sin(sea.y*.63+time+sin(sea.x*.46-time));
      float r=length(sheet)+.034*wave;
      float ripple=smoothstep(.68,.99,cos(44.*r-time*3.+wave));
      float froth=smoothstep(.03,.91,wave+.48*cos(sea.x*.67+time));
      float crest=(ripple+.44*froth)*smoothstep(.35,.55,r)*(1.-smoothstep(.55,.96,r));
      vec3 color=mix(vec3(.018,.32,.43),vec3(.8,1.,1.),min(1.,crest*1.5));
      float fade=1.-smoothstep(300.,min(1700.,visibility),d);
      gl_FragColor=vec4(color*(1.-night*.85)*(1.-cloud*.5),fade*(.39*(1.-smoothstep(.5,.91,r))+.44*crest));
      #include <colorspace_fragment>
    }
  `,
})
export function ripples(root, spots) {
  const mesh = new T.InstancedMesh(waterline, foam, spots.length)
  spots.forEach(([x, z, w, d = w], i) =>
    mesh.setMatrixAt(i, new T.Matrix4().makeScale(w, 1, d).setPosition(x, 0.18, z)),
  )
  mesh.userData.effect = true
  mesh.userData.site = true
  root.add(mesh)
  return mesh
}
