import * as T from 'three'
import { footprint } from './contactShadows.js'
import { model, landmarkModel, enamel, cream, teal, blue, gold, ink, coral } from './models.js'
import { TAU, height, mix, random, regions } from './world.js'
import { sunlight, windowColor } from './lighting.js'
import { lights } from './atmosphere.js'
import { landmarks, pose, gullCourse } from './explore.js'

// Local +X is forward. Loft the woodwork and paint bands on the same
// stations so the raised bow, transom, deck edge and stanchions all meet.
function hull(m, length, beam, freeboard, paint, timber) {
  const sides = [-1, 1]
  const edge = (u, v, side) => [
    length * (u - 0.5) + (v - 1) * (u - 0.5) * length * 0.074,
    freeboard * (v - 0.72 + 0.72 * v + 0.29 * u ** 5 + 0.17 * (1 - u) ** 5),
    side * beam * 0.5 * (1 - u ** 2.4) * (0.6 + 0.4 * Math.sin(u * Math.PI)) * (0.55 + 0.45 * Math.sqrt(v)),
  ]
  const bands = timber
    ? [ink, 0x88422c, gold, 0xb36036, ink, gold]
    : [0x8e3225, ink, cream, paint, cream, 0xefe5c4]
  const levels = [0, 0.4, 0.49, 0.55, 0.83, 0.93, 1]
  for (const s of sides) {
    if (timber) {
      m.panels(48, bands.length, (u, v) => edge(u, levels[Math.round(v * bands.length)], s),
        (_, j) => bands[j])
    } else {
      for (let j = 0; j < bands.length; j++)
        m.patch(bands[j], 20, 1, (u, v) => edge(u, mix(levels[j], levels[j + 1], v), s))
    }
    for (let j = 0; j < 16; j++) {
      const rail = (i, h) => {
        const [x, y, z] = edge(i / 16, 1, s)
        return [x, y + h * length * 0.028, z]
      }
      m.beam(cream, rail(j, 0), rail(j, 1), length * 0.0029)
      m.beam(timber ? gold : cream, rail(j, 1), rail(j + 1, 1), length * 0.0028)
      if (j > 1 && j < 13) {
        const [x, y, z] = edge(j / 16, 0.68, s)
        m.drum(gold, x, y, z, length * 0.013, length * 0.013, length * 0.012, 10, 0, Math.PI / 2)
        m.drum(
          ink,
          x,
          y,
          z + s * length * 0.007,
          length * 0.009,
          length * 0.009,
          length * 0.011,
          10,
          0,
          Math.PI / 2,
        )
      }
    }
  }
  const across = (u, v, s) => edge(u, v, 2 * s - 1)
  m.patch(paint, 1, 6, (u, v) => across(0, timber ? levels[Math.round(v * 6)] : v, u))
  for (let j = 0; j < 8; j++)
    m.patch(j % 2 ? 0xd59657 : 0xe8ad6a, timber ? 48 : 20, 1, (u, v) => across(u, 1, (j + v) / 8))
}

