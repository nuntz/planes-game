import { puffGLSL } from './vapor.js'
import * as T from 'three'
import { waterGLSL, sunlight } from './lighting.js'
import { valleys, volcano } from './watersheds.js'
import { random } from './world.js'
import { model } from './models.js'

// Extend the sheet under both banks so the terrain itself trims the edge.
// Cross-stream distance controls shoals, longitudinal distance drives flow.
const water = new T.ShaderMaterial({
  side: T.DoubleSide,
  uniforms: sunlight,
  vertexShader: `
    attribute vec3 channel;
    varying vec3 p, flow;
    void main(){
      p=position; flow=channel;
      gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }`,
  fragmentShader: `
    ${waterGLSL}
    varying vec3 p, flow;
    void main(){
      float d=distance(cameraPosition,p);
      vec3 c;
      if(flow.x<0.) {
        vec2 q=p.xz*.065;
        float cells=sin(q.x+cos(q.y*1.7+time*.25))+cos(q.y+sin(q.x*1.6-time*.25));
        float skin=smoothstep(.02,.31,abs(cells));
        c=mix(vec3(2.6,1.15,.12),vec3(1.5,.125,.009),skin);
        c=mix(c,vec3(.25,.016,.023),smoothstep(.6,1.64,abs(cells)));
      }else{
        float bank=flow.y, grade=flow.z;
        float tumble=smoothstep(.42,2.,grade);
        float wash=sin(p.x*.14+p.z*.061+time*1.4)+sin(p.z*.23-p.x*.06-time);
        float edge=1.-smoothstep(.5,18.,bank+wash*1.6);
        float shelf=1.-smoothstep(0.,65.,bank);
        float sparkle=sin(bank*.72+sin(flow.x*.051-time)*1.7+sin(p.x*.18+p.z*.4));
        float run=sin(flow.x*.21-p.y*.19-time*(2.1+tumble*4.)+sparkle+wash*.79);
        float line=smoothstep(.53,.98,sparkle)*smoothstep(.16,.84,run);
        float riffle=smoothstep(.69,.99,run)*smoothstep(.13,.49,grade)*smoothstep(-1.,.48,wash);
        float foam=clamp(.65*edge+line*.29+riffle*.54+tumble*(.69+.22*sparkle),0.,1.);
        c=mix(vec3(.009,.165,.38),vec3(.013,.66,.65),shelf);
        c+=.04*wash+.09*run*line;
        c=waterEdge(c,p,bank,.26*bank,foam);
        float facing=abs(normalize(cameraPosition-p).y);
        c=mix(c,mist,.21*pow(1.-facing,3.));
        c*=lightFilter(p)*mix(vec3(1.),vec3(.07,.14,.26),night);
      }
      gl_FragColor=vec4(mix(c,mist,aerialDepth(d,p.y)),1.);
      #include <colorspace_fragment>
    }`,
})

function sheet(scene, points, data, indices) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('channel', new T.Float32BufferAttribute(data, 3))
  g.setIndex(indices)
  scene.add(new T.Mesh(g, water))
}

// An arched sandstone roof bridges the narrows. Its intrados and outer
// faces are part of the obstacle mesh, leaving the river passage open.
function tunnel(scene, v) {
  const m = model(scene)
  const colors = [0x914035, 0xc45c36, 0xf19a51, 0xb64e30, 0xe88a46, 0xffc17b]
  function point(u, w, t) {
    const a = u * Math.PI
    const d = 610 + t * 172 + 14 * Math.cos(5 * a + t * 3) + 6 * Math.sin(13 * a)
    const p = v.sections[Math.round(d / 2)]
    const width = 128 * Math.cos(a)
    const flute = 5 * Math.sin(9 * a + d / 15) + 3 * Math.sin(17 * a)
    const y =
      98 + 140 * Math.sin(a) ** 0.71 + w * (83 + 16 * Math.cos(7 * a) + 11 * Math.sin(d * 0.065)) + flute
    return [p.x, y, p.z + width]
  }
  for (const t of [0, 1])
    for (let i = 0; i < 6; i++) m.patch(colors[i], 36, 2, (u, w) => point(u, (w + i) / 6, t))
  for (const w of [0, 1]) m.patch(w ? 0xf2a456 : 0x803934, 36, 14, (u, t) => point(u, w, t))
  return m.finish(true)
}

