import * as T from 'three'
import { sunlight } from './lighting.js'
import { random, TAU } from './world.js'
import { sweetSpot } from './racing.js'
import { fixedGear } from './planes.js'

// The marker bands and traveling glints share one continuous surface.
// Compute the edge softness in pixels so the pattern stays crisp at range.
const rim = new T.TorusGeometry(1, 0.062, 24, 160)
const bloom = new T.RingGeometry(0.79, 1.21, 128)
function gateColor(action) {
  return action === 'roll' ? 0xff3389 : action === 'boost' ? 0x00dcff : action === 'parcel' ? 0x45ffa2 : 0xffbe10
}

export function ring(action, active) {
  const group = new T.Group()
  const color = gateColor(action)
  if (!active) {
    group.add(
      new T.Mesh(
        new T.TorusGeometry(1, 0.031, 8, 96),
        new T.MeshBasicMaterial({ color, opacity: 0.86, transparent: true, depthWrite: false }),
      ),
    )
    return group
  }
  const finish = (group.userData.finish = { value: false })
  const uniforms = { ink: { value: new T.Color(color) }, time: sunlight.time, night: sunlight.night, finish }
  group.add(
    new T.Mesh(
      rim,
      new T.ShaderMaterial({
        uniforms,
        vertexShader: `
      varying vec2 coord;
      void main(){
        coord=uv*6.2831853;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
        fragmentShader: `
      uniform float time;
      uniform vec3 ink;
      uniform bool finish;
      varying vec2 coord;
      void main(){
        float side=cos(coord.y);
        float band=cos(8.*coord.x);
        float aa=min(.19,max(.008,fwidth(band)*.55));
        float white=smoothstep(.87-aa,.87+aa,band);
        float flash=pow(max(0.,cos(3.*coord.x-2.7*time)),38.);
        // Enamel around a hot inner light, with a darker outer bevel so
        // the gate remains readable against white clouds.
        float glint=1.-smoothstep(.035,.2,abs(side-.46));
        float bevel=smoothstep(.58,.95,side);
        vec3 paint=ink*mix(1.28,.71,side*.5+.5);
        paint*=1.-.68*bevel;
        paint+=vec3(1.,.89,.62)*(.52*glint+flash*1.18)*(1.-bevel);
        float bar=max(white,smoothstep(.53,.84,-side));
        paint=mix(paint,vec3(2.,1.84,1.37),bar*(1.-bevel));
        if(finish){
          float flag=sin(32.*coord.x)*side;
          float edge=clamp(.5*fwidth(flag),.001,.5);
          vec3 squares=mix(vec3(.004,.021,.059),vec3(1.),smoothstep(-edge,edge,flag));
          paint=mix(squares,paint,smoothstep(.7,.82,abs(side)));
        }
        gl_FragColor=vec4(paint,1.);
        #include <colorspace_fragment>
      }`,
      }),
    ),
  )
  group.add(
    new T.Mesh(
      bloom,
      new T.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        vertexShader: `
      varying vec2 xy;
      void main(){
        xy=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
        fragmentShader: `
      uniform vec3 ink;
      uniform float night, time;
      varying vec2 xy;
      void main(){
        float r=length(xy);
        float edge=abs(r-1.);
        float aura=1.-smoothstep(.02,.2,edge);
        float a=atan(xy.y,xy.x);
        float chase=pow(max(0.,cos(3.*a-2.7*time)),16.);
        float light=aura*aura*(.46+.32*night+.38*chase);
        gl_FragColor=vec4(ink*1.22,light);
        #include <colorspace_fragment>
      }`,
      }),
    ),
  )
  if (!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    group.add(gateStars(uniforms))
  // Four inward pointers make the live ring distinct against cloud or snow.
  const positions = []
  for (let i = 0; i < 4; i++) {
    const a = (i * TAU) / 4
    for (const edge of [-0.105, 0.105])
      for (const [x, y] of [
        [edge, 1.205],
        [0, 1.105],
        [0, 1.175],
        [edge, 1.205],
        [0, 1.175],
        [edge, 1.275],
      ])
        positions.push(Math.cos(a) * x - Math.sin(a) * y, Math.sin(a) * x + Math.cos(a) * y, 0)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  const pointers = new T.Mesh(geometry, new T.MeshBasicMaterial({ color, side: T.DoubleSide }))
  group.add(pointers)
  group.userData.pointers = pointers
  return group
}

// A single batch of flecks catches the three travelling highlights on
// the rim. Project each point in world units, capped for close passes.
function gateStars(uniforms) {
  const rng = random(177)
  const seeds = []
  for (let i = 0; i < 72; i++) seeds.push((i + rng()) * TAU / 72, rng(), rng())
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(seeds, 3))
  // The position attribute holds seeds rather than Cartesian coordinates.
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), 1.4)
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float time;
      varying float shine;
      void main(){
        float phase=fract(position.y+time*.37);
        float a=position.x+time*.085;
        float bright=pow(max(0.,cos(3.*a-2.7*time)),8.);
        float radius=1.05+phase*(.055+.24*position.z);
        vec3 p=vec3(radius*vec2(cos(a),sin(a)),.05+.13*phase);
        float scale=length(modelViewMatrix[0].xyz);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        float size=scale/max(1.,gl_Position.w);
        shine=sin(3.14159*phase)*(.5+.5*position.z)*(1.-smoothstep(.32,.87,size));
        gl_PointSize=clamp(size*(39.+73.*position.z+95.*bright),2.,43.);
      }`,
    fragmentShader: `
      uniform vec3 ink;
      varying float shine;
      void main(){
        vec2 q=abs(gl_PointCoord*2.-1.);
        float d=length(q);
        float star=1.-smoothstep(.14,1.,d+5.*min(q.x,q.y));
        float core=1.-smoothstep(.08,.32,d);
        float halo=max(0.,1.-d);
        gl_FragColor=vec4(mix(ink*1.5,vec3(2.),core),shine*min(1.,star+.54*halo*halo));
        #include <colorspace_fragment>
      }`,
  })
  return new T.Points(geometry, material)
}

// A broken circle in the gate plane marks the exact scoring radius. Keep
// strokes in screen pixels so they don't grow over the view on approach.
export function precisionTarget() {
  const uniforms = { locked: { value: 0 }, opacity: { value: 0 } }
  const mesh = new T.Mesh(
    new T.RingGeometry(0.7, 1.3, 80),
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `
        varying vec2 xy;
        void main(){
          xy=position.xy;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        uniform float locked, opacity;
        varying vec2 xy;
        void main(){
          float r=length(xy);
          float d=abs(r-1.)/max(.0001,fwidth(r));
          float arc=min(abs(xy.x),abs(xy.y))/r;
          float segments=smoothstep(.28-.14*locked,.31-.14*locked,arc);
          float core=1.-smoothstep(.55,1.36,d);
          float edge=1.-smoothstep(1.42,2.5,d);
          vec3 light=mix(vec3(1.),vec3(.08,1.,.67),locked);
          gl_FragColor=vec4(mix(vec3(.004,.03,.08),light,core),opacity*segments*edge*(.62+.38*core));
          #include <colorspace_fragment>
        }`,
    }),
  )
  mesh.visible = false
  return {
    mesh,
    place(gate, radius, distance, centered) {
      mesh.visible = distance > 60 && distance < 850
      if (!mesh.visible) return 0
      mesh.position.copy(gate)
      mesh.rotation.y = -gate.heading
      mesh.scale.setScalar(radius * sweetSpot)
      uniforms.locked.value = Number(centered)
      uniforms.opacity.value =
        T.MathUtils.smoothstep(distance, 60, 145) * (1 - T.MathUtils.smoothstep(distance, 640, 850))
      return uniforms.opacity.value
    },
  }
}
// Expand the recorded path towards the camera in the shader. The trail
// keeps its width when the plane banks and when viewed from either side.
export function trail(scene, width, opacity) {
  const g = new T.BufferGeometry()
  const paths = new T.BufferAttribute(new Float32Array(34 * 3), 3)
  const directions = new T.BufferAttribute(new Float32Array(34 * 3), 3)
  const coords = [],
    ix = []
  for (let i = 0; i <= 16; i++) {
    coords.push(-1, i / 16, 1, i / 16)
    if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 + 1, i * 2 - 1)
  }
  g.setIndex(ix)
  g.setAttribute('position', paths)
  g.setAttribute('direction', directions)
  g.setAttribute('uv', new T.Float32BufferAttribute(coords, 2))
  const uniforms = {
    opacity: { value: opacity },
    width: { value: width },
    power: { value: 0 },
    ice: { value: false },
    tint: { value: new T.Color(0) },
    night: sunlight.night,
    dusk: sunlight.dusk,
  }
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      attribute vec3 direction;
      varying vec2 shape;
      uniform float width, power;
      void main(){
        shape=uv;
        vec4 p=modelViewMatrix*vec4(position,1.);
        vec3 across=cross(p.xyz,mat3(viewMatrix)*direction);
        float radius=width*(.63+uv.y*3.2+power*.61);
        p.xyz+=across*(uv.x*radius/max(length(across),.00001));
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec2 shape;
      uniform float night, dusk, power, opacity;
      uniform bool ice;
      uniform vec3 tint;
      void main(){
        // MSAA can sample a ribbon edge with the pixel centre outside it.
        // Keep the base of pow nonnegative and the edge fully transparent.
        float core=max(0.,1.-abs(shape.x));
        float soft=core*core*(3.-2.*core);
        vec3 hue=mix(vec3(.88,.98,1.),vec3(1.,.72,.54),dusk);
        hue=mix(hue,vec3(.21,.78,1.),night*.54+power*.39);
        float hot=power*core*(1.-shape.y);
        // A narrow white filament in a broader blue wake under load.
        float filament=pow(core,6.)*power;
        hue=mix(hue,vec3(.085,.72,1.),power*.78)+vec3(1.8,1.3,.93)*filament;
        if(dot(tint,tint)>0.) hue=tint*(1.+power*.6)+vec3(.32)*filament;
        float fade=clamp(1.-shape.y,0.,1.);
        if(ice){
          hue=mix(vec3(1.15,1.23,1.3),vec3(1.,.64,.42),dusk);
          hue=mix(hue,vec3(.19,.28,.46),night);
          fade*=smoothstep(.0,.047,shape.y);
        }
        gl_FragColor=vec4(hue,opacity*soft*fade*(1.-.54*night+.44*hot));
        #include <colorspace_fragment>
      }`,
  })
  const m = new T.Mesh(g, material)
  m.frustumCulled = false
  scene.add(m)
  // Keep the exhaust where it was emitted as an aircraft pitches over a ridge.
  const history = Array.from({ length: 17 }, () => new T.Vector3())
  const tip = new T.Vector3(),
    tangent = new T.Vector3()
  const drift = new T.Vector2()
  let started = false
  return (obj, x, len, swell = 0, sky, tint, size = 1) => {
    uniforms.width.value = width * size
    m.visible = obj.visible && len > 0
    if (!m.visible) {
      started = false
      return
    }
    uniforms.ice.value = !!sky
    uniforms.tint.value.set(tint || 0)
    uniforms.opacity.value = opacity * (obj.userData.fade ?? 1)
    uniforms.power.value = swell
    if (x) tip.set(x, obj.userData.tip[0], obj.userData.tip[1]).applyMatrix4(obj.matrixWorld)
    else if (sky) tip.set(0, 0, 4).applyMatrix4(obj.matrixWorld)
    else tip.copy(obj.position)
    const spacing = len / 16
    if (!started || history[0].distanceToSquared(tip) > 100 ** 2) {
      history.forEach((point, i) =>
        point
          .set(0, 0, i * spacing)
          .applyQuaternion(obj.quaternion)
          .add(tip),
      )
      started = true
    } else if (sky) {
      // Move old emissions by the integrated wind, including during gusts.
      for (const point of history) {
        point.x += sky.driftX - drift.x
        point.z += sky.driftZ - drift.y
      }
    }
    if (sky) drift.set(sky.driftX, sky.driftZ)
    history[0].copy(tip)
    for (let i = 1; i < history.length; i++) {
      const distance = history[i].distanceTo(history[i - 1])
      if (distance > spacing) history[i].lerp(history[i - 1], 1 - spacing / distance)
    }
    for (let i = 0; i <= 16; i++) {
      const point = history[i]
      tangent.subVectors(history[Math.min(i + 1, 16)], history[Math.max(i - 1, 0)])
      for (let j = i * 2; j <= i * 2 + 1; j++) {
        paths.setXYZ(j, point.x, point.y, point.z)
        directions.setXYZ(j, tangent.x, tangent.y, tangent.z)
      }
    }
    paths.needsUpdate = true
    directions.needsUpdate = true
  }
}

