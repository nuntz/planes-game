import * as T from 'three'
import { airplane } from './planes.js'
import { sunlight, sunlit } from './lighting.js'

// The display team pulls out of a dive over the east ridge and climbs
// across the bay. Sampling the same path behind the jets keeps their smoke
// intact on the starting screen and when scrubbing backwards in replay.
function path(out, time, side) {
  const t = time - Math.abs(side) * 0.26
  const climb = t < 0 ? Math.sin(t * 0.51) : t * 0.51
  return out.set(111 - 62 * t + side * 7, 352 + 87 * climb + side * 9, 770 + 52 * t + side * 8)
}

const segments = 64
const lifetime = 6
function smoke(color) {
  const geometry = new T.PlaneGeometry(1, 1, 1, segments)
  const positions = geometry.attributes.position
  const tangents = new T.BufferAttribute(new Float32Array(positions.count * 3), 3)
  geometry.setAttribute('tangentDir', tangents)
  const material = new T.ShaderMaterial({
    uniforms: {
      tint: { value: new T.Color(color) },
      night: sunlight.night,
      dusk: sunlight.dusk,
      clock: { value: 0 },
      opacity: { value: 1 },
    },
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
    vertexShader: `
      attribute vec3 tangentDir;
      varying vec2 shape;
      uniform float clock;
      void main(){
        float age=1.-uv.y;
        float t=clock-age*${lifetime}.;
        vec4 p=viewMatrix*vec4(position,1.);
        vec3 across=cross(normalize(p.xyz),mat3(viewMatrix)*tangentDir);
        float puff=.11*sin(t*16.)+.08*sin(t*23.);
        float width=(1.05+14.*sqrt(age))*(1.+puff*age);
        shape=vec2(uv.x*2.-1.,age);
        p.xyz+=across*(shape.x*width/max(.001,length(across)));
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec2 shape;
      uniform vec3 tint;
      uniform float night, dusk, clock, opacity;
      void main(){
        float age=shape.y;
        float t=clock-age*${lifetime}.;
        float ripple=.11*sin(23.*t+shape.x*4.)+.09*cos(17.*t-shape.x*6.);
        float d=abs(shape.x+ripple*age);
        float plume=1.-smoothstep(.19,.99,d);
        float fade=1.-smoothstep(.06,.97,age);
        vec3 ink=tint*mix(vec3(1.),vec3(1.,.67,.52),dusk);
        ink*=1.13+.18*shape.x+.31*ripple;
        ink+=vec3(.14,.16,.22)*d;
        // After dusk the team switches from smoke to narrow light trails.
        float core=exp2(-28.*d*d);
        vec3 light=tint*(.53+1.45*core)+vec3(.27,.4,.49)*core;
        ink=mix(ink,light,night);
        plume*=mix(1.,.14+.86*core,night);
        gl_FragColor=vec4(ink,opacity*plume*fade);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  const point = new T.Vector3()
  const tangent = new T.Vector3()
  return {
    mesh,
    draw(time, side, opacity) {
      material.uniforms.opacity.value = opacity
      material.uniforms.clock.value = time
      for (let i = 0; i <= segments; i++) {
        const t = time - 0.04 - (i * lifetime) / segments
        path(point, t, side)
        path(tangent, t - 0.01, side).sub(point)
        for (let j = i * 2; j < i * 2 + 2; j++) {
          positions.setXYZ(j, point.x, point.y, point.z)
          tangents.setXYZ(j, tangent.x, tangent.y, tangent.z)
        }
      }
      positions.needsUpdate = tangents.needsUpdate = true
    },
  }
}

export function flyover(scene) {
  const group = new T.Group()
  scene.add(group)
  const team = [0x147bff, 0xfffdfa, 0xff2638].map((color, i) => {
    const jet = airplane(8, true)
    jet.scale.setScalar(1.35)
    const hull = jet.children[0]
    hull.material = sunlit(hull.material.clone())
    hull.material.transparent = true
    hull.material.forceSinglePass = true
    const plume = smoke(color)
    group.add(jet, plume.mesh)
    return { jet, plume, side: i - 1, paint: hull.material }
  })
  const direction = new T.Vector3()
  return (s, sky, hidden) => {
    const t = s.time
    group.visible = !hidden && s.id === 0 && t < 26 && sky.rain < 0.5
    if (!group.visible) return
    const opacity = (1 - T.MathUtils.smoothstep(t, 19, 26)) * (1 - 2 * sky.rain)
    for (const { jet, plume, side, paint } of team) {
      path(jet.position, t, side)
      path(direction, t + 0.01, side).sub(jet.position).normalize()
      jet.rotation.set(Math.asin(direction.y), Math.atan2(-direction.x, -direction.z), -0.73, 'YXZ')
      paint.opacity = opacity
      plume.mesh.visible = t < lifetime
      if (plume.mesh.visible) plume.draw(t, side, opacity * (1 - T.MathUtils.smoothstep(t, 1, lifetime)))
    }
  }
}
