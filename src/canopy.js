import * as T from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { sunlight, skyGradientGLSL } from './lighting.js'
import { clamp, mix, TAU } from './math.js'

// Reflect the world sky in the curved glass. Keep the cabin tint in the
// centre and let the sky take over at grazing angles.
const glass = new T.ShaderMaterial({
  uniforms: sunlight,
  vertexShader: `
    varying vec3 eye, n, surface;
    void main(){
      vec4 p=modelMatrix*vec4(position,1.);
      surface=position;
      eye=cameraPosition-p.xyz;
      n=mat3(modelMatrix)*normal;
      gl_Position=projectionMatrix*viewMatrix*p;
    }`,
  fragmentShader: `
    ${skyGradientGLSL}
    uniform float shaftRain, time;
    uniform vec3 sunDir, skyPearl, skyBeam;
    varying vec3 eye, n, surface;
    // Stacked lobes give the soft banks in the distance a silver lining.
    float cumulus(vec2 p){
      float d=min(length(p)-.32,length(p-vec2(.30,-.08))-.23);
      d=min(d,length(p+vec2(.31,.06))-.19);
      d=max(d,-p.y-.14);
      float w=.037+.53*fwidth(d);
      return (1.-smoothstep(-w,w,d))*(.064+.37*smoothstep(-.14,.19,p.y)
        +.26*smoothstep(-.13,0.,d));
    }
    void main(){
      vec3 normal=normalize(n), view=normalize(eye);
      vec3 ref=reflect(-view,normal);
      float rim=pow(1.-clamp(dot(view,normal),0.,1.),3.);
      float light=max(0.,dot(ref,sunDir));
      float up=max(0.,ref.y);
      vec3 sky=skyGradient(up,1.-exp(-3.2*up),max(0.,dot(ref,solar)));
      sky=mix(sky,skyPearl*.56,cloud*.81);
      float band=smoothstep(-.025,.065,ref.y);
      vec3 tint=mix(vec3(.002,.006,.025),vec3(.002,.068,.12),smoothstep(-.7,.1,ref.y));
      tint*=1.-night*.8;
      vec3 color=tint*(1.-.85*band)+sky*band*(.60+.4*rim)*vec3(.65,.95,1.);
      color*=1.-.54*smoothstep(.43,1.,up);
      color+=skyPearl*.46*exp(-31.*abs(ref.y-.055));

      vec2 clouds=vec2(.77*ref.x-.64*ref.z, (ref.y-.41)*1.55);
      float bank=cumulus(clouds)+.67*cumulus(vec2(.42*ref.x+.91*ref.z,ref.y-.28)*1.85);
      color+=skyPearl*bank*(1.-.88*cloud);
      color+=mix(vec3(.32,.83,1.),skyPearl,.52)*rim*(.67-.54*night);
      color+=skyBeam*(.14*pow(light,38.)+2.7*pow(light,320.))*(1.-cloud);
      if(shaftRain>0.){
        vec2 p=vec2(surface.x,surface.z-.6*surface.y)*19.;
        p.y-=time*2.;
        p.x+=sin(floor(p.y)*73.)*13.;
        float bead=1.-smoothstep(.06,.23,length(fract(p)-.5));
        color+=vec3(.44,.65,.82)*bead*pow(shaftRain,3.)*(1.-.7*night);
      }
      #ifdef PANORAMA
        // See the passengers head on, then pick up the sky in the bends.
        color=mix(color,vec3(1.,.48,.13),night*.58*(1.-rim));
        gl_FragColor=vec4(color,.35+.61*rim+.04*band);
      #else
        gl_FragColor=vec4(color,1.);
      #endif
      #include <colorspace_fragment>
    }`,
})

export const panorama = new T.ShaderMaterial({
  uniforms: sunlight,
  vertexShader: glass.vertexShader,
  fragmentShader: glass.fragmentShader,
  defines: { PANORAMA: 1 },
  transparent: true,
  depthWrite: false,
})

// Weld the seam before computing normals so the reflection runs through
// the entire arc. The painted strips join the regular airframe batch.
function smooth(g) {
  g.deleteAttribute('normal')
  g.deleteAttribute('uv')
  const welded = mergeVertices(g)
  welded.computeVertexNormals()
  return welded
}

function strip(across, rows, point) {
  const g = new T.PlaneGeometry(1, 1, across, rows)
  const { position } = g.attributes
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= across; i++) position.setXYZ(j * (across + 1) + i, ...point(i / across, j / rows))
  return smooth(g)
}

// The roof of the floatplane and bush plane cabins, under the wing.
export const roofline = 1.36

