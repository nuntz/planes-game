import * as T from 'three'
import { sunlight, shadeGLSL } from './lighting.js'
import { fields, height } from './world.js'
import { volcano } from './watersheds.js'
import { waterfalls } from './waterfalls.js'

const smooth = T.MathUtils.smoothstep

export function sprayAt(p, speed) {
  if (speed < 12) return 0
  for (const pool of waterfalls) {
    const d = Math.hypot(p.x - pool.x, p.y - pool.y - 9, p.z - pool.z)
    if (d < 42) return 1 - smooth(d, 21, 42)
  }
  return p.y < 10 && height(p.x, p.z) < 0 ? 1 - smooth(p.y, 4, 10) : 0
}

export function optics() {
  const u = {
    ...sunlight,
    depths: { value: null },
    inverseProjection: { value: null },
    eyeWorld: { value: null },
    shafts: { value: 0 },
    clouds: { value: null },
    disc: { value: new T.Vector3() },
    hotStrip: { value: new T.Vector3() },
    heat: { value: new T.Vector3() },
    exhaust: { value: [new T.Vector3(), new T.Vector3()] },
    exhaustCount: { value: 0 },
    backwards: { value: new T.Vector3() },
    droplets: { value: 0 },
    inside: { value: false },
  }
  let wet = 0
  function update(camera, player, s, sky, dt, { enabled, motion, studio, snow, clouds, inside = false }) {
    u.inside.value = inside
    u.inverseProjection.value = camera.projectionMatrixInverse
    u.eyeWorld.value = camera.matrixWorld
    const { x, y, z } = camera.position
    u.clouds.value = clouds
    const disc = u.disc.value.copy(sunlight.solar.value).transformDirection(camera.matrixWorldInverse)
    const facing = -disc.z
    if (facing > 0.1) disc.applyMatrix4(camera.projectionMatrix).multiplyScalar(0.5).addScalar(0.5)
    disc.z = smooth(facing, 0.45, 0.88)
    u.shafts.value = enabled
      ? (0.085 + 0.21 * sky.twilight) *
        (1 - sky.cloud) *
        (1 - sunlight.immersion.value) *
        smooth(sunlight.solar.value.y, -0.05, 0.13) *
        (1 - smooth(y, 1500, 2650))
      : 0
    u.heat.value.setScalar(0)
    u.exhaustCount.value = 0
    // Keep the burst on low settings too. The centre stays clear for aiming.
    const burst = !studio && motion ? (s.cell || 0) ** 3 * (1 - snow) : 0
    u.droplets.value = burst * 2
    if (!enabled || !motion) {
      wet = 0
      return
    }
    const sun = smooth(sunlight.solar.value.y, 0.18, 0.63) * (1 - sky.cloud)
    const strip = fields.find((f) => Math.abs(x - f.x) < 1000 && Math.abs(z - f.z) < 1700)
    if (strip) u.hotStrip.value.set(strip.x, 23, strip.z)
    u.heat.value.set(
      strip ? sun * (1 - sky.wetness) * (1 - smooth(y, 72, 210)) : 0,
      sun * smooth(-x, 2800, 3500) * smooth(z, 2800, 3500) * (1 - smooth(y, 700, 970)),
      1 - smooth(Math.hypot(x - volcano.x, z - volcano.z), 1050, 1750),
    )
    if (player.visible && !s.parked && player.userData.propulsion === 'jet') {
      u.backwards.value.set(0, 0, s.boost ? 12 : 7).applyQuaternion(player.quaternion)
      for (const part of player.children)
        if (part.name === 'core')
          u.exhaust.value[u.exhaustCount.value++].setFromMatrixPosition(part.matrixWorld)
    }
    if (!studio) {
      const source = Math.max(sky.rain * (1 - snow), sprayAt(player.position, s.speed))
      wet = Math.max(source, wet - dt / 3)
      u.droplets.value = wet + burst
    }
  }
  return { uniforms: u, update }
}

const rays = `
  uniform sampler2D depths;
  uniform mat4 inverseProjection, eyeWorld;
  uniform float shafts;
  vec3 sightline(vec2 uv) {
    float depth=texture2D(depths,uv).r;
    vec4 eye=inverseProjection*vec4(vec3(uv,depth)*2.-1.,1.);
    return mat3(eyeWorld)*eye.xyz/eye.w;
  }
`