export function headwaters(scene) {
  const clouds = []
  for (const v of valleys) {
    const points = [],
      data = [],
      indices = []
    let steep = false
    for (const s of v.sections) {
      if (steep && s.slope < 0.75) clouds.push([s.x, s.y, s.z, 0])
      steep = s.slope >= 0.75
      const k = points.length / 3
      for (const side of [-1, 0, 1]) {
        const off = side * (s.width + Math.min(s.d * 0.8, 18))
        points.push(s.x + (v.alongX ? 0 : off), s.y, s.z + (v.alongX ? off : 0))
        data.push(s.d, s.width - Math.abs(off), s.slope)
      }
      if (k) for (let i = k; i <= k + 1; i++) indices.push(i - 3, i - 2, i, i, i - 2, i + 1)
      if (s.y === 0) break
    }
    sheet(scene, points, data, indices)
  }
  const { x, z, level } = volcano
  sheet(
    scene,
    [x - 185, level, z - 185, x + 185, level, z - 185, x - 185, level, z + 185, x + 185, level, z + 185],
    Array(12).fill(-1),
    [0, 1, 2, 1, 3, 2],
  )
  clouds.push([x - 32, level, z, 1], [x + 41, level, z - 70, 1])
  spray(scene, clouds)
  const roof = tunnel(
    scene,
    valleys.find((v) => v.profile === 'slot'),
  )
  const bounds = new T.Box3().setFromObject(roof).expandByScalar(48)
  return (s, visit) => {
    if (bounds.containsPoint(s)) visit(roof, 'Sandstone tunnel')
  }
}

function spray(scene, sources) {
  const rng = random(869),
    pos = [],
    seeds = []
  for (const [x, y, z, steam] of sources)
    for (let i = 0; i < 56; i++) {
      pos.push(x, y, z)
      seeds.push(rng(), rng() * 6.283, steam)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('seed', new T.Float32BufferAttribute(seeds, 3))
  const plumes = new T.Points(
    g,
    new T.ShaderMaterial({
      uniforms: sunlight,
      transparent: true,
      depthWrite: false,
      vertexShader: `
      attribute vec3 seed;
      uniform vec2 wind;
      uniform float time,night,visibility;
      varying vec4 tint;
      void main(){
        float hot=seed.z;
        float age=fract(seed.x+time*mix(.43,.053,hot));
        vec3 p=position;
        p.y+=age*mix(32.,540.,hot);
        p.xz+=vec2(cos(seed.y),sin(seed.y))*(9.+age*mix(31.,118.,hot));
        p.xz+=(wind+vec2(5.,-1.))*age*mix(1.,26.,hot);
        float d=distance(p,cameraPosition);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        gl_PointSize=clamp((14.+age*27.)*(1.+hot*4.)*760./max(1.,d),1.,210.);
        vec3 color=mix(vec3(.83,1.,1.),mix(vec3(.78,.25,.095),vec3(.36,.38,.46),smoothstep(0.,.32,age)),hot);
        tint=vec4(color*(1.-.72*night),.34*(1.-age)*(1.-smoothstep(visibility*.32,visibility,d))*smoothstep(4.,64.,d));
      }`,
      fragmentShader: `
      ${puffGLSL}
      varying vec4 tint;
      uniform vec3 skyPearl;
      void main(){
        gl_FragColor=vec4(tint.rgb*mix(vec3(1.),skyPearl,.42),tint.a*puff(2.*gl_PointCoord-1.));
        #include <colorspace_fragment>
      }`,
    }),
  )
  scene.add(plumes)
}
