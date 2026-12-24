import * as T from 'three'
import { lavaBeds, lavaSize, lavaSpan, mainVent, volcano } from './caldera.js'
import { brushMap } from './brushes.js'
import { airGLSL, sunlight } from './lighting.js'

const channels = new T.DataTexture(lavaBeds, lavaSize, lavaSize, T.RedFormat)
channels.magFilter = T.LinearFilter
channels.minFilter = T.LinearMipmapLinearFilter
channels.generateMipmaps = true
channels.needsUpdate = true
export const lavaMap = { value: channels }
export const dormant = { value: false }

const fire = `
  vec3 molten(float heat) {
    vec3 c=mix(vec3(.24,.005,.011),vec3(1.9,.067,.003),smoothstep(.04,.44,heat));
    c=mix(c,vec3(3.7,.54,.012),smoothstep(.41,.79,heat));
    return mix(c,vec3(5.,2.2,.34),smoothstep(.78,1.12,heat));
  }
`

// Cool, broken faces, rusty layers of cinder and soot along the levees.
// The bed stays fixed while rafts of crust travel down in elevation.
export const basaltGLSL = `
  uniform sampler2D lavaMap;
  uniform bool dormant;
  ${fire}
  vec3 basalt(vec3 p, vec3 n, out vec3 emission) {
    vec2 local=p.xz-vec2(${volcano.x}.,${volcano.z}.);
    vec2 q=p.xz+vec2(.32,.61)*p.y;
    float field=texture2D(brushMap,q*.0016).r-.5;
    vec4 grit=texture2D(brushMap,q*.009+field*.047);
    float grain=grit.r-.5;
    float bed=texture2D(lavaMap,.5+local/${lavaSpan}.).r;
    float strata=p.y+field*21.+grain*7.+sin(dot(local,vec2(.046,.015)))*11.;
    float seam=sin(strata*.123)+.4*sin(strata*.36);
    float ash=smoothstep(.17,.83,n.y+.38*field+.19*grain+.11*seam);
    float rust=smoothstep(520.,815.,strata+field*118.+seam*43.);
    vec3 stone=mix(vec3(.037,.023,.052),vec3(.175,.135,.17),ash);
    stone=mix(stone,vec3(.48,.115,.056),rust*(.32+.65*ash));
    stone+=vec3(.21,.13,.065)*smoothstep(.89,1.32,seam)*(.32+rust)*ash;
    stone*=clamp(.98+.75*field+.68*grain+1.24*(grit.b-.54),.3,1.8);
    if(dormant) { emission=vec3(0.); return stone; }
    stone*=1.-.77*smoothstep(.01,.5,bed);
    float pool=(1.-smoothstep(158.,273.,length(local)))*exp2(-max(0.,p.y-${volcano.level}.)*.016);
    emission=vec3(1.35,.119,.009)*pool*(.91+.19*seam+.52*grain+.12*sin(time*2.+field*5.));
    // A coarse mip spreads the glow onto nearby rock, especially after dusk.
    float spill=textureLod(lavaMap,.5+local/${lavaSpan}.,5.).r;
    emission+=vec3(.55,.042,.006)*spill*(.49+night);
    if(bed>.005){
      vec2 flow=vec2(dot(p.xz,vec2(.74,-.52)),p.y+time*13.);
      float chips=texture2D(brushMap,flow*vec2(.024,.009)+grain*.043).b;
      float crust=texture2D(brushMap,flow*vec2(.009,.0025)+field*.045).r;
      float edge=bed+.16*grain+.11*(grit.b-.5);
      float run=smoothstep(.55,.66,edge);
      float heat=.35+.43*smoothstep(.57,.96,edge)+.73*(crust-.5)+.34*grain;
      float crack=1.-smoothstep(.58,.73,edge);
      float scab=smoothstep(.56,.78,crust+.57*(chips-.5)+.19*grain);
      vec3 stream=molten(heat+.22*crack+.28*(chips-.5));
      emission+=vec3(.52,.029,.005)*bed*bed+run*mix(stream,vec3(.11,.007,.006),.94*scab);
      emission*=.94+.06*sin(time*2.4+strata*.093);
    }
    return stone;
  }
`

// Drifting, angular plates of cooled crust part to reveal the hotter
// melt beneath. Small fissures subdivide only the largest plates.
const lake = new T.ShaderMaterial({
  uniforms: { ...sunlight, brushMap },
  vertexShader: `
    varying vec3 p;
    void main() {
      p=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
  fragmentShader: `
    uniform float visibility, time;
    uniform vec3 mist;
    uniform sampler2D brushMap;
    varying vec3 p;
    ${airGLSL}
    ${fire}
    vec2 plates(vec2 q) {
      vec2 cell=floor(q), f=fract(q);
      float first=9., second=9., tone=0.;
      for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) {
        vec2 off=vec2(x,y);
        vec3 hash=fract((cell+off).xyx*vec3(.1031,.103,.0973));
        hash+=dot(hash,hash.yzx+33.33);
        vec2 seed=fract((hash.xx+hash.yz)*hash.zy);
        vec2 d=off+.5+.37*sin(6.28*seed+time*.25)-f;
        float r=dot(d,d);
        if(r<first) {
          second=first;
          first=r;
          tone=seed.x;
        } else second=min(second,r);
      }
      return vec2(second-first,tone);
    }
    void main(){
      vec2 local=p.xz-vec2(${volcano.x}.,${volcano.z}.);
      vec2 q=local+4.*sin(local.yx*.051+time*.35);
      vec4 rubble=texture2D(brushMap,q*.012);
      vec2 warp=texture2D(brushMap,q*.003+time*.009).rb-.5;
      vec2 plate=plates(q*.029+.37*warp+.16*(rubble.rb-.5));
      float open=1.-smoothstep(.035,.29,plate.x);
      float vent=length(p.xz-vec2(${mainVent.x}.,${mainVent.z}.));
      float boil=1.-smoothstep(9.,68.,vent+28.*warp.x+7.*sin(vent*.42-time*3.));
      float heat=.26+.51*open+.39*warp.x+.53*(rubble.r-.5)+.5*boil;
      float crack=1.-smoothstep(.008,.055,plate.x);
      vec3 c=molten(heat+.37*crack);
      vec3 crust=vec3(.074,.013,.021)*(.36+1.4*rubble.b);
      float solid=smoothstep(.16,.43,plate.x+.24*warp.x+.09*rubble.b-.15*plate.y);
      float fissure=1.-smoothstep(.23,.36,rubble.b);
      c=mix(c,crust,solid*(1.-boil)*(.97-.63*fissure));
      gl_FragColor=vec4(mix(c,mist,aerialDepth(distance(cameraPosition,p),p.y)),1.);
      #include <colorspace_fragment>
    }`,
})

export function lavaLake(scene) {
  const disk = new T.Mesh(new T.CircleGeometry(volcano.lakeRadius, 80), lake)
  disk.rotation.x = -Math.PI / 2
  disk.position.set(volcano.x, volcano.level, volcano.z)
  scene.add(disk)
  scene.userData.lava = visible => {
    disk.visible = visible
    dormant.value = !visible
  }
}
