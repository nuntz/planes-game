import * as T from 'three'
import { volcano } from './caldera.js'
import { daylight, dayLength } from './weather.js'
import { vegetationShader } from './vegetation.js'

// The aircraft has its own fine-grained shadow map, independent of the landscape.
export const sceneryLayer = 1
export const aircraftLayer = 2
export function lampIntensity({ night, twilight, mist }) {
  return Math.max(night, twilight * 0.73, mist * 0.8)
}
// The sky and the shadow forecast must follow exactly the same path through twilight.
export function lightDirection({ angle, twilight, night }, direction, solar, lunar) {
  const x = Math.cos(angle),
    y = Math.sin(angle)
  solar.set((1.27 - 1.01 * twilight) * x, y + 0.16 * twilight, -0.91).normalize()
  lunar.set(0.119 - 0.95 * x, 0.055 - 0.22 * y, -1).normalize()
  // Hold the shadows and cloud lighting on the sun through golden hour.
  // Hand over to the moon as the solar disc sinks below the horizon.
  direction.copy(solar).lerp(lunar, T.MathUtils.smoothstep(night, 0.19, 1))
  // Ease into the minimum shadow elevation so interpolated shadow maps
  // can follow the change of slope without a one-frame jump.
  if (direction.y < 0.26) direction.y = 0.22 + Math.max(0, direction.y - 0.18) ** 2 / 0.16
  return direction.normalize()
}
// Linear-light swatches shared by the hemisphere, sun and cloud volumes.
const palette = [
  ['skyShade', [0.119, 0.207, 0.49], [0.127, 0.051, 0.243], [0.009, 0.018, 0.061]],
  ['skyPearl', [0.89, 0.97, 1.07], [0.91, 0.32, 0.32], [0.048, 0.104, 0.24]],
  ['skyBeam', [1.32, 1.18, 0.91], [3.18, 1.16, 0.38], [0.35, 0.58, 1.1]],
].map(([name, ...colors]) => [name, ...colors.map((rgb) => new T.Color(...rgb))])

export function lightPalette(dusk, night) {
  for (const [name, day, evening, moon] of palette)
    sunlight[name].value.copy(day).lerp(evening, dusk).lerp(moon, night)
}

export const sunlight = {
  rich: { value: true },
  skyShade: { value: new T.Color() },
  skyPearl: { value: new T.Color() },
  skyBeam: { value: new T.Color() },
  hillsDepth: { value: null },
  hillsMatrix: { value: new T.Matrix4() },
  nextDepth: { value: null },
  nextMatrix: { value: new T.Matrix4() },
  shadowBlend: { value: 0 },
  closeDepth: { value: null },
  closeMatrix: { value: new T.Matrix4() },
  closeStrength: { value: 0 },
  planeCenter: { value: new T.Vector3() },
  wingDepth: { value: null },
  wingMatrix: { value: new T.Matrix4() },
  beaconDepth: { value: null },
  beaconMatrix: { value: new T.Matrix4() },
  lantern: { value: new T.Vector3() },
  beaconPower: { value: 0 },
  beaconRange: { value: 0 },
  landingOrigins: { value: [new T.Vector3(), new T.Vector3()] },
  landingDir: { value: new T.Vector3() },
  landingPower: { value: 0 },
  sunDir: { value: new T.Vector3() },
  time: { value: 0 },
  dusk: { value: 0 },
  night: { value: 0 },
  cloud: { value: 0 },
  cloudMask: { value: null },
  immersion: { value: 0 },
  blast: { value: new T.Vector4(0, 0, 0, 0) },
  flash: { value: 0 },
  drift: { value: new T.Vector2() },
  wash: { value: new T.Vector3() },
  wind: { value: new T.Vector2() },
  rain: { value: 0 },
  shaftRain: { value: 0 },
  wetness: { value: 0 },
  mist: { value: new T.Color() },
  visibility: { value: 7050 },
  lamps: { value: 0 },
  solar: { value: new T.Vector3() },
  lunar: { value: new T.Vector3() },
  frost: { value: 0 },
  haze: { value: 0 },
}
const eye = new T.Vector3()
export function updateLandingLights(plane, camera, altitude) {
  const power = plane.visible ? sunlight.lamps.value * (1 - T.MathUtils.smoothstep(altitude, 70, 145)) : 0
  sunlight.landingPower.value = power
  const dir = sunlight.landingDir.value.set(0, -0.093, -1).normalize().applyQuaternion(plane.quaternion)
  // The lenses and their pools follow the rendered attitude through the flare.
  // Only the glare depends on where the camera is looking from.
  for (const [i, light] of plane.landingLights.entries()) {
    const origin = sunlight.landingOrigins.value[i].setFromMatrixPosition(light.matrixWorld)
    light.material.emissiveIntensity = 1.7 * power
    const glare = light.children[0]
    const facing = eye.subVectors(camera.position, origin).normalize().dot(dir)
    glare.material.opacity = power * T.MathUtils.smoothstep(facing, -0.22, 0.46)
    glare.scale.setScalar(0.92 + 1.08 * T.MathUtils.smoothstep(facing, 0.2, 0.94))
    glare.visible = glare.material.opacity > 0
  }
}