// Reinforced head and foot, batten seams and a full belly on each sail.
function canvas(m, color, shape) {
  for (let j = 0; j < 16; j++) {
    const stripe = j === 0 || j === 12 || j === 14 || j === 15
    m.patch(stripe ? color : j % 2 ? 0xfff5d9 : 0xfffdfa, 8, 1, (u, v) => shape(u, (j + v) / 16))
  }
}
function cutter(color) {
  const m = model(new T.Group())
  hull(m, 38, 11, 3.1, color, false)
  m.box(cream, -3, 4, 0, 13, 2, 6.5)
  m.box(windowColor, -3, 5.2, 0, 12, 1.6, 6)
  m.box(cream, -3, 6.2, 0, 13, 0.5, 6.9)
  m.box(0x7a4636, -13, 3.85, 0, 5, 0.5, 4)
  for (const s of [-1, 1]) {
    m.box(cream, -13, 4.25, s * 2.2, 6, 1.3, 0.7)
    for (let j = -1; j <= 1; j++) m.box(cream, -3 + j * 3.5, 5, s * 3, 0.36, 2, 0.2)
    m.beam(ink, [1, 3, s * 4.7], [2, 38, 0], 0.085)
  }
  m.drum(ink, 2, 24, 0, 0.21, 0.38, 40, 8)
  m.beam(ink, [2, 25, -3], [2, 25, 3], 0.15)
  m.group.add(
    lights([
      [2, 25, -3, 0xff3827],
      [2, 25, 3, 0x37ffaf],
      [-17, 4, 0, 0xfff4cd],
    ]),
  )
  m.beam(ink, [-17, 4, 0], [2, 43, 0], 0.085)
  m.beam(ink, [18.4, 4, 0], [2, 41, 0], 0.09)
  const rig = model(m.group)
  rig.group.name = 'sails'
  rig.beam(ink, [2, 8, 0], [-15, 8, 5.2], 0.27)
  rig.patch(color, 4, 1, (u, v) => [2 - 6 * u, 44 - u - v * (2 - u), 0.55 * Math.sin(u * 5)])
  canvas(rig, color, (u, v) => [
    1.74 - u * (17 - 15 * v),
    8.3 + 34 * v,
    (5.2 * u + 2.7 * Math.sin(u * Math.PI)) * (1 - v),
  ])
  canvas(rig, color, (u, v) => [
    mix(18 - 13 * u, 2.7, v),
    5.1 + 33.7 * v + 1.8 * u * (1 - v),
    (6 * u + 3.7 * Math.sin(u * Math.PI)) * (1 - v),
  ])
  footprint(m.group, 60, 24, { water: true })
  rig.finish(true)
  return m.finish(true)
}