export function contrail(scene) {
  const draw = trail(scene, 2.7, .76)
  return (plane, sky, enabled = true) => {
    const cold = T.MathUtils.smoothstep(plane.position.y, 490, 710)
    draw(plane, 0, enabled ? 1240 * cold : 0, 0, sky)
  }
}

// A perfect pass sheds a short fan of light from each wingtip. Record the
// crossing pose once so the sparks keep their momentum as the pilot turns.
export function gateSparks(scene) {
  const rng = random(304)
  const seeds = []
  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) seeds.push(side * (0.18 + rng()), rng() - 0.48, rng())
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(seeds, 3))
  const uniforms = {
    age: { value: 0 },
    speed: { value: 0 },
    tip: { value: new T.Vector3() },
    tint: { value: new T.Color() },
  }
  const sparks = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
      uniform vec3 tip;
      uniform float age, speed;
      varying float fade;
      void main(){
        float seed=position.z;
        vec3 p=tip;
        p.x*=sign(position.x);
        p+=age*vec3(position.x*10.,position.y*17.,9.+seed*12.-speed);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        eye.xyz-=age*age*4.9*viewMatrix[1].xyz;
        gl_Position=projectionMatrix*eye;
        float spark=.77+.23*sin(27.*age+seed*23.);
        gl_PointSize=clamp((95.+seed*215.)*spark/max(1.,-eye.z),3.,33.);
        fade=1.-smoothstep(.09+seed*.21,.62,age);
      }`,
      fragmentShader: `
      uniform vec3 tint;
      varying float fade;
      void main(){
        vec2 xy=abs(gl_PointCoord-.5)*2.;
        float r=length(xy);
        float core=1.-smoothstep(.1,.46,r+min(xy.x,xy.y)*3.);
        float ray=1.-smoothstep(.25,.98,r+min(xy.x,xy.y)*4.);
        float halo=max(1.-r,0.);
        gl_FragColor=vec4(mix(tint,vec3(1.),core),fade*min(1.,halo*halo*.72+ray));
        #include <colorspace_fragment>
      }`,
    }),
  )
  sparks.frustumCulled = false
  sparks.visible = false
  scene.add(sparks)
  let crossing, start
  return {
    emit(s, plane, action) {
      if (!s.streak || !plane) return
      crossing = s
      start = s.time
      sparks.position.copy(s)
      sparks.rotation.set(s.pitch, -s.heading, -s.bank - s.roll, 'YXZ')
      uniforms.speed.value = s.speed
      uniforms.tip.value.set(plane.userData.span, ...plane.userData.tip).multiply(plane.scale)
      uniforms.tint.value.set(gateColor(action))
    },
    update(s, enabled) {
      const age = s.time - start
      sparks.visible = enabled && s === crossing && age >= 0 && age < 0.62
      if (sparks.visible) uniforms.age.value = age
      else crossing = null
    },
  }
}

// Anchor tire dust and spray to first contact. The aircraft rolls away
// while rubber smoke disperses or the drops fall back into the wake.
export function touchdownMist(scene) {
  const rng = random(638),
    seeds = []
  for (const side of [-1, 1]) for (let i = 0; i < 35; i++) seeds.push(side * (0.2 + rng()), rng(), rng())
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(seeds, 3))
  const uniforms = {
    age: { value: 0 },
    track: { value: 0 },
    water: { value: false },
    light: { value: 1 },
  }
  const mist = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
      uniform float age, track;
      uniform bool water;
      varying float fade;
      void main(){
        float t=max(0.,age-position.z*.09);
        float size;
        vec3 p=vec3(sign(position.x)*track,.08,0.);
        if(water){
          p+=vec3(3.6*position.x,2.+position.y*4.-4.9*t,-8.*position.z)*t;
          size=.06+.19*position.y;
          fade=step(0.,p.y)*.7*(1.-smoothstep(.16,.8,t));
        }else{
          p.z-=position.z*1.7;
          p+=vec3(position.x*.89,.4+position.y,-position.z*4.)*t;
          size=.35+t*(1.65+position.y);
          fade=.051*(1.-smoothstep(.04,.73,t));
        }
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(760.*size/max(1.,-eye.z),1.,128.);
        fade*=smoothstep(0.,.04,t);
      }`,
      fragmentShader: `
      uniform float light;
      varying float fade;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(vec3(.86,.93,1.)*light,fade*(1.-smoothstep(.0,1.,r)));
        #include <colorspace_fragment>
      }`,
    }),
  )
  mist.frustumCulled = false
  scene.add(mist)
  return (s, age, spec, enabled) => {
    const flip = s.flipLevel !== undefined
    const contact = flip ? s : s.landing
    mist.visible = enabled && contact?.x !== undefined && age >= 0 && age < 0.9
    if (!mist.visible) return
    const level = s.flipLevel ?? contact.level ?? 0
    mist.position.set(contact.x, s.afloat || flip ? level + 0.16 : 18.68, contact.z)
    mist.scale.setScalar(flip ? 2.2 : spec.glider ? 0.6 : 1)
    mist.rotation.y = -s.heading
    uniforms.age.value = age
    uniforms.track.value = spec.glider ? 0 : spec.frame === 6 ? 1.28 : fixedGear(spec) ? 1.06 : 1.65 * spec.modelScale
    uniforms.water.value = s.afloat || flip
    uniforms.light.value = 1 - sunlight.night.value * 0.78
  }
}

