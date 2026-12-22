import * as T from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { sunlight, skyGradientGLSL } from './lighting.js'
import { mix, TAU } from './math.js'

// Reflect the world sky in the curved glass. Keep the cabin tint in the
// centre and let the sky take over at grazing angles.
const glass = new T.ShaderMaterial({
  uniforms: sunlight,
  vertexShader: `
    varying vec3 eye, n;
    void main(){
      vec4 p=modelMatrix*vec4(position,1.);
      eye=cameraPosition-p.xyz;
      n=mat3(modelMatrix)*normal;
      gl_Position=projectionMatrix*viewMatrix*p;
    }`,
  fragmentShader: `
    ${skyGradientGLSL}
    uniform vec3 sunDir, skyPearl, skyBeam;
    varying vec3 eye, n;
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

export function canopy(root, add, { real, frame, simple, long, rad, shell, paint, ink, metal, ball }) {
  function pane(g) {
    if (simple) return add(g, '#18456a')
    const mesh = new T.Mesh(g, glass)
    mesh.name = 'canopy'
    root.add(mesh)
  }

  if (frame === 7) {
    // Sweep the windows back along the widening nose, from the centre
    // post to the side windows just ahead of the passenger cabin.
    function windshield(u, v, lift = 0) {
      const s = u * 2 - 1
      const a = s * (1.31 - 0.32 * v)
      const z = -3.48 + 0.345 * v + s * s * (0.44 + 0.7 * s * s)
      const j = shell.findIndex(([end]) => end > z)
      const [start, r] = shell[j - 1],
        [end, next] = shell[j]
      const radius = rad * mix(r, next, (z - start) / (end - start)) + 0.016 + lift
      return [Math.sin(a) * radius, Math.cos(a) * radius * 1.1, z * long]
    }
    const columns = simple ? 16 : 56
    const rows = simple ? 2 : 8
    pane(strip(columns, rows, windshield))
    // Fold the surround into the nose along all four edges.
    function border(u, v, t) {
      const scale = Math.min(1, t * 2)
      const lift = t === 1 ? (simple ? -0.1 : -0.04) : 0
      return windshield(u + (u - 0.5) * 0.012 * scale, v + (v - 0.5) * 0.16 * scale, lift)
    }
    for (const end of [0, 1]) {
      add(
        strip(columns, 2, (u, t) => border(u, end, t)),
        ink,
      )
      add(
        strip(2, rows, (t, v) => border(end, v, t)),
        ink,
      )
    }
    if (!simple) {
      for (const u of [0.25, 0.5, 0.75]) {
        const width = u === 0.5 ? 0.023 : 0.013
        add(
          strip(2, rows, (i, v) => windshield(u + (i - 0.5) * width, v, i === 0.5 ? 0.016 : 0)),
          ink,
        )
      }
    }
    return
  }

  const glider = frame === 4
  const jet = [3, 8, 10].includes(frame)
  const cabin = [2, 6, 9].includes(frame)
  const compact = [1, 5, 12].includes(frame)
  const width = cabin ? 0.6 : glider ? 0.38 : jet ? 0.49 : real ? 0.45 : 0.51
  const rise = cabin ? 0.56 : glider ? 0.5 : jet ? 0.37 : real ? 0.42 : 0.455
  const length = cabin ? 1.48 : compact ? 1.06 : glider ? 1.56 : jet ? 1.51 : real ? 1.4 : 1.33
  const sill = rad * 1.15 + (real ? 0.04 : 0.082)
  const center = -0.73 * long - (jet ? 0.16 : 0) + (compact ? 0.3 : 0)
  ball(0, sill, center, Math.max(width, rise))
  // Bend the sill down the shoulders of the fuselage. Narrow the rear
  // and move the highest part of the roof towards the windscreen.
  function bubble(x, y, z) {
    // Squarer shoulders and a fuller rear deck on utility cabins.
    const side = width * x * (cabin ? 1 + 0.28 * z * z : 1 - 0.17 * z - 0.09 * z * z)
    const roof = cabin ? y * (1 + 0.26 * z * z) : y * (1 - 0.23 * z - 0.39 * z * z)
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
    const z = (back ? 0.48 : -0.56 + 0.19 * Math.sin(a)) + offset
    const r = Math.sqrt(1 - z * z)
    return bubble(Math.cos(a) * (r + lift), Math.sin(a) * (r + lift), z)
  }
  if (cabin || real) add(strip(40, 2, (u, v) => arch(u, (v - 0.5) * 0.08, v === 0.5 ? 0.035 : 0, true)), paint)
  add(
    strip(40, 4, (u, v) => arch(u, (v - 0.5) * 0.083, v === 0 || v === 1 ? -0.008 : 0.018)),
    ink,
  )
  add(
    strip(40, 2, (u, v) => arch(u, (v - 0.5) * 0.04, v === 0.5 ? 0.032 : 0.021)),
    metal,
  )
}