export function ship(root) {
  const m = landmarkModel(root)
  footprint(m.group, 185, 65, { water: true })
  hull(m, 128, 35, 13, 0x83472f, true)
  m.rounded(0x763a29, -43, 17, 0, 30, 10, 20, 1.5)
  m.rounded(gold, -43, 22.5, 0, 32, 1.3, 22, 0.61)
  for (let j = 0; j < 6; j++)
    for (const s of [-1, 1]) {
      m.box(windowColor, -55 + j * 5, 18, s * 10.1, 3.6, 4, 0.3)
      m.box(windowColor, -58.1, 18, j * 3 - 7.5, 0.3, 4, 2)
    }
  // Lanterns and a gilded stern gallery sit above the captain's cabin.
  for (const side of [-1, 1]) {
    m.box(0x69372c, -43, 23.55, side * 10, 33, 1, 1)
    m.box(gold, -43, 27, side * 10, 33, 0.7, 0.8)
    for (let j = 0; j <= 8; j++) m.drum(ink, -59 + 4 * j, 25, side * 10, 0.25, 0.38, 4, 6)
    m.drum(ink, -57, 28, side * 10, 0.7, 0.7, 4, 6)
    m.drum('*ffcd5e', -57, 31, side * 10, 1.55, 1.25, 3.6, 6)
    m.drum(ink, -57, 33.2, side * 10, 0.7, 2, 1.5, 6)
    m.box(gold, -58.75, 18, side * 9.6, 1.6, 9, 1.6)
    // A pair of clinker-built tenders with dark wells and cross benches.
    m.oval(0x7e3720, 15, 15, side * 10, 11, 3.5, 3.9)
    m.oval(cream, 15, 17, side * 10, 10.5, 2.1, 3.55)
    m.oval(ink, 15, 17.65, side * 10, 9.7, 1.65, 3)
    for (const x of [10, 15, 20]) m.box(0xba6934, x, 19.2, side * 10, 1.25, 0.6, 5.8)
    m.beam(ink, [46, 14, side * 6], [88, 29, 0], 0.27)
    m.beam(ink, [60, 7, side * 2], [88, 29, 0], 0.3)
  }
  m.box(gold, -59, 27, 0, 0.8, 0.8, 21)
  m.box(0x85492b, -59, 24, 0, 1, 2, 21)
  for (let j = -2; j <= 2; j++) m.drum(ink, -59, 25, j * 4, 0.25, 0.38, 4, 6)
  m.beam(0x74341c, [44, 14, 0], [90, 30, 0], 1.2)
  for (const [x, top] of [
    [-38, 77],
    [0, 101],
    [35, 85],
  ]) {
    m.drum(0x633d2b, x, top / 2 + 7, 0, 0.6, 1.46, top - 14)
    m.drum(gold, x, top - 5, 0, 1.3, 1.3, 1.5)
    m.drum(0x7c3b25, x, top - 29, 0, 4, 2.5, 4)
    m.drum(gold, x, top - 27, 0, 4.2, 4.2, 0.8)
    m.oval(gold, x, top + 0.6, 0, 1, 1, 1)
    for (const s of [-1, 1]) {
      m.beam(ink, [x, top - 2, 0], [x - 8 * s, top - 9, (x === -38 ? 14 : 18) * s], 0.19)
      m.beam(
        ink,
        [x - 8 * s, top - 9, (x === -38 ? 14 : 18) * s],
        [x - 8 * s, top - 31, (x === -38 ? 19.7 : 25) * s],
        0.16,
      )
    }
    for (const s of [-1, 1]) {
      for (const k of [-1, 1]) m.beam(ink, [x + 7 * k, 14, s * (x === 35 ? 7 : 12)], [x, top - 26, 0], 0.21)
      for (let i = 0; i < 12; i++) {
        const v = i / 12
        const rung = (k) => [x + 7 * k * (1 - v), mix(14, top - 26, v), s * (x === 35 ? 7 : 12) * (1 - v)]
        m.beam(ink, rung(-1), rung(1), 0.13)
      }
    }
    for (const j of [0, 1]) {
      const width = (j ? 23 : 16) * (x === -38 ? 0.77 : 1),
        y = top - 9 - 22 * j
      const h = j ? (x === -38 ? 20 : x === 35 ? 26 : 34) : 17
      m.beam(ink, [x + 8, y, -width - 2], [x - 8, y, width + 2], 0.58)
      // Continuous camber across the broad stripes. A smaller billow
      // between the stitched seams pulls the foot of each panel forward.
      m.panels(36, 14, (u, v) => {
        const f = 2 * u - 1
        const puff = Math.sin(Math.PI * v) * (9 - 4.41 * f * f + 0.44 * Math.sin(9 * Math.PI * u) ** 2)
        return [
          x - 7.3 * f + puff,
          y - v * (h + 3 * f * f),
          f * width * (1 + 0.07 * v),
        ]
      }, (i) => {
        const k = Math.floor(i / 4)
        return k === 1 || k === 7 ? cream : k % 2 ? 0xe53932 : 0xc21e36
      })
    }
    m.patch(x === 0 ? ink : coral, 18, 2, (u, v) => [
      x - 20 * u,
      top - (x === 0 ? 10 : 5) * v - 2 * u,
      2 * Math.sin(7 * u),
    ])
    if (x === 0) {
      // Apply the emblem to the curved flag so it reads from both sides.
      for (const s of [-1, 1]) {
        m.patch(cream, 24, 4, (u, v) => {
          const a = TAU * u,
            x = 10 + 3 * v * Math.cos(a)
          return [-x, top - 5.8 + 3 * v * Math.sin(a), 2 * Math.sin(0.35 * x) + s * 0.4]
        })
        for (const k of [-1, 1])
          m.oval(ink, -10 + k, top - 5.5, 2 * Math.sin(0.35 * (10 - k)) + s * 0.77, 0.59, 0.8, 0.45)
      }
    }
  }
  for (let j = 0; j < 2; j++) {
    const x = 68 + j * 21
    m.beam(ink, [35, 82, 0], [x, 29, 0], 0.24)
    m.patch(j ? cream : coral, 16, 12, (u, v) => [
      mix(x - 19 * u, 36, v),
      29 + 51 * v + 3 * u * (1 - v),
      (3 * Math.sin(Math.PI * u) + 7 * u) * (1 - v),
    ])
  }
  for (const [a, b, h] of [
    [-38, 0, 76],
    [0, 35, 84],
  ])
    m.beam(ink, [a, h, 0], [b, h, 0], 0.19)
  m.finish(true, enamel)
  // Scale the hull and the origin of its wake together.
  m.group.scale.setScalar(0.62)
  const trail = wake(root)
  return (time, sky) => {
    const a = time * gullCourse.rate + gullCourse.phase
    sail(m.group, trail, gullCourse, time, sky, 128 * m.group.scale.x)
    m.group.rotation.x = m.group.rotation.x * 0.4 + 0.038 * Math.sin(time * 0.8)
    m.group.position.y += 0.46 * Math.sin(a * 51)
  }
}