// A tapered slipstream at the edge of the pilot's field of view. Keep the
// centre clear for precision passes. Each streak accelerates as it sweeps
// past, with its own launch phase so they never pulse in unison.
export function slipstream(scene) {
  const quad = new T.PlaneGeometry(1, 1)
  const geometry = new T.InstancedBufferGeometry()
  geometry.setIndex(quad.index)
  geometry.setAttribute('position', quad.attributes.position)
  geometry.setAttribute('uv', quad.attributes.uv)
  const rng = random(394)
  const seeds = []
  for (let i = 0; i < 84; i++) seeds.push((i + rng()) * TAU / 84, rng(), rng())
  geometry.setAttribute('seed', new T.InstancedBufferAttribute(new Float32Array(seeds), 3))
  const uniforms = {
    power: { value: 0 },
    time: sunlight.time,
    night: sunlight.night,
  }
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    vertexShader: `
      attribute vec3 seed;
      uniform float time, power;
      varying vec2 shape;
      varying float strength;
      void main(){
        float f=fract(time*(1.32+seed.z*.92)+seed.y);
        vec2 direction=vec2(cos(seed.x),sin(seed.x));
        vec2 side=vec2(-direction.y,direction.x);
        float radius=.49+seed.z*.23+f*(.34+.68*f);
        float extent=(.04+.33*f)*(.5+seed.z)*power;
        vec2 p=direction*(radius-extent*uv.y);
        float width=(.002+.009*seed.z*seed.z)*(.45+f);
        p+=side*width*position.x*2.;
        shape=vec2(position.x*2.,uv.y);
        strength=smoothstep(.0,.45,f)*(1.-smoothstep(.77,1.,f))*power;
        strength*=.27+.32*seed.z;
        gl_Position=vec4(p,0.,1.);
      }`,
    fragmentShader: `
      uniform float night;
      varying vec2 shape;
      varying float strength;
      void main(){
        float head=smoothstep(0.,.1,shape.y);
        float tail=1.-smoothstep(.1,1.,shape.y);
        float edge=1.-smoothstep(.0,1.,abs(shape.x));
        vec3 color=mix(vec3(.38,.83,1.),vec3(1.6),edge*tail);
        gl_FragColor=vec4(color,strength*head*tail*edge*edge*(1.-night*.67));
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 10
  scene.add(mesh)
  return (power) => {
    mesh.visible = power > 0.06
    uniforms.power.value = power
  }
}