// The same projection drives airborne scattering, the pool on the sea and
// light on solid objects. The depth comparison masks rays behind the coast.
export const beamGLSL = `
uniform highp sampler2DShadow beaconDepth;
uniform mat4 beaconMatrix;
uniform vec3 lantern;
uniform float beaconPower, beaconRange;
float beaconLight(vec3 p) {
  if (beaconPower <= 0.) return 0.;
  vec4 clip = beaconMatrix * vec4(p,1.);
  if (clip.w <= 0. || clip.w > beaconRange || abs(clip.z) > clip.w) return 0.;
  vec3 q = clip.xyz / clip.w;
  float r2 = dot(q.xy,q.xy);
  if (r2 >= 1.) return 0.;
  float lit = texture(beaconDepth, q*.5+.5-vec3(0.,0.,.00055));
  float falloff = 1.-smoothstep(beaconRange*.48,beaconRange,clip.w);
  return beaconPower * lit * falloff * (1.-r2)*(1.-r2);
}
`
export const landingGLSL = `
uniform vec3 landingOrigins[2], landingDir;
uniform float landingPower;
float landingLight(vec3 p) {
  if(landingPower<=0.) return 0.;
  vec3 ray=p-landingOrigins[0];
  float reach=dot(ray,landingDir);
  if(reach<=0. || reach>=185.) return 0.;
  // Parallel beams share the same forward distance. Their pools merge ahead.
  vec3 along=reach*landingDir;
  vec3 a=ray-along, b=p-landingOrigins[1]-along;
  float width=1.2+.29*reach;
  vec2 pools=1.-smoothstep(.012,1.,vec2(dot(a,a),dot(b,b))/(width*width));
  return landingPower*.5*(pools.x+pools.y)*smoothstep(0.,5.,reach)*(1.-smoothstep(33.,185.,reach));
}
`
// Low air carries more sea haze. Use the same path through the air for
// clouds, water and geometry, including when looking down from altitude.
export const airGLSL = `
uniform vec3 skyShade, skyPearl, skyBeam;
uniform bool rich;
float aerialDepth(float d, float altitude) {
  float low=exp2(-max(0.,.5*(cameraPosition.y+altitude))*.00145);
  float layer=smoothstep(180.,min(4200.,visibility),d)*.22*low;
  float distant=smoothstep(visibility*.07,visibility,d*(.76+.29*low));
  return mix(layer,1.,distant);
}
`

