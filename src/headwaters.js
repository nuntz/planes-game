import { puffGLSL } from './vapor.js'
import * as T from 'three'
import { waterGLSL, sunlight } from './lighting.js'
import { plungePools, valleys } from './watersheds.js'
import { eruption } from './eruption.js'
import { lavaLake } from './lava.js'
import { random } from './world.js'
import { model } from './models.js'

// Both meshes use metres downstream of the first sea-level section,
// signed distance from the centreline and local half-width. The current
// keeps its phase all the way through the widening mouth.
export const riverGLSL = waterGLSL + `
  float hash(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  // Crossed wave trains focus moving bands of light on the shallow bed.
  vec3 bedLight(vec2 p, float d, float shoal){
    if(shoal<=.12 || d>=1450.) return vec3(0.);
    vec2 bed=p*.28+vec2(.68*sin(p.y*.34+time),.52*cos(p.x*.29-time));
    float a=sin(bed.x+.54*bed.y+time*.76)+sin(bed.y*1.28-time*.87);
    float b=cos(bed.x*.87-bed.y-time*.62)+cos(bed.x*.53+bed.y*.34+time*.42);
    float net=1.-smoothstep(.025,.27+min(.35,fwidth(a-b)),abs(a-b));
    return vec3(.11,.22,.17)*net*shoal*(1.-smoothstep(520.,1450.,d));
  }
  // Stretch glints along the current. Neighbouring threads have
  // independent speeds and phases so they never form rows across a bend.
  float glints(float along, float across){
    float row=floor(across);
    float seed=hash(vec2(row,1.));
    float travel=along*(.032+.025*seed)+seed-time*(.18+.24*seed);
    float id=hash(vec2(floor(travel),row));
    vec2 q=fract(vec2(travel,across))-.5;
    q.y+=(id-.5)*.42+.075*sin(10.*q.x+row);
    float stroke=1.-smoothstep(.015,.11+.065*seed,abs(q.y)+q.x*q.x*(.78+id));
    return stroke*(.11+.54*id)*smoothstep(-.86,.63,sin(along*.2-time*1.55+seed*22.));
  }
  vec3 riverColor(vec3 p, vec3 flow, float grade, vec3 light, float d, vec3 caustics){
    float bank=flow.z-abs(flow.y);
    float tumble=smoothstep(.42,2.,grade);
    float along=flow.x-p.y*.9;
    float across=flow.y*21./(flow.z+48.);
    float bend=sin(.091*along+.76*across-time*.53)+.53*sin(.19*along-across-.88*time);
    float thread=across+.15*bend;
    float wash=sin(.041*along+.83*thread-time*.31)+sin(.052*along-1.93*thread-.58*time+bend*.5);
    float edge=1.-smoothstep(.5,15.,bank+wash*1.8);
    float shelf=1.-smoothstep(0.,min(78.,flow.z*.68+24.),bank+wash*2.);
    float sparkle=sin(thread*4.1+bend);
    float run=sin(along*.21-time*(2.1+tumble*4.)+sparkle+wash*.79);
    float line=glints(along,thread)*(1.-smoothstep(540.,1550.,d));
    float riffle=smoothstep(.69,.99,run)*smoothstep(.13,.49,grade)*smoothstep(-1.,.48,wash);
    float foam=clamp(.58*edge+line+riffle*.54+tumble*(.69+.22*sparkle),0.,1.);
    float tide=smoothstep(-195.,120.,flow.x);
    vec3 deep=mix(vec3(.009,.165,.38),vec3(.005,.37,.52),tide);
    vec3 c=mix(deep,vec3(.013,.69,.65),shelf);
    c+=vec3(.003,.041,.037)*(wash+.27*sparkle)+.08*line;
    c+=caustics*tide*(.19+.68*shelf);
    c=waterEdge(c,p,bank,.26*bank,foam);
    float facing=abs(cameraPosition.y-p.y)/d;
    c=mix(c,mist,.21*pow(1.-facing,3.));
    c=mix(c,c*vec3(.65,.68,.82)+vec3(.095,.028,.13),dusk);
    c*=light*mix(vec3(1.),vec3(.07,.14,.26),night);
    return mix(c,mist*.44,cloud*.53);
  }
`

// Extend the sheet under both banks so the terrain itself trims the edge.
// Cross-stream distance controls shoals, longitudinal distance drives flow.
const water = new T.ShaderMaterial({
  side: T.DoubleSide,
  uniforms: sunlight,
  vertexShader: `
    attribute vec4 channel;
    varying vec3 p;
    varying vec4 flow;
    void main(){
      p=position; flow=channel;
      gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }`,
  fragmentShader: `
    ${riverGLSL}
    varying vec3 p;
    varying vec4 flow;
    void main(){
      float d=distance(cameraPosition,p);
      vec3 caustics=flow.x > -195. ? bedLight(p.xz,d,1.) : vec3(0.);
      vec3 c=riverColor(p,flow.xyz,flow.w,lightFilter(p),d,caustics);
      gl_FragColor=vec4(mix(c,mist,aerialDepth(d,p.y)),1.);
      #include <colorspace_fragment>
    }`,
})

function sheet(scene, points, data, indices) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('channel', new T.Float32BufferAttribute(data, 4))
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
  for (const v of valleys) {
    const points = [],
      data = [],
      indices = []
    for (const s of v.sections) {
      const k = points.length / 3
      for (const side of [-1, 0, 1]) {
        const off = side * (s.width + Math.min(s.d * 0.8, 18))
        points.push(s.x + (v.alongX ? 0 : off), s.y, s.z + (v.alongX ? off : 0))
        data.push(s.d - v.mouth.d, off, s.width, s.foam ?? s.slope)
      }
      if (k && !s.falling) for (let i = k; i <= k + 1; i++) indices.push(i - 3, i - 2, i, i, i - 2, i + 1)
      if (s === v.mouth) break
    }
    sheet(scene, points, data, indices)
  }
  lavaLake(scene)
  eruption(scene)
  spray(scene, plungePools.filter((s) => !s.falling))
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
  for (const { x, y, z } of sources)
    for (let i = 0; i < 56; i++) {
      pos.push(x, y, z)
      seeds.push(rng(), rng() * 6.283)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('seed', new T.Float32BufferAttribute(seeds, 2))
  const plumes = new T.Points(
    g,
    new T.ShaderMaterial({
      uniforms: sunlight,
      transparent: true,
      depthWrite: false,
      vertexShader: `
      attribute vec2 seed;
      uniform vec2 wind;
      uniform float time,night,visibility;
      varying vec4 tint;
      void main(){
        float age=fract(seed.x+time*.43);
        vec3 p=position;
        p.y+=age*32.;
        p.xz+=vec2(cos(seed.y),sin(seed.y))*(9.+age*31.);
        p.xz+=(wind+vec2(5.,-1.))*age;
        float d=distance(p,cameraPosition);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        gl_PointSize=clamp((14.+age*27.)*760./max(1.,d),1.,210.);
        tint=vec4(vec3(.83,1.,1.)*(1.-.72*night),.34*(1.-age)*(1.-smoothstep(visibility*.32,visibility,d))*smoothstep(4.,64.,d));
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
