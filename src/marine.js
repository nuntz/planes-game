import * as T from 'three'
import { hull, cabin, lifeRing, pennant } from './boatParts.js'
import { footprint } from './contactShadows.js'
import { model, landmarkModel, enamel, cream, teal, blue, gold, ink, coral } from './models.js'
import { TAU, height, mix, random, regions } from './world.js'
import { sunlight, windowColor } from './lighting.js'
import { lights } from './atmosphere.js'
import { landmarks, pose, gullCourse } from './explore.js'

// Lay the seams and coloured gores out on the curved cloth. Each team
// carries its own cut, sweep and contrasting second colour.
function canvas(m, team, shape, jib) {
  const { color, accent, sweep } = team
  const levels = [0, 0.025, 0.13, 0.16, 0.19, 0.245, 0.29, 0.68, 0.74, 0.78, 0.96, 1]
  const paint = [ink, color, cream, accent, color, cream, 0xfffcf1, accent, cream, color, ink]
  m.panels(20, paint.length * 4, (u, t) => {
    const row = t * paint.length
    const j = Math.min(paint.length - 1, Math.floor(row))
    const v = mix(levels[j], levels[j + 1], row - j)
    const curve = sweep * (jib ? 1 - u : u)
    return shape(u, v + Math.sin(Math.PI * v) * (curve * curve - 0.07))
  }, (i, j) => i === 0 || i === 19 ? color : paint[Math.floor(j / 4)])
  if (jib) return
  // A compass rose follows both faces of the mainsail through a tack.
  for (const s of [-1, 1]) {
    m.panels(16, 4, (u, v) => {
      const a = TAU * u
      const tip = [1, 0.42, 0.71, 0.42][Math.round(16 * u) % 4]
      const r = [0, 0.19, 0.26, 0.4, tip][4 * v]
      const p = shape(0.5 + 0.34 * Math.sin(a) * r, 0.47 + 0.13 * Math.cos(a) * r)
      p[2] += s * 0.074
      return p
    }, (i, j) => j === 0 ? accent : j === 1 ? cream : i % 2 ? ink : color)
  }
}
const teams = [
  { color: teal, accent: 0x104592, sweep: 0.48, head: 2 },
  { color: coral, accent: gold, sweep: 0.34, head: 3.4 },
  { color: gold, accent: 0xff5327, sweep: 0.23, head: 1.3 },
  { color: blue, accent: 0x18ddcf, sweep: 0.42, head: 4.6 },
]

// Face the bow with both hands on the helm.
function skipper(m, x, y, size, jacket) {
  const skin = 0xeaa475
  for (const s of [-1, 1]) {
    const z = s * size
    m.box(ink, x, y + 0.36 * size, 0.13 * z, 0.22 * size, 0.72 * size, 0.19 * size)
    m.beam(jacket, [x, y + 1.18 * size, 0.24 * z], [x + size * 0.59, y + size, 0.3 * z], size * 0.12)
    m.oval(skin, x + size * 0.65, y + size, 0.28 * z, 0.12 * size, 0.12 * size, 0.12 * size)
  }
  m.drum(jacket, x, y + size, 0, 0.34 * size, 0.25 * size, 0.74 * size, 8)
  m.oval(skin, x, y + 1.52 * size, 0, 0.23 * size, 0.23 * size, 0.22 * size)
  m.drum(ink, x + 0.09 * size, y + 1.65 * size, 0, 0.29 * size, 0.29 * size, 0.08 * size)
  m.drum(cream, x, y + 1.74 * size, 0, 0.32 * size, 0.26 * size, 0.15 * size)
}