// At the horizon the fog colour is enough, but a summit above it needs
// to fade toward the sky at its elevation or its silhouette turns pale.
export const skyGradientGLSL = `
uniform vec3 mist, solar;
uniform float dusk, night, cloud, frost, haze;
vec3 skyGradient(float altitude, float f, float g) {
   // A turquoise strip at sea level gives way to cobalt above the thermals.
   vec3 color=mix(vec3(.44,.91,1.),vec3(.009,.073,.48),f);
   color+=vec3(-.134,.018,.135)*sin(f*3.14159);
   color+=vec3(.58,.38,.15)*pow(g,9.);
   color=mix(color,mix(vec3(.82,.93,1.),vec3(.04,.27,.69),f),frost);
   vec3 horizon=mix(vec3(1.45,.38,.09), vec3(1.25,.52,.36),smoothstep(-.4,.4,solar.x));
   vec3 duskSky=mix(horizon,vec3(.36,.116,.39),smoothstep(.0,.34,altitude));
   duskSky=mix(duskSky,vec3(.023,.039,.24),smoothstep(.17,.69,altitude));
   duskSky+=vec3(.45,.12,.03)*pow(g,9.);
   color=mix(color,duskSky,dusk);
   color=mix(color,vec3(.53,.76,.87),haze*.55);
   color=mix(color,mix(vec3(.072,.115,.285),vec3(.001,.003,.028),f),night);
   return color;
}
vec3 distantAir(vec3 ray, float amount) {
  if(ray.y<=0. || amount<.55) return mist;
  float f=1.-exp(-ray.y*4.6);
  vec3 sky=skyGradient(ray.y,f,max(dot(ray,solar),0.));
  return mix(mist,sky,smoothstep(.55,1.,amount)*smoothstep(-.015,.11,ray.y)*(1.-cloud));
}
`

const closeRange = 1024
const closeWidth = 512
export const shadeGLSL = `
${beamGLSL}
uniform sampler2D cloudMask;
uniform highp sampler2DShadow hillsDepth, nextDepth, closeDepth, wingDepth;
uniform mat4 hillsMatrix, nextMatrix, closeMatrix, wingMatrix;
uniform float shadowBlend, closeStrength;
uniform vec3 sunDir, planeCenter;
uniform vec4 blast;
uniform float time, rain, visibility, lamps;
${skyGradientGLSL}
uniform vec2 drift;
${airGLSL}
${landingGLSL}
float occlusion(highp sampler2DShadow depths, vec3 q, float bias, float radius) {
  q = q * .5 + .5;
  q.z -= bias;
  float shadow=textureLod(depths,q,0.);
  if(radius>0.) {
    vec2 tap=vec2(1.15,.52)*radius/vec2(textureSize(depths,0));
    vec2 crossTap=vec2(-tap.y,tap.x);
    shadow=.2*(shadow+textureLod(depths,q+vec3(tap,0.),0.)+textureLod(depths,q-vec3(tap,0.),0.)
      +textureLod(depths,q+vec3(crossTap,0.),0.)+textureLod(depths,q-vec3(crossTap,0.),0.));
  }
  return 1.-shadow;
}
float shade(highp sampler2DShadow depths, mat4 projection, vec3 p, float bias, float radius) {
  vec3 q = (projection * vec4(p,1.)).xyz;
  float border = max(abs(q.x), abs(q.y));
  if (border >= 1. || abs(q.z) >= 1.) return 0.;
  return occlusion(depths,q,bias,radius)*(1.-smoothstep(.78,1.,border));
}
float landscapeShadow(vec3 p,float radius) {
  float relief=shade(hillsDepth,hillsMatrix,p,.00037,radius);
  if(shadowBlend>0.) relief=mix(relief,shade(nextDepth,nextMatrix,p,.00037,radius),shadowBlend);
  return relief;
}
float sceneryShadow(vec3 p) {
  float weight=0., detail=0.;
  if(closeStrength>0.) {
    vec3 q=(closeMatrix*vec4(p,1.)).xyz;
    float edge=max(abs(q.x),max(abs(q.y),abs(q.z)));
    if(edge<1.) {
      weight=closeStrength*(1.-smoothstep(.76,1.,edge));
      detail=occlusion(closeDepth,q,.055/${closeRange}.,.67);
      // Test the wide map at the sunward face of the close volume. This
      // retains distant ridges without also drawing a trailing coarse copy
      // of every moving car. The inner area needs only one tap per wide map.
      vec3 entry=p+sunDir*((q.z+1.)*${closeRange}.*.5);
      detail=max(detail,landscapeShadow(entry,0.));
      if(weight>=1.) return detail;
    }
  }
  return mix(landscapeShadow(p,rich?1.:0.),detail,weight);
}
float cloudShadow(vec3 p) {
  vec2 projected = sunDir.xz/sunDir.y;
  vec2 w = (p.xz - drift - p.y * projected) / 16000.;
  float lower=texture2D(cloudMask,w+projected*(1240./16000.)).r*(1.-smoothstep(900.,1550.,p.y));
  float upper=texture2D(cloudMask,w+projected*(2110./16000.)).g*(1.-smoothstep(1680.,2480.,p.y));
  return max(lower,upper);
}
vec3 lightFilter(vec3 p) {
  float relief=sceneryShadow(p);
  float plane = shade(wingDepth,wingMatrix,p,.000012,rich?1.:0.);
  // A soft pool of occlusion directly below the airframe stays grounded
  // when the projected shadow stretches out across the runway at dusk.
  float height=planeCenter.y-p.y;
  if(height>0. && height<24.){
    vec2 offset=p.xz-planeCenter.xz;
    float contact=exp(-dot(offset,offset)/(11.+height*1.3));
    plane=max(plane,.65*contact*smoothstep(.55,1.8,height)*(1.-smoothstep(3.,24.,height)));
  }
  float bankShadow=cloudShadow(p);
  vec3 shadow = mix(vec3(.36,.51,.79), vec3(.49,.44,.65), dusk);
  return mix(vec3(1.), shadow, max(relief, plane)*(1.-.8*cloud))
       * (1.-smoothstep(.1,.7,bankShadow)*vec3(.58,.50,.38)*(1.-cloud));
}
`

