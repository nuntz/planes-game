import { chimneySmoke } from './vapor.js'
import * as T from 'three'
import { skyDome } from './sky.js'
import { cloudLayer } from './clouds.js'
import { coastLayer, seaMirror } from './reflections.js'
import { fields, regions, random, height, hillSites, nearStreet, regionAt, clamp } from './world.js'
import {
  lampIntensity,
  lightDirection,
  lightPalette,
  sceneryLayer,
  sunlight,
  sunlit,
} from './lighting.js'
import { landmarks } from './explore.js'
import { house, villageLots } from './houses.js'
import { reach, volcano, valleys } from './watersheds.js'
import { lavaBed } from './caldera.js'
import { headwaters, riverGLSL } from './headwaters.js'
import { inClearing, islandLife } from './islandLife.js'
import { forest, canopyMaterial } from './trees.js'
import {
  bladeZone,
  coverZone,
  forestCenter,
  needsDetail,
  shadeUnderPlants,
  streamStep,
  trimForest,
} from './vegetation.js'
import { millBank, springBank, springX, springZ } from './cascades.js'
import { bayCliffs, shoal } from './bayCliffs.js'
import { coasts } from './coasts.js'
import { farmsteads } from './farms.js'
import { seabirds } from './seabirds.js'
import { terrainMaterial, scatterZone, slopeField, stoneZone, terrainStart, vineyard } from './biomes.js'
import { basin, dunes, farmland, lakeLevel, lighthouseIslets, oasis } from './relief.js'
import { airfield, lighthouses } from './airfield.js'
import { lighthouseBeam } from './beacon.js'
import { windTurbines } from './windTurbines.js'
import { nearRoute } from './routes.js'
import { groundTransport, stationClearings } from './transport.js'
import { tileQueue } from './tileQueue.js'

const sand = new T.Color('#ffdf9b'),
  stone = new T.Color('#947f72'),
  snow = new T.Color('#f1ffff')
const deep = new T.Color('#0563ad'),
  shallow = new T.Color('#0bdac9')
