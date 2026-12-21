import { chimneySmoke } from './vapor.js'
import * as T from 'three'
import { cloudLayer } from './clouds.js'
import { coastLayer, seaMirror } from './reflections.js'
import { fields, regions, random, height, settlements, nearStreet, regionAt, clamp, TAU } from './world.js'
import {
  lampIntensity,
  lightDirection,
  lightPalette,
  skyGradientGLSL,
  waterGLSL,
  sceneryLayer,
  sunlight,
  sunlit,
} from './lighting.js'
import { landmarks } from './explore.js'
import { house, villageLots } from './houses.js'
import { reach, volcano, valleys } from './watersheds.js'
import { headwaters } from './headwaters.js'
import { inClearing, islandLife } from './islandLife.js'
import { forest, canopyMaterial } from './trees.js'
import { coverZone, forestCenter, needsDetail, streamStep, trimForest } from './vegetation.js'
import { coasts } from './coasts.js'
import { farmsteads } from './farms.js'
import { seabirds } from './seabirds.js'
import { terrainMaterial, scatterZone, slopeField, terrainStart, vineyard } from './biomes.js'
import { basin, dunes, farmland, lakeLevel, lighthouseIslets, oasis } from './relief.js'
import { airfield, lighthouses } from './airfield.js'
import { lighthouseBeam } from './beacon.js'
import { model, cream, ink, coral, teal } from './models.js'
import { lights } from './atmosphere.js'
import { nearRoute } from './routes.js'
import { groundTransport } from './transport.js'

