import * as T from 'three'
import { rocks, terrainStart } from './biomes.js'
import { aircraftLayer, sunlight } from './lighting.js'

// The mirror only needs large silhouettes. Exclude the sea, forests,
// translucent effects and race markers from this small second view.
export const coastLayer = 3
export const seaMirror = {
  coastImage: { value: null },
  coastMatrix: { value: new T.Matrix4() },
  coastStrength: { value: 0 },
}
const flip = new T.Matrix4().makeScale(1, -1, 1)
export function mirrorView(camera, mirror) {
  // Reflect both world altitude and camera up to keep the basis right handed.
  // Project water with this same matrix, including the chase camera's bank.
  mirror.matrixAutoUpdate = false
  mirror.matrix.copy(camera.matrixWorld).premultiply(flip).multiply(flip)
  mirror.updateMatrixWorld(true)
  mirror.aspect = camera.aspect
  mirror.fov = camera.fov + 6
  mirror.updateProjectionMatrix()
}

export function seaReflections(renderer, scene) {
  const image = new T.WebGLRenderTarget(384, 240)
  seaMirror.coastImage.value = image.texture
  const mirror = new T.PerspectiveCamera(60, 1, 0.5, 3450)
  mirror.layers.set(coastLayer)
  mirror.layers.enable(aircraftLayer)
  const paint = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    uniforms: { rocks: { value: rocks } },
    vertexShader: `
      attribute float region;
      uniform vec3 rocks[${rocks.length}];
      varying vec3 tint;
      varying float elevation;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        elevation=p.y;
        tint=color;
        // The sea mirror only needs the broad colour bands of the land.
        if(region>=${terrainStart}.){
          int id=int(region)-${terrainStart};
          tint=mix(rocks[id],color,smoothstep(.59,.91,normal.y)*(1.-smoothstep(290.,505.,p.y)));
          tint=mix(tint,vec3(1.,.78,.47),1.-smoothstep(7.,20.,p.y));
          if(id!=4) tint=mix(tint,vec3(.87,.97,1.),id==6?1.:smoothstep(490.,570.,p.y));
        }
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader: `
      varying vec3 tint;
      varying float elevation;
      void main(){
        if(elevation<0.) discard;
        gl_FragColor=vec4(tint,1.);
      }`,
  })
  paint.defaultAttributeValues = { ...paint.defaultAttributeValues, region: [0] }
  // Sample the last projection between draws. A still camera can reuse it
  // while the small ripples continue to move on every frame.
  const last = new T.Vector3()
  const rotation = new T.Quaternion()
  let painted = -Infinity
  return (camera, time, force = false) => {
    const strength =
      (1 - T.MathUtils.smoothstep(camera.position.y, 480, 990)) * (1 - sunlight.cloud.value * 0.8)
    seaMirror.coastStrength.value = strength
    if (!strength) return
    const moved = last.distanceToSquared(camera.position) > 4 || rotation.angleTo(camera.quaternion) > 0.009
    if (
      !force &&
      time >= painted &&
      time - painted < (moved ? 1 / 30 : 0.25) &&
      last.distanceToSquared(camera.position) < 25 ** 2
    )
      return
    painted = time
    last.copy(camera.position)
    rotation.copy(camera.quaternion)
    mirrorView(camera, mirror)
    seaMirror.coastMatrix.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
    const alpha = renderer.getClearAlpha()
    renderer.setClearAlpha(0)
    renderer.setRenderTarget(image)
    scene.overrideMaterial = paint
    renderer.render(scene, mirror)
    scene.overrideMaterial = null
    renderer.setRenderTarget(null)
    renderer.setClearAlpha(alpha)
  }
}