export function chartColor(y, r, x, z) {
  if (reach(x, z)) return shallow
  const crater = Math.hypot(x - volcano.x, z - volcano.z)
  if (crater < 750 && y > 80) {
    const molten = (y < volcano.level && crater < volcano.lakeRadius) || lavaBed(x - volcano.x, z - volcano.z) > 0.32
    return new T.Color(molten ? 0xff7426 : 0x674356)
  }
  if (y < 0) return deep.clone().lerp(shallow, clamp(1 + y / 120))
  if (r.id === 7 && y === lakeLevel) return shallow
  if (r.id === 1 && dunes(x, z) > 0.4) return sand
  if (r.id === 6) return snow
  if (y < 15) return sand
  if (y > 540 && r.id !== 4 && r.id !== 2) return snow
  return new T.Color(r.grass).lerp(new T.Color(r.rock), clamp(y / 280))
}
const bleached = new T.Color(0xffebcc)
const straw = new T.Color(0xffec6e)
const lawns = regions.map((r) => new T.Color(r.grass))
const ground = sunlit(
  new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, flatShading: true }),
  true,
)
const treeMaterial = canopyMaterial(ground)
const plumeLength = 275
// Leave a full coarse grid cell beyond the plume for interpolation.
const mouthMargin = plumeLength + 65
// Milliseconds per frame for preparing the tiles ahead.
const tileBudget = 1.5
export const ocean = new T.ShaderMaterial({
  uniforms: { ...sunlight, ...seaMirror },
  vertexShader: `
 uniform mat4 coastMatrix;
 varying vec4 mirrorUV;
 attribute float depth;
 attribute vec3 outflow;
 varying vec3 flow;
 varying float h;
 varying vec3 pos;
 void main(){
  pos=position;h=depth;flow=outflow;
  mirrorUV=coastMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
  fragmentShader: `
 ${riverGLSL}
 varying vec3 flow;

 varying float h;
 varying vec3 pos;
 uniform vec2 wind;
 uniform vec3 lunar, wash;
 uniform sampler2D coastImage;
 uniform float coastStrength;
 varying vec4 mirrorUV;
 // Each disc casts its own reflection through twilight. Ripples split
 // the bright core into moving strokes.
 float glitter(vec3 reflected, vec3 source, float spark) {
   float shine=max(0.,dot(reflected,source));
   float broad=pow(shine,32.);
   float trail=pow(shine,170.);
   return (.26+.16*source.y)*broad+(.54+spark)*trail+1.36*trail*trail*trail;
 }
 void main(){
  vec3 view=cameraPosition-pos;
  float d=length(view);
  view/=d;
  vec2 p=pos.xz;
  vec2 sea=p-drift*.48;
  // Metres of water covered by a pixel grow rapidly at grazing angles.
  // Filter each scale before it can alias in both colour and reflections.
  float pixel=length(fwidth(p));
  float ripple=1.-smoothstep(.45,3.,pixel);
  float roll=sin(sea.x*.032+sea.y*.083+time)+sin(sea.y*.09-time*.82+sin(sea.x*.14));
  float swell=roll*(1.-smoothstep(8.,34.,pixel))
    +sin(sea.x*.016-sea.y*.18+time*.66+roll)*(1.-smoothstep(3.,12.,pixel));
  float coast=h+swell*1.24;
  float shoal=smoothstep(-110.,-18.,coast);
  vec3 c=mix(vec3(.009,.127,.395),vec3(.012,.73,.68),shoal);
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
  // Striations of deeper water between the turquoise banks.
  float current=sin(p.x*.012+p.y*.008+1.4*sin(p.y*.023)+.13*swell);
  float streak=sin(p.x*.031-p.y*.017+1.2*current);
  c+=vec3(.005,.053,.039)*(.72*current+.28*streak)+vec3(.003,.011,.013)*swell;
  vec3 caustics=bedLight(p,d,shoal);
  c+=caustics;
  // Broken ribbons of reflected sky, tapering away at the horizon.
  vec2 w=sea*vec2(.083,.41)+vec2(time*.2,sin(sea.x*.28+time)*.29);
  w.x+=hash(vec2(floor(w.y),0.));
  float id=hash(floor(w));
  vec2 shape=abs(fract(w)-.5);
  float stroke=(1.-smoothstep(.29,.51,shape.x+shape.y*shape.y*2.5))*(1.-smoothstep(.2,1.4,pixel));
  float crest=mix(.62*swell,sin(p.y*.67 + sin(p.x*.18+time*.9)*1.7 + time*1.3),ripple);
  float fleck=smoothstep(.67,.96,id)*smoothstep(.18,.84,crest)*stroke;
  fleck+=.17*(1.-ripple)*smoothstep(1.5,2.8,swell);
  c+=vec3(.56,.73,.79)*fleck*(1.-smoothstep(450.,1650.,d));
  // Broken strokes of foam travel with the swell in windy weather.
  float breeze=length(wind);
  if(breeze>2. && d<1600.) {
    float front=sea.y*.49+.55*sin(sea.x*.21)+.4*sin(time*.8+sea.x*.09);
    float cap=ripple*smoothstep(.90,1.,sin(front))*smoothstep(.5,2.2,swell);
    c+=vec3(.53,.59,.58)*cap*smoothstep(2.,9.,breeze)*(1.-smoothstep(580.,1600.,d));
  }
  // Convert depth to approximate distance from shore. Advancing crests
  // spread out across shallow flats and break tightly against cliffs.
  vec3 floorPoint=vec3(p.x,h,p.y);
  vec3 grad=cross(dFdx(floorPoint),dFdy(floorPoint));
  float slope=length(grad.xz)/max(.00001,abs(grad.y));
  float shore=max(0.,-h)/clamp(slope,.19,1.5);
  // The drop beyond a sandbar can look like a shoreline to the depth
  // gradient. Keep breakers on the banks and out of the deeper channel.
  float bank=flow.z-abs(flow.y);
  float fresh=0.;
  if(flow.x > -100. && flow.x < ${plumeLength}. && bank > -16. && flow.z > 0.){
    float eddy=sin(flow.y*.106+.048*flow.x-.74*time+swell*.53);
    float core=smoothstep(.03,.9,bank/flow.z+.038*swell+.045*eddy);
    float reach=mix(42.,${plumeLength}.,core);
    fresh=1.-smoothstep(0.,reach,flow.x);
    fresh*=smoothstep(-100.,-50.,flow.x)*smoothstep(-16.,-4.,bank);
    shore=max(shore,bank*fresh);
  }
  float lace=sin(p.x*.44+p.y*.23+time)+cos(p.y*.37-p.x*.22-time*.74);
  float wave=shore*.34+time*1.42+swell*.59+lace*.18;
  float breaker=smoothstep(.53,.99,cos(wave))*(.71+.14*lace);
  float shoreline=1.-smoothstep(1.,6.,shore+swell+lace*.73);
  float surf=shoreline+breaker*(1.-smoothstep(9.,38.,shore))*(.8+.02*breeze);
  surf*=smoothstep(-31.,-7.,h)*(1.-.78*max(lagoonMask,pool));
  c=waterEdge(c,pos,shore,-h,surf);
  vec3 illumination=lightFilter(pos);
  c*=illumination * mix(vec3(1.),vec3(.08,.105,.26),night);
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

  float chop=ripple*sin(dot(p,vec2(.17,.93))+time*1.6+crest);
  vec3 n=normalize(vec3(swell*.026+.018*chop,1.,chop*.08+.06*crest));
  vec3 reflected=reflect(-view,n);
  float spark=3.4*fleck+.49*stroke;
  float change=smoothstep(.26,.83,night);
  vec3 highlight=vec3(0.);
  if(change<1.){
    vec3 gold=mix(vec3(1.,.95,.75),vec3(1.,.46,.09),dusk);
    highlight=gold*(1.-change)*glitter(reflected,solar,spark);
  }
  if(change>0.) highlight+=vec3(.21,.43,.86)*change*glitter(reflected,lunar,spark);
  c+=highlight*(1.-.93*mirror)*(1.-.98*cloud)*(1.-.83*lagoonMask)*illumination.r;
  if(wash.z>0. && d<420.) {
    vec2 delta=p-planeCenter.xz;
    float along=dot(delta,wash.xy);
    float across=abs(dot(delta,vec2(-wash.y,wash.x)));
    float span=3.+max(0.,along)*.14;
    float fade=wash.z*smoothstep(-6.,1.,along)*(1.-smoothstep(12.,61.,along));
    float ripples=sin(across*6.-along*.91-time*8.+swell);
    float rim=1.-smoothstep(.0,2.6,abs(across-span+.34*ripples));
    c=mix(c,sky*.61,fade*.57*(1.-smoothstep(.4,1.,across/span)));
    c+=skyPearl*fade*rim*(.28+.17*ripples+.22*fleck);
  }
  // Bioluminescence follows the moving whitewater. Broad patches
  // under the crests light up first, then fade into isolated flecks.
  if(night>.05 && shoal>.0 && d<1850.) {
    float colony=sin(.038*p.x+.57*swell)+cos(.053*p.y+.32*lace);
    float plankton=smoothstep(-1.27,1.36,colony)*shoal;
    float shallows=1.-smoothstep(5.,84.,shore);
    float foam=surf*(.13+.4*plankton)+plankton*(.08*shallows+.41*fleck);
    float glow=night*night*(1.-.83*cloud)*(1.-smoothstep(660.,1850.,d));
    c+=vec3(.015,.83,1.)*foam*glow*(1.-polar);
  }
  float beam=beaconLight(pos);
  c+=vec3(.14,.19,.18)*landingLight(pos)*(.6+.4*crest+fleck);
  if (beam>0.) {
    vec3 toLamp=normalize(lantern-pos);
    float glint=pow(max(0.,dot(reflect(-view,n),toLamp)),42.);
    c+=vec3(1.,.73,.34)*beam*(.075+.22*fleck+1.6*glint)*(.85+.15*chop);
  }
  // Match the full river shading at sea level, then let the waves,
  // reflections and light take over from the shallows inward.
  if(fresh>0.) c=mix(c,riverColor(pos,flow,0.,illumination,d,caustics),fresh);
  gl_FragColor=vec4(mix(c,mist,aerialDepth(d,0.)),1.);
  #include <colorspace_fragment>
 }`,
})
// A negative width keeps the interpolated bank outside the channel
// wherever a triangle straddles the limit of the valley survey.
const openSea = [0, 0, -500]
ocean.defaultAttributeValues.outflow = openSea

function geometry({ pos, colors, zones, normals, faces, solids }) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('region', new T.Uint8BufferAttribute(zones, 1))
  g.setIndex(faces)
  g.userData.solids = solids
  const mesh = new T.Mesh(g, terrainMaterial)
  mesh.layers.enable(sceneryLayer)
  mesh.layers.enable(coastLayer)
  return mesh
}
function nearSpring(x, z, padding = 0) {
  return Math.abs(x - springX) < 195 + padding && Math.abs(z - springZ) < 98 + padding
}

function nearMillStream(x, z, padding = 0) {
  const dx = x - hillSites.mill.x, dz = z - hillSites.mill.z
  return dx > -470 - padding && dx < 18 + padding && dz > -72 - padding &&
    dz < 332 + padding && millBank(dx, dz).bank < 21 + padding
}

// Leave clearings for the hilltop buildings, roads and lower stations.
// Apply after drawing the random values so the rest of the tile stays put.
function clearing(x, z, r) {
  if (r.id === 1 && dunes(x, z) > 0.32) return true
  if (r.id === 5 && nearSpring(x, z) && springBank(x, z).bank < 19) return true
  if (r.id === 6 && x > -7680 && x < -6480 && z > -6450 && z < -5400) return true
  if (r.id === 7 && basin(x, z) < 2.2) return true
  if (r.id === 8 && farmland(x, z) > 0.3) return true
  const p = landmarks[r.id],
    dx = x - p.x,
    dz = z - p.z
  switch (p.id) {
    case 'temple':
      return dx * dx + dz * dz < 108 ** 2 || (dx > 84 && dx < 249 && Math.abs(dz - 5) < 39)
    case 'mill':
      return (
        (dx - 16) ** 2 + dz ** 2 < 27 ** 2 ||
        (dx > -86 && dx < 51 && Math.abs(dz - 27) < 17) ||
        nearMillStream(x, z) ||
        (dx > 35 && dx < 230 && Math.abs(dz - 0.4 * dx) < 24)
      )
    case 'stars':
      return dx * dx + dz * dz < 56 ** 2 || (dx > 65 && dx < 258 && Math.abs(dz - 24) < 43)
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
// Query the triangles that were actually drawn, including subdivisions
// along river banks. Only the two hillsides in each grid cell are indexed,
// leaving rocks, trees and skirts to their own collision rules.
function terrainSampler(ix, iz, m, ranges, geometry) {
  const positions = geometry.attributes.position.array, indices = geometry.index.array
  let last = -1
  function sample(x, z, k) {
    const a = indices[k] * 3, b = indices[k + 1] * 3, c = indices[k + 2] * 3
    const x0 = positions[a], z0 = positions[a + 2]
    const bx = positions[b] - x0, bz = positions[b + 2] - z0
    const cx = positions[c] - x0, cz = positions[c + 2] - z0
    const det = bx * cz - bz * cx
    const u = ((x - x0) * cz - (z - z0) * cx) / det
    const v = ((z - z0) * bx - (x - x0) * bz) / det
    if (u >= 0 && v >= 0 && u + v <= 1) {
      last = k
      const y = positions[a + 1]
      return y + u * (positions[b + 1] - y) + v * (positions[c + 1] - y)
    }
  }
  return (x, z) => {
    if (last >= 0) {
      const y = sample(x, z, last)
      if (y !== undefined) return y
    }
    // Jitter moves a vertex by at most 0.285 of a cell.
    const col = (x / L - ix) * m, row = (z / L - iz) * m
    for (let j = Math.max(0, Math.floor(row - 0.285)); j <= Math.min(m - 1, row + 0.285); j++)
      for (let i = Math.max(0, Math.floor(col - 0.285)); i <= Math.min(m - 1, col + 0.285); i++) {
        const start = (j * m + i) * 4
        for (let r = start; r < start + 4; r += 2)
          for (let k = ranges[r]; k < ranges[r + 1]; k += 3) {
            const y = sample(x, z, k)
            if (y !== undefined) return y
          }
      }
    // Triangles entirely below sea level are omitted by the tile builder.
    return -Infinity
  }
}

// Yields between short stretches of work so a build can span several frames.
function* tile(ix, iz, near) {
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
  const benches = []
  for (const { x, z, benches: pads } of Object.values(hillSites)) {
    for (const [dx, , dz, r] of pads)
      if (Math.abs(x + dx - (ix + 0.5) * L) < L && Math.abs(z + dz - (iz + 0.5) * L) < L)
        benches.push([x + dx, z + dz, r + 75])
  }
  function nearBench(x, z, padding = 0) {
    for (const [cx, cz, r] of benches)
      if ((x - cx) ** 2 + (z - cz) ** 2 < (r + padding) ** 2) return true
    return false
  }
  const volcanic = Math.abs((ix + 0.5) * L - volcano.x) < L && Math.abs((iz + 0.5) * L - volcano.z) < L
  const root = new T.Group(),
    m = fine ? 96 : near ? 48 : channel ? 40 : 16,
    spacing = L / m,
    rng = random(ix * 1193 + iz * 10037 + 53)
  const faces = [],
    pos = [],
    colors = [],
    normals = [],
    zones = [],
    solids = []
  // Only coastal tiles within reach of an outflow need channel coordinates.
  const outlet = valleys.some(
    ({ mouth }) =>
      Math.abs(mouth.x - (ix + 0.5) * L) < L / 2 + mouthMargin &&
      Math.abs(mouth.z - (iz + 0.5) * L) < L / 2 + mouthMargin,
  )
  const outflow = [],
    water = [],
    depth = [],
    index = [],
    grid = []
  const ranges = near && new Uint32Array(m * m * 4)
  const slopeAt = slopeField(ix * L, iz * L, L)
  // Resolve the steep banks and flat foundations that are narrower
  // than the shared slope lattice. Blend back into it at the outskirts.
  function terrainNormal(x, z) {
    const broad = slopeAt(x, z)
    if (!nearBench(x, z) && !nearSpring(x, z) && !nearMillStream(x, z)) return broad
    const local = new T.Vector3(height(x - 4, z) - height(x + 4, z), 8, height(x, z - 4) - height(x, z + 4))
    const interior = nearBench(x, z, -30) || nearSpring(x, z, -30) || nearMillStream(x, z, -10)
    return local.normalize().lerp(broad, interior ? 0 : 0.5).normalize()
  }
  const ab = new T.Vector3(),
    ac = new T.Vector3(),
    origin = new T.Vector3()
  function tri(a, b, c, color, zone = 0) {
    // Share smooth hillside and rock vertices across adjacent triangles.
    // Keep sharp edges, different paints and biome boundaries separate.
    const smooth = zone >= terrainStart || (a.normal && b.normal && c.normal)
    if (!smooth) {
      origin.fromArray(a)
      ab.fromArray(b).sub(origin).cross(ac.fromArray(c).sub(origin)).normalize()
    }
    for (const p of [a, b, c]) {
      if (smooth && p.zone === zone && p.paint === color) {
        faces.push(p.vertex)
        continue
      }
      if (smooth) {
        p.normal ??= terrainNormal(p[0], p[2])
        p.zone = zone
        p.paint = color
        p.vertex = zones.length
      }
      const n = smooth ? p.normal : ab
      faces.push(zones.length)
      pos.push(...p)
      zones.push(p.bends ? bladeZone + 1 : zone)
      normals.push(n.x, n.y, n.z)
      const tint = p.tint ?? color
      colors.push(tint.r, tint.g, tint.b)
    }
  }
  // Resolve the broken rim more finely than the foot. The skirts
  // follow exactly the same splits so they never protrude above a gully.
  function volcanicEdge(x, z, length2) {
    if (!volcanic) return false
    const r2 = (x - volcano.x) ** 2 + (z - volcano.z) ** 2
    const step = r2 < 340 ** 2 ? 12 : 23
    return r2 < 705 ** 2 && length2 > (near ? step : 2 * step) ** 2
  }
  function siteEdge(x, z, length2, pad = Math.sqrt(length2) / 2) {
    return (length2 > (near ? 4 : 10) ** 2 && nearMillStream(x, z, pad)) ||
      (length2 > (near ? 5 : 13) ** 2 && nearSpring(x, z, pad)) ||
      (length2 > (near ? 9 : 20) ** 2 && nearBench(x, z, pad))
  }
  // Neighbouring triangles make the same midpoint decision, so the
  // cut has no seams along graded shoulders, rivers or the caldera.
  function hillside(a, b, c, color, zone) {
    // Stop thin slivers on the boundary of a refinement band.
    const area = Math.abs((a[0] - c[0]) * (b[2] - c[2]) - (a[2] - c[2]) * (b[0] - c[0]))
    if (area < 4) return tri(a, b, c, color, zone)
    // The animals follow the height field all the way to the meadow rim.
    // Refine intersecting triangles even when their centres lie outside.
    let longest = 4 * 4,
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
      const padding = Math.sqrt(length2) / 2
      if (
        volcanicEdge(x, z, length2) ||
        siteEdge(x, z, length2, padding) ||
        inClearing(x, z, padding) ||
        (length2 > 8 * 8 &&
          (nearLight(x, z, padding) || (channel && reach(x, z, 33 + padding)) || corridor(x, z, 10 + padding)))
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
  // A chipped shoulder over a buried foot. Small scree and bushes
  // share a single apex. Large stones have a tilted, broken cap.
  const stones = []
  if (near) root.userData.stones = stones
  const chip = random(ix * 137 + iz * 8353 + 56)
  function rock(x, y, z, r, color, solid = true, zone = stoneZone) {
    const start = faces.length
    const count = solid ? 5 : 4
    const angle = chip() * Math.PI * 2
    const tilt = chip() * 0.34 - 0.17
    const rim = [],
      cap = [],
      base = []
    const width = 0.44 + angle * 0.034
    for (let i = 0; i < count; i++) {
      const a = angle + ((i + 0.23 * chip()) * Math.PI * 2) / count
      const dx = Math.cos(a),
        dz = -Math.sin(a)
      const radius = (0.88 + 0.2 * chip()) * r
      const p = [x + radius * dx, y + (0.29 * chip() - 0.15) * r, z + radius * dz * 0.83]
      p.normal = new T.Vector3(dx, -0.15, dz).normalize()
      rim.push(p)
      if (solid) {
        const toe = [x + dx * radius * 0.69, y - r * (0.63 + 0.16 * dx), z + dz * radius * 0.62]
        toe.normal = new T.Vector3(dx, -0.89, dz).normalize()
        toe.tint = color.clone().multiplyScalar(0.56)
        base.push(toe)
        const bevel = width + 0.27 * (chip() - 0.5)
        const q = [
          x + (dx * bevel + 0.09) * r,
          y + (0.66 + tilt * dx + 0.13 * chip()) * r,
          z + dz * bevel * r * 0.78,
        ]
        q.normal = new T.Vector3(dx * 0.64 - tilt, 1, dz * 0.64).normalize()
        q.tint = color.clone().lerp(bleached, 0.08 + 0.12 * chip())
        cap.push(q)
      }
    }
    if (!solid) {
      const peak = [x + 0.15 * r, y + 0.72 * r, z]
      peak.normal = new T.Vector3(0, 1, 0)
      peak.tint = color.clone().multiplyScalar(1.41)
      const foot = [x, y - r, z]
      foot.normal = new T.Vector3(0, -1, 0)
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count
        tri(rim[j], rim[i], foot, color, zone)
        tri(rim[i], rim[j], peak, color, zone)
      }
      return
    }
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count
      tri(base[i], base[j], rim[i], color, zone)
      tri(rim[i], base[j], rim[j], color, zone)
      tri(rim[i], rim[j], cap[i], color, zone)
      tri(cap[i], rim[j], cap[j], color, zone)
    }
    for (let i = 2; i < count; i++) {
      tri(cap[0], cap[i - 1], cap[i], color, zone)
      tri(base[0], base[i], base[i - 1], color, zone)
    }
    stones.push(x, z, 1.85 * r)
    solids.push([start, faces.length, 'Rock'])
  }
  // Anchor each clump to the actual triangle plane. Independent seeds
  // keep a change in grass density from moving trees or houses.
  const scatter = random(ix * 6703 + iz * 9013 + 361)
  function cover(x, y, z, n, r, zone, anchor) {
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
    const stoneTint = zone === 4 ? 0xbb5831 : zone === 11 ? 0x624450 : r.id === 6 ? 0x98bcd4 : 0x697780
    const foliage = reeds ? 0x90ae38 : dry ? 0xc5a047 : shrubs ? 0x4b923c : 0x91c32c
    const tint = new T.Color(stone ? stoneTint : foliage)
    const count = stone ? 5 : shrubs ? 3 : 9
    const size = stone ? 3 + scatter() * 5 : shrubs ? 2.4 + scatter() * 2 : reeds ? 3.7 : 2.1
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + (stone ? 0 : x * 0.273),
        dx = Math.cos(a) * i * size * 0.37,
        dz = Math.sin(a) * i * size * 0.27
      const px = x + dx,
        pz = z + dz,
        py = y - (dx * n.x + dz * n.z) / n.y
      const s = (size * (0.8 + 0.5 * scatter())) / (1 + i * (stone ? 0.69 : 0.085))
      const c = tint.clone().multiplyScalar(0.76 + scatter() * 0.57)
      // Subdivision can put the centre of a cliff face metres above the
      // final surface. Its original vertices always stay on the rock.
      if (zone === 11) {
        const [ax, ay, az] = anchor
        if (!i && ay > 12 && lavaBed(ax - volcano.x, az - volcano.z) < 0.36)
          rock(ax, ay, az, s, c, s > 3)
        continue
      }
      if (stone || shrubs) rock(px, py + 0.16 * s, pz, s, c, stone && s > 3, shrubs ? coverZone : stoneZone)
      else {
        // A splayed pair of blades with one shared root. Only the
        // upright tips catch the wind and the warm skylight.
        const root = [px, py - 0.12, pz]
        root.normal = n
        root.tint = c.clone().multiplyScalar(0.42)
        for (const side of [-1, 1]) {
          const u = a + side * 0.85
          const dx = Math.cos(u),
            dz = Math.sin(u)
          const edge = [px + 0.39 * dz, py - 0.17, pz - 0.39 * dx]
          edge.normal = n
          const tip = [px + s * (0.47 * dx + 0.18), py + s * (0.8 + side * 0.12), pz + s * 0.47 * dz]
          tip.normal = new T.Vector3(0, 1, 0)
          tip.tint = c.clone().lerp(straw, 0.62)
          tip.bends = true
          tri(root, edge, tip, c, bladeZone)
        }
      }
    }
  }
  const lots = near ? villageLots(ix, iz, L) : []
  const trees = forest(treeMaterial)
  const plants = random(ix * 8317 + iz * 7949 + 7)
  const detail = random(ix * 31337 + iz * 9151 + 704)
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= m; i++) {
      if (i % 12 === 0) yield
      const edge = i === 0 || j === 0 || i === m || j === m
      let x = ix * L + (i + (edge ? 0 : rng() * 0.57 - 0.285)) * spacing,
        z = iz * L + (j + (edge ? 0 : rng() * 0.57 - 0.285)) * spacing
      let h = height(x, z)
      grid.push([x, h, z])
      water.push(x, 0, z)
      depth.push(ix === 0 && iz === -1 ? shoal(x, z, h) : h)
      if (outlet) {
        const s = reach(x, z, mouthMargin)
        if (s) outflow.push(s.d - s.v.mouth.d, s.offset, s.width)
        else outflow.push(...openSea)
      }
      let k = grid.length - 1
      if (i && j) {
        const cell = [
          [k - m - 2, k - 1, k - m - 1],
          [k - 1, k, k - m - 1],
        ]
        for (const face of cell) {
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
          if (near) cover(cx, y, cz, normal, r, zone, a)
          // Preserve the original terrain jitter sequence for tree placement.
          if (!(y < 14 && slope > 0.76)) rng()
          rng()
          const range = ((j - 1) * m + i - 1) * 4 + (face === cell[0] ? 0 : 2)
          if (near) ranges[range] = faces.length
          const code = terrainStart + r.id
          if (
            nearMillStream(cx, cz, spacing * 1.5) ||
            nearSpring(cx, cz, spacing * 1.5) ||
            nearBench(cx, cz, spacing * 1.5) ||
            (volcanic && Math.hypot(cx - volcano.x, cz - volcano.z) < 705 + 2 * spacing) ||
            nearLight(cx, cz, 2 * spacing) ||
            (near &&
              (inClearing(cx, cz, spacing * 1.5) || corridor(cx, cz, 63) || (channel && reach(cx, cz, 80))))
          )
            hillside(a, b, c, color, code)
          else tri(a, b, c, color, code)
          if (near) ranges[range + 1] = faces.length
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

  if (ix === 0 && iz === -1) {
    let start = faces.length
    yield* bayCliffs(tri, near && trees, lawns[0], (name) => {
      solids.push([start, faces.length, name])
      start = faces.length
    })
    yield
  }
  // The temple precinct is above the usual tree limit. Group the
  // canopy on the shoulders between its four processional stairs.
  const contains = (x, z) => Math.floor(x / L) === ix && Math.floor(z / L) === iz
  if (near && contains(hillSites.temple.x, hillSites.temple.z)) {
    const rng = random(8590)
    const site = hillSites.temple
    for (let i = 0; i < 68; i++) {
      const a = Math.PI * (0.25 + Math.floor(i / 17) * 0.5) + (rng() - 0.5) * 0.79
      const r = 97 + rng() * 65
      const x = site.x + Math.sin(a) * r, z = site.z + Math.cos(a) * r
      trees.plant(x, height(x, z), z, 9 + 15 * rng(), 2, rng())
    }
  }
  // Carry the island's scree and spruce down the edges of the cascades.
  // Place the smaller rocks against the surveyed bank, clear of the bridges.
  const mill = hillSites.mill
  if (near && (contains(mill.x, mill.z - 63) || contains(mill.x, mill.z + 332))) {
    const rng = random(4398)
    const slate = new T.Color(0x61767b)
    for (let i = 0; i < 450; i++) {
      const dx = i < 340 ? -115 + 119 * rng() : -425 + 320 * rng()
      const dz = i < 340 ? -63 + rng() * 290 : 167 + (-dx - 130) * 0.42 + 63 * (rng() - 0.5)
      const x = mill.x + dx, z = mill.z + dz
      const size = 3 + 8 * rng()
      const tint = rng()
      if (!contains(x, z) || Math.abs(dz - 30) < 7) continue
      const { bank } = millBank(dx, dz)
      if (bank < -1 || bank > 19) continue
      const y = height(x, z)
      if (bank < 8) rock(x, y - size * 0.28, z, size, slate)
      else if (tint < 0.37 && dx < -19) trees.plant(x, y, z, 8 + size, 5, tint)
    }
  }
  const stacks = []
  for (const lot of lots) {
    yield
    const start = faces.length
    house(tri, lot, height, stacks)
    solids.push([start, faces.length, 'Cabin'])
  }
  if (stacks.length) root.add(chimneySmoke(stacks))
  yield
  // Skirts close cracks at changes in terrain detail.
  function skirt(a, b) {
    const x = (a[0] + b[0]) / 2, z = (a[2] + b[2]) / 2
    const length2 = (a[0] - b[0]) ** 2 + (a[2] - b[2]) ** 2
    if (volcanicEdge(x, z, length2) || siteEdge(x, z, length2)) {
      const mid = [x, height(x, z), z]
      skirt(a, mid)
      skirt(mid, b)
    } else if (Math.max(a[1], b[1]) > 0) {
      const c = [a[0], a[1] - 115, a[2]], d = [b[0], b[1] - 115, b[2]]
      const code = volcanic && (x - volcano.x) ** 2 + (z - volcano.z) ** 2 < 705 ** 2
        ? terrainStart + regionAt(x, z).id
        : 0
      tri(a, b, c, stone, code)
      tri(c, b, d, stone, code)
    }
  }
  for (let i = 0; i < m; i++)
    for (let [k, step] of [
      [i, 1],
      [m * (m + 1) + i, 1],
      [i * (m + 1), m + 1],
      [i * (m + 1) + m, m + 1],
    ]) skirt(grid[k], grid[k + step])
  yield
  if (faces.length) {
    const mesh = geometry({ pos, colors, normals, zones, faces, solids })
    if (near) root.terrain = terrainSampler(ix, iz, m, ranges, mesh.geometry)
    root.add(mesh)
  }
  yield
  const stops = stationClearings.filter(({ x, z }) =>
    Math.abs(x - (ix + 0.5) * L) < L / 2 + 100 && Math.abs(z - (iz + 0.5) * L) < L / 2 + 100)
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
      stops.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < p.radius ** 2) ||
      lots.some((p) => p.water && (p.x - x) ** 2 + (p.z - z) ** 2 < 19 ** 2),
  )
  const sea = new T.BufferGeometry()
  sea.setAttribute('position', new T.Float32BufferAttribute(water, 3))
  sea.setAttribute('depth', new T.Float32BufferAttribute(depth, 1))
  if (outlet) sea.setAttribute('outflow', new T.Float32BufferAttribute(outflow, 3))
  sea.setIndex(index)
  root.add(new T.Mesh(sea, ocean))
  return root
}
export function landscape(scene, boats) {
  scene.fog = new T.Fog('#abdafa', 560, 7050)
  const skyLight = new T.HemisphereLight(0xe2f5ff, 0xb2cde5, 2.03)
  scene.add(skyLight)
  const sun = new T.DirectionalLight(0xffedcb, 2.58)
  scene.add(sun)
  const blue = new T.Color('#abdafa'),
    peach = new T.Color('#ffba9b'),
    ice = new T.Color('#e3f6ff')
  const midnight = new T.Color(0x435888),
    rainCloud = new T.Color(0x8ea5bc)
  const moonlight = new T.Color(0x99bcff),
    nightFill = new T.Color(0x90acfa),
    nightGround = new T.Color(0x49537c)
  const sky = skyDome()
  scene.add(sky)
  const cloudCover = cloudLayer(scene)
  const riverSolids = headwaters(scene)
  const coastalSolids = coasts(scene, terrainMaterial)
  const farmSolids = farmsteads(scene)
  const transport = groundTransport(scene)
  const life = islandLife(scene, boats)
  const gulls = seabirds(scene, ground)
  const bases = fields.map(airfield)
  const towers = lighthouses()
  const sweep = lighthouseBeam(scene, towers)
  scene.add(...bases, ...towers)
  const turbines = windTurbines(scene)
  const tiles = new Map()
  const lastStream = new T.Vector2(Infinity, Infinity)
  let lastFront
  const queue = tileQueue(tile)
  const prepareAhead = () => queue.work(tileBudget)
  const heading = new T.Vector3()
  function getTile(i, j, near) {
    const key = i + '/' + j + '/' + near
    if (!tiles.has(key)) {
      const mesh = queue.take(i, j, near)
      scene.add(mesh)
      tiles.set(key, mesh)
    }
    return tiles.get(key)
  }
  // Beyond the rain front even the highest terrain is fully obscured
  // (see aerialDepth). Keep the distant mesh there and let plan queue
  // the detailed tiles for the cut back to the clear launch sky.
  function tilesAround(x, z, loaded = tiles, rainFront) {
    const range = rainFront && Math.max(...rainFront) / .76
    const cx = Math.floor(x / L),
      cz = Math.floor(z / L)
    const list = []
    for (let i = cx - 5; i <= cx + 5; i++)
      for (let j = cz - 5; j <= cz + 5; j++) {
        if (Math.hypot(i - cx, j - cz) > 5.75) continue
        list.push([i, j, needsDetail(x, z, i, j, L, loaded.has(i + '/' + j + '/true'), range)])
      }
    return list
  }
  // Look along the camera's course since the last check, then to each side.
  function prepare(x, z, dx, dz) {
    const wanted = []
    for (const turn of [0, -0.7, 0.7]) {
      const c = Math.cos(turn),
        s = Math.sin(turn)
      for (let ahead = 1; ahead <= 8; ahead++) {
        const reach = ahead * streamStep
        for (const place of tilesAround(x + reach * (c * dx - s * dz), z + reach * (s * dx + c * dz)))
          if (!tiles.has(place.join('/'))) wanted.push(place)
      }
    }
    queue.expect(wanted)
  }
  // The first lens can be a whole island away from the menu. Start
  // those tiles in camera order while the chapter title covers the world.
  update.prime = ({ x, z }, rainFront) => {
    queue.expect(tilesAround(x, z, tiles, rainFront).filter(place => !tiles.has(place.join('/'))))
  }
  update.work = budget => {
    queue.work(budget)
    return queue.pending
  }
  // A cut can be kilometres away in any direction. Follow the known path
  // instead of extrapolating, including the normal detail retention margin.
  update.plan = (path, first) => {
    let loaded = tiles
    const wanted = []
    for (const { x, z, rainFront } of path) {
      const next = new Set()
      for (const place of tilesAround(x, z, loaded, rainFront)) {
        const key = place.join('/')
        if (!loaded.has(key)) wanted.push(place)
        next.add(key)
      }
      loaded = next
    }
    queue.expect(wanted)
    if (first) transport.prepare(path)
  }
  function update(camera, t, weather, flightTime = t, trafficTime = flightTime, passes, run, intro) {
    const { twilight, night, cloud, mist, rain } = weather
    const { x, z } = camera.position
    const dusk = Math.max(twilight, 0.55 * clamp((x - 2400) / 2300) * clamp((3400 - z) / 1800))
    const frost = clamp((-z - 2400) / 2300) * clamp((-x - 2400) / 2300)
    const haze = clamp((-x - 2550) / 2300) * clamp((3500 - Math.abs(z)) / 1600)
    sunlight.night.value = night
    sunlight.cloud.value = cloud
    sunlight.rain.value = rain
    sunlight.wetness.value = weather.wetness
    sunlight.lamps.value = lampIntensity(weather)
    sunlight.dusk.value = dusk
    sunlight.frost.value = frost
    sunlight.haze.value = haze
    scene.fog.color.copy(blue).lerp(ice, frost).lerp(peach, dusk).lerp(rainCloud, cloud).lerp(midnight, night)
    scene.fog.far = weather.visibility ?? (7050 - haze * 3600) * (1 - mist) + 1420 * mist
    const immersion = cloudCover(camera.position, trafficTime, weather)
    update.strike = cloudCover.strike
    sunlight.immersion.value = immersion
    scene.fog.far = 1 / ((1 - immersion) / scene.fog.far + immersion / 430)
    scene.fog.near = scene.fog.far * 0.08
    sunlight.mist.value.copy(scene.fog.color)
    sunlight.visibility.value = scene.fog.far
    sweep.update(camera, t, weather)
    lightPalette(dusk, night)
    const shadow = weather.ash || 0
    if (shadow) {
      sunlight.skyShade.value.multiplyScalar(1 - 0.57 * shadow)
      sunlight.skyPearl.value.multiplyScalar(1 - 0.45 * shadow)
      sunlight.skyBeam.value.g *= 1 - 0.39 * shadow
      sunlight.skyBeam.value.b *= 1 - 0.54 * shadow
    }
    skyLight.color
      .set(0xe0f2ff)
      .lerp(sunlight.skyPearl.value, 0.45)
      .lerp(sunlight.skyShade.value, 0.13)
      .lerp(nightFill, night)
    skyLight.groundColor.set(0x98b8e4).lerp(sunlight.skyShade.value, 0.43).lerp(nightGround, night)
    skyLight.intensity = sunlight.flash.value + (1.85 - night * .94) * (1 - 0.22 * cloud)
    lightDirection(weather, sun.position, sunlight.solar.value, sunlight.lunar.value)
    sunlight.sunDir.value.copy(sun.position)
    sun.color.copy(sunlight.skyBeam.value)
    sun.color
      .multiplyScalar(1 / Math.max(0.001, sun.color.r, sun.color.b))
      .lerp(sunlight.skyPearl.value, 0.32 * dusk)
      .lerp(moonlight, night)
    sun.intensity = (1 - 0.62 * shadow) * (3.18 - 2.13 * night) * (1 - 0.84 * cloud)
    sky.position.copy(camera.position)
    sunlight.drift.value.set(weather.driftX, weather.driftZ)
    sunlight.wind.value.set(weather.windX, weather.windZ)
    sunlight.time.value = t
    gulls(camera, t, weather, trafficTime, passes, run)
    life.update(camera.position, trafficTime, passes)
    transport.update(camera.position, trafficTime, weather)
    turbines.forEach(({ spin }) => spin(flightTime, weather))
    bases.forEach((b) => {
      b.visible = b.position.distanceTo(camera.position) < 3600
      if (b.visible) b.update(weather, trafficTime)
    })
    forestCenter.value.set(x, z)
    const front = intro?.shot.rainFront
    // A cut can clear the rain without crossing a streaming boundary.
    const moved = front === lastFront ? lastStream.distanceTo(forestCenter.value) : Infinity
    lastFront = front
    if (moved < streamStep) return prepareAhead
    // After a respawn there is no course yet. Go by where the camera points.
    const jumped = moved > 4 * streamStep
    const course = jumped
      ? camera.getWorldDirection(heading).setY(0).normalize()
      : heading.set(x - lastStream.x, 0, z - lastStream.y).divideScalar(moved)
    lastStream.copy(forestCenter.value)
    const keep = new Set()
    for (const [i, j, near] of tilesAround(x, z, tiles, front)) {
      keep.add(i + '/' + j + '/' + near)
      const tile = getTile(i, j, near)
      if (near) for (const part of tile.children) if (part.isInstancedMesh) trimForest(part, x, z)
    }
    for (let [key, g] of tiles)
      if (!keep.has(key)) {
        scene.remove(g)
        g.children.forEach((m) => (m.isInstancedMesh ? m.dispose() : m.geometry.dispose()))
        // Release GPU buffers but keep the geometry if another shot needs it.
        if (intro) queue.reuse(key, g)
        tiles.delete(key)
      }
    shadeUnderPlants(x, z, tiles.values())
    if (!intro) prepare(x, z, course.x, course.z)
  }
  update.clouds = cloudCover.render
  update.trains = transport.trains
  update.warm = transport.warm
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
      if (sky) base.update(sky, s.time + (s.parkedTime || 0))
      base.visible = true
      visit(base, 'Airfield')
    }
    for (const tower of towers) if (tower.position.distanceToSquared(s) < 130 ** 2) visit(tower, 'Lighthouse')
    for (const { tower, spin } of turbines) {
      if (tower.position.distanceToSquared(s) > 125 ** 2) continue
      spin(s.time, sky)
      visit(tower, 'Wind turbine')
    }
  }
  update.solids.terrain = (x, z) => {
    const tile = getTile(Math.floor(x / L), Math.floor(z / L), true)
    return tile.terrain?.(x, z) ?? -Infinity
  }
  return update
}
