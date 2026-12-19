import * as T from 'three'
import { sunlight } from './lighting.js'
import { random } from './world.js'

// Wrap a small volume of falling drops around the camera in world space.
// Each pair of vertices shares an origin so the streak never spans the wrap.
export function rainCurtain(scene) {
  const geometry = new T.BufferGeometry()
  const positions = [],
    ends = [],
    rng = random(731)
  for (let i = 0; i < 3200; i++) {
    const p = [rng() * 62, rng() * 62, rng() * 62]
    positions.push(...p, ...p)
    ends.push(0, 0.52 + rng() * 0.75)
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('tip', new T.Float32BufferAttribute(ends, 1))
  const offset = new T.Vector3(),
    slope = new T.Vector3()
  const drops = new T.LineSegments(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        rain: sunlight.rain,
        night: sunlight.night,
        offset: { value: offset },
        slope: { value: slope },
      },
      vertexShader: `
      uniform vec3 offset, slope;
      attribute float tip;
      varying float opacity;
      void main(){
        vec3 p=mod(position+offset-cameraPosition+31.,62.)-31.;
        float d=length(p);
        opacity=smoothstep(3.,10.,d)*(1.-smoothstep(20.,31.,d))*(.29+.71*step(.1,tip));
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(p+tip*slope),1.);
      }`,
      fragmentShader: `
      uniform float rain, night;
      varying float opacity;
      void main(){
        gl_FragColor=vec4(.81,.93,1.,(.54-.23*night)*rain*opacity);
      }`,
    }),
  )
  drops.frustumCulled = false
  drops.renderOrder = 3
  scene.add(drops)
  return (sky, dt) => {
    drops.visible = sky.rain > 0.001
    if (!drops.visible) return
    slope.set(sky.windX / 28, -1, sky.windZ / 28)
    offset.addScaledVector(slope, 28 * dt)
  }
}

const lightMaterial = new T.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
  vertexColors: true,
  uniforms: sunlight,
  vertexShader: `
    uniform float lamps, visibility;
    varying vec3 tint;
    varying float brightness;
    void main(){
      vec4 eye=modelViewMatrix*vec4(position,1.);
      float d=length(eye.xyz);
      tint=color;
      brightness=lamps*(1.-smoothstep(visibility*.26,visibility,d))*(1.-smoothstep(2200.,2750.,d));
      gl_PointSize=clamp(5.+2450./max(d,1.),5.,24.);
      gl_Position=projectionMatrix*eye;
    }`,
  fragmentShader: `
    varying vec3 tint;
    varying float brightness;
    void main(){
      float r=length(gl_PointCoord-.5)*2.;
      float glow=pow(max(0.,1.-r),2.);
      gl_FragColor=vec4(tint+.19*glow,brightness*(glow+.64*(1.-smoothstep(.12,.31,r))));
      #include <colorspace_fragment>
    }`,
})

// Batch small navigation lights. Positions can be updated for moving traffic.
export function lights(points) {
  const geo = new T.BufferGeometry()
  const colors = [],
    positions = []
  for (const [x, y, z, color] of points) {
    positions.push(x, y, z)
    colors.push(...new T.Color(color).toArray())
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return new T.Points(geo, lightMaterial)
}

// The airfield is level. Batch the pools directly under their fixtures in
// one draw, with a broader footprint for lights above the hangar doors.
const pavement = new T.ShaderMaterial({
  uniforms: sunlight,
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
  vertexColors: true,
  vertexShader: `
    uniform float lamps, visibility, rain;
    varying vec2 offset;
    varying vec3 tint;
    void main(){
      offset=uv;
      vec4 eye=modelViewMatrix*vec4(position,1.);
      float fade=1.-smoothstep(240.,min(visibility,1550.),length(eye.xyz));
      tint=color*fade*lamps*(1.+.35*rain);
      gl_Position=projectionMatrix*eye;
    }`,
  fragmentShader: `
    varying vec2 offset;
    varying vec3 tint;
    void main(){
      float r2=dot(offset,offset);
      float pool=max(0.,1.-r2);
      gl_FragColor=vec4(tint,pool*pool/(1.+4.*r2));
    }`,
})

export function pavementLights(bulbs) {
  const positions = [],
    colors = [],
    uv = []
  for (const [x, y, z, hex] of bulbs) {
    if (y > 20) continue // The control tower's obstruction light faces the sky.
    const door = y > 10
    const radius = door ? 17 : y < 0.8 ? 6 : 10
    const color = new T.Color(hex).convertLinearToSRGB().multiplyScalar(door ? 0.4 : y < 0.8 ? 0.17 : 0.32)
    for (const [u, v] of [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, 1],
      [1, -1],
    ]) {
      positions.push(x + (door ? 6 : 0) + u * radius, 0.42, z + v * radius)
      colors.push(color.r, color.g, color.b)
      uv.push(u, v)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  const mesh = new T.Mesh(geo, pavement)
  mesh.userData.effect = true
  return mesh
}

export function trafficLights(scene, traffic) {
  const beacons = lights(
    traffic.flatMap(() => [
      [0, 0, 0, 0xff3725],
      [0, 0, 0, 0x3bff87],
    ]),
  )
  beacons.frustumCulled = false
  scene.add(beacons)
  const p = new T.Vector3()
  const pos = beacons.geometry.attributes.position
  return () => {
    beacons.visible = sunlight.lamps.value > 0.01
    if (!beacons.visible) return
    let count = 0
    for (const plane of traffic) {
      if (!plane.visible) continue
      const { span, tip } = plane.userData
      for (const side of [-1, 1]) {
        p.set(side * span, tip[0], tip[1])
          .multiply(plane.scale)
          .applyQuaternion(plane.quaternion)
          .add(plane.position)
        pos.setXYZ(count++, p.x, p.y, p.z)
      }
    }
    pos.needsUpdate = true
    beacons.geometry.setDrawRange(0, count)
  }
}