// Sea, river and waterfall shaders supply their own distance to the bank,
// estimated depth and moving crests. Blend them in the same light.
export const waterEdgeGLSL = `
vec3 waterEdge(vec3 water, vec3 p, float bank, float depth, float foam) {
  float shelf=1.-smoothstep(0.,6.,depth);
  vec3 shallows=mix(vec3(.21,.77,.69),vec3(.6,.83,.88),frost);
  water=mix(water,shallows,.37*shelf);
  float wash=1.-smoothstep(.3,2.6,bank);
  if(rich && bank<14.) {
    vec2 q=p.xz+vec2(.37,-.6)*time;
    float lace=sin(q.x*1.5+sin(q.y))+sin(q.y*1.36+p.y);
    float fringe=1.-smoothstep(.12,.68,abs(bank-3.5-.58*lace));
    wash+=.55*fringe*(1.-smoothstep(160.,810.,distance(cameraPosition,p)));
  }
  vec3 white=mix(vec3(.89,1.,1.),skyPearl,.27);
  return mix(water,white,clamp(max(foam,wash),0.,1.));
}
`

export const waterGLSL = shadeGLSL + waterEdgeGLSL

// Keep Three's material lighting, vertex colors and color conversion.
export const windowColor = new T.Color(0x195077)
export function sunlit(material, windows = false) {
  if (windows) material.defines = { ...material.defines, LIT_WINDOWS: 1 }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sunlight)
    if (windows) shader.uniforms.windowColor = { value: windowColor }
    shader.vertexShader =
      'varying vec3 sunPosition;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
       #ifdef USE_INSTANCING
         sunPosition = (modelMatrix * instanceMatrix * vec4(transformed,1.)).xyz;
       #else
         sunPosition = (modelMatrix * vec4(transformed,1.)).xyz;
       #endif
      `,
      )
    shader.fragmentShader =
      'varying vec3 sunPosition; uniform vec3 windowColor;\n' +
      shadeGLSL +
      shader.fragmentShader.replace('#include <fog_fragment>', '').replace(
        '#include <opaque_fragment>',
        `outgoingLight *= lightFilter(sunPosition);
        if(blast.w>0.) {
          vec3 delta = sunPosition-blast.xyz;
          float glow = max(0.,1.-dot(delta,delta)*blast.w);
          outgoingLight += vec3(1.65,.32,.038)*glow*glow*(.24+diffuseColor.rgb);
        }
        #if defined(LAMBERT) || defined(PHONG)
        outgoingLight += vec3(1.,.94,.78)*(.10+diffuseColor.rgb*.77)*landingLight(sunPosition);
        float beam = beaconLight(sunPosition);
        if (beam > 0.) {
          vec3 toLamp = mat3(viewMatrix)*(lantern-sunPosition);
          float incidence = max(0., dot(normal,normalize(toLamp)));
          outgoingLight += vec3(1.,.78,.39)*beam*(.08+diffuseColor.rgb*(.24+2.2*incidence));
        }
        #ifdef PHONG
          // A clear coat reflects the horizon all the way round a bank. Keep
          // the pilot's silhouette lit by the sky even on the shadow side.
          vec3 eye = normalize(cameraPosition-sunPosition);
          vec3 n = normalize((vec4(normal,0.)*viewMatrix).xyz);
          vec3 ref = reflect(-eye,n);
          float edge = pow(1.-clamp(dot(n,eye),0.,1.),3.);
          float sky = smoothstep(-.11,.08,ref.y);
          float horizon = 1.-smoothstep(.0,.19,abs(ref.y-.06));
          vec3 rim = mix(vec3(.58,.88,1.),vec3(1.,.55,.23),dusk);
          rim = mix(rim,vec3(.31,.66,1.),night);
          float spec = max(0.,dot(ref,sunDir));
          float gloss = .14*pow(spec,32.)+.91*pow(spec,183.);
          float bright = .25+.75*smoothstep(-.45,.68,dot(n,sunDir));
          // Reflect a pale band of sea and a thin line of light along the
          // leading edges. The grazing reflection picks up the sky colour.
          float strip=1.-smoothstep(.016,.061,abs(ref.y-.22));
          vec3 coat=mix(diffuseColor.rgb,vec3(1.),.24+.47*edge);
          outgoingLight += rim*coat*bright*(.022*sky+(.048+.28*edge)*horizon+.38*edge+.19*strip)*(1.-.57*cloud);
          outgoingLight += skyBeam*gloss*(1.-cloud)*bright*coat;
          outgoingLight += diffuseColor.rgb*night*(.13+.12*max(n.y,0.));
          // Lava lights the underside and polished edges on a low pass.
          vec3 toPool=vec3(${volcano.x}.,${volcano.level}.,${volcano.z}.)-sunPosition;
          float reach=length(toPool*vec3(1.,.68,1.));
          if(reach<335.) {
            float wrap=max(0.,.26+.74*dot(n,normalize(toPool)));
            float flicker=.92+.08*sin(time*2.4)+.05*sin(time*5.6);
            float heat=(1.-smoothstep(50.,335.,reach))*flicker;
            outgoingLight+=vec3(1.,.162,.016)*heat*(wrap*(.25+diffuseColor.rgb)+.33*edge);
          }
        #endif
        #endif
        #ifdef LIT_WINDOWS
          if (distance(vColor.rgb,windowColor) < .001) {
            float warmth = .5+.5*sin(dot(sunPosition.xz,vec2(.041,.062)));
            outgoingLight += mix(vec3(.78,.31,.07),vec3(1.,.7,.32),warmth)*lamps;
          }
        #endif
        #ifdef TREE_CROWN
          vec3 leafNormal=(vec4(normal,0.)*viewMatrix).xyz;
          float crown=smoothstep(-.76,.91,leafNormal.y);
          float wrap=smoothstep(-.84,.85,dot(leafNormal,sunDir));
          outgoingLight*=.64+.44*crown;
          outgoingLight+=diffuseColor.rgb*skyPearl*(.07+.28*wrap)*crown*(1.-cloud*.63);
        #endif
        #ifdef TERRAIN
          outgoingLight+=incandescence;
        #endif
        vec3 ray=sunPosition-cameraPosition;
        float depth=aerialDepth(length(ray),sunPosition.y);
        outgoingLight=mix(outgoingLight,distantAir(normalize(ray),depth),depth);
        #include <opaque_fragment>`,
      )
  }
  return material
}

