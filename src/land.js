import * as T from 'three'
import { fields, random, height, regionAt, clamp, TAU } from './world.js'
import {
  lampIntensity,
  lightDirection,
  shadeGLSL,
  sceneryLayer,
  sunlight,
  sunlit,
  windowColor,
} from './lighting.js'
import { landmarks } from './explore.js'
import { forest } from './trees.js'
import { coasts } from './coasts.js'
import { basin, dunes, farmland, lakeLevel } from './relief.js'
import { airfield, lighthouse } from './airfield.js'
import { lighthouseBeam } from './beacon.js'
import { model, cream, ink, coral, teal } from './models.js'
import { lights } from './atmosphere.js'

function windTurbine(scene, x, y, z) {
  const mast = model(scene, x, y, z)
  mast.drum(ink, 0, -4, 0, 6, 10, 13)
  mast.drum(cream, 0, 38, 0, 2, 4, 76)
  mast.drum(teal, 0, 6, 0, 3.9, 4.1, 7)
  mast.box(ink, 0, 5, 4, 2.3, 5, 0.5)
  mast.box(cream, 0, 76, -1, 5.6, 5.6, 10)
  mast.box(teal, 0, 76, -5.7, 5.7, 5.7, 1)
  mast.drum(ink, 0, 79.4, -4, 0.5, 0.65, 1.3)
  mast.group.add(lights([[0, 80.2, -4, 0xff4334]]))
  const blades = model(scene, x, y + 76, z + 5)
  blades.oval(cream, 0, 0, 0, 3.7, 3.7, 3.5)
  blades.oval(coral, 0, 0, 2.2, 2.6, 2.6, 2)
  for (let j = 0; j < 3; j++) {
    const a = (TAU * j) / 3
    for (const [r, length, w, color] of [
      [5, 6, 2, ink],
      [15, 16, 3.5, cream],
      [26.75, 7.5, 2.7, cream],
      [32.5, 4, 2.7, coral],
    ]) {
      blades.box(color, -r * Math.sin(a), r * Math.cos(a), 0, w, length, 1.55, a)
    }
  }
  const tower = mast.finish(true)
  const rotor = blades.finish(true)
  return {
    tower,
    rotor,
    spin(time, weather) {
      rotor.rotation.z = x * 0.5 + time * 0.34 + (weather?.windTravel ?? 0) * 0.12
    },
  }
}
const sand = new T.Color('#ffdf9b'),
  stone = new T.Color('#947f72'),
  snow = new T.Color('#f1ffff')
const deep = new T.Color('#0563ad'),
  shallow = new T.Color('#0bdac9')
