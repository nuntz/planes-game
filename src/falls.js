import { puffGLSL } from './vapor.js'
import * as T from 'three'
import { sunlight, waterGLSL } from './lighting.js'
import { TAU, mix, random } from './world.js'

// The last component of each section is the half-width. The two ledges
// share a pool, with a slower, winding runout down to the western inlet.
const upper = [
  [-57, 12, -48, 3],
  [-55, 11.8, -32, 10],
  [-49, 11.65, -21, 15],
  [-45, 11.5, -5, 20],
  [-41, 11.4, 11, 16],
  [-38, 11.24, 20, 9],
  [-35, 11, 35, 7],
  [-36, 10.5, 47, 9],
  [-41, 10, 58, 13],
  [-42, 9.5, 65, 12],
]
const shelf = [
  [-44, -34, 85, 14],
  [-44, -34.3, 91, 19],
  [-47, -34.6, 100, 16],
  [-51, -35.4, 110, 15],
]
const lower = [
  [-52, -77, 128, 21],
  [-52, -77.4, 137, 27],
  [-50, -77.6, 147, 34],
  [-49, -77.7, 166, 46],
  [-55, -77.8, 181, 48],
  [-49, -77.9, 192, 40],
  [-44, -78, 207, 22],
  [-48, -78.1, 212, 4],
]
// Local cross-sections along -X, with the width across Z.
const outlet = [
  [-86, -77.65, 181, 8],
  [-104, -78.4, 180, 9],
  [-126, -80, 173, 6],
  [-152, -82, 176, 8],
  [-173, -84, 188, 6],
  [-202, -85, 199, 7],
  [-224, -89, 201, 5],
  [-252, -95, 215, 7],
  [-276, -102, 222, 6],
  [-307, -112, 220, 5],
  [-328, -123, 229, 7],
  [-353, -139, 240, 6],
  [-375, -156, 255, 7],
  [-397, -177, 266, 6],
  [-423, -198, 284, 8],
  [-454, -217, 300, 12],
]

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
    index = []
  const slices = 30
  function strip(rows) {
    let prev
    for (const sample of rows) {
      const start = positions.length / 3
      for (let j = 0; j <= slices; j++) {
        const u = (2 * j) / slices - 1
        const [x, y, z, seconds, drop, foam] = sample(u)
        positions.push(x, y, z)
        flow.push(u, seconds, drop, foam)
        if (prev !== undefined && j)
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
  function drop(from, to, start) {
    const duration = Math.sqrt((2 * (from[1] - to[1])) / 9.81)
    const rows = []
    for (let i = 0; i <= 20; i++) {
      const v = i / 20
      rows.push((u) => {
        const ruffle = Math.sin(11 * u + 2 * v) + 0.48 * Math.sin(29 * u - 3 * v)
        const span = mix(from[3], to[3], v) * (1 - 0.17 * Math.sin(v * Math.PI))
        return [
          mix(from[0], to[0], v) + u * span,
          mix(from[1], to[1], v * v),
          mix(from[2], to[2], v) + ruffle * 2.1 * Math.sin(v * Math.PI),
          start + v * duration,
          Math.min(1, v * 6),
          0.24 + 0.42 * v ** 4 + 0.25 * (1 - v) ** 8,
        ]
      })
    }
    strip(rows)
    return start + duration
  }
  function finish() {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('flow', new T.Float32BufferAttribute(flow, 4))
    geometry.setIndex(index)
    const mesh = new T.Mesh(geometry, water)
    mesh.userData.site = true
    root.add(mesh)
    return mesh
  }
  return { reach, drop, finish }
}

// The basalt springs face east. Both shelves end just beyond the beveled
// edge of their supporting columns, with a free fall into the next pool.
export function basaltFalls(scene) {
  const root = new T.Group()
  scene.add(root)
  root.position.set(-7074, 0, -331)
  root.rotation.y = Math.PI / 2
  const { reach, drop, finish } = waterCourse(root)
  const spring = [
    [0, 192, -64, 2],
    [0, 191, -38, 16],
    [0, 190, 16, 19],
  ]
  const basin = [
    [0, 100, 58, 22],
    [1, 99, 81, 26],
    [-4, 98, 120, 24],
  ]
  const impact = [-8, -1, 166, 32]
  const lip = reach(spring, 0, [0.82, 0.26, 0.58])
  const pool = drop(spring.at(-1), basin[0], lip)
  const exit = reach(basin, pool, [0.94, 0.37, 0.57])
  drop(basin.at(-1), impact, exit)
  const mesh = finish()
  mesh.name = 'Basalt falls'
  spray(root, [basin[0], impact], random(3691))
  return mesh
}

export function waterfall(root, { m, ground }) {
  const rng = random(4398)
  const { reach, drop, finish } = waterCourse(root)
  function rock(x, y, z, w, h, d, c) {
    const g = new T.SphereGeometry(1, 12, 8)
      .rotateY(6 * rng())
      .rotateX(0.45 * rng())
      .scale(w, h, d)
    m.put(g, c, x, y, z)
  }
  const slate = [0x455764, 0x546b70, 0x647677, 0x54646a]
  function bank(x, y, z, w, green) {
    const h = w * (0.53 + rng() * 0.64)
    rock(x, y, z, w, h, w * (0.73 + rng() * 0.48), slate[Math.floor(4 * rng())])
    if (green) rock(x, y + 0.72 * h, z, w * 0.86, h * 0.38, w * 0.82, 0x73af57)
  }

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

  // Build the banks and the wet rock behind the water in the same section
  // coordinates. Bury the outside skirt in the island's existing slope.
  function fir(x, y, z, h) {
    m.drum(0x834f2e, x, y, z, h * 0.049, h * 0.084, h * 0.58, 6)
    for (const [bottom, radius, color] of [[0, 0.33, 0x136754], [0.35, 0.23, 0x269769]]) {
      const r = h * radius
      m.turn(color, x, y + bottom * h, z, [
        [0, 0], [0.03 * h, r], [0.13 * h, r * 0.93], [0.49 * h, r * 0.42], [0.72 * h, 0],
      ], 12)
    }
  }
  function banks(path, west = false) {
    const rows = [], paints = [[], []]
    for (const [i, [x, y, z, w]] of path.entries()) {
      const row = []
      for (const s of [-1, 1]) {
        const point = (r, h) => [x + (west ? 0 : s * r), h, z + (west ? s * r : 0)]
        const rim = w + 2 + rng() * 3,
          ridge = rim + 7 + rng() * 7
        const tall = !west && z < 125
        const toe = ridge + (tall ? 44 : 19) + rng() * (tall ? 37 : 22)
        const [tx, , tz] = point(toe, 0)
        const rimHeight = y + (west ? 1 : 2) + rng() * 2
        const ridgeHeight = y + (west ? 0 : 3) + rng() * 4
        const h = ground(tx, tz)
        const bench = ridge + (toe - ridge) * (0.21 + 0.27 * rng())
        const level = mix(ridgeHeight, h, 0.28 + 0.36 * rng())
        const profile = [
          point(0, y - 6),
          point(w * 0.92, y - 1.3),
          point(rim, rimHeight),
          point(ridge, ridgeHeight),
          point(bench, level),
          point(toe, h - 18),
        ]
        // Leave an opening where the tailwater leaves the plunge pool.
        const mouth = !west && s < 0 && z >= 166 && z <= 192
        if (mouth) for (const v of profile) v[1] = Math.min(v[1], -82)
        if (west && x === outlet[0][0]) for (const v of profile) v[1] = Math.min(v[1], -82)
        row.push(profile)
        if (!west && (i === 0 || i === path.length - 1)) {
          // Round the head of the spring and the far bank of the pool back
          // into the hillside, closing the cross section even from below.
          const direction = i === 0 ? -1 : 1
          const rim = profile.map(([px, py, pz], j) => [
            px,
            j < 3 ? y + 3 : py,
            pz + direction * (j < 3 ? 6 : 4),
          ])
          const base = rim.map(([px, , pz]) => [
            px,
            ground(px, pz + direction * 44) - 28,
            pz + direction * 44,
          ])
          for (let j = 0; j < 5; j++) {
            m.patch(0x667d6a, 1, 1, (u, v) => (v ? rim : profile)[j + u])
            m.patch(0x80ae69, 1, 1, (u, v) => (v ? base : rim)[j + u])
          }
        }
        if (i) {
          const prev = rows[i - 1][row.length - 1]
          const cliff = Math.abs(prev[3][1] - profile[3][1]) > 18
          const colors = [
            0x34535a,
            0x627875,
            cliff ? 0x47605b : 0x81b767,
            tall ? slate[Math.floor(rng() * 4)] : 0x679768,
            rng() < 0.5 ? 0x729c70 : 0x78a97b,
          ]
          paints[row.length - 1].push(colors)
        }
        if (mouth || (west && x > -120)) continue
        if (!west || rng() < 0.43) {
          const [rx, , rz] = point(w + 2, 0)
          bank(rx, y + 0.6, rz, 2.4 + rng() * 4, rng() < 0.53)
        }
        if (tall) {
          const [bx, , bz] = profile[4]
          bank(bx, level - 5, bz, 11 + rng() * 6, true)
        }
        if ((s < 0 || west || z > 75) && rng() > 0.28) {
          const [rx, ry, rz] = profile[3]
          fir(rx, ry, rz, 10 + 14 * rng())
          if (rng() < 0.65) fir(rx + s * 4, ry - 1, rz + 3, 7 + 9 * rng())
        }
      }
      rows.push(row)
    }
    for (const side of [0, 1])
      m.panels(5, rows.length - 1,
        (u, v) => rows[Math.round(v * (rows.length - 1))][side][Math.round(u * 5)],
        (i, j) => paints[side][j][i],
      )
  }
  banks([...upper, ...shelf, ...lower])
  banks(outlet, true)
  // Broken ledges on either side of the water, with moss on the tops.
  for (const [x, y, z, w] of [upper.at(-1), shelf.at(-1)]) {
    for (const s of [-1, 1])
      for (let j = 0; j < 7; j++) {
        const width = 6 + rng() * 7
        bank(
          x + s * (w + width + 3 + rng() * 7),
          y - 4 - 7 * j,
          z + 2.2 * j + rng() * 5,
          width,
          j === 0 || j === 3,
        )
      }
    for (let j = 0; j < 6; j++) rock(x + (rng() - 0.5) * 23, y - 15 - 5 * j, z - 1, 15, 12, 6, 0x314957)
  }
  for (let i = 0; i < 9; i++)
    bank(-58 + 22 * Math.cos(i * 0.41), 12, -42 - 12 * Math.sin(i * 0.41), 7 + rng() * 6, true)
  for (const [x, y, z, w] of [
    [-32, 10, 58, 4],
    [-53, 9, 64, 4],
    [-55, -35, 109, 3],
    [-64, -36, 106, 5],
    [-35, -78, 149, 5],
    [-23, -78, 160, 4],
    [-80, -78, 143, 6],
    [-53, -78, 204, 6],
  ])
    bank(x, y, z, w, false)

  // A spur breaks the lower lip into a smaller side fall and a main chute.
  for (let i = 0; i < 5; i++) bank(-42 + i * 0.3, -38 - i * 7, 109 + 4 * i, 4 + i * 0.6, i === 0)
  for (const [x, z] of [
    [-93, 165],
    [-100, 191],
  ]) {
    bank(x, -77, z, 11, true)
    fir(x, -70, z, 14)
  }
  finish()
  spray(root, [shelf[0], lower[0]], rng)
}

function spray(root, impacts, rng) {
  const points = [],
    seeds = []
  for (const [x, y, z, w] of impacts)
    for (let i = 0; i < 150; i++) {
      points.push(x + (rng() * 2 - 1) * w, y, z + rng() * 6)
      seeds.push(rng(), rng(), rng(), i < 26 ? 1 : 0)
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
        p.y+=.35+4.*phase*(1.-phase)*(2.+seed.z*7.);
        p.x+=(seed.y-.5)*16.*phase;
        p.z+=phase*(3.+seed.z*10.);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        distanceToEye=length(eye.xyz);
        gl_Position=projectionMatrix*eye;
        mist=seed.w;
        gl_PointSize=clamp(mix(730.,10000.,mist)*sin(phase*3.14159)/(-eye.z),1.,110.);
      }`,
    fragmentShader: `
      varying float mist,distanceToEye;
      ${puffGLSL}
      uniform float visibility;
      uniform vec3 skyPearl;
      void main(){
        float a=puff(2.*gl_PointCoord-1.)*mix(.94,.24,mist);
        a*=1.-smoothstep(320.,min(1550.,visibility),distanceToEye);
        gl_FragColor=vec4(skyPearl+vec3(.08,.06,.04),a);
        #include <colorspace_fragment>
      }`,
  })
  const plume = new T.Points(geometry, material)
  plume.userData.site = true
  root.add(plume)
}
