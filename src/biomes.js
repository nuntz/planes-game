import * as T from 'three'
import { sunlit, sunlight, waterEdgeGLSL } from './lighting.js'
import { volcano } from './watersheds.js'
import { basaltGLSL, lavaMap, dormant } from './lava.js'
import { basin, dunes, farmland, lakeLevel } from './relief.js'
import { height, regions } from './world.js'
import { brushMap } from './brushes.js'
import { bladeZone, coverZone, groundShade, shadeOrigin, vegetationShader } from './vegetation.js'

// A shared 31.25 m lattice limits height evaluations on the highly subdivided
// riverbanks. Adjacent tiles sample the same slope on both sides of a seam.
export function slopeField(left, top, size, sample = height) {
  const cells = 48,
    step = size / cells
  const values = new Float32Array((cells + 3) ** 2).fill(NaN)
  function at(i, j) {
    const k = (j + 1) * (cells + 3) + i + 1
    if (Number.isNaN(values[k])) values[k] = sample(left + i * step, top + j * step)
    return values[k]
  }
  const normals = []
  function slope(i, j) {
    const k = j * (cells + 1) + i
    return (normals[k] ??= new T.Vector3(at(i - 1, j) - at(i + 1, j), 2 * step, at(i, j - 1) - at(i, j + 1)))
  }
  const row = new T.Vector3()
  return (x, z) => {
    const u = (x - left) / step,
      v = (z - top) / step
    const i = Math.min(cells - 1, Math.floor(u)),
      j = Math.min(cells - 1, Math.floor(v))
    row.lerpVectors(slope(i, j + 1), slope(i + 1, j + 1), u - i)
    return new T.Vector3()
      .lerpVectors(slope(i, j), slope(i + 1, j), u - i)
      .lerp(row, v - j)
      .normalize()
  }
}