function cutter(team) {
  const { color, head } = team
  const m = model(new T.Group())
  hull(m, 38, 11, 3.1, color)
  cabin(m, -2.8, 3, 12.8, 6.24, 3.16, cream, 4)
  for (const x of [-6.6, -3.4, -0.2, 8.5]) {
    const y = x > 0 ? 3.42 : 6.37
    m.box(ink, x, y, 0, 2.35, 0.22, 3.34)
    m.box(windowColor, x, y + 0.12, 0, 2, 0.1, 3.01)
  }
  m.box(0x763d29, -13, 3.37, 0, 7.18, 0.42, 5.7)
  m.box(ink, -13, 3.59, 0, 6.6, 0.14, 4.9)
  m.box(cream, -14.7, 4.23, 0, 0.86, 1.46, 1.1)
  m.drum(ink, -14.7, 5.18, 0, 0.48, 0.41, 0.45)
  skipper(m, -15.76, 3.64, 1.55, color)
  for (const s of [-1, 1]) {
    m.box(cream, -13, 4.16, s * 2.25, 6.7, 1.21, 1.15)
    m.box(color, -13, 4.85, s * 2.25, 6.38, 0.24, 1.15)
    lifeRing(m, -12.7, 4.34, s * 2.99, 0.85)
    for (const x of [-8.25, -5.1]) {
      m.drum(ink, x, 3.59, s * 4.2, 0.34, 0.45, 0.9)
      m.drum(cream, x, 4.04, s * 4.2, 0.49, 0.49, 0.22)
    }
    m.beam(ink, [1, 3, s * 4.7], [2, 25, s * 3], 0.074)
    m.beam(ink, [2, 25, s * 3], [2, 39, 0], 0.074)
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
  m.beam(ink, [-17, 3.27, 0], [2, 43, 0], 0.085)
  m.beam(ink, [18.4, 3.88, 0], [2, 41, 0], 0.09)
  const rig = model(m.group)
  rig.group.name = 'sails'
  rig.beam(ink, [2, 8, 0], [-15.26, 8, 5.2], 0.27)
  pennant(rig, 2, 44, 6.2, color)
  canvas(rig, team, (u, v) => [
    1.74 - u * (mix(17, head, v) + Math.sin(Math.PI * v)),
    8.24 + 33.5 * v + 0.38 * Math.sin(Math.PI * u),
    (5.2 * u + 2.64 * Math.sin(u * Math.PI)) * (1 - v),
  ], false)
  canvas(rig, team, (u, v) => [
    mix(18 - 13 * u, 2.7, v),
    5.1 + 33.7 * v + (1.8 * u + 0.75 * Math.sin(Math.PI * u)) * (1 - v),
    (6 * u + 3.7 * Math.sin(u * Math.PI)) * (1 - v),
  ], true)
  footprint(m.group, 60, 24, { water: true })
  rig.finish(true)
  return m.finish(true, enamel)
}

// The Gull's insignia is sewn onto both faces of the billowing courses.
function gullMark(m, cloth, aspect) {
  for (const side of [-1, 1]) {
    function mark(u, v, depth) {
      const p = cloth(0.5 + u * 0.24, 0.48 + v * 0.24 * aspect)
      p[0] += depth * side
      return p
    }
    m.patch(gold, 36, 6, (u, v) => mark(0.53 * v * Math.cos(TAU * u), 0.53 * v * Math.sin(TAU * u) - 0.11, 0.24))
    for (const s of [-1, 1]) {
      m.patch(cream, 18, 2, (u, v) => {
        const y = 0.14 - 0.45 * Math.sin(u * 2.54)
        return mark(s * u, y + (v - 0.5) * (1 - u) * 0.39, 0.51)
      })
    }
  }
}

function quarterdeck(m) {
  m.rounded(0x763a29, -43, 17, 0, 30, 10, 20, 1.5)
  m.rounded(gold, -43, 22.5, 0, 32, 1.3, 22, 0.61)
  for (let j = 0; j < 10; j++)
    m.box(j % 2 ? 0xc06f39 : 0xd68343, -43, 23.1, j * 1.92 - 8.64, 30, 0.31, 1.92)
  for (let j = 0; j < 6; j++) {
    const z = j * 3 - 7.5
    m.box(windowColor, -58.1, 18, z, 0.4, 4.5, 2.34)
    m.box(gold, -58.4, 18, z, 0.22, 4.6, 0.21)
    for (const s of [-1, 1]) {
      m.box(windowColor, -55 + j * 5, 18, s * 10.1, 3.9, 4.5, 0.4)
      m.box(gold, -55 + j * 5, 18, s * 10.4, 0.29, 4.6, 0.22)
    }
  }
  for (const y of [15.6, 18.4, 20.4]) {
    m.box(gold, -58.38, y, 0, 0.34, 0.28, 20)
    for (const s of [-1, 1]) m.box(gold, -43, y, s * 10.37, 30, 0.28, 0.34)
  }
  // Twin flights lead up to the helm. Run the wheel's axle fore and aft.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++)
      m.box(0x824228, -17.72 - 1.12 * i, 13.56 + 1.07 * i, s * 6, 1.28, 0.74, 4.2)
    for (const z of [4, 8]) {
      m.beam(ink, [-17, 13, s * z], [-27, 22.6, s * z], 0.39)
      m.beam(gold, [-17, 16.5, s * z], [-27, 26.1, s * z], 0.24)
      for (const t of [0, 0.5, 1]) m.drum(ink, -17 - t * 10, 14.75 + t * 9.6, s * z, 0.22, 0.22, 3.5)
    }
  }
  skipper(m, -51.35, 23.24, 3.7, coral)
  m.box(0x673325, -47, 25, 0, 1.6, 3.7, 1.8)
  m.beam(gold, [-47, 27, 0], [-49.4, 27, 0], 0.74)
  for (let i = 0; i < 12; i++) {
    const spoke = (a, r) => [-49, 27 + r * Math.sin(a), r * Math.cos(a)]
    const a = i * TAU / 12
    m.beam(ink, spoke(a, 0), spoke(a, 3.74), 0.19)
    m.beam(gold, spoke(a, 2.93), spoke(a + TAU / 12, 2.93), 0.3)
  }
}