function depthMap(camera, size, depth, matrix) {
  const tex = new T.DepthTexture(size, size)
  tex.compareFunction = T.LessEqualCompare
  tex.minFilter = tex.magFilter = T.LinearFilter
  const target = new T.WebGLRenderTarget(size, size, { depthTexture: tex, format: T.RedFormat })
  depth.value = tex
  function draw(renderer, scene, active = true) {
    // An inactive shadow sampler still needs a valid depth texture, including
    // on the very first daytime frame and after WebGL context restoration.
    if (!active) {
      renderer.initRenderTarget(target)
      return
    }
    camera.updateMatrixWorld()
    matrix.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    renderer.setRenderTarget(target)
    const sort = renderer.sortObjects
    // Only the nearest depth survives. Keep instanced casters together.
    try {
      renderer.sortObjects = false
      renderer.render(scene, camera)
    } finally {
      renderer.sortObjects = sort
    }
  }
  return { draw, dispose: () => target.dispose() }
}

function depthView(size, width, layer, depth, matrix, distance = 1950, range = 4999) {
  const half = width / 2
  const camera = new T.OrthographicCamera(-half, half, half, -half, 1, 1 + range)
  camera.layers.set(layer)
  const map = depthMap(camera, size, depth, matrix)
  return {
    draw(renderer, scene, center, direction, scale = 1) {
      if (camera.zoom !== 1 / scale) {
        camera.zoom = 1 / scale
        camera.updateProjectionMatrix()
      }
      camera.position.copy(center).addScaledVector(direction, distance)
      camera.lookAt(center)
      map.draw(renderer, scene)
    },
    dispose: map.dispose,
  }
}