// Lower codes identify authored geometry sharing the terrain draw.
export const stoneZone = 14
export const terrainStart = 20
export const rocks = regions.map((r) => new T.Color(r.rock))
// The headland shares Azure Bay's meadow, but it exposes chalk on
// steep slopes. The sea mirror reads the same rock palette.
export const chalkTop = terrainStart + rocks.length
export const chalk = new T.Color(0xf5e6c9)
rocks.push(chalk)
const terrainGLSL = `
  flat varying float surfaceCode;
  varying vec3 hillNormal;
  uniform vec3 rocks[${rocks.length}];
  uniform sampler2D brushMap, groundShade;
  uniform vec2 shadeOrigin, treeWind;
  // Vertical bedding wraps around outcrops, with a separate projection
  // on their crowns. Two scales break up the joints into chipped facets.
  vec3 weatherStone(vec3 p, vec3 n) {
    vec3 w=n*n;
    vec3 q=p*vec3(.029,.043,.029);
    q.y+=.14*q.x+.096*q.z;
    vec4 coarse=texture2D(brushMap,q.zy)*w.x+
                texture2D(brushMap,q.xz)*w.y+
                texture2D(brushMap,q.xy)*w.z;
    vec4 chips=texture2D(brushMap,(q.xz+vec2(.38,.86)*q.y)*3.17);
    float seam=smoothstep(.88,.985,sin(q.y*43.+coarse.r*2.+chips.r*.64));
    float face=(coarse.b-.52)*.91+(chips.b-.52)*.52+(coarse.r-.5)*.34;
    return vec3(1.)+vec3(1.23,1.,.79)*face+vec3(.23,.17,.1)*seam;
  }
`
function biomeMaterial() {
  const material = sunlit(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), true)
  material.defines.TERRAIN = 1
  const lightSurface = material.onBeforeCompile
  material.onBeforeCompile = (shader) => {
    lightSurface(shader)
    vegetationShader(shader, sunlight)
    Object.assign(shader.uniforms, { brushMap, groundShade, shadeOrigin, lavaMap, dormant })
    shader.uniforms.rocks = { value: rocks }
    shader.vertexShader =
      'flat varying float surfaceCode; varying vec3 hillNormal;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nsurfaceCode=region; hillNormal=normal;',
      )
    shader.fragmentShader =
      terrainGLSL +
      shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${waterEdgeGLSL}\n${basaltGLSL}`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        vec2 land = sunPosition.xz;
        float h = sunPosition.y;
        float zone = surfaceCode;
        vec3 hill=normalize(hillNormal);
        float slope = hill.y;
        float range=distance(cameraPosition,sunPosition);
        vec3 incandescence=vec3(0.);
        float petals=0.;
        float cropMask=1., vineyardMask=1., lakeMask=1.;
        if(surfaceCode>=${terrainStart}.) {
          float id=surfaceCode-${terrainStart}.;
          zone=0.;
          vec3 grass=diffuseColor.rgb;
          vec3 rock=rocks[int(id)];
          if(surfaceCode==${chalkTop}.) id=0.;
          vec2 p=land+vec2(.21,.47)*h;
          float patchiness=.5*sin(p.x*.026+p.y*.034)+.5*cos(p.y*.055-p.x*.013);
          // One wash per scale. Mip filtering blends the individual
          // grass strokes into swathes of colour at cruising altitude.
          float nearby=1.-smoothstep(550.,1550.,range);
          float fold=texture2D(brushMap,p*.00117+patchiness*.032).r-.5;
          vec4 swath=texture2D(brushMap,p*.0061+fold*.037);
          float detail=swath.r-.5;
          float tuft=swath.g-.53;
          if (rich && range<1550.) {
            vec4 blades=texture2D(brushMap,land*.032+vec2(.071,.023)*detail);
            detail+=.48*(blades.r-.5)*nearby;
            tuft+=nearby*(blades.g-.53)*1.45;
            petals=smoothstep(.72,.96,blades.g)*nearby;
          }
          float up=slope+.051*patchiness+.091*fold+.086*detail;
          if(id==0. || id==2. || id==5. || id==7. || id==8.) {
            float lush=smoothstep(-.5,.4,fold+.21*patchiness);
            grass*=mix(vec3(.39,.72,1.23),vec3(1.14,1.07,.86),lush);
            float crag=smoothstep(.55,.78,1.-up+.26*fold+.11*detail);
            if(surfaceCode!=${chalkTop}.) rock=mix(rock,vec3(.22,.256,.29)*(.87+.37*patchiness),.37+.63*crag);
          }
          float meadow=smoothstep(.59,.91,up)*(1.-smoothstep(290.,505.,h));
          float beach=(1.-smoothstep(7.,id==3.?26.:20.,h+patchiness*2.+detail*3.))*smoothstep(.53,.87,up);
          float snowLine=id==7.?485.+22.*sin(land.x/43.+land.y/56.):566.;
          float snow=smoothstep(snowLine-45.,snowLine+33.,h+patchiness*24.+detail*38.)*smoothstep(.17,.53,up);
          vec3 sand=id==3.?vec3(1.,.88,.52):vec3(1.,.735,.345);
          // The cloud forest extends to the high temple court.
          if(id==2.) {
            meadow=smoothstep(.51,.92,up);
            snow=0.;
          }
          if(id==6.) {
            rock=vec3(.2,.48,.73);
            snow=smoothstep(.39,.93,up);
            beach=0.;
          }
          if(id==7.) rock=mix(rock,vec3(.28,.37,.49),smoothstep(260.,510.,h));
          if (id!=6. && id!=4. && id!=1.) {
            float gust=sin(dot(land,vec2(.083,.14))+detail*3.+time*1.74);
            float sheen=smoothstep(.55,1.,gust)*(.5+.49*patchiness)*min(1.,length(treeWind)*.21);
            grass*=vec3(.92,.96,1.)+vec3(.85,.5,.29)*(tuft+.47*detail+.19*sheen);
            grass+=vec3(.16,.16,.036)*smoothstep(.15,.68,tuft+.4*detail);
          }
          if (rich && meadow<1. && range<1550.)
            rock*=mix(vec3(1.),weatherStone(sunPosition*.32,hill),nearby);
          vec3 base=mix(rock,grass,meadow);
          base*=1.+.16*fold;
          base=mix(base,sand,beach);
          base=mix(base,vec3(.87,.97,1.),snow);
          float crater=length(land-vec2(${volcano.x}.,${volcano.z}.));
          if(crater<950. && h>9.) {
            zone=11.;
            vec3 facet=normalize(cross(dFdx(sunPosition),dFdy(sunPosition)));
            hill=normalize(mix(hill,facet,.54));
            vec3 basaltColor=basalt(sunPosition,hill,incandescence);
            if(rich && range<1550.) basaltColor*=mix(vec3(1.),weatherStone(sunPosition*.65,hill),nearby);
            base=mix(base,basaltColor,smoothstep(30.,216.,h+46.*fold)*(1.-smoothstep(810.,950.,crater)));
          } else if(id==1.) {
            float dunes=min(min((land.x-3250.)/500.,(5520.-land.x)/440.),(1770.-abs(land.y))/540.);
            if(dunes>.1) {
              zone=1.;
              float u=(land.x-4540.)/128.;
              float r=length(vec2(u,(land.y-70.+37.*sin(3.*u))/201.))+.06*cos(land.x/24.+land.y/40.);
              vec3 clay=mix(vec3(.73,.164,.042),vec3(1.,.5,.088),smoothstep(.61,.94,up));
              clay=mix(clay,vec3(1.,.79,.45),smoothstep(95.,216.,h));
              clay=mix(clay,vec3(.25,.62,.046),1.-smoothstep(1.26,1.56,r));
              clay=mix(clay,sand,1.-smoothstep(1.03,1.15,r));
              base=mix(base,clay,smoothstep(.1,.42,dunes));
            }
          } else if(id==2.) {
            zone=2.;
          } else if(id==4.) {
            base=mix(base,mix(vec3(.63,.064,.032),vec3(1.,.47,.108),smoothstep(.55,.95,up)),smoothstep(8.,24.,h));
            zone=4.;
          } else if(id==7. && abs(h-${lakeLevel}.)<8. && length((land-vec2(-1350.,-5810.))/vec2(309.,143.))<1.4) {
            // Follow the scalloped rim of the glacial bowl in relief.js.
            float u=(land.x+1350.)/309.;
            float v=(land.y+5810.+34.*sin(4.*u))/143.;
            float basin=length(vec2(u,v))+.06*sin(land.y*.046+land.x*.022);
            float bank=max(0.,1.-basin)*143.;
            lakeMask=(1.-smoothstep(.96,1.04,basin))*(1.-smoothstep(.25,8.,abs(h-${lakeLevel}.)));
            vec3 pool=mix(vec3(.004,.106,.31),vec3(.005,.76,.68),smoothstep(.38,1.,basin));
            base=mix(base,waterEdge(pool,sunPosition,bank,bank*.33,0.),lakeMask);
            zone=7.;
          } else if(id==8.) {
            float field=max(abs(land.y+6000.)-550.,abs(land.x-6000.)-1070.);
            cropMask=smoothstep(68.,122.,field)*smoothstep(21.,31.,h)*smoothstep(.63,.8,up);
            if(cropMask>0.) zone=8.;
          } else if(id==0.) zone=10.;
          float vines=min(length((land-vec2(-752.,960.))/vec2(113.,139.)),length((land-vec2(6740.,1330.))/vec2(104.,188.)));
          vineyardMask=(1.-smoothstep(.92,1.04,vines))*smoothstep(.65,.8,up)*smoothstep(21.,34.,h);
          if(vineyardMask>0.) zone=12.;
          diffuseColor.rgb=base*(1.+.053*patchiness+.18*detail);
        }
        if(zone==${stoneZone}. || zone==9. || surfaceCode==4.){
          if(rich) diffuseColor.rgb*=weatherStone(sunPosition,hill);
          if(zone==${stoneZone}.){
            float shelf=smoothstep(.46,.86,slope);
            diffuseColor.rgb*=mix(vec3(.82,.89,1.),vec3(1.14,1.09,.96),shelf);
            float wet=1.-smoothstep(.8,2.1,h+.27*sin(land.x+land.y));
            diffuseColor.rgb*=1.-vec3(.44,.32,.22)*wet;
          }
        }else if(zone==${coverZone}.) {
          float leaf=texture2D(brushMap,(land+vec2(.41,.74)*h)*.075).a;
          diffuseColor.rgb*=.52+leaf*.89+.33*slope;
        }
        if(h<8.) diffuseColor.rgb*=mix(vec3(.6,.72,.77),vec3(1.),smoothstep(0.,7.,h+sin(land.x*.17+land.y*.09)));
        if(zone==12.) {
          // Vines follow the contours. Pale headlands separate the plots.
          vec2 field = mat2(.88,.47,-.47,.88)*land;
          float row = h*.63+field.x*.37+.88*sin(field.y*.053);
          float hedge=smoothstep(-.4,.4,sin(row))*(1.-smoothstep(1.,3.,fwidth(row)));
          float lane=smoothstep(.975,.996,cos(field.y*.067));
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(mix(vec3(.43,.44,.085),vec3(.074,.25,.035),hedge),vec3(.68,.5,.19),lane),vineyardMask);
        } else if (zone == 1.) {
          float ripple = land.x*1.2+1.65*sin(land.y*.09)+sin(land.x*.11);
          diffuseColor.rgb *= 1.+.085*cos(ripple)*(1.-smoothstep(1.,3.,fwidth(ripple)));
          float ridge = sin(land.x*.081 + 2.*sin(land.y*.012) + h*.041);
          diffuseColor.rgb *= 1.+.07*ridge;
        } else if (zone == 2.) {
          // Pale mineral streaks below the overhanging jungle.
          float u = dot(land,vec2(.17,.22))+.5*sin(h*.037);
          float flute = sin(u)+.62*sin(2.7*u+land.x*.12)+.35*sin(6.2*u);
          float stain = cos(land.x*.056)*sin(land.y*.087)+.29*flute;
          vec3 limestone = diffuseColor.rgb;
          diffuseColor.rgb = vec3(.27,.34,.31)*(.94 + .12*flute);
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.08,.37,.12),smoothstep(.56,1.32,stain)*.9);
          diffuseColor.rgb *= mix(vec3(.27,.55,.58),vec3(1.),smoothstep(0.,95.,h));
          diffuseColor.rgb=mix(diffuseColor.rgb,limestone,smoothstep(.46,.74,slope));
        } else if (zone == 4.) {
          // Iron-rich beds, bleached caps and fine sedimentary seams.
          float bed = h + 13.*sin(land.x*.009) + 7.*cos(land.y*.013)+2.*sin(land.x*.044+land.y*.023);
          float seam = fract(bed / 138.);
          float band = smoothstep(.29,.31,seam)-smoothstep(.41,.43,seam);
          float pale = smoothstep(.47,.48,seam)-smoothstep(.50,.51,seam);
          float cut = smoothstep(.71,.74,seam)-smoothstep(.81,.83,seam);
          float streak = sin(land.x*.22+cos(land.y*.095)+h*.011);
          diffuseColor.rgb *= (.92+.065*cos(bed*.35)+.048*streak)*mix(vec3(1.),vec3(.72,.35,.49),cut);
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(1.,.57,.25),band*.82+pale*.57);
        } else if (zone == 7.) {
          vec2 p = land - drift*.18;
          float wave = sin(p.y*.61+1.9*sin(p.x*.15+time*.5)+time);
          vec3 view = normalize(cameraPosition - sunPosition);
          float reflectSky = pow(max(0.,1.-abs(view.y+.045*wave)),3.);
          float glint = cos(p.x*.32+time*.4+3.*sin(p.y*.31)+sin(p.x*.09-p.y*.13));
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.45,.86,1.),reflectSky*.83*lakeMask);
          diffuseColor.rgb += vec3(.26,.39,.45)*lakeMask*smoothstep(.78,1.,wave)*smoothstep(.48,1.,glint);
        } else if (zone == 8.) {
          vec2 p = mat2(.8,.6,-.6,.8)*land;
          p.y += 29.*sin(p.x*.008);
          vec2 parcel = p/vec2(234.,157.);
          vec2 edge = abs(fract(parcel)-.5);
          float crop = mod(dot(floor(parcel),vec2(3.,7.)),9.);
          vec3 bloom = crop < 2. ? vec3(1.,.65,.096) : crop < 4. ? vec3(.46,.7,.095) :
                       crop < 6. ? vec3(.38,.119,.84) : vec3(.72,.26,.89);
          float u = p.y*.115;
          float row = abs(fract(u)-.5);
          float blade = sin(p.x*.9+time+sin(p.y*.05))*.04;
          float rows = mix(smoothstep(.18,.34,row+blade),.48,smoothstep(.2,.65,fwidth(u)));
          vec3 leaves = crop < 4. ? bloom*.53 : vec3(.136,.129,.244);
          vec3 field = mix(bloom,leaves,rows*.75)+vec3(.08,.05,.075)*(1.-smoothstep(0.,.17,row));
          float track = smoothstep(.477,.49,max(edge.x,edge.y));
          diffuseColor.rgb = mix(diffuseColor.rgb,mix(field,vec3(.92,.69,.38),track),cropMask);
        } else if (zone == 9.) {
          float bed = h - .09*land.x + 2.*sin(land.x*.05)+cos(land.y*.19);
          float seam = smoothstep(.92,1.,sin(bed*.24));
          float flute=sin(land.x*.22+land.y*.12+.4*sin(h*.08))+cos(land.x*.45-land.y*.32);
          float ledge=smoothstep(.31,1.,slope+.17*flute+.13*cos(bed*.35));
          diffuseColor.rgb *= 1.02-.18*seam+.082*flute+.055*sin(.18*bed);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.38,.13),ledge*smoothstep(11.,36.,h));
          diffuseColor.rgb *= mix(vec3(.28,.48,.49),vec3(1.),smoothstep(1.,19.,h));
        } else if (zone == 10.) {
          // Drifts of gold flowers in the lower coastal meadows.
          float clump = sin(land.x*.034+sin(land.y*.031))+cos(land.y*.057+h*.061);
          float flowers = smoothstep(.72,1.8,clump+.31*sin(land.x*.33)*cos(land.y*.42));
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(1.,.61,.045)+vec3(.45,.58,.46)*petals,flowers*(.54+.45*petals)*smoothstep(.76,.93,slope)*smoothstep(22.,42.,h)*(1.-smoothstep(122.,162.,h)));
        }
        if(surfaceCode>=${terrainStart}. && range<395.) {
          float contact=texture2D(groundShade,(land-shadeOrigin)/1024.).r;
          diffuseColor.rgb*=1.-vec3(.68,.52,.37)*contact*(1.-smoothstep(240.,395.,range));
        }`,
        )
    // Both sides of a thin blade receive the same soft skylight.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
       if(zone==11. || surfaceCode==${bladeZone}. || surfaceCode==${bladeZone + 1}.) normal=mat3(viewMatrix)*hill;`,
    )
  }
  return material
}

export const terrainMaterial = biomeMaterial()

export function vineyard(x, z) {
  return (
    ((x + 752) / 113) ** 2 + ((z - 960) / 139) ** 2 < 1 ||
    ((x - 6740) / 104) ** 2 + ((z - 1330) / 188) ** 2 < 1
  )
}

// Keep scatter decisions independent of rendering quality.
export function scatterZone(id, x, y, z, slope) {
  if (Math.hypot(x - volcano.x, z - volcano.z) < 950 && y > 9) return 11
  if (slope > 0.72 && y > 28 && vineyard(x, z)) return 12
  if (id === 1 && dunes(x, z) > 0.2) return 1
  if (id === 2 && slope < 0.62) return 2
  if (id === 4 && y > 14) return 4
  if (id === 7 && y === lakeLevel && basin(x, z) < 1.6) return 7
  if (id === 8 && farmland(x, z) > 0.32 && y > 24 && slope > 0.66) return 8
  return 0
}
