import * as T from 'three'
import { landingGLSL, sunlight } from './lighting.js'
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
        rain: { value: 0 },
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
  const liveOffset = new T.Vector3()
  return (sky, dt, replayTime, snow = 0, cell = 0) => {
    const rain = sky.rain * (1 - snow) * (1 + cell ** 3)
    drops.material.uniforms.rain.value = rain
    drops.visible = rain > 0.001
    if (!drops.visible) return
    slope.set(sky.windX / 28, -1, sky.windZ / 28)
    if (replayTime === undefined) offset.copy(liveOffset.addScaledVector(slope, 28 * dt))
    else offset.copy(slope).multiplyScalar(28 * replayTime)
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
      float intensity=max(tint.r,max(tint.g,tint.b));
      gl_FragColor=vec4(tint+1.2*glow*intensity,brightness*(glow+.64*(1.-smoothstep(.12,.31,r))));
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
    uniform float lamps, visibility, rain, wetness;
    attribute float bulb;
    varying vec2 strip;
    varying float reflection;
    varying vec2 offset;
    varying vec3 tint;
    void main(){
      offset=uv;
      reflection=bulb;
      vec3 p=position;
      if(bulb>0.){
        // Project the virtual bulb below the runway back onto the tarmac.
        vec3 toEye=cameraPosition-(modelMatrix*vec4(p,1.)).xyz;
        float span=length(toEye.xz);
        vec2 axis=toEye.xz/max(.01,span);
        float along=bulb*span/max(.01,toEye.y+bulb);
        float smear=min(46.,along*.83+3.);
        p.xz+=axis*(along+uv.y*smear)+vec2(axis.y,-axis.x)*uv.x*(.7+.004*span);
        if(wetness<=0. || toEye.y<=0.) p=position;
        reflection*=wetness;
      }
      strip=p.xz;
      vec4 eye=modelViewMatrix*vec4(p,1.);
      float fade=1.-smoothstep(240.,min(visibility,1550.),length(eye.xyz));
      tint=color*fade*lamps*(1.+.35*rain);
      if(bulb>0.) tint*=wetness;
      gl_Position=projectionMatrix*eye;
    }`,
  fragmentShader: `
    varying vec2 offset;
    varying vec3 tint;
    varying vec2 strip;
    varying float reflection;
    void main(){
      if(reflection>0.) {
        if(abs(strip.x)>29. || abs(strip.y)>440.) discard;
        float ripple=sin(strip.y*4.7+sin(strip.x*11.));
        float line=offset.x+.18*ripple;
        gl_FragColor=vec4(tint,exp2(-line*line*6.-offset.y*offset.y*4.)*(.74+.26*ripple));
        return;
      }
      float r2=dot(offset,offset);
      float pool=max(0.,1.-r2);
      gl_FragColor=vec4(tint,pool*pool/(1.+4.*r2));
    }`,
})

export function pavementLights(bulbs) {
  const positions = [],
    heights = [],
    colors = [],
    uv = []
  for (const [x, y, z, hex] of bulbs) {
    if (y > 20) continue // The control tower's obstruction light faces the sky.
    const door = y > 4
    const radius = door ? 12 : y < 0.8 ? 6 : 10
    const color = new T.Color(hex).convertLinearToSRGB().multiplyScalar(door ? 0.4 : y < 0.8 ? 0.17 : 0.32)
    const corners = [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, 1],
      [1, -1],
    ]
    for (const [u, v] of corners) {
      positions.push(x + (door ? 6 : 0) + u * radius, 0.42, z + v * radius)
      colors.push(color.r, color.g, color.b)
      uv.push(u, v)
      heights.push(0)
    }
    if (!door && Math.abs(x) < 31) {
      for (const [u, v] of corners) {
        positions.push(x, 0.21, z)
        colors.push(color.r * 4, color.g * 4, color.b * 4)
        uv.push(u, v)
        heights.push(y - 0.18)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('bulb', new T.Float32BufferAttribute(heights, 1))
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

// Scheduled aircraft have a level runway or harbor beneath their final
// approach. Draw just the lit patch there, using the player's beam profile.
const footprint = new T.PlaneGeometry(96, 150).rotateX(-Math.PI / 2).translate(0, 0, -75)
export function arrivalLights(scene, plane) {
  const [x, y, z] = plane.userData.lens
  const bulbs = lights([
    [-x, y, z, 0xfff4cc],
    [x, y, z, 0xfff4cc],
  ])
  plane.add(bulbs)
  const origins = [new T.Vector3(), new T.Vector3()]
  const direction = new T.Vector3()
  const strength = { value: 0 }
  const pool = new T.Mesh(
    footprint,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: {
        landingOrigins: { value: origins },
        landingDir: { value: direction },
        landingPower: strength,
      },
      vertexShader: `
      varying vec3 p;
      void main() {
        p=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `
      ${landingGLSL}
      varying vec3 p;
      void main() {
        gl_FragColor=vec4(1.,.93,.75,.34*landingLight(p)*(1.-smoothstep(90.,140.,distance(p,landingOrigins[0]))));
      }`,
    }),
  )
  scene.add(pool)
  const eye = new T.Vector3()
  return (camera, floor) => {
    const height = plane.position.y - floor
    const power =
      sunlight.lamps.value *
      (1 - T.MathUtils.smoothstep(height, 60, 130)) *
      T.MathUtils.smoothstep(plane.userData.speed, 0, 12)
    const distance = camera.position.distanceTo(plane.position)
    direction.set(0, -0.093, -1).normalize().applyQuaternion(plane.quaternion)
    const facing = eye.subVectors(camera.position, plane.position).normalize().dot(direction)
    bulbs.visible = plane.visible && power > 0 && facing > 0
    if (bulbs.visible) {
      const tint = bulbs.geometry.attributes.color
      const glow = T.MathUtils.smoothstep(facing, 0, 0.8) * power
      for (let i = 0; i < 2; i++) tint.setXYZ(i, glow, glow * 0.9, glow * 0.65)
      tint.needsUpdate = true
    }
    strength.value = power * (1 - T.MathUtils.smoothstep(distance, 380, 760))
    pool.visible = plane.visible && strength.value > 0 && height < 55
    if (!pool.visible) return
    plane.updateMatrix()
    origins[0].set(-x, y, z).applyMatrix4(plane.matrix)
    origins[1].set(x, y, z).applyMatrix4(plane.matrix)
    pool.position.set(plane.position.x, floor, plane.position.z)
    pool.rotation.y = plane.rotation.y
  }
}