// Snap lateral motion to shadow texels. Motion along the light axis does
// not move the projected silhouettes and can follow the aircraft freely.
function shadowTracker(texel) {
  const right = new T.Vector3(),
    up = new T.Vector3(),
    shift = new T.Vector3()
  return (center, position, light) => {
    right.crossVectors(T.Object3D.DEFAULT_UP, light).normalize()
    up.crossVectors(light, right)
    shift.subVectors(position, center)
    const x = shift.dot(right) / texel,
      y = shift.dot(up) / texel
    center
      .copy(position)
      .addScaledVector(right, (Math.round(x) - x) * texel)
      .addScaledVector(up, (Math.round(y) - y) * texel)
  }
}

function closeShadows(renderer, scene) {
  const size = Math.min(renderer.capabilities.maxTextureSize, 2048)
  const follow = shadowTracker(closeWidth / size)
  const center = new T.Vector3(),
    focus = new T.Vector3()
  const depth = { value: null }
  let view
  return (position, ground) => {
    const clearance = position.y - ground
    const strength = sunlight.rich.value ? 1 - T.MathUtils.smoothstep(clearance, 175, 340) : 0
    sunlight.closeStrength.value = strength
    if (!strength) {
      // Climbing out of range can be temporary. Release GPU memory only
      // when the player actually switches to Light graphics.
      if (view && !sunlight.rich.value) {
        view.dispose()
        view = undefined
        depth.value = null
      }
      // Keep a valid comparison sampler even on devices that never allocate
      // the close target.
      sunlight.closeDepth.value = sunlight.hillsDepth.value
      return
    }
    view ??= depthView(size, closeWidth, sceneryLayer, depth, sunlight.closeMatrix, 672, closeRange)
    sunlight.closeDepth.value = depth.value
    // Keep the footprint on the ground even at low sun angles. Draw current
    // transforms every frame so wheels, blades and trains keep their shadows.
    focus.set(position.x, ground, position.z)
    follow(center, focus, sunlight.sunDir.value)
    view.draw(renderer, scene, center, sunlight.sunDir.value)
  }
}

