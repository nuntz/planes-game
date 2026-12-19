import * as T from 'three'

// Two independent sun views keep the fine details of an aircraft shadow even
// when the landscape spans kilometers. Only the small map moves every frame.
export const sceneryLayer = 1
export const aircraftLayer = 2
export function lampIntensity({ night, twilight, mist }) {
  return Math.max(night, twilight * 0.73, mist * 0.8)
}
export const sunlight = {
  hillsDepth: { value: null },
  hillsMatrix: { value: new T.Matrix4() },
  wingDepth: { value: null },
  wingMatrix: { value: new T.Matrix4() },
  beaconDepth: { value: null },
  beaconMatrix: { value: new T.Matrix4() },
  lantern: { value: new T.Vector3() },
  beaconPower: { value: 0 },
  beaconRange: { value: 0 },
  landingOrigin: { value: new T.Vector3() },
  landingDir: { value: new T.Vector3() },
  landingPower: { value: 0 },
  sunDir: { value: new T.Vector3() },
  time: { value: 0 },
  dusk: { value: 0 },
  night: { value: 0 },
  cloud: { value: 0 },
  rain: { value: 0 },
  mist: { value: new T.Color() },
  visibility: { value: 7050 },
  lamps: { value: 0 },
  solar: { value: new T.Vector3() },
  lunar: { value: new T.Vector3() },
  frost: { value: 0 },
  haze: { value: 0 },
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
export const shadeGLSL = `
${beamGLSL}
uniform highp sampler2DShadow hillsDepth, wingDepth;
uniform mat4 hillsMatrix, wingMatrix;
uniform vec3 sunDir;
uniform float time, dusk, frost, haze, night, cloud, rain, visibility, lamps;
uniform vec3 mist;
uniform vec3 landingOrigin, landingDir;
uniform float landingPower;
float landingLight(vec3 p) {
  if(landingPower<=0.) return 0.;
  vec3 ray=p-landingOrigin;
  float reach=dot(ray,landingDir);
  if(reach<=0. || reach>=185.) return 0.;
  vec3 offset=ray-reach*landingDir;
  float width=2.4+.28*reach;
  float pool=1.-smoothstep(.012,1.,dot(offset,offset)/(width*width));
  return landingPower*pool*smoothstep(0.,7.,reach)*(1.-smoothstep(33.,185.,reach));
}
float shade(highp sampler2DShadow depths, mat4 projection, vec3 p, float bias) {
  vec3 q = (projection * vec4(p,1.)).xyz;
  vec2 edge = abs(q.xy);
  float border = max(edge.x, edge.y);
  if (border >= 1. || abs(q.z) >= 1.) return 0.;
  q = q * .5 + .5;
  q.z -= bias;
  return (1. - texture(depths, q)) * (1.-smoothstep(.78,1.,border));
}
vec3 lightFilter(vec3 p) {
  float relief = shade(hillsDepth,hillsMatrix,p,.00037);
  float plane = shade(wingDepth,wingMatrix,p,.000012);
  vec2 w = (p.xz - p.y * sunDir.xz/sunDir.y) * .0026 + time * vec2(.028,-.009);
  float bank = sin(w.x + .8*sin(w.y*1.9)) + sin(w.y*1.4+.7*cos(w.x*1.31)) + .55*sin(w.x*2.4+w.y*2.);
  float bankShadow = smoothstep(.46,1.95,bank);
  vec3 shadow = mix(vec3(.50,.62,.78), vec3(.49,.44,.65), dusk);
  return mix(vec3(1.), shadow, max(relief, plane)*(1.-.8*cloud)) * (1.-bankShadow*vec3(.24,.18,.1)*(1.-cloud));
}
`

// Keep Three's material lighting, fog, vertex colors and color conversion.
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
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `outgoingLight *= lightFilter(sunPosition);
        #if defined(LAMBERT) || defined(PHONG)
        outgoingLight += vec3(1.,.94,.78)*(.10+diffuseColor.rgb*.77)*landingLight(sunPosition);
        float beam = beaconLight(sunPosition);
        if (beam > 0.) {
          vec3 toLamp = mat3(viewMatrix)*(lantern-sunPosition);
          float incidence = max(0., dot(normal,normalize(toLamp)));
          outgoingLight += vec3(1.,.78,.39)*beam*(.08+diffuseColor.rgb*(.24+2.2*incidence));
        }
        #endif
        #ifdef LIT_WINDOWS
          if (distance(vColor.rgb,windowColor) < .001) {
            float warmth = .5+.5*sin(dot(sunPosition.xz,vec2(.041,.062)));
            outgoingLight += mix(vec3(.78,.31,.07),vec3(1.,.7,.32),warmth)*lamps;
          }
        #endif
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
  return (renderer, scene, active = true) => {
    // An inactive shadow sampler still needs a valid depth texture, including
    // on the very first daytime frame and after WebGL context restoration.
    if (!active) {
      renderer.initRenderTarget(target)
      return
    }
    camera.updateMatrixWorld()
    matrix.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
  }
}

function depthView(size, width, layer, depth, matrix) {
  const half = width / 2
  const camera = new T.OrthographicCamera(-half, half, half, -half, 1, 5000)
  camera.layers.set(layer)
  const draw = depthMap(camera, size, depth, matrix)
  return (renderer, scene, center) => {
    camera.position.copy(center).addScaledVector(sunlight.sunDir.value, 1950)
    camera.lookAt(center)
    draw(renderer, scene)
  }
}

export function shadowPass(renderer, scene, projector) {
  const hills = depthView(
    Math.min(renderer.capabilities.maxTextureSize, 2048),
    3400,
    sceneryLayer,
    sunlight.hillsDepth,
    sunlight.hillsMatrix,
  )
  const plane = depthView(512, 23, aircraftLayer, sunlight.wingDepth, sunlight.wingMatrix)
  const beacon = depthMap(projector, 256, sunlight.beaconDepth, sunlight.beaconMatrix)
  const depth = new T.MeshDepthMaterial({
    side: T.DoubleSide,
    colorWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: 1.3,
    polygonOffsetUnits: 2,
  })
  const last = new T.Vector3(Infinity, 0, 0)
  const direction = new T.Vector3()
  let previousScene
  return (position, freeFlight) => {
    scene.overrideMaterial = depth
    const light = sunlight.sunDir.value
    if (
      previousScene !== freeFlight ||
      last.distanceToSquared(position) > 330 ** 2 ||
      direction.distanceToSquared(light) > 0.021 ** 2
    ) {
      previousScene = freeFlight
      direction.copy(light)
      last.copy(position)
      hills(renderer, scene, last)
    }
    beacon(renderer, scene, sunlight.beaconPower.value > 0)
    plane(renderer, scene, position)
    scene.overrideMaterial = null
    renderer.setRenderTarget(null)
  }
}