// Integrate sunlight through the air up to the first opaque surface. The
// quarter-resolution bloom texture has an unused alpha channel for this.
export const scattering =
  rays +
  shadeGLSL +
  `
  uniform sampler2D clouds;
  uniform vec3 disc;
  float scatter(vec2 uv) {
    if(shafts<=0.) return 0.;
    vec3 ray=sightline(uv);
    float range=length(ray);
    ray/=range;
    float forward=dot(ray,solar);
    if(range<40. || forward<.34) return 0.;
    float reach=min(range,2350.);
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    // The shadow atlas covers off-screen banks. Near the sun resolve
    // the finer breaks between visible wisps in the cloud pass itself.
    float gaps=disc.z*(1.-smoothstep(.12,.56,length(disc.xy-uv)));
    float sum=0., blocked=0.;
    for(int i=0;i<12;i++) {
      float f=(float(i)+jitter)/12.;
      vec3 p=eyeWorld[3].xyz+ray*(f*reach);
      if(gaps>0.) blocked+=texture2D(clouds,mix(uv,disc.xy,.94*f)).a;
      float light=1.-smoothstep(.06,.82,cloudShadow(p));
      light*=1.-landscapeShadow(p,0.);
      sum+=light*(1.-smoothstep(690.,1850.,p.y));
    }
    float beam=1.-gaps*.87*smoothstep(.1,4.,blocked);
    return sum/12.*smoothstep(.34,.97,forward)*(1.-exp(-reach*.00086))*beam;
  }
`

export const refraction =
  rays +
  `
  uniform float time, droplets;
  uniform bool inside;
  uniform vec3 heat, hotStrip, backwards, exhaust[2], skyBeam;
  uniform int exhaustCount;

  // Closest point on the visible ray in a hot volume's local coordinates.
  float plume(vec3 from, vec3 ray) {
    vec3 p=from+ray*clamp(-dot(from,ray)/dot(ray,ray),0.,1.);
    return 1.-smoothstep(.03,1.,dot(p,p));
  }
  vec2 shimmer(vec2 uv) {
    if(exhaustCount==0 && !any(greaterThan(heat,vec3(0.)))) return vec2(0.);
    vec3 origin=eyeWorld[3].xyz;
    vec3 ray=sightline(uv);
    float d=length(ray);
    float power=0.;
    if(heat.x>0. && d>32.) {
      vec3 size=vec3(36.,7.,535.);
      vec3 start=ray*min(1.,28./d);
      power=heat.x*plume((origin+start-hotStrip)/size,(ray-start)/size);
    }
    if(heat.y>0.) {
      // Sandstone benches repeat every 138 metres, up to the flat crowns.
      float h=origin.y+ray.y*min(1.,530./d);
      float shelf=abs(mod(h-59.,138.)-69.);
      power+=heat.y*(1.-smoothstep(8.,58.,shelf))*smoothstep(70.,120.,h)*
             (1.-smoothstep(655.,700.,h))*(1.-smoothstep(.1,.46,abs(ray.y/d)));
    }
    if(heat.z>0.) {
      vec3 size=vec3(192.,170.,192.);
      power+=1.45*heat.z*plume((origin-vec3(${volcano.x}.,${volcano.level + 62}.,${volcano.z}.))/size,ray/size);
    }
    power*=smoothstep(32.,138.,d);
    for(int i=0;i<exhaustCount;i++) {
      vec3 axis=normalize(backwards);
      vec3 from=origin-exhaust[i]-.5*backwards;
      float flatten=1.-2.5/length(backwards);
      power+=1.3*plume((from-axis*dot(from,axis)*flatten)/1.25,
                       (ray-axis*dot(ray,axis)*flatten)/1.25);
    }
    if(power<.001) return vec2(0.);
    vec2 p=uv*vec2(177.,279.);
    float eddy=sin(p.x+cos(p.y*.37-time*4.)+time*2.7);
    vec2 wave=vec2(cos(p.y-time*6.+eddy*2.),sin(p.x*.67+eddy+time*3.2)+sin(p.y-time*5.));
    return .00125*power*wave;
  }

  // Stagger each bead's arrival and accelerate it towards the frame edge.
  vec4 bead(vec2 uv, float aspect) {
    if(droplets<=0.) return vec4(0.);
    vec2 p=(uv-.5)*vec2(aspect,1.)*10.;
    vec2 cell=floor(p);
    vec3 seed=fract(vec3(cell.xyx)*vec3(.1031,.11369,.13787));
    seed+=dot(seed,seed.yzx+19.19);
    seed=fract((seed.xxy+seed.yzz)*seed.zyx);
    float age=fract(seed.z+time*(.43+.33*seed.x));
    float a=droplets*smoothstep(0.,.07,age)*(1.-smoothstep(.6,1.,age))*smoothstep(.4,3.6,length(p));
    vec2 dir=normalize(cell+vec2(.5,.95));
    vec2 q=fract(p)-.5-(seed.xy-.5)*.45-dir*(age*age-.24)*.48;
    q-=dir*dot(q,dir)*age*.74;
    q/=(.034+.088*seed.x*seed.y)*(1.+.75*max(0.,droplets-1.));
    float r=dot(q,q);
    a*=1.-smoothstep(.58,1.,r);
    // The panel, controls and window frame are within 1.5 m of the eye.
    // The transparent canopy leaves the depth of the scenery behind it.
    if(a<=0. || (inside && length(sightline(uv))<1.5)) return vec4(0.);
    float glint=exp(-32.*dot(q-vec2(-.25,.49),q-vec2(-.25,.49)));
    return vec4(q*vec2(.019/aspect,.019)*a,a*(.48*glint+.12*r),a*.23);
  }
`