function tender(m, z) {
  const edge = (u, v) => [
    15 + 11 * Math.cos(TAU * u) * v,
    13 + 5 * v + 0.86 * v * Math.cos(TAU * u) ** 4,
    z + 3.86 * Math.sin(TAU * u) * v,
  ]
  m.panels(28, 5, edge, (_, j) => [ink, 0x6f3022, 0x984024, 0xb55729, cream][j])
  m.patch(0x592b20, 28, 1, (u, v) => {
    const [x, y, a] = edge(u, v)
    return [x, y + 2.4 * (1 - v), a]
  })
  for (const x of [10, 20]) m.box(0x743422, x, 14.12, z, 1.14, 2.2, 4.14)
  for (const x of [10, 15, 20]) m.box(0xd98745, x, 17.96, z, 1.25, 0.46, x === 15 ? 7.6 : 6.8)
}

export function ship(root) {
  const m = landmarkModel(root)
  footprint(m.group, 185, 65, { water: true })
  hull(m, 128, 35, 13, 0x83472f, true)
  quarterdeck(m)
  // Grated cargo hatch and capstan on the main deck.
  m.box(ink, -9, 13.52, 0, 10, 1.2, 10)
  for (let i = -4; i <= 4; i++) {
    m.box(0x914829, -9 + i, 14.25, 0, 0.43, 0.5, 9.6)
    m.box(0x914829, -9, 14.23, i, 9.6, 0.5, 0.43)
  }
  m.drum(ink, 15, 15.2, 0, 2, 2.8, 4.4)
  m.drum(gold, 15, 17.56, 0, 2.64, 2.64, 0.66)
  for (const a of [0, Math.PI / 3, -Math.PI / 3]) m.box(0x80412a, 15, 16.51, 0, 10, 0.5, 0.5, 0, a)
  m.group.add(lights([[-57, 31, -10, 0xffae3d], [-57, 31, 10, 0xffae3d], [65, 22, 0, 0xffbf62]]))
  // Lanterns and a gilded stern gallery sit above the captain's cabin.
  for (const side of [-1, 1]) {
    m.box(0x69372c, -43, 23.55, side * 10, 33, 1, 1)
    m.box(gold, -43, 27, side * 10, 33, 0.7, 0.8)
    for (let j = 0; j <= 8; j++) m.drum(ink, -59 + 4 * j, 25, side * 10, 0.25, 0.38, 4, 6)
    m.drum(ink, -57, 28, side * 10, 0.7, 0.7, 4, 6)
    m.drum('*ffcd5e', -57, 31, side * 10, 1.55, 1.25, 3.6, 6)
    m.drum(ink, -57, 33.2, side * 10, 0.7, 2, 1.5, 6)
    m.box(gold, -58.75, 18, side * 9.6, 1.6, 9, 1.6)
    tender(m, side * 9.7)
    // Swept gold wings wrap back around the stem.
    m.patch(gold, 16, 4, (u, v) => [
      67 - u * 14 - 5 * v * (1 - u),
      18 + 4 * Math.sin(Math.PI * u) - 2.6 * v * (1 - u),
      side * (1.3 + 8.7 * u),
    ])
    for (let i = 0; i < 4; i++)
      m.beam(gold, [63 - i * 2.5, 18.7 + i * 0.4, side * (3 + i * 1.5)], [60 - i * 2.6, 16.7, side * (5 + 1.7 * i)], 0.52)
    m.beam(ink, [46, 14, side * 6], [88, 29, 0], 0.27)
    m.beam(ink, [60, 7, side * 2], [88, 29, 0], 0.3)
  }
  m.oval(gold, 64, 17.8, 0, 5, 2.3, 2.2, 0.33)
  m.oval(cream, 67.6, 20, 0, 2.17, 2.24, 1.82)
  m.drum(gold, 70.3, 19.95, 0, 0.13, 1.15, 3.4, 10, -Math.PI / 2)
  for (const s of [-1, 1]) m.oval(ink, 68.3, 20.51, s * 1.65, 0.43, 0.46, 0.38)
  m.box(gold, -59, 27, 0, 0.8, 0.8, 21)
  m.box(0x85492b, -59, 24, 0, 1, 2, 21)
  for (let j = -2; j <= 2; j++) m.drum(ink, -59, 25, j * 4, 0.25, 0.38, 4, 6)
  m.beam(0x74341c, [44, 14, 0], [90, 30, 0], 1.2)
  for (const [x, top] of [
    [-38, 77],
    [0, 101],
    [35, 85],
  ]) {
    m.drum(0x633d2b, x, top / 2 + 6, 0, 0.6, 1.46, top - 12)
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
      const rung = (k, v) => [x + 7 * k * (1 - v), mix(13, top - 26, v), s * (x === 35 ? 7 : 12) * (1 - v)]
      for (const k of [-1, 0, 1]) m.beam(ink, rung(k, 0), rung(k, 1), 0.21)
      for (let i = 1; i < 13; i++) m.beam(ink, rung(-1, i / 13), rung(1, i / 13), 0.13)
    }
    for (const j of [0, 1]) {
      const width = (j ? 23 : 16) * (x === -38 ? 0.77 : 1),
        y = top - 9 - 22 * j
      const h = j ? (x === -38 ? 20 : x === 35 ? 26 : 34) : 17
      m.beam(ink, [x + 8, y, -width - 2], [x - 8, y, width + 2], 0.58)
      // Continuous camber across the broad stripes. A smaller billow
      // between the stitched seams pulls the foot of each panel forward.
      const cloth = (u, v) => {
        const f = 2 * u - 1
        const puff = Math.sin(Math.PI * v) * (9 - 4.41 * f * f + 0.44 * Math.sin(9 * Math.PI * u) ** 2)
        return [
          x - 7.3 * f + puff,
          y - v * (h + 3 * f * f),
          f * width * (1 + 0.07 * v),
        ]
      }
      m.panels(36, 20, cloth, (i, row) => {
        const hem = Math.min(i, 35 - i)
        if (hem === 1 || hem === 6) return gold
        if (hem === 3 || hem === 4) return cream
        if (row === 19 || hem === 0) return 0x861531
        return Math.floor(i / 4) % 2 ? 0xee2933 : 0xc91633
      })
      if (j) {
        gullMark(m, cloth, 2 * width / h)
        for (const s of [-1, 1]) m.beam(ink, cloth((s + 1) / 2, 1), [x - 11, 13, s * 11], 0.18)
      }
    }
    if (x !== 0) pennant(m, x, top, 21, coral)
    else {
      m.patch(ink, 18, 2, (u, v) => [-20 * u, top - 10 * v - 2 * u, 2 * Math.sin(7 * u)])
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
    const foot = 14 + 16 * (x - 44) / 46
    m.beam(ink, [35, 82, 0], [x, foot, 0], 0.24)
    m.beam(ink, [x - 19, foot + 3, 7], [41, 15, 8], 0.17)
    m.panels(20, 20, (u, v) => [
      mix(x - 19 * u, 36, v),
      mix(foot + 3 * u, 80, v),
      (3 * Math.sin(Math.PI * u) + 7 * u) * (1 - v),
    ], (i, k) => i === 0 || i === 19 || k === 0 ? gold : k === 2 ? ink : j ? cream : coral)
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

const sections = 30, wakeSpan = 1.56
// Each strip spans the water about a past point on the course. Keep the
// vertices level even when the boat pitches. Foam breaks up in world space.
const wash = new T.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: T.DoubleSide,
  uniforms: sunlight,
  vertexShader: `
    varying vec2 sea, ribbon;
    varying float level;
    void main(){
      vec4 p=modelMatrix*vec4(position,1.);
      sea=p.xz;
      level=p.y;
      ribbon=uv;
      gl_Position=projectionMatrix*viewMatrix*p;
    }`,
  fragmentShader: `
    varying vec2 sea,ribbon;
    varying float level;
    uniform float time,night,cloud,visibility;
    float noise(vec2 p){
      vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    void main(){
      float d=length(cameraPosition-vec3(sea.x,level,sea.y));
      float u=ribbon.x, v=abs(ribbon.y);
      float swell=sin(sea.y*1.18+time*1.4+.9*sin(sea.x*.84-time));
      vec2 cell=sea*vec2(1.3,2.4)+swell;
      float n=noise(floor(cell));
      #ifdef HULL
      vec2 f=smoothstep(vec2(0.),vec2(1.),fract(cell));
      vec2 q=floor(cell);
      n=mix(mix(n,noise(q+vec2(1.,0.)),f.x),
            mix(noise(q+vec2(0.,1.)),noise(q+vec2(1.)),f.x),f.y);
      #endif
      float jitter=swell*.34+n*.62+.46*sin(sea.x*1.3+time);
      #ifdef HULL
      float width=.07+.12*u;
      float crest=v-1.+jitter*width*.54;
      float edge=1.-smoothstep(.0,width,abs(crest));
      float aft=v+.18*sin(u*45.+1.2*swell)-.67;
      float wavelet=1.-smoothstep(0.,width,abs(aft));
      float broken=smoothstep(.32,1.,n+.32*swell+.22*sin(94.*u+v*26.));
      float trail=(1.-smoothstep(.04,.54,v))*smoothstep(.13,.33,u);
      float foam=edge*(.64+broken*.8)+wavelet*broken*.66+trail*(.24+broken*.68);
      float contact=(1.-smoothstep(.6,1.,v))*(1.-smoothstep(.1,.6,u));
      #else
      float width=.023+.23*u;
      float arc=u*.55+.16*(1.-exp(-u*9.));
      float crest=v-arc+jitter*width*.32;
      float edge=1.-smoothstep(.0,width,abs(crest));
      float ripples=1.-smoothstep(.0,width*.48,abs(crest+width*1.3));
      float trail=(1.-smoothstep(.0,.12+u*.21,v))*smoothstep(.22,.36,u);
      float broken=smoothstep(.15,.92,n+.26*swell+.27*sin(95.*u+v*26.));
      float foam=edge*(.95-u*.67+broken*.56)+ripples*broken*.6+trail*(.17+broken*.67);
      float contact=(1.-smoothstep(.11,.33,v))*(1.-smoothstep(.08,.23,abs(u-.15)));
      #endif
      float fade=(1.-smoothstep(.17,1.,u))*smoothstep(0.,.044,u)*(1.-smoothstep(400.,min(2100.,visibility),d));
      vec3 tint=mix(vec3(.005,.095,.15),vec3(.82,1.,.98),smoothstep(.0,.66,foam));
      tint*=mix(vec3(1.),vec3(.085,.18,.31),night)*(1.-.45*cloud);
      gl_FragColor=vec4(tint,fade*min(.93,foam+.53*contact));
      #include <colorspace_fragment>
    }`,
})
const hullWash = wash.clone()
hullWash.uniforms = sunlight
hullWash.defines = { HULL: 1 }