export function canopy(root, add, { style, scale, surface, frame, simple, long, rad, shell, paint, ink, metal, ball }) {
  function pane(g) {
    if (simple) return add(g, '#18456a')
    const mesh = new T.Mesh(g, glass)
    mesh.name = 'canopy'
    root.add(mesh)
  }

  if (style === 'deck') {
    // Six framed windows sit flush in the nose, ahead of the front door.
    // Find the skin by bearing and height, looking out from the flight deck.
    const deck = -3.6 * scale, nose = -5.5 * scale
    function skin(bearing, y, lift) {
      let near = 0, far = 2.5
      for (let i = 0; i < 24; i++) {
        const d = (near + far) / 2, z = deck - d * Math.cos(bearing)
        let w = 0, top = 0, keel = 0
        if (surface) [, w, top, keel] = surface(Math.max(z, nose))
        else {
          const j = shell.findIndex(([end]) => end > z / long)
          if (j > 0) {
            const [start, r] = shell[j - 1], [end, next] = shell[j]
            w = rad * mix(r, next, (z / long - start) / (end - start))
            top = w * 1.1
            keel = -top
          }
        }
        const h = (2 * y - top - keel) / (top - keel)
        if (z > nose && Math.abs(h) < 1 && d * Math.abs(Math.sin(bearing)) < w * Math.sqrt(1 - h * h)) near = d
        else far = d
      }
      return [(near + lift) * Math.sin(bearing), y + lift * 0.7, deck - (near + lift) * Math.cos(bearing)]
    }
    const panes = []
    // Inner and outer bearing in degrees, then sill and brow at both ends.
    for (const [from, to, low, high, sill, brow] of [
      [2, 17.5, 0.44, 0.7, 0.44, 0.7],
      [21.5, 41, 0.44, 0.7, 0.44, 0.69],
      [45.5, 70, 0.44, 0.685, 0.47, 0.64],
    ])
      for (const side of [-1, 1]) {
        // A square with rounded corners, grown outwards for its frame.
        const at = (u, k, grow, lift) => {
          const a = -side * TAU * u, c = Math.cos(a), s = Math.sin(a)
          const p = Math.sign(c) * Math.abs(c) ** 0.3, q = Math.sign(s) * Math.abs(s) ** 0.3
          const t = (1 + p * k) / 2, half = ((to - from) * Math.PI) / 360
          const bearing = ((from + to) * Math.PI) / 360 + p * (k * half + grow)
          const bottom = mix(low, sill, t), top = mix(high, brow, t)
          return skin(side * bearing, (bottom + top) / 2 + q * ((k * (top - bottom)) / 2 + grow), lift)
        }
        panes.push(strip(simple ? 12 : 48, simple ? 1 : 6, (u, k) => at(u, k, 0, 0.014)))
        if (!simple)
          add(strip(48, 3, (u, v) => at(u, 1, v * 0.022, [0.012, 0.026, 0.024, -0.01][Math.round(v * 3)])), ink)
      }
    pane(mergeGeometries(panes))
    return
  }

  if (style === 'open') {
    // An open cockpit, with the pilot's head in the slipstream.
    const seat = 0.44
    const deck = (x, z) => {
      const [, w, top, keel, n = 2] = surface ? surface(z) : [0, 0.6, 0.72, -0.6, 2]
      return (top + keel + (top - keel) * (1 - Math.min(1, Math.abs(x / w)) ** n) ** (1 / n)) / 2
    }
    const blob = (color, x, y, z, w, h, d) => add(new T.SphereGeometry(1, simple ? 8 : 24, simple ? 6 : 16).scale(w, h, d), color, x, y, z)
    const tube = (color, r, points, closed) =>
      add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v)), closed), 40, r, 8, closed), color)
    const hole = (u, k, lift) => {
      const x = 0.29 * k * Math.sin(TAU * u), z = seat + 0.41 * k * Math.cos(TAU * u)
      return [x, deck(x, z) + lift, z]
    }
    const leather = '#5b3422'
    ball(0, 0.98, seat, 0.3)
    add(strip(simple ? 10 : 40, simple ? 1 : 5, (u, k) => hole(u, k, 0.012)), '#1d1a1c')
    blob('#6f4a2c', 0, 0.8, seat + 0.06, 0.23, 0.2, 0.17)
    blob('#e3a57c', 0, 1.11, seat - 0.02, 0.115, 0.14, 0.125)
    blob(leather, 0, 1.145, seat + 0.025, 0.137, 0.142, 0.138)
    // Curve the little windscreen around the front of the opening.
    const screen = (u, v) => {
      const a = (u - 0.5) * 2.3
      const x = Math.sin(a) * (0.27 - 0.05 * v), z = seat - 0.12 - Math.cos(a) * (0.36 - 0.05 * v) + 0.1 * v
      return [x, deck(x, z) * (1 - v) + v * (0.98 + 0.23 * Math.cos(a)), z]
    }
    const shield = strip(simple ? 6 : 32, simple ? 1 : 8, (u, v) => screen(1 - u, 1 - v))
    if (simple) return add(shield, '#18456a')
    const mesh = new T.Mesh(shield, panorama)
    mesh.name = 'canopy'
    root.add(mesh)
    // The headrest fairs into the deck behind the seat.
    add(strip(12, 24, (u, v) => {
      const t = Math.max(0, v - 1 / 24) / (23 / 24), x = (u * 2 - 1) * mix(0.21, 0.03, t), z = seat + 0.41 + 1.9 * t
      return [x, deck(x, z) - 0.01 + (v && 0.27 * (1 - t) ** 1.6 * Math.sqrt(1 - (u * 2 - 1) ** 2)), z]
    }), paint)
    const along = (f, n = 24) => Array.from({ length: n + 1 }, (_, i) => f(i / n))
    tube(metal, 0.013, [...along((t) => screen(0, t), 4), ...along((t) => screen(t, 1)).slice(1, -1), ...along((t) => screen(1, 1 - t), 4)])
    tube(leather, 0.034, along((t) => hole(t, 1.02, 0.02)).slice(1), true)
    for (const side of [-1, 1]) {
      blob(ink, side * 0.053, 1.14, seat - 0.13, 0.044, 0.038, 0.026)
      tube(metal, 0.009, along((t) => [side * 0.053 + 0.045 * Math.cos(TAU * t), 1.14 + 0.039 * Math.sin(TAU * t), seat - 0.142], 12).slice(1), true)
    }
    // A white scarf, caught by the wind.
    tube('#fffbee', 0.045, along((t) => [0.1 * Math.sin(TAU * t), 0.985, seat + 0.01 + 0.1 * Math.cos(TAU * t)], 12).slice(1), true)
    add(strip(3, 20, (u, v) => [0.1 + 0.07 * v + (u - 0.5) * 0.03, 0.99 + (u - 0.5) * 0.11 + 0.035 * Math.sin(v * 8), seat + 0.1 + 0.62 * v]), '#fffbee')
    return
  }

  if (style === 'cabin' || style === 'glass') {
    // A framed cabin, which carries the wing on its roof on the utility
    // planes. Either flat panels with glass all the way back, or rounded
    // windows and a painted fairing.
    const bush = style === 'glass'
    const twin = frame === 2 || frame === 11
    const roof = twin ? 1.2 : frame === 1 ? 1.46 : roofline
    // Fit the plan to the width of the body and the length of its tail.
    const wide = Math.min(1, surface(-1)[1] / 0.71)
    const aft = (z) => z * (bush ? scale : frame === 6 || frame === 9 ? scale * (frame === 9 ? 0.72 : 1) : frame === 11 ? 0.4 : 0.72 * scale)
    const deck = (x, z) => {
      const [, w, top, keel, n = 2] = surface(z)
      return (top + keel + (top - keel) * (1 - Math.min(1, Math.abs(x / w)) ** n) ** (1 / n)) / 2
    }
    // The biplane's sits further back, behind a longer bonnet.
    const back = (z) => (z > 0 ? aft(z) : z + (frame === 1 ? 0.3 : 0))
    const fit = (x, z) => Math.min(x * wide, 0.94 * surface(back(z))[1])
    const low = (x, z, sink = 0.03) => [fit(x, z), deck(fit(x, z), back(z)) - sink, back(z)]
    const high = (x, z) => [fit(x, z), roof, back(z)]
    // Corners from the centre of the windscreen round to the tail.
    const [a, b, c, d, e, f] = bush
      ? [low(0, -2.3), low(0.36, -2.22), low(0.62, -1.74, 0.1), low(0.59, 0.5, 0.1), low(0.25, 1.85), low(0, 1.9)]
      : [low(0, -2.34), low(0.4, -2.22), low(0.65, -1.66, 0.1), low(0.62, 1.8, 0.1), low(0.2, 3.8)]
    const [A, B, C, D, E] = bush
      ? [high(0, -1.7), high(0.33, -1.67), high(0.56, -1.4), high(0.55, 0.5), high(0, 0.5)]
      : [high(0, -1.58), high(0.36, -1.5), high(0.58, -1.18), high(0.55, 1.5), high(0, 1.5)]
    // The first window on each side is the pilot's, clear of any post.
    const pilot = (0.3 - 0.73 - c[2]) / (d[2] - c[2]), count = Math.max(1, Math.round((d[2] - 0.3 + 0.73) / (bush ? 0.68 : 0.52)) - 1)
    const pitch = (0.97 - pilot) / count, gap = 0.1 / (d[2] - c[2])
    const side = [[0.035, pilot], ...Array.from({ length: count }, (_, i) => [pilot + gap + i * pitch, pilot + (i + 1) * pitch])]
    // Lower left, lower right, upper right, upper left, then its windows as
    // ranges along the panel and up it.
    const walls = [
      [a, b, B, A, [[bush ? 0.05 : 0.04, 0.95, 0.13, 0.9]]],
      [b, c, C, B, [[0.07, 0.93, 0.2, 0.9]]],
      [c, d, D, C, side.map(([from, to]) => [from, to, bush ? 0.3 : 0.4, 0.89])],
      ...(bush ? [[d, e, D, D, [[0.06, 0.6, 0.3, 0.8]]], [e, f, E, D, [[0.1, 0.94, 0.2, 0.92]]]] : []),
      [A, B, D, E, []],
      [B, C, D, D, []],
    ]
    for (let z = -1.3; z < d[2]; z += 0.8) ball(0, roof - 0.41, z, 0.6)
    const panes = [], round = bush ? 0.14 : 0.34
    for (const s of [-1, 1])
      for (const [p, q, r, t, windows] of walls) {
        const corners = [p, q, r, t].map(([x, y, z]) => new T.Vector3(s * x, y, z))
        const [k, l, m, n] = corners
        const out = m.clone().sub(k).cross(n.clone().sub(l)).normalize()
        if (out.dot(k.clone().add(m).multiplyScalar(0.5).sub(new T.Vector3(0, 0.8, -0.4))) < 0) out.negate()
        const at = (u, v, lift = 0) => k.clone().lerp(l, u).lerp(n.clone().lerp(m, u), v).addScaledVector(out, lift).toArray()
        // Mirrored panels keep their outer face forwards.
        const face = (across, rows, point) => strip(across, rows, s < 0 ? point : (u, v) => point(1 - u, v))
        add(face(1, 1, (u, v) => at(u, 1 - v)), paint)
        for (const [from, to, sill, top] of windows) {
          const wide = l.distanceTo(k) || 1, tall = n.distanceTo(k)
          const edge = (u, k, grow, lift) => {
            const a = TAU * u, c = Math.cos(a), s = Math.sin(a)
            const x = Math.sign(c) * Math.abs(c) ** round, y = Math.sign(s) * Math.abs(s) ** round
            // The last side window follows the slope of the rear deck.
            const h = (sill + top) / 2 + y * ((k * (top - sill)) / 2 + grow / tall)
            const taper = p === d ? 1 - 0.75 * clamp((h - sill) / (top - sill)) : 1
            // Bow each pane a little so that the sky runs down it.
            const bow = grow ? 0 : 0.014 * (1 - (y * k) ** 2)
            return at(from + ((x + 1) / 2) * (to - from) * taper * k + ((1 - k) * (to - from) * taper) / 2 + (x * grow) / wide, h, lift + bow)
          }
          panes.push(face(simple ? 12 : 48, simple ? 1 : 6, (u, k) => edge(u, k, 0, 0.012)))
          if (simple) continue
          add(face(48, 3, (u, v) => edge(u, 1, v * 0.03, [0.01, 0.034, 0.032, -0.01][Math.round(v * 3)])), bush ? ink : metal)
        }
      }
    // Behind a painted cabin the roof runs level, then steps down to the
    // tail in one smooth curve as the sides draw in.
    const ease = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t))
    const end = bush ? 0 : frame === 1 ? 3.3 : e[2]
    for (const s of bush ? [] : [-1, 1]) {
      const point = (t, u) => {
        const z = mix(d[2], end, t), top = mix(roof, deck(0, end) - 0.03, ease((t - 0.1) / 0.9))
        const x = Math.min(mix(d[0], 0.16, t), 0.92 * surface(z)[1]), y = Math.min(top, deck(x, z) - mix(0.1, 0.03, t))
        // Round off the corner of the roof along the way.
        const a = (u * Math.PI) / 2, square = mix(0.1, 0.85, ease(t * 1.4)), h = Math.sin(a) ** square
        return [s * x * Math.cos(a) ** square * mix(1, D[0] / d[0], h), mix(y, top, h), mix(z, mix(D[2], end, t), h)]
      }
      const [rows, across] = simple ? [3, 6] : [16, 28]
      add(strip(across, rows, (u, v) => point(s < 0 ? u : 1 - u, 1 - v)), paint)
    }
    pane(mergeGeometries(panes))
    return
  }

  const glider = frame === 4, stunt = frame === 5, twin = frame === 2
  const jet = [3, 8, 10].includes(frame)
  // A flush canopy is faired in almost level. A long one seats two.
  const flush = style === 'flush', low = style === 'low', tandem = style === 'long'
  const width = twin ? 0.5 : glider ? 0.338 : jet ? 0.436 : 0.454
  const rise = (flush ? 0.25 : twin ? 0.39 : stunt ? (tandem ? 0.37 : 0.518) : glider ? 0.46 : jet ? 0.342 : 0.42) * (low ? (twin ? 0.88 : 0.74) : 1)
  const length = (twin ? 1.55 : stunt ? 1.575 : glider ? 1.64 : jet ? 1.585 : 1.4) * (low ? 1.14 : tandem ? (twin ? 1.14 : stunt ? 1.24 : 1.36) : 1)
  const sill = rad * 1.15 + (flush ? -0.35 : stunt ? -0.02 : 0.04)
  const center = -0.73 * long - (jet ? 0.16 : 0) + (stunt ? 0.45 : frame === 0 ? 0.52 : 0) + (tandem ? (twin ? 0.2 : stunt ? 0.15 : 0.42) : 0)
  ball(0, sill, center, Math.max(width, rise))
  // Bend the sill down the shoulders of the fuselage. Narrow the rear
  // and move the highest part of the roof towards the windscreen.
  function bubble(x, y, z) {
    // Squarer shoulders and a fuller rear deck on utility canopies of the twins.
    const side = width * x * (twin ? 1 + 0.28 * z * z : 1 - 0.17 * z - 0.09 * z * z)
    const roof = twin ? y * (1 + 0.26 * z * z) : y * (1 - 0.23 * z - 0.39 * z * z)
    return [
      side,
      sill - (0.61 * side * side) / rad - 0.021 * z * z + rise * roof,
      center + length * z,
    ]
  }
  const count = simple ? 12 : 64
  const dome = new T.SphereGeometry(1, count, simple ? 3 : 16, 0, TAU, 0, Math.PI / 2)
  const { position } = dome.attributes
  for (let i = 0; i < position.count; i++)
    position.setXYZ(i, ...bubble(position.getX(i), position.getY(i), position.getZ(i)))
  pane(smooth(dome))

  // Build up from a flared painted fairing to the metal lip and rubber seal.
  function rim(scale, height, outer, bottom, color) {
    add(
      strip(count, 1, (u, v) => {
        const a = TAU * u
        const [x, y, z] = bubble(Math.sin(a), 0, Math.cos(a))
        const k = mix(scale, outer, v)
        return [x * k, y + mix(height, bottom, v), center + (z - center) * k]
      }),
      color,
    )
  }
  rim(1, 0, 1.018, -0.04, ink)
  if (simple) {
    rim(1.018, -0.04, 1.04, -0.24, paint)
    return
  }
  rim(1.018, -0.04, 1.042, -0.058, metal)
  rim(1.042, -0.058, 1.075, -0.24, paint)

  // Keep a clear view between the windscreen bow and the optional rear frame.
  function arch(u, offset, lift, back = false) {
    const a = Math.PI * u
    const z = (back ? (back === true ? 0.48 : back) : -0.56 + 0.19 * Math.sin(a)) + offset
    const r = Math.sqrt(1 - z * z)
    return bubble(Math.cos(a) * (r + lift), Math.sin(a) * (r + lift), z)
  }
  if (!jet && !glider) add(strip(40, 2, (u, v) => arch(u, (v - 0.5) * 0.08, v === 0.5 ? 0.035 : 0, true)), paint)
  add(
    strip(40, 4, (u, v) => arch(u, (v - 0.5) * 0.083, v === 0 || v === 1 ? -0.008 : 0.018)),
    ink,
  )
  add(
    strip(40, 2, (u, v) => arch(u, (v - 0.5) * 0.04, v === 0.5 ? 0.032 : 0.021)),
    metal,
  )
  // Another bow between the two seats.
  if (tandem) add(strip(40, 2, (u, v) => arch(u, (v - 0.5) * 0.06, v === 0.5 ? 0.03 : 0, 0.02)), ink)
}
