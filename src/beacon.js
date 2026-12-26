import * as T from 'three'
import { beamGLSL, sceneryLayer, sunlight } from './lighting.js'
import { TAU, clamp } from './world.js'

// Move the virtual focus behind the lens so the beam starts as wide as
// the glass. The near plane clears the lantern room and its gallery.
const focus = 36,
  near = 45,
  searchFocus = 24,
  far = 1320,
  slope = 0.097
const layers = 8

// Thin sheets through the beam, parallel to its axis. Rotate the stack to
// face the observer. Every sheet is depth tested against both the scene and
// the lighthouse's view, so even a wingtip can pass through the light.
function shaft() {
  const vertices = []
  for (let i = 0; i < layers; i++) {
    const y = (2 * i + 1) / layers - 1
    const edge = (x, d) => [x * slope * d, y * slope * d, -d]
    const a = edge(-1, searchFocus),
      b = edge(1, searchFocus),
      c = edge(1, far),
      d = edge(-1, far)
    vertices.push(...a, ...b, ...c, ...a, ...c, ...d)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  const mat = new T.ShaderMaterial({
    uniforms: sunlight,
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      varying vec3 p;
      void main(){
        p=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      ${beamGLSL}
      uniform float visibility, rain;
      varying vec3 p;
      void main(){
        float d=distance(cameraPosition,p);
        float path=distance(lantern,p);
        float density=beaconLight(p)/(1.+path*.0036);
        float air=1.+.16*rain+.44*(1.-smoothstep(1400.,6500.,visibility));
        float fade=(1.-smoothstep(visibility*.14,visibility,d))*smoothstep(1.,24.,d);
        gl_FragColor=vec4(1.,.86,.58,density*fade*air*${(1.04 / layers).toFixed(4)});
      }`,
  })
  return new T.Mesh(geo, mat)
}

// A depth-tested halo sits just in front of the glass. It blooms briefly
// when the rotating optic points at the observer, even from across the bay.
export function halo() {
  return new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { intensity: { value: 0 } },
      vertexShader: `
      varying vec2 offset;
      void main() {
        offset=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      uniform float intensity;
      varying vec2 offset;
      void main() {
        float r=length(offset);
        float haze=pow(max(0.,1.-r),3.);
        float core=1.-smoothstep(.01,.21,r);
        gl_FragColor=vec4(1.,.82,.48,intensity*(haze+.66*core));
      }`,
    }),
  )
}

function lampPower(distance) {
  return sunlight.lamps.value * (1 - T.MathUtils.smoothstep(distance, 2100, 3300))
}

function lantern(scene, tower) {
  const origin = tower.localToWorld(tower.userData.lantern.clone())
  const glow = halo()
  const lens = new T.Mesh(
    new T.CylinderGeometry(7.26, 7.26, 9.6, 12, 1, true),
    new T.MeshBasicMaterial({
      color: 0xffce70,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  lens.scale.copy(tower.scale)
  lens.position.copy(origin)
  scene.add(glow, lens)
  const direction = new T.Vector3()
  const observer = new T.Vector3()
  function update(camera, dx, dz, mist) {
    // Aim at the sea about 540 m out, even on the higher offshore cliffs.
    direction.set(dx, -origin.y / 540, dz).normalize()
    const distance = observer.subVectors(camera.position, origin).length()
    const power = lampPower(distance)
    glow.visible = lens.visible = power > 0
    if (!glow.visible) return distance
    observer.normalize()
    const alignment = clamp(observer.dot(direction))
    const flash = alignment ** 165
    const haze =
      1 - T.MathUtils.smoothstep(distance, sunlight.visibility.value * 0.24, sunlight.visibility.value)
    lens.material.opacity = power * haze * (0.88 + 0.5 * flash)
    glow.position.copy(origin).addScaledVector(observer, 8.3 * tower.scale.x)
    glow.quaternion.copy(camera.quaternion)
    glow.scale.setScalar((39 * tower.scale.x + 0.024 * distance) * (1 + 1.1 * flash + 0.32 * mist))
    glow.material.uniforms.intensity.value = power * haze * (0.52 + 1.2 * flash) * clamp((distance - 9) / 36)
    return distance
  }
  return { origin, direction, update }
}

export function lighthouseBeam(scene, towers) {
  const projector = new T.PerspectiveCamera((2 * Math.atan(slope) * 180) / Math.PI, 1, near, far)
  projector.layers.set(sceneryLayer)
  const lamps = towers.map((tower) => lantern(scene, tower))
  const beam = shaft()
  scene.add(beam)
  const local = new T.Vector3()
  function update(camera, t, weather) {
    const angle = (TAU * (weather.steady ? 0 : t)) / 15 + 0.18
    const dx = -Math.cos(angle),
      dz = -Math.sin(angle)
    // Keep every distant lantern flashing, but share the depth pass and
    // shaft. Fade the projection out where two stations are equally close.
    let closest,
      first = Infinity,
      second = Infinity
    for (const lamp of lamps) {
      const distance = lamp.update(camera, dx, dz, weather.mist)
      if (distance < first) {
        closest = lamp
        second = first
        first = distance
      } else second = Math.min(second, distance)
    }
    sunlight.beaconPower.value = lampPower(first) * T.MathUtils.smoothstep(second - first, 0, 300)
    sunlight.beaconRange.value = far - 690 * weather.mist
    if (weather.station) {
      closest = weather.station
      // Keep the snow visible through a nearby searchlight. From the
      // incoming flight path the signal still reaches full brightness.
      const fade = closest.searchlight ? T.MathUtils.smoothstep(camera.position.distanceTo(closest.origin), 540, 1050) : 1
      sunlight.beaconPower.value = .85 + 1.95 * fade
      sunlight.beaconRange.value = 1150
    }
    beam.visible = sunlight.beaconPower.value > 0
    if (!beam.visible) return
    const { origin, direction } = closest
    sunlight.lantern.value.copy(origin)
    // A searchlight has a smaller lens and no gallery to clear.
    const start = closest.searchlight ? searchFocus : near
    if (projector.near !== start) {
      projector.near = start
      projector.updateProjectionMatrix()
    }
    projector.position.copy(origin).addScaledVector(direction, closest.searchlight ? -searchFocus : -focus)
    projector.lookAt(origin)
    projector.worldToLocal(local.copy(camera.position))
    beam.position.copy(projector.position)
    beam.quaternion.copy(projector.quaternion)
    beam.rotateZ(Math.atan2(-local.x, local.y))
  }
  return { projector, update }
}
