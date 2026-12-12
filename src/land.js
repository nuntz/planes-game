import * as T from 'three'
import { fields, random, height, regionAt, clamp, TAU } from './world.js'
import { airplane } from './planes.js'

function box(parent, c, x, y, z, w, h, d, rot = 0) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshLambertMaterial({ color: c }))
  m.position.set(x, y, z)
  m.rotation.z = rot
  parent.add(m)
  return m
}
const sand = new T.Color('#ffdf9b'),
  stone = new T.Color('#947f72'),
  snow = new T.Color('#f1ffff')
const deep = new T.Color('#0563ad'),
  shallow = new T.Color('#0bdac9')
export function chartColor(y, r) {
  if (y < 0) return deep.clone().lerp(shallow, clamp(1 + y / 120))
  if (y < 15) return sand
  if (y > 540) return snow
  return new T.Color(r.grass).lerp(new T.Color(r.rock), clamp(y / 280))
}
const ground = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
const ocean = new T.ShaderMaterial({
  uniforms: { time: { value: 0 }, mist: { value: new T.Color('#b7e5f6') } },
  vertexShader: `
 attribute float depth;
 varying float h;
 varying vec3 pos;
 void main(){
  pos=position;h=depth;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
  fragmentShader: `
 uniform float time;
 uniform vec3 mist;
 varying float h;
 varying vec3 pos;
 float hash(vec2 p){return fract(sin(dot(p,vec2(41.13,289.3)))*45263.7);}
 void main(){
  vec3 v=cameraPosition-pos;
  float d=length(v);
  vec2 p=pos.xz;
  float s=sin(p.x*.032+p.y*.083+time)+sin(p.y*.09-time*.82)+sin(p.x*.016-p.y*.18+time*.66);
  float coast=h+s*1.24;
  vec3 c=mix(vec3(.012,.215,.57),vec3(.014,.73,.755),smoothstep(-110.,-20.,coast));
  c=mix(c,vec3(.28,.96,.83),smoothstep(-22.,0.,coast));
  c+=.014*s+sin(p.x*.007+p.y*.015)*.018;
  float glint=hash(floor(p*vec2(.069,.49)+time*.29));
  c+=vec3(.41,.53,.53)*step(.955,glint)*smoothstep(-.6,1.9,s);
  c+=.45*(1.-smoothstep(1.,5.,abs(coast+3.)))+.13*(1.-smoothstep(.0,1.5,abs(coast+13.)));
  vec3 ref=reflect(normalize(v),normalize(vec3(s*.035,1.,(glint-.5)*.26)));
  c+=vec3(1.,.92,.7)*pow(max(0.,dot(ref,normalize(vec3(.52,-.35,-1.)))),80.)*(glint+.17);
  gl_FragColor=vec4(mix(c,mist,smoothstep(800.,7000.,d)),1.);
  #include <colorspace_fragment>
 }`,
})
function geometry(pos, colors) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return new T.Mesh(g, ground)
}
const L = 1500
function tile(ix, iz, near) {
  const root = new T.Group(),
    m = near ? 48 : 16,
    spacing = L / m,
    rng = random(ix * 1193 + iz * 10037 + 53)
  const pos = [],
    col = [],
    water = [],
    depth = [],
    index = [],
    grid = []
  function tri(a, b, c, color) {
    pos.push(...a, ...b, ...c)
    for (let i = 0; i < 3; i++) col.push(color.r, color.g, color.b)
  }
  function pine(x, y, z, size, color) {
    const top = [x, y + size, z],
      r = size * 0.3
    let a = [x - r, y - 4, z + r],
      b = [x + r, y - 4, z + r],
      c = [x + r, y - 4, z - r],
      d = [x - r, y - 4, z - r]
    tri(a, b, top, color)
    tri(b, c, top, color.clone().multiplyScalar(0.63))
    tri(c, d, top, color)
    tri(d, a, top, color.clone().multiplyScalar(1.17))
    tri(
      [x - r, y + 0.6, z],
      [x + r, y + 0.6, z + r],
      [x + size * 0.82, y + 0.6, z - size * 0.63],
      new T.Color('#427548'),
    )
  }
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= m; i++) {
      const edge = i === 0 || j === 0 || i === m || j === m
      let x = ix * L + (i + (edge ? 0 : rng() * 0.57 - 0.285)) * spacing,
        z = iz * L + (j + (edge ? 0 : rng() * 0.57 - 0.285)) * spacing
      let h = height(x, z)
      grid.push([x, h, z])
      water.push(x, 0, z)
      depth.push(h)
      let k = grid.length - 1
      if (i && j) {
        let faces = [
          [k - m - 2, k - 1, k - m - 1],
          [k - 1, k, k - m - 1],
        ]
        for (let face of faces) {
          const [a, b, c] = face.map((v) => grid[v])
          if (Math.min(a[1], b[1], c[1]) < 6) index.push(...face)
          if (Math.max(a[1], b[1], c[1]) < -1) continue
          const r = regionAt(x, z),
            y = (a[1] + b[1] + c[1]) / 3
          const normal = new T.Triangle(...[a, b, c].map((v) => new T.Vector3(...v))).getNormal(
            new T.Vector3(),
          )
          const slope = normal.y
          let color = new T.Color(r.grass)
          if (y < 14 && slope > 0.76) color.copy(sand)
          else if (y > 540 + rng() * 74) color.copy(snow)
          else if (slope < 0.78 || y > 370) color.set(r.rock).lerp(stone, clamp(0.99 - slope))
          else color.lerp(new T.Color(r.rock), clamp(y * 0.0015 + Math.sin(x * 0.006) * 0.09))
          color.multiplyScalar(
            (0.68 + 0.31 * slope - 0.28 * normal.x + 0.12 * normal.z) * (0.93 + 0.13 * rng()),
          )
          tri(a, b, c, color)
        }
      }
      if (near && h > 18 && h < 490 && rng() < 0.51 + 0.27 * Math.sin(x * 0.008 + z * 0.005)) {
        if (fields.some((p) => Math.abs(p.x - x) < 115 && Math.abs(p.z - z) < 485)) continue
        const r = regionAt(x, z),
          woods = rng() < 0.94 || h > 140
        if (woods) {
          let t = rng() * 4
          for (let u = 0; u < t; u++) {
            let tx = x + rng() * 23 - 11,
              tz = z + rng() * 23 - 11,
              ty = height(tx, tz)
            pine(
              tx,
              ty,
              tz,
              11 + rng() * 20,
              new T.Color(
                r.id === 4 ? '#985436' : r.id === 6 ? '#426a8d' : rng() > 0.5 ? '#168055' : '#2a9951',
              ),
            )
          }
        } else {
          let a = [x - 7, h + 7, z - 5],
            b = [x + 7, h + 7, z - 5],
            c = [x + 7, h + 7, z + 5],
            d = [x - 7, h + 7, z + 5]
          let e = [x - 7, h + 12, z],
            f = [x + 7, h + 12, z],
            roof = new T.Color('#df5834')
          tri(a, b, f, roof)
          tri(a, e, f, roof)
          tri(d, c, f, roof)
          tri(e, d, f, roof)
          let row = [a, b, c, d, a]
          for (let k = 1; k < 5; k++) {
            let p = row[k - 1],
              q = row[k],
              p1 = [p[0], h - 9, p[2]],
              q1 = [q[0], h - 9, q[2]]
            let w = new T.Color(k % 2 ? '#fff6cd' : '#b69d79')
            tri(p, q, p1, w)
            tri(q, q1, p1, w)
          }
        }
      }
    }
  // Skirts close cracks at changes in terrain detail.
  for (let i = 0; i < m; i++)
    for (let [k, step] of [
      [i, 1],
      [m * (m + 1) + i, 1],
      [i * (m + 1), m + 1],
      [i * (m + 1) + m, m + 1],
    ]) {
      let a = grid[k],
        b = grid[k + step],
        c = [a[0], a[1] - 115, a[2]],
        d = [b[0], b[1] - 115, b[2]]
      if (Math.max(a[1], b[1]) > 0) {
        tri(a, b, c, stone)
        tri(c, b, d, stone)
      }
    }
  if (pos.length) root.add(geometry(pos, col))
  const sea = new T.BufferGeometry()
  sea.setAttribute('position', new T.Float32BufferAttribute(water, 3))
  sea.setAttribute('depth', new T.Float32BufferAttribute(depth, 1))
  sea.setIndex(index)
  root.add(new T.Mesh(sea, ocean))
  return root
}
function airfield(p, i) {
  const g = new T.Group()
  g.position.set(p.x, 18.5, p.z)
  box(g, 0x485569, 0, 0, 0, 57, 0.35, 880)
  for (let s of [-1, 1]) {
    box(g, 0xffffff, 26 * s, 0.29, 0, 0.9, 0.2, 875)
    for (let x = -20; x <= 20; x += 5) box(g, 0xffffff, x, 0.29, s * 406, 2.7, 0.2, 46)
  }
  for (let j = -350; j <= 350; j += 50) box(g, 0xffffff, 0, 0.3, j, 2, 0.21, 28)
  for (let j = -2; j <= 2; j++) {
    box(g, 0xe4dfc9, -76, 9, 100 * j, 42, 18, 51)
    box(g, 0x3e7292, -76, 19, 100 * j, 44, 4, 55)
    const plane = airplane((i * 5 + j + 3) % 57, true)
    plane.position.set(-41, 3, 100 * j)
    plane.rotation.y = -Math.PI / 2
    plane.scale.setScalar(1.9)
    g.add(plane)
  }
  box(g, 0xffffff, -65, 26, -320, 15, 52, 15)
  box(g, 0x29416a, -65, 53, -320, 26, 12, 26)
  box(g, 0xfd5534, -65, 61, -320, 28, 4, 28)
  return g
}
export function landscape(scene) {
  scene.fog = new T.Fog('#b7e5f6', 560, 7050)
  scene.add(new T.HemisphereLight(0xfffaff, 0xa8d3ff, 2.18))
  const sun = new T.DirectionalLight(0xfff1db, 2.27)
  sun.position.set(-0.6, 1, 0.3)
  scene.add(sun)
  const climate = { dusk: { value: 0 }, frost: { value: 0 }, haze: { value: 0 } }
  const blue = new T.Color('#b7e5f6'),
    peach = new T.Color('#ffba9b'),
    ice = new T.Color('#e3f6ff')
  const sunWhite = new T.Color(0xfff1db),
    sunWarm = new T.Color(0xff985b)
  const sky = new T.Mesh(
    new T.SphereGeometry(9600, 40, 24),
    new T.ShaderMaterial({
      uniforms: climate,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
  varying vec3 dir;
  void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
  varying vec3 dir;
  uniform float dusk, frost, haze;
  void main(){
   vec3 v=normalize(dir);
   float f=pow(clamp(v.y*2.45,0.,1.),.69);
   vec3 color=mix(vec3(.39,.81,.988),vec3(.018,.27,.78),f);
   color=mix(color,mix(vec3(.82,.93,1.),vec3(.1,.42,.8),f),frost);
   color=mix(color,mix(vec3(1.,.5,.36),vec3(.234,.158,.575),f),dusk);
   color=mix(color,vec3(.53,.76,.87),haze*.55);
   float g=max(dot(v,normalize(vec3(.55,.38-dusk*.24,-1.))),0.);
   color+=vec3(1.,.82,.47)*(.31*pow(g,24.)+1.5*pow(g,470.));
   gl_FragColor=vec4(color,1.);
   #include <colorspace_fragment>
  }`,
    }),
  )
  sky.renderOrder = -20
  scene.add(sky)
  const rng = random(4032)
  const cloudMat = new T.MeshLambertMaterial({ color: 0xf8ffff, flatShading: true })
  const shape = new T.IcosahedronGeometry(1, 1)
  const clouds = new T.InstancedMesh(shape, cloudMat, 44 * 7)
  // Scatter groups of cumulus in a moving sky dome.
  for (let i = 0; i < 44; i++) {
    let a = rng() * TAU,
      d = 3000 + rng() * 2800,
      y = 880 + rng() ** 2 * 1800
    for (let j = 0; j < 7; j++) {
      let c = new T.Object3D(),
        size = 88 + rng() * 177
      c.scale.set(size * (1.37 + rng()), size * 0.65, size)
      c.position.set(Math.cos(a) * d + (j - 3) * 153, y + size * 0.42, Math.sin(a) * d + rng() * 125)
      c.updateMatrix()
      clouds.setMatrixAt(7 * i + j, c.matrix)
    }
  }
  scene.add(clouds)
  const bases = fields.map(airfield)
  scene.add(...bases)
  const rotors = []
  for (let [x, z] of [
    [539, 601],
    [623, 486],
    [708, 398],
    [751, 287],
    [-912, -224],
    [-967, -350],
    [-1047, -436],
  ]) {
    const h = height(x, z)
    if (h < 4) continue
    let tower = new T.Mesh(
      new T.CylinderGeometry(2, 4, 78, 9),
      new T.MeshLambertMaterial({ color: 0xffffff }),
    )
    tower.position.set(x, h + 37, z)
    scene.add(tower)
    let rotor = new T.Group()
    rotor.position.set(x, h + 76, z + 4)
    for (let j = 0; j < 3; j++) {
      let a = (TAU * j) / 3
      box(rotor, 0xffffff, -17 * Math.sin(a), 17 * Math.cos(a), 0, 3, 35, 2, a)
    }
    rotors.push(rotor)
    scene.add(rotor)
  }
  const tiles = new Map()
  let last = ''
  return function update(camera, t) {
    const { x, z } = camera.position
    const dusk = clamp((x - 2400) / 2300) * clamp((3400 - z) / 1800)
    const frost = clamp((-z - 2400) / 2300) * clamp((-x - 2400) / 2300)
    const haze = clamp((-x - 2550) / 2300) * clamp((3500 - Math.abs(z)) / 1600)
    climate.dusk.value = dusk
    climate.frost.value = frost
    climate.haze.value = haze
    scene.fog.color.copy(blue).lerp(peach, dusk).lerp(ice, frost)
    scene.fog.far = 7050 - haze * 3600
    ocean.uniforms.mist.value.copy(scene.fog.color)
    sun.color.copy(sunWhite).lerp(sunWarm, dusk)
    sky.position.copy(camera.position)
    clouds.position.set(x, 0, z)
    clouds.rotation.y = t * 0.002
    ocean.uniforms.time.value = t
    rotors.forEach((r) => (r.rotation.z = t * 0.78 + r.position.x))
    bases.forEach((b) => (b.visible = b.position.distanceTo(camera.position) < 3600))
    let cx = Math.floor(x / L),
      cz = Math.floor(z / L)
    if (last === cx + '/' + cz) return
    last = cx + '/' + cz
    const keep = new Set()
    for (let i = cx - 5; i <= cx + 5; i++)
      for (let j = cz - 5; j <= cz + 5; j++) {
        const range = Math.max(Math.abs(i - cx), Math.abs(j - cz))
        if (Math.hypot(i - cx, j - cz) > 5.75) continue
        const key = i + '/' + j + '/' + (range <= 1)
        keep.add(key)
        if (!tiles.has(key)) {
          let mesh = tile(i, j, range <= 1)
          scene.add(mesh)
          tiles.set(key, mesh)
        }
      }
    for (let [key, g] of tiles)
      if (!keep.has(key)) {
        scene.remove(g)
        g.children.forEach((m) => m.geometry.dispose())
        tiles.delete(key)
      }
  }
}