const sections = 30
// Each strip spans the water about a past point on the course. Keep the
// vertices level even when the boat pitches. Foam breaks up in world space.
const wash = new T.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: T.DoubleSide,
  uniforms: sunlight,
  vertexShader: `
    varying vec2 sea, ribbon;
    void main(){
      vec4 p=modelMatrix*vec4(position,1.);
      sea=p.xz;
      ribbon=uv;
      gl_Position=projectionMatrix*viewMatrix*p;
    }`,
  fragmentShader: `
    varying vec2 sea,ribbon;
    uniform float time,night,cloud,visibility;
    float noise(vec2 p){
      vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    void main(){
      float d=length(cameraPosition-vec3(sea.x,0.,sea.y));
      float u=ribbon.x, v=abs(ribbon.y);
      float swell=sin(sea.y*1.18+time*1.4+.9*sin(sea.x*.84-time));
      float n=noise(floor(sea*vec2(1.3,2.4)+swell));
      float jitter=swell*.34+n*.62+.46*sin(sea.x*1.3+time);
      float width=.023+.23*u;
      float arc=u*.55+.16*(1.-exp(-u*9.));
      float crest=v-arc+jitter*width*.32;
      float edge=1.-smoothstep(.0,width,abs(crest));
      float ripples=1.-smoothstep(.0,width*.48,abs(crest+width*1.3));
      float trail=(1.-smoothstep(.0,.12+u*.21,v))*smoothstep(.22,.36,u);
      float broken=smoothstep(.15,.92,n+.26*swell+.27*sin(95.*u+v*26.));
      float foam=edge*(.95-u*.67+broken*.56)+ripples*broken*.6+trail*(.17+broken*.67);
      float contact=(1.-smoothstep(.11,.33,v))*(1.-smoothstep(.08,.23,abs(u-.15)));
      float fade=(1.-smoothstep(.17,1.,u))*smoothstep(0.,.044,u)*(1.-smoothstep(400.,min(2100.,visibility),d));
      vec3 tint=mix(vec3(.005,.095,.15),vec3(.82,1.,.98),smoothstep(.0,.66,foam));
      tint*=mix(vec3(1.),vec3(.085,.18,.31),night)*(1.-.45*cloud);
      gl_FragColor=vec4(tint,fade*min(.93,foam+.53*contact));
      #include <colorspace_fragment>
    }`,
})
function wake(root) {
  const geo = new T.PlaneGeometry(1, 1, 1, sections)
  const mesh = new T.Mesh(geo, wash)
  const { uv } = geo.attributes
  for (let i = 0; i <= sections; i++) for (let j = 0; j < 2; j++) uv.setXY(i * 2 + j, i / sections, j * 2 - 1)
  mesh.userData.effect = true
  mesh.userData.site = true
  root.add(mesh)
  return mesh
}
function sail(boat, trail, course, time, sky, length) {
  const p = pose(course, time)
  // A light sea breeze under the regional wind keeps the sails filled on
  // clear days. Pass the boom and both sails across the deck on each tack.
  const wind = sky ? (sky.windX + 1) * Math.sin(p.yaw) + (sky.windZ + 2) * Math.cos(p.yaw) : 0
  const trim = Math.tanh(0.65 * wind)
  const sails = boat.getObjectByName('sails')
  if (sails) sails.scale.z = trim || 0.001
  const wave = Math.sin(1.43 * time + course.phase) * (1 + 0.09 * (sky?.speed || 0))
  boat.position.set(p.x, 0.14 * wave, p.z)
  boat.rotation.set(
    0.062 * trim + 0.013 * wind + 0.035 * wave,
    p.yaw,
    0.018 * Math.sin(time + course.phase),
    'YXZ',
  )
  const { position } = trail.geometry.attributes
  // Start at the stem, follow the hull, then advect the stern's past track.
  const bow = 0.48 * length,
    distance = length + Math.max(length * 0.86, p.speed * 9)
  for (let i = 0; i <= sections; i++) {
    const u = i / sections,
      aft = u * distance
    const past = aft > length ? pose(course, time - (aft - length) / p.speed) : p
    const along = bow - Math.min(aft, length),
      x = Math.cos(past.yaw),
      z = -Math.sin(past.yaw)
    for (let j = 0; j < 2; j++) {
      const side = 2 * j - 1,
        span = side * distance * 0.39
      position.setXYZ(2 * i + j, past.x + x * along - z * span, 0.14, past.z + z * along + x * span)
    }
  }
  position.needsUpdate = true
  trail.geometry.computeBoundingSphere()
}

