import * as T from 'three'
import { volcano } from './watersheds.js'
import { basin, dunes, farmland, lakeLevel, oasis } from './relief.js'
import { clamp } from './world.js'
import { vegetationShader } from './vegetation.js'

// Each face carries one zone. Keep gradients and patterns in world space
// so a change in tessellation won't move the shoreline or crop rows.
export function biomeMaterial(ground) {
  const material = ground.clone()
  // Lambert copies omit custom defines, including the night window switch.
  material.defines = { ...ground.defines }
  material.onBeforeCompile = (shader) => {
    ground.onBeforeCompile(shader)
    vegetationShader(shader)
    shader.vertexShader =
      'flat varying float zone;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nzone=region;')
    shader.fragmentShader =
      'flat varying float zone;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 land = sunPosition.xz;
        float h = sunPosition.y;
        if(h<8.) diffuseColor.rgb*=mix(vec3(.6,.72,.77),vec3(1.),smoothstep(0.,7.,h+sin(land.x*.17+land.y*.09)));
        if(zone==12.) {
          // Vines follow the contours. Pale headlands separate the plots.
          vec2 field = mat2(.88,.47,-.47,.88)*land;
          float row = h*.63+field.x*.37+.88*sin(field.y*.053);
          float hedge=smoothstep(-.4,.4,sin(row))*(1.-smoothstep(1.,3.,fwidth(row)));
          float lane=smoothstep(.975,.996,cos(field.y*.067));
          diffuseColor.rgb=mix(mix(vec3(.43,.44,.085),vec3(.074,.25,.035),hedge),vec3(.68,.5,.19),lane);
        } else if(zone == 11.) {
          float seam=abs(sin(h*.062+.85*sin(land.x*.062)+.93*cos(land.y*.058)));
          diffuseColor.rgb*=.82+.28*seam;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.94,.128,.018),(1.-smoothstep(170.,235.,length(land-vec2(${volcano.x}.,${volcano.z}.))))*(1.-smoothstep(.05,.22,seam)));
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
          diffuseColor.rgb *= .94 + .12*flute;
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.08,.37,.12),smoothstep(.56,1.32,stain)*.9);
          diffuseColor.rgb *= mix(vec3(.27,.55,.58),vec3(1.),smoothstep(0.,95.,h));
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
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.45,.86,1.),reflectSky*.83);
          diffuseColor.rgb += vec3(.26,.39,.45)*smoothstep(.78,1.,wave)*smoothstep(.48,1.,glint);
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
          diffuseColor.rgb *= mix(field,vec3(.92,.69,.38),track);
        } else if (zone == 9. && diffuseColor.r > .4) {
          float bed = h - .09*land.x + 2.*sin(land.x*.05)+cos(land.y*.19);
          float seam = smoothstep(.92,1.,sin(bed*.24));
          float weathering = sin(land.x*.43+land.y*.12+sin(h*.08));
          diffuseColor.rgb *= 1.16-.17*seam+.04*weathering;
          diffuseColor.rgb *= mix(vec3(.28,.48,.49),vec3(1.),smoothstep(1.,19.,h));
        } else if (zone == 10.) {
          // Drifts of gold flowers in the lower coastal meadows.
          float clump = sin(land.x*.034+sin(land.y*.031))+cos(land.y*.057+h*.061);
          float flowers = smoothstep(.72,1.8,clump+.31*sin(land.x*.33)*cos(land.y*.42));
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.99,.72,.096),flowers*.86);
        }`,
      )
  }
  return material
}

const turquoise = new T.Color(0x10ead9)
const meadow = new T.Color(0x8cca3b)
const clay = new T.Color(0xffb94e)
const salt = new T.Color(0xffe6a4)

export function vineyard(x, z) {
  return (
    ((x + 752) / 113) ** 2 + ((z - 960) / 139) ** 2 < 1 ||
    ((x - 6740) / 104) ** 2 + ((z - 1330) / 188) ** 2 < 1
  )
}

export function surface(color, id, x, y, z, slope) {
  if (Math.hypot(x - volcano.x, z - volcano.z) < 950 && y > 9) {
    color.set(y > 368 ? 0x423341 : 0x413852)
    if (y > 610) color.lerp(new T.Color(0xbe6147), clamp((y - 610) / 144))
    else if (y < 290) color.lerp(new T.Color(0x33935f), clamp(slope * 1.5 - y / 191))
    return 11
  }
  if (slope > 0.72 && y > 28 && vineyard(x, z)) return 12
  if (id === 0 && slope > 0.8 && y > 27 && y < 145) return 10
  if (id === 1 && dunes(x, z) > 0.2) {
    const r = oasis(x, z)
    color
      .set(0xd67338)
      .lerp(clay, clamp((slope - 0.6) * 3.4))
      .lerp(salt, clamp((y - 96) / 120))
    if (r < 1.56) {
      color.lerp(meadow, clamp((r - 1) * 10) * clamp((1.56 - r) * 4))
      if (r < 1.07) color.copy(salt)
    }
    return 1
  }
  if (id === 2 && slope < 0.62) {
    color.set(0x8d9b97)
    return 2
  }
  if (id === 3 && y < 21 && slope > 0.68) color.set(0xffefbf)
  if (id === 4 && y > 14) {
    color.set(0xce4d32).lerp(clay, clamp((slope - 0.65) * 3))
    return 4
  }
  if (id === 6) color.set(slope > 0.77 ? 0xf6ffff : 0x7fbada)
  if (id === 7) {
    const r = basin(x, z)
    if (r < 1.6 && y === lakeLevel) {
      color.set(0x085b96).lerp(turquoise, clamp((r - 0.26) * 1.37))
      return 7
    }
    if (r < 2.2) {
      const snowLine = 478 + 42 * Math.sin(x / 43 + z / 56)
      if (y > snowLine && slope > 0.32) color.set(0xf7fcff)
      else if (r < 1.11 && y >= lakeLevel) color.set(0xc2ded9)
      else if (slope > 0.57 && y < 460) color.set(0x74b167)
      else color.set(slope < 0.24 ? 0x556882 : 0x899cb2)
    }
  }
  if (id === 8 && farmland(x, z) > 0.32 && y > 24 && slope > 0.66) {
    color.set(0xffffff)
    return 8
  }
  return 0
}