function windTurbine(scene, x, y, z) {
  const mast = model(scene, x, y, z)
  mast.drum(ink, 0, -4, 0, 6, 10, 13)
  mast.drum(cream, 0, 38, 0, 2, 4, 76)
  mast.drum(teal, 0, 6, 0, 3.9, 4.1, 7)
  mast.box(ink, 0, 3.62, 4, 1.32, 2.24, 0.5)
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
  if (reach(x, z)) return shallow
  if (Math.hypot(x - volcano.x, z - volcano.z) < 750 && y > 80)
    return new T.Color(
      y < volcano.level && Math.hypot(x - volcano.x, z - volcano.z) < 210 ? 0xff7426 : 0x674356,
    )
  if (y < 0) return deep.clone().lerp(shallow, clamp(1 + y / 120))
  if (r.id === 7 && y === lakeLevel) return shallow
  if (r.id === 1 && dunes(x, z) > 0.4) return sand
  if (r.id === 6) return snow
  if (y < 15) return sand
  if (y > 540 && r.id !== 4) return snow
  return new T.Color(r.grass).lerp(new T.Color(r.rock), clamp(y / 280))
}
const lawns = regions.map((r) => new T.Color(r.grass))
const ground = sunlit(
  new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, flatShading: true }),
  true,
)
const treeMaterial = canopyMaterial(ground)
const ocean = new T.ShaderMaterial({
  uniforms: { ...sunlight, ...seaMirror },
  vertexShader: `
 uniform mat4 coastMatrix;
 varying vec4 mirrorUV;
 attribute float depth;
 varying float h;
 varying vec3 pos;
 void main(){
  pos=position;h=depth;
  mirrorUV=coastMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
  fragmentShader: `
 ${waterGLSL}

 varying float h;
 varying vec3 pos;
 uniform vec2 wind;
 uniform sampler2D coastImage;
 uniform float coastStrength;
 varying vec4 mirrorUV;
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
  float lagoonMask=1.-smoothstep(475.,730.,length(lagoon));
  if (lagoonMask>0.) {
    vec2 q = p + 16.*sin(p.yx*.034)+8.*cos(p.xy*.059+p.yx*.026);
    float patchiness = sin(q.x*.062+sin(q.y*.048)*2.)+cos(q.y*.081+sin(q.x*.071));
    float branches = sin(q.y*.22+.8*sin(p.x*.29))+sin(q.x*.21+cos(p.y*.17));
    float coral = smoothstep(.12,1.06,patchiness+.32*branches);
    float reef = smoothstep(-39.,-11.,h)*(1.-smoothstep(-6.,0.,h))*lagoonMask;
    vec3 garden=mix(vec3(.009,.28,.27),vec3(.74,.35,.22),smoothstep(1.,2.,patchiness+.48*branches+sin(q.y*.038)));
    vec3 floorColor=mix(vec3(.006,.33,.49),vec3(.012,.93,.77),smoothstep(-68.,-9.,h));
    floorColor=mix(floorColor,vec3(.92,1.,.71),smoothstep(-8.,1.,h));
    c=mix(c,floorColor,lagoonMask);
    c=mix(c,garden,reef*coral*.91);
    c=mix(c,vec3(.003,.018,.165),lagoonMask*(1.-smoothstep(-108.,-38.,h)));
  }
  float pool=1.-smoothstep(190.,310.,length(p-vec2(4540.,70.)));
  c=mix(c,mix(vec3(.002,.19,.25),vec3(.05,.92,.72),smoothstep(-48.,0.,h)),pool);
  float polar = smoothstep(3100.,4800.,min(-p.x,-p.y));
  c=mix(c,mix(vec3(.016,.12,.26),vec3(.24,.79,.91),shoal),polar);
  c=mix(c,c*vec3(.65,.68,.82)+vec3(.095,.028,.13),dusk);
  c+=.009*swell+.018*sin(p.x*.007+p.y*.015);
  // Crossed wave trains focus moving bands of light on the shallow seabed.
  if (shoal>.12 && d<1450.) {
    vec2 bed=p*.28+vec2(.68*sin(p.y*.34+time),.52*cos(p.x*.29-time));
    float a=sin(bed.x+.54*bed.y+time*.76)+sin(bed.y*1.28-time*.87);
    float b=cos(bed.x*.87-bed.y-time*.62)+cos(bed.x*.53+bed.y*.34+time*.42);
    float net=1.-smoothstep(.025,.27+min(.35,fwidth(a-b)),abs(a-b));
    c+=vec3(.11,.22,.17)*net*shoal*(1.-smoothstep(520.,1450.,d));
  }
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
  // Convert depth to approximate distance from shore. Advancing crests
  // spread out across shallow flats and break tightly against cliffs.
  vec3 floorPoint=vec3(p.x,h,p.y);
  vec3 grad=cross(dFdx(floorPoint),dFdy(floorPoint));
  float slope=length(grad.xz)/max(.00001,abs(grad.y));
  float shore=max(0.,-h)/clamp(slope,.19,1.5);
  float lace=sin(p.x*.44+p.y*.23+time)+cos(p.y*.37-p.x*.22-time*.74);
  float wave=shore*.34+time*1.42+swell*.59+lace*.18;
  float breaker=smoothstep(.53,.99,cos(wave))*(.71+.14*lace);
  float wash=1.-smoothstep(1.,6.,shore+swell+lace*.73);
  float surf=wash+breaker*(1.-smoothstep(9.,38.,shore))*(.8+.02*breeze);
  surf*=smoothstep(-31.,-7.,h)*(1.-.78*max(lagoonMask,pool));
  c=waterEdge(c,pos,shore,-h,surf);
  c*=lightFilter(pos) * mix(vec3(1.),vec3(.08,.105,.26),night);
  c=mix(c,mist*.44,cloud*.53);
  float fresnel=pow(1.-abs(view.y),4.);
  vec3 sky=mix(mist*.54, mist, fresnel);
  sky=mix(sky,vec3(1.,.37,.23),dusk*.42*(1.-night));
  float mirror=0.;
  if (coastStrength>0. && mirrorUV.w>0. && d<3200.) {
    vec2 uv=mirrorUV.xy/mirrorUV.w*.5+.5;
    float edge=max(abs(uv.x-.5),abs(uv.y-.5));
    vec2 warp=vec2(crest+.54*swell,1.6*crest+swell+fleck*1.7);
    uv+=warp*(.005+.00078*breeze)*(1.-.74*smoothstep(350.,2200.,d));
    vec4 coastColor=texture2D(coastImage,uv);
    mirror=coastStrength*(1.-smoothstep(.45,.5,edge))*(1.-smoothstep(1850.,3200.,d));
    vec3 reflected=coastColor.rgb*vec3(.43,.56,.69)*mix(vec3(1.),vec3(.09,.13,.32),night);
    sky=sky*(1.-coastColor.a*mirror)+reflected*mirror;
    mirror*=coastColor.a;
  }
  c=mix(c,sky,(.05+.46*fresnel+.26*mirror)*(1.-.83*min(1.,surf)));

  float chop=sin(dot(p,vec2(.17,.93))+time*1.6+crest);
  vec3 n=normalize(vec3(swell*.026+.018*chop,1.,chop*.08+.06*crest));
  float shine=max(0.,dot(reflect(-view,n),sunDir));
  vec3 highlight=mix(mix(vec3(1.,.95,.75),vec3(1.,.5,.14),dusk),vec3(.34,.6,1.),night);
  c+=highlight*(1.-.93*mirror)*(1.-.93*cloud)*(1.-.83*lagoonMask)*((.46-.31*night)*pow(shine,24.)+(.83+fleck*3.4)*pow(shine,160.));
  float beam=beaconLight(pos);
  c+=vec3(.14,.19,.18)*landingLight(pos)*(.6+.4*crest+fleck);
  if (beam>0.) {
    vec3 toLamp=normalize(lantern-pos);
    float glint=pow(max(0.,dot(reflect(-view,n),toLamp)),42.);
    c+=vec3(1.,.73,.34)*beam*(.075+.22*fleck+1.6*glint)*(.85+.15*chop);
  }
  gl_FragColor=vec4(mix(c,mist,aerialDepth(d,0.)),1.);
  #include <colorspace_fragment>
 }`,
})
function geometry(pos, colors, zones, normals) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('region', new T.Uint8BufferAttribute(zones, 1))
  const mesh = new T.Mesh(g, terrainMaterial)
  mesh.layers.enable(sceneryLayer)
  mesh.layers.enable(coastLayer)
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
const corridor = (x, z, r) => nearRoute(x, z, r) || nearStreet(x, z, r)
const L = 1500
function tile(ix, iz, near) {
  // Keep the rocky summits under the towers even on the coarse distant grid.
  const islet = lighthouseIslets.find(([x, z]) => Math.floor(x / L) === ix && Math.floor(z / L) === iz)
  const nearLight = (x, z, padding = 0) =>
    islet && (x - islet[0]) ** 2 + (z - islet[1]) ** 2 < (26 + padding) ** 2

  // Resolve narrow shorelines and cliffs close up. Keep the original
  // spacing for the random forest samples.
  const channel = valleys.some(({ sections }) => {
    for (let k = 0; k < sections.length; k += 48) {
      const p = sections[k]
      if (Math.abs(p.x - (ix + 0.5) * L) < 1050 && Math.abs(p.z - (iz + 0.5) * L) < 1050) return true
    }
    return false
  })
  const fine =
    near &&
    (channel ||
      (ix >= 2 && ix <= 3 && (iz === -1 || iz === 0)) ||
      (ix >= 3 && ix <= 5 && iz === 3) ||
      ((ix === -1 || ix === 0) && iz === 3) ||
      ((ix === -2 || ix === -1) && (iz === -5 || iz === -4)))
  const root = new T.Group(),
    m = fine ? 96 : near ? 48 : channel ? 40 : 16,
    spacing = L / m,
    rng = random(ix * 1193 + iz * 10037 + 53)
  const pos = [],
    normals = [],
    col = [],
    zones = [],
    water = [],
    depth = [],
    index = [],
    grid = []
  const slopeAt = slopeField(ix * L, iz * L, L)
  const ab = new T.Vector3(),
    ac = new T.Vector3(),
    origin = new T.Vector3()
  function tri(a, b, c, color, zone = 0) {
    pos.push(...a, ...b, ...c)
    zones.push(zone, zone, zone)
    if (zone >= terrainStart || (a.normal && b.normal && c.normal)) {
      for (const p of [a, b, c]) {
        p.normal ??= slopeAt(p[0], p[2])
        normals.push(p.normal.x, p.normal.y, p.normal.z)
      }
    } else {
      origin.fromArray(a)
      const n = ab.fromArray(b).sub(origin).cross(ac.fromArray(c).sub(origin)).normalize()
      for (let i = 0; i < 3; i++) normals.push(n.x, n.y, n.z)
    }
    for (let i = 0; i < 3; i++) col.push(color.r, color.g, color.b)
  }
  // Refine only the edges that can cross a graded shoulder. Neighbouring
  // triangles make the same midpoint decision, so the cut has no seams.
  function hillside(a, b, c, color, zone) {
    // Stop thin slivers on the boundary of a refinement band.
    const area = Math.abs((a[0] - c[0]) * (b[2] - c[2]) - (a[2] - c[2]) * (b[0] - c[0]))
    if (area < 4) return tri(a, b, c, color, zone)
    let longest = 8 * 8,
      edge
    for (const [p, q, r] of [
      [a, b, c],
      [b, c, a],
      [c, a, b],
    ]) {
      const length2 = (p[0] - q[0]) ** 2 + (p[2] - q[2]) ** 2
      if (length2 <= longest) continue
      const x = (p[0] + q[0]) / 2,
        z = (p[2] + q[2]) / 2
      if (
        (islet && nearLight(x, z, Math.sqrt(length2) / 2)) ||
        inClearing(x, z) ||
        (channel && reach(x, z, 33 + Math.sqrt(length2) / 2)) ||
        corridor(x, z, 10 + Math.sqrt(length2) / 2)
      ) {
        longest = length2
        edge = [p, q, r, x, z]
      }
    }
    if (!edge) return tri(a, b, c, color, zone)
    const [p, q, r, x, z] = edge,
      mid = [x, height(x, z), z]
    hillside(p, mid, r, color, zone)
    hillside(mid, q, r, color, zone)
  }
  // Record only the solid details in the merged tile. Terrain and sea
  // already have their own altitude and landing checks.
  const solids = []
  function rock(x, y, z, r, color, solid = true, zone = 0) {
    const start = pos.length / 3
    const peak = [x + 0.17 * r, y + 0.78 * r, z],
      base = [x, y - r, z]
    const points = [
      [x - r, y, z],
      [x, y - 0.1 * r, z + 0.67 * r],
      [x + r, y, z],
      [x, y + 0.2 * r, z - 0.81 * r],
    ]
    for (const p of [...points, peak, base])
      p.normal = new T.Vector3(p[0] - x, p[1] - y, p[2] - z).normalize()
    for (let i = 0; i < 4; i++) {
      const a = points[i],
        b = points[(i + 1) % 4]
      tri(a, b, peak, color, zone)
      tri(b, a, base, color, zone)
    }
    if (solid) solids.push([start, pos.length / 3, 'Rock'])
  }
  // Anchor each clump to the actual triangle plane. Independent seeds
  // keep a change in grass density from moving trees or houses.
  const scatter = random(ix * 6703 + iz * 9013 + 361)
  function cover(x, y, z, n, r, zone) {
    if (y < 0.4 || y > 620 || n.y < 0.43 || zone === 7 || zone === 8 || zone === 12) return
    const stream = channel && reach(x, z, 18)
    if (stream && (stream.bank < 3 || y < stream.y)) return
    const reeds =
      r.id !== 6 &&
      scatter() < 0.43 &&
      ((stream && stream.slope < 0.28 && stream.y > 0) || (y < 5 && zone === 1)) &&
      n.y > 0.8
    if (!reeds && scatter() > (fine ? 0.042 : 0.165)) return
    if (
      fields.some((p) => Math.abs(p.x - x) < 120 && Math.abs(p.z - z) < 486) ||
      corridor(x, z, 24) ||
      nearLight(x, z) ||
      inClearing(x, z) ||
      (!reeds && clearing(x, z, r))
    )
      return
    const dry = zone === 1 || zone === 4
    const stone = !reeds && (n.y < 0.79 || r.id === 6 || y > 442 || zone === 11 || scatter() < 0.14)
    const shrubs = !stone && !reeds && scatter() < 0.38
    const stoneTint = zone === 4 ? 0xbb5831 : zone === 11 ? 0x624450 : r.rock
    const foliage = reeds ? 0x90ae38 : dry ? 0xc5a047 : shrubs ? 0x387b43 : 0xb0ce52
    const tint = new T.Color(stone ? stoneTint : foliage)
    const count = stone ? 5 : shrubs ? 3 : 9
    const size = stone ? 3 + scatter() * 5 : shrubs ? 2.4 + scatter() * 2 : reeds ? 3.7 : 2.1
    for (let i = 0; i < count; i++) {
      const a = i * 2.4,
        dx = Math.cos(a) * i * size * 0.37,
        dz = Math.sin(a) * i * size * 0.27
      const px = x + dx,
        pz = z + dz,
        py = y - (dx * n.x + dz * n.z) / n.y
      const s = (size * (0.8 + 0.5 * scatter())) / (1 + i * (stone ? 0.69 : 0.085))
      const c = tint.clone().multiplyScalar(0.76 + scatter() * 0.57)
      if (stone || shrubs) rock(px, py + 0.16 * s, pz, s, c, stone && s > 3, shrubs ? coverZone : 0)
      else {
        const tip = [px + s * 0.42 * Math.sin(a), py + s, pz + s * 0.34 * Math.cos(a)]
        tri([px - 0.63, py - 0.6, pz], [px + 0.63, py - 0.6, pz], tip, c, coverZone)
        tri([px, py - 0.6, pz + 0.63], [px, py - 0.6, pz - 0.63], tip, c, coverZone)
      }
    }
  }
  const lots = near ? villageLots(ix, iz, L) : []
  const trees = forest(treeMaterial)
  const plants = random(ix * 8317 + iz * 7949 + 7)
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
          const color = lawns[r.id]
          const cx = (a[0] + b[0] + c[0]) / 3,
            cz = (a[2] + b[2] + c[2]) / 3
          const zone = scatterZone(r.id, cx, y, cz, slope)
          if (near && zone === 2 && slope < 0.46 && y > 28 && y < 465) {
            const green = Math.cos(cx / 38 + y / 70) + Math.sin(cz / 22) + 0.56 * Math.sin(cx / 12)
            if (green + plants() + 1.1 * slope > 1.15)
              trees.plant(cx, y, cz, 15 + 15 * plants(), 2, plants(), 'vines')
          }
          if (near) cover(cx, y, cz, normal, r, zone)
          // Preserve the original terrain jitter sequence for tree placement.
          if (!(y < 14 && slope > 0.76)) rng()
          rng()
          const code = terrainStart + r.id
          if (
            nearLight(cx, cz, 2 * spacing) ||
            (near && (inClearing(cx, cz) || corridor(cx, cz, 63) || (channel && reach(cx, cz, 80))))
          )
            hillside(a, b, c, color, code)
          else tri(a, b, c, color, code)
        }
      }
      if (fine && h > 3 && h < 39) {
        if (iz === 3 && Math.abs(x) < 520 && z < 5650 && z > 5390 && plants() < 0.49)
          trees.plant(x, h, z, 13 + plants() * 16, 3, plants())
        if ((iz === 0 || iz === -1) && oasis(x, z) < 1.53 && plants() < 0.55)
          trees.plant(x, h, z, 16 + plants() * 14, 1, plants())
      }
      if (fine && iz < -1 && h > lakeLevel + 4 && h < 451 && basin(x, z) < 1.43 && plants() < 0.36)
        trees.plant(x, h, z, 11 + plants() * 15, 7, plants(), 'spruce')
      if (fine && (i % 2 || j % 2)) continue
      if (near && h > -7 && h < 9 && detail() < 0.2 && !corridor(x, z, 25)) {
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
        }
      }
    }

  const stacks = []
  for (const lot of lots) {
    const start = pos.length / 3
    house(tri, lot, height, stacks)
    solids.push([start, pos.length / 3, 'Cabin'])
  }
  if (stacks.length) root.add(chimneySmoke(stacks))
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
    const terrain = geometry(pos, col, zones, normals)
    terrain.geometry.userData.solids = solids
    root.add(terrain)
  }
  trees.addTo(
    root,
    (x, z) =>
      nearLight(x, z) ||
      inClearing(x, z) ||
      vineyard(x, z) ||
      !!reach(x, z, 12) ||
      Math.hypot(x - volcano.x, z - volcano.z) < 704 ||
      nearRoute(x, z, 21) ||
      nearStreet(x, z, 12) ||
      lots.some((p) => p.water && (p.x - x) ** 2 + (p.z - z) ** 2 < 19 ** 2),
  )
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
  uniform float time, immersion, flash;
  uniform vec3 lunar;
  ${skyGradientGLSL}
  uniform vec2 drift;
  float hash(vec2 p) {
    vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float wisps(vec2 p){
    vec2 i=floor(p), u=fract(p);
    u=u*u*(3.-2.*u);
    return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
  }
  void main(){
   vec3 v=normalize(dir);
   float f=1.-exp(-max(0.,v.y)*4.6);
   float g=max(dot(v,solar),0.);
   vec3 color=skyGradient(v.y,f,g);
   // High, windswept brushstrokes above the solid banks. Intersect a distant
   // horizontal layer so they hold their position through banks and loops.
   if (v.y>.025 && cloud<1.) {
     vec2 p=(v.xz/v.y+(cameraPosition.xz-drift*1.7)/12000.)*vec2(1.17,2.25);
     p.y+=sin(p.x*1.07)*.7+.8*wisps(p*.7);
     float strands=wisps(p*vec2(2.,7.))*.67+wisps(p*vec2(4.,19.))*.33;
     float vapor=wisps(p)*.57+wisps(p*vec2(1.7,3.8))*.23+strands*.2;
     float veil=smoothstep(.5,.81,vapor)*smoothstep(.04,.23,v.y)*(.25+strands);
     vec3 silk=mix(vec3(1.),vec3(1.45,.61,.34),dusk);
     color=mix(color,silk,veil*(.22+.11*dusk)*(1.-night));
   }
   // Stereographic coordinates keep the stars fixed while the camera banks.
   if(night>0. && v.y>0.) {
     vec2 p=v.xz/(1.+v.y)*84.;
     vec2 cell=floor(p);
     float seed=hash(cell);
     vec2 center=.18+.64*vec2(hash(cell+13.),hash(cell-7.));
     float r=length(fract(p)-center);
     float star=1.-smoothstep(.026,.084+.066*seed,r);
     color+=vec3(.77,.89,1.)*star*step(.8,seed)*night*night*smoothstep(.02,.18,v.y)*(.77+.23*sin(seed*350.+time*1.7));
     // Two folded curtains of aurora over Polar Sound. The green lower
     // edge follows the folds and fades to violet at higher elevations.
     if(frost>0.) {
       float a = atan(v.x,-v.z);
       for (int i=0;i<2;i++) {
         float bend = 3.*a+float(i)*2.6+time*.065;
         float phase = 2.*sin(bend)+.7*sin(3.*bend+time*.09);
         float bottom = .21+.11*float(i)+.053*phase;
         float y = v.y-bottom;
         float rays = .63+.16*cos(53.*a+phase*4.)+.12*sin(139.*a+phase*5.-time*.43);
         float curtain = smoothstep(-.04,.03,y)*(1.-smoothstep(.0,.29,y));
         vec3 hue = mix(vec3(.025,.92,.46),vec3(.42,.09,.81),smoothstep(.025,.21,y));
         color += hue*curtain*rays*(.31+.22*sin(bend))*frost*night*night;
       }
     }
   }
   color+=vec3(1.,.75,.39)*(.25*pow(g,16.)+.48*pow(g,128.)+.68*pow(g,570.))*(1.-night);
   color=mix(color,vec3(1.5,1.28,.94),smoothstep(.9978,.9982,g)*(1.-night));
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
   if (cloud>.001) {
     // The broad rain ceiling moves with the front. Draw its folds above
     // the horizon, behind the volumetric towers and the local rain.
     vec2 p=v.xz/(.24+max(0.,v.y))+(cameraPosition.xz-drift)/3800.;
     float mass=wisps(p*.73);
     vec2 fold=p*vec2(1.85,3.1)+mass*2.;
     float band=mass*.48+wisps(fold)*.31+wisps(fold*2.6)*.14+wisps(fold*5.7)*.07;
     vec3 rainSky=mist*(1.-f*(.19+.74*smoothstep(.27,.78,band)));
     color=mix(color,rainSky,cloud);
   }
   color=mix(mist,color,smoothstep(-.015,.11,v.y));
   color=mix(color,mist,.94*immersion)+vec3(.55,.69,.91)*flash;
   gl_FragColor=vec4(color,1.);
   #include <colorspace_fragment>
  }`,
    }),
  )
  sky.renderOrder = -20
  scene.add(sky)
  const cloudCover = cloudLayer(scene)
  const riverSolids = headwaters(scene)
  const coastalSolids = coasts(scene, terrainMaterial)
  const farmSolids = farmsteads(scene)
  const transport = groundTransport(scene)
  const life = islandLife(scene)
  const gulls = seabirds(scene, ground)
  const bases = fields.map(airfield)
  const towers = lighthouses()
  const sweep = lighthouseBeam(scene, towers)
  scene.add(...bases, ...towers)
  const rotors = []
  for (const { x, z } of settlements.turbines) {
    const h = height(x, z)
    if (h < 4) continue
    rotors.push(windTurbine(scene, x, h, z))
  }
  const tiles = new Map()
  const lastStream = new T.Vector2(Infinity, Infinity)
  function getTile(i, j, near) {
    const key = i + '/' + j + '/' + near
    if (!tiles.has(key)) {
      const mesh = tile(i, j, near)
      scene.add(mesh)
      tiles.set(key, mesh)
    }
    return tiles.get(key)
  }
  function update(camera, t, weather, flightTime = t, trafficTime = flightTime) {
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
    const immersion = cloudCover(camera.position, t, weather)
    sunlight.immersion.value = immersion
    scene.fog.far = 1 / ((1 - immersion) / scene.fog.far + immersion / 430)
    scene.fog.near = scene.fog.far * 0.08
    sunlight.mist.value.copy(scene.fog.color)
    sunlight.visibility.value = scene.fog.far
    sweep.update(camera, t, weather)
    lightPalette(dusk, night)
    skyLight.color
      .set(0xe0f2ff)
      .lerp(sunlight.skyPearl.value, 0.45)
      .lerp(sunlight.skyShade.value, 0.13)
      .lerp(nightFill, night)
    skyLight.groundColor.set(0xabc8e2).lerp(sunlight.skyShade.value, 0.43).lerp(nightGround, night)
    skyLight.intensity = sunlight.flash.value + (2.03 - night * 1.12) * (1 - 0.22 * cloud)
    lightDirection(weather, sun.position, sunlight.solar.value, sunlight.lunar.value)
    sunlight.sunDir.value.copy(sun.position)
    sun.color.copy(sunlight.skyBeam.value)
    sun.color
      .multiplyScalar(1 / Math.max(0.001, sun.color.r, sun.color.b))
      .lerp(sunlight.skyPearl.value, 0.32 * dusk)
      .lerp(moonlight, night)
    sun.intensity = (2.58 - 1.53 * night) * (1 - 0.84 * cloud)
    sky.position.copy(camera.position)
    sunlight.drift.value.set(weather.driftX, weather.driftZ)
    sunlight.wind.value.set(weather.windX, weather.windZ)
    sunlight.time.value = t
    gulls(camera, t, weather)
    life.update(camera.position, trafficTime)
    transport.update(camera.position, trafficTime, weather)
    rotors.forEach(({ spin }) => spin(flightTime, weather))
    bases.forEach((b) => {
      b.visible = b.position.distanceTo(camera.position) < 3600
      if (b.visible) b.setWind(weather, flightTime)
    })
    forestCenter.value.set(x, z)
    if (lastStream.distanceToSquared(forestCenter.value) < streamStep ** 2) return
    lastStream.copy(forestCenter.value)
    const cx = Math.floor(x / L),
      cz = Math.floor(z / L)
    const keep = new Set()
    for (let i = cx - 5; i <= cx + 5; i++)
      for (let j = cz - 5; j <= cz + 5; j++) {
        if (Math.hypot(i - cx, j - cz) > 5.75) continue
        const near = needsDetail(x, z, i, j, L, tiles.has(i + '/' + j + '/true'))
        const key = i + '/' + j + '/' + near
        keep.add(key)
        const tile = getTile(i, j, near)
        if (near) for (const part of tile.children) if (part.isInstancedMesh) trimForest(part, x, z)
      }
    for (let [key, g] of tiles)
      if (!keep.has(key)) {
        scene.remove(g)
        g.children.forEach((m) => (m.isInstancedMesh ? m.dispose() : m.geometry.dispose()))
        tiles.delete(key)
      }
  }
  update.clouds = cloudCover.render
  update.projector = sweep.projector
  update.solids = (s, sky, visit) => {
    transport.solids(s, sky, visit)
    coastalSolids(s, visit)
    riverSolids(s, visit)
    life.solids(s, visit)
    farmSolids(s, visit)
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
    for (const tower of towers) if (tower.position.distanceToSquared(s) < 130 ** 2) visit(tower, 'Lighthouse')
    for (const { tower, rotor, spin } of rotors) {
      if (tower.position.distanceToSquared(s) > 125 ** 2) continue
      spin(s.time, sky)
      visit(tower, 'Wind turbine')
      visit(rotor, 'Wind turbine')
    }
  }
  return update
}