export function sailingRoutes() {
  const routes = [],
    rng = random(83717)
  function add(x, z, phase) {
    if (
      routes.some((r) => Math.hypot(r.x - x, r.z - z) < 710) ||
      landmarks.some((p) => Math.hypot(p.x - x, p.z - z) < 610)
    )
      return false
    for (let i = 0; i < 48; i++) {
      const a = (i * TAU) / 48
      for (const r of [123, 180, 236, 292, 346])
        if (height(x + r * Math.sin(a), z + r * 0.82 * Math.cos(a)) > -27) return false
    }
    const courses = [170, 230, 290].map((radius, i) => ({
      radius,
      aspect: 0.82,
      phase: phase + i * 0.24,
      rate: (7.1 + i * 0.91 + rng()) / radius,
    }))
    routes.push({ x, z, courses })
    return true
  }
  add(20, -890, -0.4)
  for (const r of regions)
    for (let i = 0; i < 5; i++) {
      for (let tries = 0; tries < 32; tries++) {
        const a = ((i + rng()) * TAU) / 5,
          d = 1350 + 1300 * rng()
        if (add(r.x + Math.cos(a) * d, r.z + Math.sin(a) * d, a)) break
      }
    }
  return routes
}

const cutters = []
export function regatta(root, route, id, hulls) {
  const group = new T.Group()
  root.add(group)
  group.position.set(route.x, 0, route.z)
  const boats = route.courses.map((course, j) => {
    const k = (id + j) % 4
    cutters[k] ??= cutter([teal, coral, gold, blue][k])
    const boat = cutters[k].clone(),
      size = [0.44, 0.56, 0.36, 0.49][k]
    boat.scale.setScalar(size)
    group.add(boat)
    hulls?.push(boat)
    const trail = wake(group)
    return (time, sky) => {
      sail(boat, trail, course, time, sky, 38 * size)
    }
  })
  return { group, animate: (time, sky) => boats.forEach((update) => update(time, sky)) }
}

// Two narrow wakes start at the pontoons. Retain the old contact points
// as the pilot turns or lifts off, so foam stays on the water behind them.
export function floatWake(scene) {
  const trails = [wake(scene), wake(scene)]
  const track = []
  let last = -Infinity
  return (plane, speed, time) => {
    const scale = plane.scale.x
    const touching = plane.visible && plane.position.y < 2.08 * scale && speed > 1
    if (time < last || time - last > 2) {
      track.length = 0
      last = -Infinity
    }
    if (touching && time - last >= 0.045) {
      const { x, z } = plane.position,
        angle = plane.rotation.y
      if (track.length && Math.hypot(x - track[0].x, z - track[0].z) > 15) track.length = 0
      track.unshift({ x, z, c: Math.cos(angle), s: Math.sin(angle), time })
      last = time
    }
    while (track.length && time - track.at(-1).time > 1.85) track.pop()
    for (let k = 0; k < 2; k++) {
      const m = trails[k]
      m.visible = track.length > 1
      if (!m.visible) continue
      const { position, uv } = m.geometry.attributes
      for (let i = 0; i <= sections; i++) {
        const p = track[Math.round((i * (track.length - 1)) / sections)]
        const u = (time - p.time) / 1.85
        for (let j = 0; j < 2; j++) {
          const offset = (k ? 1 : -1) * 1.28 * scale + (j ? 1 : -1) * 7 * scale
          position.setXYZ(2 * i + j, p.x + p.c * offset + p.s * scale, 0.16, p.z - p.s * offset + p.c * scale)
          uv.setX(2 * i + j, u)
        }
      }
      position.needsUpdate = uv.needsUpdate = true
      m.geometry.computeBoundingSphere()
    }
  }
}