export function wake(root, material = hullWash) {
  const geo = new T.PlaneGeometry(1, 1, 1, sections)
  const mesh = new T.Mesh(geo, material)
  const { uv } = geo.attributes
  const span = material === hullWash ? wakeSpan : 1
  for (let i = 0; i <= sections; i++) {
    uv.setXY(i * 2, i / sections, -span)
    uv.setXY(i * 2 + 1, i / sections, span)
  }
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
  updateWake(trail, course, time, p, length, length * 0.28)
}

export function updateWake(trail, course, time, p, length, beam) {
  const { position } = trail.geometry.attributes
  // Start at the stem, follow the hull, then advect the stern's past track.
  const bow = 0.48 * length,
    distance = length + Math.max(length * 0.86, p.speed * 9)
  for (let i = 0; i <= sections; i++) {
    const u = i / sections,
      aft = u * distance
    const v = Math.min(1, aft / length)
    // Follow the bow flare, then let the outer crests peel away. The
    // centre of the strip remains on the stern track through each turn.
    const spread = beam * 0.08 + beam * 0.4 * (1 - (1 - v) ** 4) + 0.24 * aft
    const past = aft > length ? pose(course, time - (aft - length) / p.speed) : p
    const along = bow - Math.min(aft, length),
      x = Math.cos(past.yaw),
      z = -Math.sin(past.yaw)
    for (let j = 0; j < 2; j++) {
      const side = 2 * j - 1,
        span = side * spread * wakeSpan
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
    cutters[k] ??= cutter(teams[k])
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
  const trails = [wake(scene, wash), wake(scene, wash)]
  const track = []
  let last = -Infinity
  return (plane, speed, time, level = 0) => {
    const scale = plane.scale.x
    const touching = plane.visible && plane.position.y - level < 2.08 * scale && speed > 1
    if (time < last || time - last > 2) {
      track.length = 0
      last = -Infinity
    }
    if (touching && time - last >= 0.045) {
      const { x, z } = plane.position,
        angle = plane.rotation.y
      if (track.length && Math.hypot(x - track[0].x, z - track[0].z) > 15) track.length = 0
      track.unshift({ x, z, level, c: Math.cos(angle), s: Math.sin(angle), time })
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
          position.setXYZ(2 * i + j, p.x + p.c * offset + p.s * scale, p.level + 0.16, p.z - p.s * offset + p.c * scale)
          uv.setX(2 * i + j, u)
        }
      }
      position.needsUpdate = uv.needsUpdate = true
      m.geometry.computeBoundingSphere()
    }
  }
}
