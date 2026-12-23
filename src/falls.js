import { springX, springZ, spring, basin, impact, upper, shelf, lower, outlet } from './cascades.js'
import { puffGLSL } from './vapor.js'
import * as T from 'three'
import { sunlight, waterGLSL } from './lighting.js'
import { mix, random } from './world.js'

const water = new T.ShaderMaterial({
  side: T.DoubleSide,
  uniforms: sunlight,
  vertexShader: `
    attribute vec4 flow;
    varying vec4 stream;
    varying vec3 pos;
    void main(){
      stream=flow;
      pos=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
    }`,
  fragmentShader: `
    ${waterGLSL}
    varying vec4 stream;
    varying vec3 pos;
    float hash(vec2 p){
      vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    float noise(vec2 p){
      vec2 f=fract(p),i=floor(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                 mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
    }
    void main(){
      float d=length(cameraPosition-pos);
      float u=stream.x, t=stream.y-time, drop=stream.z;
      float edge=smoothstep(.59,1.,abs(u));
      float streak=noise(vec2(u*15.+.29*sin(6.*t+5.*u),t*2.9));
      float broken=noise(vec2(26.*u,6.*t));
      float aeration=stream.w+streak*.43+broken*.24;
      float riffle=sin(pos.z*1.18-time*2.4+sin(pos.x*.61+time)+3.*streak);
      float light=noise(pos.xz*vec2(.19,.65)+vec2(time*.18,time*-.69));
      vec3 river=mix(vec3(.009,.21,.31),vec3(.016,.68,.63),edge*.67+light*.29+stream.w*.30);
      river+=vec3(.55,.83,.85)*smoothstep(.73,.89,light)*smoothstep(.42,.96,riffle);
      vec3 curtain=mix(vec3(.025,.42,.66),vec3(.51,.91,1.),smoothstep(.26,.88,streak+.25*broken));
      // The thin margins break into threads as they leave the lip.
      if (drop>.1 && abs(u)>.87+.14*broken+.055*streak) discard;
      float froth=smoothstep(.8,1.07,aeration+edge*.19);
      float bank=(1.-abs(u))*22.;
      vec3 c=waterEdge(mix(river,curtain,drop),pos,bank,bank*.34,froth);
      c*=lightFilter(pos)*mix(vec3(1.),vec3(.13,.21,.41),night)*(1.-.28*cloud);
      c=mix(c,mist,aerialDepth(d,pos.y));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
})

// Water carries its travel time rather than a texture stretched down the
// cliff. Ripples compress in the pools and accelerate over the two lips.
function waterCourse(root) {
  const positions = [],
    flow = [],
    index = [],
    solids = []
  const slices = 30
  function strip(rows, cleft) {
    let prev
    for (const sample of rows) {
      const start = positions.length / 3
      for (let j = 0; j <= slices; j++) {
        const u = (2 * j) / slices - 1
        const [x, y, z, seconds, drop, foam] = sample(u)
        positions.push(x, y, z)
        flow.push(u, seconds, drop, foam)
        if (prev !== undefined && j && j !== cleft)
          index.push(prev + j - 1, start + j - 1, start + j, start + j, prev + j, prev + j - 1)
      }
      prev = start
    }
  }
  function reach(path, start, foam, west = false) {
    const rows = []
    let seconds = start
    path.forEach(([x, y, z, w], i) => {
      if (i) {
        const [px, py, pz] = path[i - 1]
        seconds += Math.hypot(x - px, z - pz) / (4 + Math.sqrt(10 * (py - y)))
      }
      const arrival = seconds
      rows.push((u) => [x + (west ? 0 : w * u), y, z + (west ? w * u : 0), arrival, 0, foam[i] ?? 0.06])
    })
    strip(rows)
    return seconds
  }
  function drop(from, to, start, spur, crest = 0.25) {
    // Part the flow at an exposed tooth. The smaller ribbon loses
    // forward speed against the rock and falls closer to the cliff.
    const cleft = spur && Math.ceil(((1 + spur) * slices) / 2)
    const duration = Math.sqrt((2 * (from[1] - to[1])) / 9.81)
    const rows = []
    for (let i = 0; i <= 20; i++) {
      const v = i / 20
      rows.push((u) => {
        const ruffle = Math.sin(11 * u + 2 * v) + 0.48 * Math.sin(29 * u - 3 * v)
        const fringe = spur && (u - spur) * spur > 0
        const scatter = Math.sin(v * Math.PI)
        const shift = fringe ? Math.sign(spur) * from[3] * (0.17 + 0.034 * ruffle) * scatter : 0
        const span = mix(from[3], to[3], v) * (1 - 0.14 * scatter)
        const curl = Math.sin(17 * u) + 0.6 * Math.sin(33 * u)
        return [
          mix(from[0], to[0], v) + u * span + shift,
          mix(from[1], to[1], v * v),
          mix(from[2], to[2], v) + (ruffle * 2.1 + curl * 1.6 - (fringe ? 6 : 0)) * scatter
            + (to === impact ? 5 * curl * v * v : 0),
          start + v * duration,
          Math.min(1, v * 6),
          0.24 + 0.42 * v ** 4 + crest * (1 - v) ** 8,
        ]
      })
    }
    // Floats ride on the reaches. Only the falling curtains block flight.
    const first = index.length
    strip(rows, cleft)
    solids.push([first, index.length])
    return start + duration
  }
  function finish() {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('flow', new T.Float32BufferAttribute(flow, 4))
    geometry.setIndex(index)
    geometry.userData.solids = solids
    const mesh = new T.Mesh(geometry, water)
    mesh.userData.site = true
    root.add(mesh)
    return mesh
  }
  return { reach, drop, finish }
}

// The basalt springs face east. Both shelves end just beyond the eroded
// edge of the outcrop, with a free fall into the next pool.
export function basaltFalls(scene) {
  const root = new T.Group()
  scene.add(root)
  root.position.set(springX, 0, springZ)
  root.rotation.y = Math.PI / 2
  const { reach, drop, finish } = waterCourse(root)
  const lip = reach(spring, 0, [0.82, 0.36, 0.57, 0.38, 0.2, 0.11, 0.07, 0.21, 0.58])
  const pool = drop(spring.at(-1), basin[0], lip, -0.7)
  const exit = reach(basin, pool, [0.94, 0.53, 0.24, 0.32, 0.57])
  drop(basin.at(-1), impact, exit, 0.57)
  const mesh = finish()
  mesh.name = 'Basalt falls'
  spray(root, [basin[0], impact], random(3691))
  return mesh
}

// Bridal Veil flows west. Turn both drops and their spray together,
// leaving the channel mesh to carry the river between the pools.
export function bridalVeil(scene, drops) {
  const root = new T.Group()
  root.rotation.y = -Math.PI / 2
  scene.add(root)
  const section = ({ x, y, z, width }) => [z, y, -x, width]
  const course = waterCourse(root)
  for (const { lip, pool, spur } of drops) course.drop(section(lip), section(pool), 0, spur, 0.72)
  spray(root, drops.map(({ pool }) => section(pool)), random(977))
  return course.finish()
}

export function waterfall(root) {
  const rng = random(4398)
  const { reach, drop, finish } = waterCourse(root)
  const crest = reach(upper, 0, [0.58, 0.22, 0.06, 0.02, 0.06, 0.15, 0.22, 0.15, 0.23, 0.46])
  const step = drop(upper.at(-1), shelf[0], crest)
  const lip = reach(shelf, step, [0.89, 0.61, 0.28, 0.49])
  const pool = drop(shelf.at(-1), lower[0], lip)
  const end = reach(lower, pool, [0.92, 0.71, 0.46, 0.18, 0.06, 0.03, 0.04, 0.08])
  reach(
    outlet,
    end,
    [0.04, 0.17, 0.2, 0.25, 0.19, 0.18, 0.24, 0.35, 0.4, 0.45, 0.44, 0.52, 0.59, 0.57, 0.58, 0.67],
    true,
  )

  finish()
  spray(root, [shelf[0], lower[0]], rng)
}

function spray(root, impacts, rng) {
  const points = [],
    seeds = []
  for (const [x, y, z, w] of impacts)
    for (let i = 0; i < 190; i++) {
      points.push(x + (rng() * 2 - 1) * w, y, z + (rng() - 0.3) * (w > 30 ? 16 : 6))
      seeds.push(rng(), rng(), rng(), i < 42 ? 1 : 0)
    }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geometry.setAttribute('seed', new T.Float32BufferAttribute(seeds, 4))
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: sunlight,
    vertexShader: `
      uniform float time;
      attribute vec4 seed;
      varying float mist,distanceToEye;
      void main(){
        float phase=fract(time/(1.35+seed.y*2.)+seed.x);
        vec3 p=position;
        p.y+=.35+4.*phase*(1.-phase)*(3.+seed.z*10.);
        p.x+=(seed.y-.5)*16.*phase;
        p.z+=phase*(3.+seed.z*10.);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        distanceToEye=length(eye.xyz);
        gl_Position=projectionMatrix*eye;
        mist=seed.w;
        gl_PointSize=clamp(mix(840.,13500.,mist)*sin(phase*3.14159)/(-eye.z),1.,110.);
      }`,
    fragmentShader: `
      varying float mist,distanceToEye;
      ${puffGLSL}
      uniform float visibility;
      uniform vec3 skyPearl;
      void main(){
        float a=puff(2.*gl_PointCoord-1.)*mix(.94,.31,mist);
        a*=1.-smoothstep(320.,min(1550.,visibility),distanceToEye);
        gl_FragColor=vec4(skyPearl+vec3(.08,.06,.04),a);
        #include <colorspace_fragment>
      }`,
  })
  const plume = new T.Points(geometry, material)
  plume.userData.site = true
  root.add(plume)
}