// Keep two views bracketing the current sky time. Blend visibility after
// the depth tests: interpolating depths would invent surfaces between trees.
function sceneryShadows(renderer, scene) {
  const size = Math.min(renderer.capabilities.maxTextureSize, 2048)
  const width = 3400
  const texel = width / size
  function buffer() {
    const depth = { value: null },
      matrix = { value: new T.Matrix4() }
    const { draw } = depthView(size, width, sceneryLayer, depth, matrix)
    return { depth, matrix, draw }
  }
  let start = buffer(),
    end = buffer()
  const center = new T.Vector3()
  const follow = shadowTracker(texel)
  const sky = {},
    solar = new T.Vector3(),
    lunar = new T.Vector3()
  const light = new T.Vector3(),
    ahead = new T.Vector3()
  const forecast = (time) => lightDirection(daylight(time, sky), ahead, solar, lunar)
  let lastTime, previousScene
  // span is the interval between maps, lead is how far ahead the second map is.
  let span = 0,
    lead = 0
  return (position, freeFlight, time) => {
    const dt = lastTime === undefined ? Infinity : (time - lastTime + dayLength) % dayLength
    lastTime = time
    if (previousScene !== freeFlight || dt > 0.25 || center.distanceToSquared(position) > 330 ** 2) {
      // First frame, teleport or explicit time preset. Never blend unrelated views.
      previousScene = freeFlight
      center.copy(position)
      light.copy(sunlight.sunDir.value)
      end.draw(renderer, scene, center, light)
      span = lead = 0
    } else {
      lead -= dt
      if (lead < 0) {
        // Shorten the interval as the light swings quickly near sunrise and
        // sunset. Even on slow frames, draw at most one new landscape view.
        const horizon = 0.16 // seconds at most between maps
        const arc = light.distanceTo(forecast(time + lead + horizon))
        // Aim for less than one texel of travel at a caster distance of 900 m.
        const maxArc = texel / 900
        span = Math.max(-lead, (horizon * maxArc) / Math.max(maxArc, arc))
        lead += span
        light.copy(forecast(time + lead))

        follow(center, position, light)
        const reuse = start
        start = end
        end = reuse
        end.draw(renderer, scene, center, light)
      }
    }
    // At the end of an interval only the second map contributes. Bind it
    // as the primary map to avoid running both shadow filters per pixel.
    const first = lead > 0 ? start : end
    sunlight.hillsDepth.value = first.depth.value
    sunlight.hillsMatrix.value.copy(first.matrix.value)
    sunlight.nextDepth.value = end.depth.value
    sunlight.nextMatrix.value.copy(end.matrix.value)
    sunlight.shadowBlend.value = lead > 0 ? 1 - lead / span : 0
  }
}

export function shadowPass(renderer, scene, projector) {
  const hills = sceneryShadows(renderer, scene)
  const close = closeShadows(renderer, scene)
  const plane = depthView(512, 23, aircraftLayer, sunlight.wingDepth, sunlight.wingMatrix)
  const beacon = depthMap(projector, 256, sunlight.beaconDepth, sunlight.beaconMatrix)
  const depth = new T.MeshDepthMaterial({
    side: T.DoubleSide,
    colorWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: 1.3,
    polygonOffsetUnits: 2,
  })
  depth.defaultAttributeValues = { region: [0] }
  depth.onBeforeCompile = (shader) => vegetationShader(shader, sunlight)
  return (position, freeFlight, time, ground = 0, focus = position, scale = 1) => {
    sunlight.planeCenter.value.copy(position)
    scene.overrideMaterial = depth
    hills(focus, freeFlight, time)
    // Cover the bilinear comparison footprint on grazing slopes without
    // adding a large constant offset to flat roads and runways.
    depth.polygonOffsetFactor = 2.6
    close(focus, ground)
    depth.polygonOffsetFactor = 1.3
    beacon.draw(renderer, scene, sunlight.beaconPower.value > 0)
    plane.draw(renderer, scene, position, sunlight.sunDir.value, scale)
    scene.overrideMaterial = null
    renderer.setRenderTarget(null)
  }
}