export function chartColor(y, r, x, z) {
  if (y < 0) return deep.clone().lerp(shallow, clamp(1 + y / 120))
  if (r.id === 7 && y === lakeLevel) return shallow
  if (r.id === 1 && dunes(x, z) > 0.4) return sand
  if (r.id === 6) return snow
  if (y < 15) return sand
  if (y > 540 && r.id !== 4) return snow
  return new T.Color(r.grass).lerp(new T.Color(r.rock), clamp(y / 280))
}
const ground = sunlit(
  new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, flatShading: true }),
  true,
)
// Keep bands continuous across triangles and tile boundaries. Only ground
// faces opt in, so nearby cabins, trees and rocks retain their own paint.
const terrainMaterial = ground.clone()
terrainMaterial.onBeforeCompile = (shader) => {
  ground.onBeforeCompile(shader)
  shader.vertexShader =
    'attribute float region; flat varying float zone;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nzone=region;')
  shader.fragmentShader =
    'flat varying float zone;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
    if (zone == 1.) {
      float ripple = sunPosition.x*1.2+1.65*sin(sunPosition.z*.09)+sin(sunPosition.x*.11);
      diffuseColor.rgb *= 1.+.078*cos(ripple)*(1.-smoothstep(1.,3.,fwidth(ripple)));
    } else if (zone == 4.) {
      float bed = sunPosition.y + 10.*sin(sunPosition.x*.009) + 6.*cos(sunPosition.z*.013);
      float seam = fract(bed / 138.);
      float band = smoothstep(.31,.32,seam)-smoothstep(.46,.47,seam);
      diffuseColor.rgb *= .91 + .09*cos(bed*.28);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(1.,.55,.26),band*.8);
      if (seam > .77 && seam < .82) diffuseColor.rgb *= vec3(.69,.42,.46);
    } else if (zone == 7.) {
      vec2 p = sunPosition.xz - drift*.15;
      float ripple = sin(p.y*1.5+1.9*sin(p.x*.24)+time);
      diffuseColor.rgb += vec3(.18,.24,.28)*smoothstep(.83,1.,ripple)*smoothstep(.58,1.,cos(p.x*.38+time*.4));
    } else if (zone == 8.) {
      // Lavender, pasture and wheat separated by narrow farm tracks.
      vec2 p = mat2(.8,.6,-.6,.8)*sunPosition.xz;
      p.y += 29.*sin(p.x*.008);
      vec2 parcel = p/vec2(234.,157.);
      vec2 edge = abs(fract(parcel)-.5);
      float crop = mod(dot(floor(parcel),vec2(3.,7.)),9.);
      vec3 bloom = crop < 2. ? vec3(.97,.62,.11) : crop < 4. ? vec3(.43,.68,.12) :
                   crop < 6. ? vec3(.46,.18,.85) : vec3(.76,.33,.91);
      float u = p.y*.115;
      float furrow = smoothstep(.18,.34,abs(fract(u)-.5));
      float rows = mix(furrow,.48,smoothstep(.2,.65,fwidth(u)));
      float track = smoothstep(.48,.49,max(edge.x,edge.y));
      diffuseColor.rgb *= mix(bloom*(1.-.37*rows),vec3(.92,.69,.38),track);
    }`,
    )
}
const ocean = new T.ShaderMaterial({
  uniforms: sunlight,
  vertexShader: `
 attribute float depth;
 varying float h;
 varying vec3 pos;
 void main(){
  pos=position;h=depth;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
  fragmentShader: `
 ${shadeGLSL}

 varying float h;
 varying vec3 pos;
 uniform vec2 wind;
 float hash(vec2 p){
  vec3 q=fract(p.xyx * vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
 }
 void main(){
  vec3 view=cameraPosition-pos;
  float d=length(view);
  view/=d;
  vec2 p=pos.xz;
  vec2 sea=p-drift*.48;
  float swell=sin(sea.x*.032+sea.y*.083+time)+sin(sea.y*.09-time*.82)+sin(sea.x*.016-sea.y*.18+time*.66);
  float coast=h+swell*1.24;
  float shoal=smoothstep(-110.,-18.,coast);
  vec3 c=mix(vec3(.006,.175,.47),vec3(.008,.75,.71),shoal);
  c=mix(c,vec3(.33,.97,.81),smoothstep(-25.,0.,coast));
  vec2 lagoon = p - vec2(-94.,5840.);
  if (dot(lagoon,lagoon)<490000.) {
    float patchiness = sin(p.x*.071+sin(p.y*.054)*2.)+cos(p.y*.095+sin(p.x*.081));
    float coral = smoothstep(.12,1.5,patchiness+.68*hash(floor(p*.37)));
    float reef = smoothstep(-39.,-15.,h)*(1.-smoothstep(-6.,0.,h));
    float radial = length(lagoon);
    c = mix(c,vec3(.016,.34,.32),reef*coral*.73*(1.-smoothstep(375.,510.,radial)));
    c = mix(c,vec3(.004,.035,.24),(1.-smoothstep(-105.,-35.,h))*(1.-smoothstep(200.,310.,radial)));
  }
  float polar = smoothstep(3100.,4800.,min(-p.x,-p.y));
  c=mix(c,mix(vec3(.016,.12,.26),vec3(.24,.79,.91),shoal),polar);
  c=mix(c,c*vec3(.65,.68,.82)+vec3(.095,.028,.13),dusk);
  c+=.011*swell+.021*sin(p.x*.007+p.y*.015);
  // Broken ribbons of reflected sky, tapering away at the horizon.
  vec2 w=sea*vec2(.083,.41)+vec2(time*.2,sin(sea.x*.28+time)*.29);
  w.x+=hash(vec2(floor(w.y),0.));
  float id=hash(floor(w));
  vec2 shape=abs(fract(w)-.5);
  float stroke=1.-smoothstep(.29,.51,shape.x+shape.y*shape.y*2.5);
  float crest=sin(p.y*.67 + sin(p.x*.18+time*.9)*1.7 + time*1.3);
  float fleck=smoothstep(.67,.96,id)*smoothstep(.18,.84,crest)*stroke;
  c+=vec3(.4,.5,.49)*fleck*(1.-smoothstep(450.,1650.,d));
  // Broken strokes of foam travel with the swell in windy weather.
  float breeze=length(wind);
  if(breeze>2. && d<1600.) {
    float front=sea.y*.49+.55*sin(sea.x*.21)+.4*sin(time*.8+sea.x*.09);
    float cap=smoothstep(.90,1.,sin(front))*smoothstep(.5,2.2,swell);
    c+=vec3(.53,.59,.58)*cap*smoothstep(2.,9.,breeze)*(1.-smoothstep(580.,1600.,d));
  }
  float ripple=sin(coast*1.15-time*1.6+swell*.32);
  float surf=1.-smoothstep(.5,3.,abs(coast+2.));
  surf+=smoothstep(.65,.98,ripple)*smoothstep(-24.,-3.,coast)*.67;
  c=mix(c,vec3(.85,1.,.98),min(1.,surf));
  c*=lightFilter(pos) * mix(vec3(1.),vec3(.08,.105,.26),night);
  c=mix(c,mist*.44,cloud*.53);
  float fresnel=pow(1.-abs(view.y),4.);
  c=mix(c,mist,.36*fresnel);
  float chop=sin(dot(p,vec2(.17,.93))+time*1.6+crest);
  vec3 n=normalize(vec3(swell*.026+.018*chop,1.,chop*.08+.06*crest));
  float shine=max(0.,dot(reflect(-view,n),sunDir));
  vec3 highlight=mix(mix(vec3(1.,.95,.75),vec3(1.,.5,.14),dusk),vec3(.34,.6,1.),night);
  c+=highlight*(1.-.93*cloud)*((.46-.31*night)*pow(shine,24.)+(.63+fleck*3.)*pow(shine,160.));
  float beam=beaconLight(pos);
  c+=vec3(.14,.19,.18)*landingLight(pos)*(.6+.4*crest+fleck);
  if (beam>0.) {
    vec3 toLamp=normalize(lantern-pos);
    float glint=pow(max(0.,dot(reflect(-view,n),toLamp)),42.);
    c+=vec3(1.,.73,.34)*beam*(.075+.22*fleck+1.6*glint)*(.85+.15*chop);
  }
  gl_FragColor=vec4(mix(c,mist,smoothstep(visibility*.1,visibility,d)),1.);
  #include <colorspace_fragment>
 }`,
})
function geometry(pos, colors, zones) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('region', new T.Uint8BufferAttribute(zones, 1))
  const mesh = new T.Mesh(g, terrainMaterial)
  mesh.layers.enable(sceneryLayer)
  return mesh
}
// Leave clearings for the hilltop buildings, roads and lower stations.
// Apply after drawing the random values so the rest of the tile stays put.
function clearing(x, z, r) {
  if (r.id === 1 && dunes(x, z) > 0.32) return true
  if (r.id === 5 && x > -7170 && x < -6750 && z > -655 && z < 5) return true
  if (r.id === 6 && x > -7680 && x < -6480 && z > -6450 && z < -5400) return true
  if (r.id === 7 && basin(x, z) < 2.2) return true
  if (r.id === 8 && farmland(x, z) > 0.3) return true
  const p = landmarks[r.id],
    dx = x - p.x,
    dz = z - p.z
  switch (p.id) {
    case 'mill':
      return (
        dx * dx + dz * dz < 83 ** 2 ||
        (dx < -90 && dx > -464 && Math.abs(dz - (dx > -175 ? 178 : 178 - (dx + 175) * 0.41)) < 21) ||
        (dz > 46 && dz < 231 && Math.abs(dx + 43) < 63) ||
        (dx > 35 && dx < 230 && Math.abs(dz - 0.4 * dx) < 24)
      )
    case 'stars':
      return dx * dx + dz * dz < 91 ** 2 || (dx > 65 && dx < 258 && Math.abs(dz - 24) < 43)
    case 'rocket':
      return dx * dx + dz * dz < 96 ** 2 || (dz > 59 && dz < 252 && Math.abs(dx + 51) < 63)
    case 'castle':
      return Math.abs(dx - 470) < 45 && Math.abs(dz) < 40
    case 'pier':
      return Math.abs(dx + 207) < 29 && Math.abs(dz) < 22
    default:
      return false
  }
}
const L = 1500
function tile(ix, iz, near) {
  const root = new T.Group(),
    m = near ? 48 : 16,
    spacing = L / m,
    rng = random(ix * 1193 + iz * 10037 + 53)
  const pos = [],
    col = [],
    zones = [],
    water = [],
    depth = [],
    index = [],
    grid = []
  function tri(a, b, c, color, zone = 0) {
    pos.push(...a, ...b, ...c)
    zones.push(zone, zone, zone)
    for (let i = 0; i < 3; i++) col.push(color.r, color.g, color.b)
  }
  // Record only the solid details in the merged tile. Terrain and sea
  // already have their own altitude and landing checks.
  const solids = []
  function rock(x, y, z, r, color) {
    const start = pos.length / 3
    const peak = [x + 0.17 * r, y + 0.78 * r, z],
      base = [x, y - r, z]
    const points = [
      [x - r, y, z],
      [x, y - 0.1 * r, z + 0.67 * r],
      [x + r, y, z],
      [x, y + 0.2 * r, z - 0.81 * r],
    ]
    for (let i = 0; i < 4; i++) {
      const a = points[i],
        b = points[(i + 1) % 4]
      tri(a, b, peak, color)
      tri(b, a, base, color)
    }
    solids.push([start, pos.length / 3, 'Rock'])
  }
  const trees = forest(ground)
  const detail = random(ix * 31337 + iz * 9151 + 704)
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
          const cx = (a[0] + b[0] + c[0]) / 3,
            cz = (a[2] + b[2] + c[2]) / 3
          let zone = 0
          if (r.id === 1 && dunes(cx, cz) > 0.2) {
            color.set(slope < 0.77 ? 0xe3934b : 0xffcc70)
            zone = 1
          } else if (r.id === 2 && slope < 0.62) {
            color.set(0x707d75)
          } else if (r.id === 4 && y > 14) {
            color.set(slope > 0.85 ? 0xffaf59 : 0xd36137)
            zone = 4
          } else if (r.id === 6) {
            color.set(slope > 0.77 ? 0xf6ffff : 0x7fbada)
          } else if (r.id === 7 && basin(cx, cz) < 1.55) {
            const radius = basin(cx, cz)
            if (y === lakeLevel) {
              color.set(0x007ab0).lerp(shallow, clamp((radius - 0.29) * 1.6))
              zone = 7
            } else if (radius < 1.11 && y >= lakeLevel && y < lakeLevel + 12) color.set(0x8cd8cf)
            else if (y > 473 && slope > 0.41) color.copy(snow)
            else color.set(0x738499)
          } else if (r.id === 8 && farmland(cx, cz) > 0.32 && y > 24 && slope > 0.66) {
            color.set(0xffffff)
            zone = 8
          }
          color.multiplyScalar((0.86 + 0.14 * slope) * (0.94 + 0.1 * rng()))
          tri(a, b, c, color, zone)
        }
      }
      if (near && h > -7 && h < 9 && detail() < 0.2) {
        const color = regionAt(x, z).id === 6 ? snow : new T.Color('#829099')
        rock(x, h, z, 6 + detail() * 7, color)
        rock(x + 9, h - 1, z + 5, 4 + detail() * 3, color)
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
            const size = 11 + rng() * 20
            const tint = r.id === 4 || r.id === 6 ? detail() : rng()
            if (r.id === 4 && (tint < 0.88 || ty > 265)) continue
            if (
              r.id === 2 &&
              (Math.abs(ty - h) > 14 ||
                Math.abs(height(tx + 13, tz) - height(tx - 13, tz)) > 25 ||
                Math.abs(height(tx, tz + 13) - height(tx, tz - 13)) > 25)
            )
              continue
            if (r.id === 8 && farmland(tx, tz) > 0.32 && ty > 27) {
              const u = 0.8 * tx - 0.6 * tz
              if (Math.abs(u - 234 * Math.round(u / 234)) < 10)
                trees.plant(tx, ty, tz, size, r.id, tint, 'cypress')
              continue
            }
            if (!clearing(tx, tz, r)) trees.plant(tx, ty, tz, size, r.id, tint)
          }
        } else {
          // A cabin needs a buildable patch under all four corners.
          if (
            clearing(x, z, r) ||
            [-7, 7].some((dx) => [-5, 5].some((dz) => Math.abs(height(x + dx, z + dz) - h) > 5))
          )
            continue
          const start = pos.length / 3
          let a = [x - 7, h + 7, z - 5],
            b = [x + 7, h + 7, z - 5],
            c = [x + 7, h + 7, z + 5],
            d = [x - 7, h + 7, z + 5]
          let e = [x - 7, h + 12, z],
            f = [x + 7, h + 12, z],
            roof = new T.Color('#df5834')
          tri(a, b, f, roof)
          tri(a, e, f, roof)
          tri(a, d, e, new T.Color('#ffdeb5'))
          tri(b, c, f, new T.Color('#ffdeb5'))
          tri(d, c, f, roof)
          tri(e, d, f, roof)
          const glass = windowColor
          for (const side of [-1, 1]) {
            const face = z + 5.08 * side
            for (const off of [-4, 0, 4]) {
              const l = x + off - 1,
                r = l + 2,
                bottom = h + (off ? 3 : 0)
              tri([l, bottom, face], [r, bottom, face], [l, h + 5.5, face], glass)
              tri([r, h + 5.5, face], [r, bottom, face], [l, h + 5.5, face], glass)
            }
          }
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
          solids.push([start, pos.length / 3, 'Cabin'])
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
  if (pos.length) {
    const terrain = geometry(pos, col, zones)
    terrain.geometry.userData.solids = solids
    root.add(terrain)
  }
  trees.addTo(root)
  const sea = new T.BufferGeometry()
  sea.setAttribute('position', new T.Float32BufferAttribute(water, 3))
  sea.setAttribute('depth', new T.Float32BufferAttribute(depth, 1))
  sea.setIndex(index)
  root.add(new T.Mesh(sea, ocean))
  return root
}
export function landscape(scene) {
  scene.fog = new T.Fog('#b7e5f6', 560, 7050)
  const skyLight = new T.HemisphereLight(0xe2f5ff, 0xb2cde5, 2.03)
  scene.add(skyLight)
  const sun = new T.DirectionalLight(0xffedcb, 2.58)
  scene.add(sun)
  const blue = new T.Color('#b7e5f6'),
    peach = new T.Color('#ffba9b'),
    ice = new T.Color('#e3f6ff')
  const rose = new T.Color(0xffd6e5)
  const sunWhite = new T.Color(0xffefd5),
    sunWarm = new T.Color(0xff9f60)
  const midnight = new T.Color(0x435888),
    rainCloud = new T.Color(0x8ea5bc)
  const moonlight = new T.Color(0x99bcff),
    nightFill = new T.Color(0x90acfa),
    nightGround = new T.Color(0x49537c)
  const sky = new T.Mesh(
    new T.SphereGeometry(9600, 40, 24),
    new T.ShaderMaterial({
      uniforms: sunlight,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
  varying vec3 dir;
  void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
  varying vec3 dir;
  uniform float dusk, frost, haze, night, cloud, time;
  uniform vec3 solar, lunar, mist;
  float hash(vec2 p) {
    vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  void main(){
   vec3 v=normalize(dir);
   float f=pow(clamp(v.y*2.45,0.,1.),.69);
   vec3 color=mix(vec3(.48,.85,1.),vec3(.008,.25,.75),f);
   color=mix(color,mix(vec3(.82,.93,1.),vec3(.1,.42,.8),f),frost);
   vec3 horizon=mix(vec3(1.,.38,.13), vec3(1.,.58,.55),smoothstep(-.4,.4,solar.x));
   color=mix(color,mix(horizon,vec3(.235,.115,.54),f),dusk);
   color=mix(color,vec3(.53,.76,.87),haze*.55);
   color=mix(color,mix(vec3(.081,.13,.31),vec3(.004,.009,.062),f),night);
   // Stereographic coordinates keep the stars fixed while the camera banks.
   if(night>0. && v.y>0.) {
     vec2 p=v.xz/(1.+v.y)*84.;
     vec2 cell=floor(p);
     float seed=hash(cell);
     vec2 center=.18+.64*vec2(hash(cell+13.),hash(cell-7.));
     float r=length(fract(p)-center);
     float star=1.-smoothstep(.026,.084+.066*seed,r);
     color+=vec3(.77,.89,1.)*star*step(.8,seed)*night*night*smoothstep(.02,.18,v.y)*(.77+.23*sin(seed*350.+time*1.7));
   }
   float g=max(dot(v,solar),0.);
   color+=vec3(1.,.82,.47)*(.38*pow(g,12.)+.6*pow(g,118.)+1.6*smoothstep(.9978,.9982,g))*(1.-night);
   float m=max(dot(v,lunar),0.);
   color+=vec3(.6,.81,1.)*night*(.17*pow(m,38.)+.31*pow(m,264.));
   if (m>.9986 && night>0.) {
     vec2 q=(v.xy-lunar.xy)*19.;
     float crater=1.-smoothstep(.18,.21,length(q-vec2(.31,-.32)));
     crater+=1.-smoothstep(.095,.12,length(q-vec2(.54,-.01)));
     crater+=1.-smoothstep(.13,.16,length(q+vec2(.42,-.25)));
     vec3 moon=vec3(.95,.99,1.)-vec3(.21,.12,.04)*(crater+.36*(q.x-q.y));
     color=mix(color,moon,night*smoothstep(.9986,.9988,m));
   }
   float band=sin(v.x*13.+v.z*6.+time*.08)+sin(v.z*18.-v.x*3.+time*.12);
   color=mix(color,mist*(1.-f*(.56+.08*band)),cloud);
   color=mix(mist,color,smoothstep(-.015,.11,v.y));
   gl_FragColor=vec4(color,1.);
   #include <colorspace_fragment>
  }`,
    }),
  )
  sky.renderOrder = -20
  scene.add(sky)
  const rng = random(4032)
  const cloudMat = new T.MeshLambertMaterial({
    color: 0xfffaff,
    flatShading: true,
    emissive: 0x545877,
    transparent: true,
  })
  cloudMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sunlight)
    // Wrap a whole bank together beyond the horizon. Dissolve close clouds
    // before they can obscure the aircraft or a mission target.
    shader.vertexShader =
      'attribute vec2 bank; uniform vec2 drift; varying float cloudFade;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
        vec2 relative = bank + drift - cameraPosition.xz;
        vec2 offset = drift - 16000. * floor(relative / 16000. + .5);
        vec4 mvPosition = instanceMatrix * vec4(transformed,1.);
        mvPosition.xz += offset;
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;
        float d = length(mvPosition.xyz);
        cloudFade = smoothstep(325.,1350.,d)*(1.-smoothstep(5900.,7050.,d));
      `,
      )
    shader.fragmentShader =
      'uniform float cloud, night; varying float cloudFade;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float top=dot((vec4(normal,0.) * viewMatrix).xyz,vec3(0.,1.,0.));
      outgoingLight += vec3(.42,.33,.23)*smoothstep(-.47,.44,top);
      outgoingLight *= mix(vec3(1.),vec3(.045,.075,.19),night)*(1.-.69*cloud);
      if(cloudFade < .01) discard;
      diffuseColor.a *= cloudFade;
      #include <opaque_fragment>
    `,
      )
  }
  const shape = new T.IcosahedronGeometry(1, 1)
  const banks = []
  const clouds = new T.InstancedMesh(shape, cloudMat, 85 * 10)
  for (let i = 0; i < 85; i++) {
    let a = rng() * TAU,
      d = 3000 + rng() * 2800,
      y = 880 + rng() ** 2 * 1800
    if (i === 44) {
      a = -1.96
      d = 4450
      y = 938
    }
    const bx = i < 45 ? Math.cos(a) * d : (rng() - 0.5) * 16000
    const bz = i < 45 ? Math.sin(a) * d : (rng() - 0.5) * 16000
    for (let j = 0; j < 10; j++) {
      banks.push(bx, bz)
      let c = new T.Object3D(),
        size = (j < 7 ? 85 : 122) + rng() * 162
      c.scale.set(size * (1.03 + rng() * 0.64), size * (j < 7 ? 0.46 : 0.88), size)
      c.position.set(bx + (j < 7 ? j - 3 : j - 8) * 145, y + size * (j < 7 ? 0.36 : 0.92), bz + rng() * 125)
      c.updateMatrix()
      clouds.setMatrixAt(10 * i + j, c.matrix)
    }
  }
  shape.setAttribute('bank', new T.InstancedBufferAttribute(new Float32Array(banks), 2))
  clouds.frustumCulled = false
  clouds.renderOrder = -1
  scene.add(clouds)
  const coastalSolids = coasts(scene, ground)
  const bases = fields.map(airfield)
  const beacon = lighthouse()
  const sweep = lighthouseBeam(scene, beacon)
  scene.add(...bases, beacon)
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
    rotors.push(windTurbine(scene, x, h, z))
  }
  const tiles = new Map()
  let last = ''
  function getTile(i, j, near) {
    const key = i + '/' + j + '/' + near
    if (!tiles.has(key)) {
      const mesh = tile(i, j, near)
      scene.add(mesh)
      tiles.set(key, mesh)
    }
    return tiles.get(key)
  }
  function update(camera, t, weather, flightTime = t) {
    const { twilight, night, cloud, mist, rain } = weather
    const { x, z } = camera.position
    const dusk = Math.max(twilight, 0.55 * clamp((x - 2400) / 2300) * clamp((3400 - z) / 1800))
    const frost = clamp((-z - 2400) / 2300) * clamp((-x - 2400) / 2300)
    const haze = clamp((-x - 2550) / 2300) * clamp((3500 - Math.abs(z)) / 1600)
    sunlight.night.value = night
    sunlight.cloud.value = cloud
    sunlight.rain.value = rain
    sunlight.lamps.value = lampIntensity(weather)
    sunlight.dusk.value = dusk
    sunlight.frost.value = frost
    sunlight.haze.value = haze
    scene.fog.color.copy(blue).lerp(ice, frost).lerp(peach, dusk).lerp(rainCloud, cloud).lerp(midnight, night)
    scene.fog.far = (7050 - haze * 3600) * (1 - mist) + 1420 * mist
    scene.fog.near = scene.fog.far * 0.08
    sunlight.mist.value.copy(scene.fog.color)
    sunlight.visibility.value = scene.fog.far
    sweep.update(camera, t, weather)
    skyLight.color.set(0xe2f4ff).lerp(rose, dusk).lerp(nightFill, night)
    skyLight.groundColor.set(0xb2cde5).lerp(nightGround, night)
    skyLight.intensity = (2.03 - night * 1.12) * (1 - 0.22 * cloud)
    lightDirection(weather, sun.position, sunlight.solar.value, sunlight.lunar.value)
    sunlight.sunDir.value.copy(sun.position)
    sun.color.copy(sunWhite).lerp(sunWarm, dusk).lerp(moonlight, night)
    sun.intensity = (2.58 - 1.53 * night) * (1 - 0.84 * cloud)
    sky.position.copy(camera.position)
    sunlight.drift.value.set(weather.driftX, weather.driftZ)
    sunlight.wind.value.set(weather.windX, weather.windZ)
    sunlight.time.value = t
    rotors.forEach(({ spin }) => spin(flightTime, weather))
    bases.forEach((b) => {
      b.visible = b.position.distanceTo(camera.position) < 3600
      if (b.visible) b.setWind(weather, flightTime)
    })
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
        getTile(i, j, range <= 1)
      }
    for (let [key, g] of tiles)
      if (!keep.has(key)) {
        scene.remove(g)
        g.children.forEach((m) => (m.isInstancedMesh ? m.dispose() : m.geometry.dispose()))
        tiles.delete(key)
      }
  }
  update.projector = sweep.projector
  update.solids = (s, sky, visit) => {
    coastalSolids(s, visit)
    // Include neighbouring tiles: canopies and wingtips cross tile boundaries.
    if (s.y < 600) {
      for (let i = Math.floor((s.x - 48) / L); i <= Math.floor((s.x + 48) / L); i++)
        for (let j = Math.floor((s.z - 48) / L); j <= Math.floor((s.z + 48) / L); j++)
          for (const part of getTile(i, j, true).children) {
            if (part.isInstancedMesh) visit(part, 'Tree')
            else if (part.geometry.userData.solids?.length) visit(part, 'Scenery')
          }
    }
    for (const base of bases) {
      if (s.y > 110 || Math.abs(s.x - base.position.x) > 130 || Math.abs(s.z - base.position.z) > 470)
        continue
      if (sky) base.setWind(sky, s.time)
      base.visible = true
      visit(base, 'Airfield')
    }
    if (beacon.position.distanceToSquared(s) < 130 ** 2) visit(beacon, 'Lighthouse')
    for (const { tower, rotor, spin } of rotors) {
      if (tower.position.distanceToSquared(s) > 125 ** 2) continue
      spin(s.time, sky)
      visit(tower, 'Wind turbine')
      visit(rotor, 'Wind turbine')
    }
  }
  return update
}
