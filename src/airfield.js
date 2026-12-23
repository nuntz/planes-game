import { windProfile } from './weather.js'
import * as T from 'three'
import { airfieldPaint, buildingLight, controlTower, hangar, radar } from './airfieldBuildings.js'
import { language } from './i18n.js'
import { coastLayer } from './reflections.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { airplane, fleet, paintGeometry, stationaryPropellers, axleHeight, tailDown } from './planes.js'
import { attachGear } from './gear.js'
import { gliderDepth } from './glider.js'
import { sceneryLayer, sunlit, windowColor } from './lighting.js'
import { lights, pavementLights } from './atmosphere.js'
import { lighthouseIslets } from './relief.js'
import { height, runwaySize, TAU, turnout } from './world.js'

const finish = sunlit(new T.MeshLambertMaterial({ vertexColors: true }), true)
// The simplified fuselage uses inward-facing triangles, as it does in flight.
const parkedFinish = sunlit(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }))
// Keep the runway in the airfield batch. Coordinates are local so the
// touchdown marks and paving joints line up at every airport.
const runway = finish.clone()
const signs = { value: null }
let signLanguage
runway.onBeforeRender = () => {
  if (language === signLanguage) return
  signs.value?.dispose()
  signs.value = airfieldPaint()
  signLanguage = language
}
runway.defines = { ...finish.defines, USE_UV: 1 }
runway.onBeforeCompile = (shader) => {
  finish.onBeforeCompile(shader)
  shader.uniforms.signs = signs
  const local = 'uniform float wetness; varying vec3 apron;\n'
  shader.vertexShader =
    local + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\napron=position;')
  shader.fragmentShader =
    local +
    'uniform sampler2D signs;\n' +
    shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
    if (vUv.x>1.5) {
      vec4 decal=texture2D(signs,vUv-vec2(2.,0.));
      diffuseColor.rgb=mix(diffuseColor.rgb,decal.rgb,decal.a);
    }
    if (abs(apron.x)<30. && abs(apron.y-.18)<.001) {
      vec2 p=apron.xz;
      vec2 footprint=fwidth(p);
      float fade=1.-smoothstep(.18,1.3,footprint.x);
      float grain=sin(p.x*47.+.7*cos(p.y*29.))*cos(p.y*64.-p.x*34.);
      float joins=abs(fract(p.y/18.+.5)-.5)*18.;
      float seams=1.-smoothstep(.02,.09+footprint.y,joins);
      seams*=1.-smoothstep(.09,.48,footprint.y);
      float strips=sin(p.x*1.05+.12*sin(p.y*.045));
      float tracks=abs(p.x+.14*sin(p.y*.065)+.08*sin(p.y*.2));
      float skid=1.-smoothstep(.18,.52,abs(tracks-2.16));
      skid+=.74*(1.-smoothstep(.08,.49,abs(tracks-3.27)));
      float zone=smoothstep(90.,280.,abs(p.y))*(1.-smoothstep(290.,348.,abs(p.y)));
      float rubber=skid*(.6+.22*sin(p.y*.14+p.x)+.18*sin(p.y*.62))+.18*(1.-smoothstep(3.,7.,tracks));
      // Lighter paved shoulders keep the full landing area usable.
      diffuseColor.rgb+=vec3(.035,.043,.045)*smoothstep(15.8,16.2,abs(p.x));
      diffuseColor.rgb*=.93+.043*strips-.24*seams-.57*zone*rubber*fade;
      diffuseColor.rgb+=.009*grain*(1.-smoothstep(.016,.086,max(footprint.x,footprint.y)));
      // Paint the centreline flush so the glider's wheels never sink into a dash.
      vec2 edge=vec2(abs(p.x)-.56,max(abs(mod(p.y+25.,50.)-25.)-12.5,abs(p.y)-362.5));
      vec2 coverage=clamp(.5-edge/max(footprint,vec2(.001)),0.,1.);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.956,.784),min(coverage.x,1.12/max(.001,footprint.x))*coverage.y);
      vec3 view=normalize(cameraPosition-sunPosition);
      float sheen=.22*pow(1.-abs(view.y),4.);
      diffuseColor.rgb=mix(diffuseColor.rgb,mist*.36,sheen*(.32+wetness));
      diffuseColor.rgb*=1.-.23*wetness;
    }`,
      )
      .replace(
        'vec3 ray=sunPosition-cameraPosition;',
        `
      ${buildingLight}
      if(wetness>0. && abs(apron.x)<30. && abs(apron.y-.18)<.001 && landingPower>0.) {
        vec3 view=normalize(cameraPosition-sunPosition);
        vec3 reflection=reflect(-view,vec3(0.,1.,0.));
        float gleam=0.;
        for(int i=0;i<2;i++){
          vec3 delta=landingOrigins[i]-sunPosition;
          float range=length(delta);
          vec3 dir=delta/max(range,.001);
          // Rough pavement stretches each reflected beam along the sightline.
          float across=dir.x*reflection.z-dir.z*reflection.x;
          float rise=dir.y-reflection.y;
          float lobe=exp2(-across*across*620.-rise*rise*26.);
          gleam+=lobe*smoothstep(.78,.98,dot(dir,reflection))*(1.-smoothstep(16.,156.,range));
        }
        float ripple=.75+.25*sin(apron.z*3.+sin(apron.x*6.));
        outgoingLight+=vec3(1.,.88,.63)*gleam*wetness*landingLight(sunPosition)*ripple*2.;
      }
      vec3 ray=sunPosition-cameraPosition;`,
      )
}
const white = 0xfffae5,
  red = 0xf24631,
  trim = 0x324e6a,
  glass = windowColor,
  yellow = 0xffb721

// Pose both versions on the same tires before baking the low-detail mesh.
export function parkOnApron(plane) {
  const spec = fleet[plane.userData.id]
  stationaryPropellers(plane)
  const gear = attachGear(plane, spec)
  const { glider } = spec
  const depth = glider ? gliderDepth(glider.pitch, glider.bank) : gear ? 1.81 * plane.scale.x : axleHeight(tailDown)
  if (glider) plane.rotation.set(glider.pitch, 0, -glider.bank, 'YXZ')
  if (!gear) plane.rotation.x = tailDown
  plane.position.y = 18.68 + depth
  gear?.(1, 0, 0)
  plane.position.y = 0
  return depth
}

function parkedPlane(id, x, z) {
  const plane = airplane(id, true)
  const depth = parkOnApron(plane)
  plane.updateMatrixWorld()
  const parts = []
  plane.traverse((part) => {
    if (!part.isMesh) return
    const g = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone()
    g.deleteAttribute('uv')
    parts.push(g.applyMatrix4(part.matrixWorld))
  })
  const parked = new T.Mesh(mergeGeometries(parts), parkedFinish)
  parked.userData.obstacle = 'Parked plane'
  parked.userData.photoPlane = id
  parked.userData.parked = true
  parked.position.set(x, 0.095 + depth, z)
  parked.rotation.y = -Math.PI / 2
  parked.layers.enable(sceneryLayer)
  return parked
}

// The pavement, paint and buildings share a single static draw per airfield.
function construction() {
  const parts = []
  function put(shape, color, x, y, z, rx = 0, rz = 0) {
    shape.rotateX(rx).rotateZ(rz).translate(x, y, z)
    parts.push(paintGeometry(shape, color))
  }
  function box(color, x, y, z, w, h, d, rx = 0, rz = 0, ry = 0) {
    put(new T.BoxGeometry(w, h, d).rotateY(ry), color, x, y, z, rx, rz)
  }
  function drum(color, x, y, z, top, bottom, h, rx = 0, rz = 0) {
    put(new T.CylinderGeometry(top, bottom, h, 12), color, x, y, z, rx, rz)
  }
  // Preserve ranges through the merge so runway paint stays out of the
  // collision mesh and the pilot can identify what they hit.
  const ranges = []
  function mark(label) {
    const offset = parts.reduce((sum, part) => sum + part.index.count, 0)
    if (ranges.length) ranges.at(-1)[1] = offset
    ranges.push([offset, null, label])
  }
  function build(material = finish) {
    const mesh = new T.Mesh(mergeGeometries(parts), material)
    if (ranges.length) {
      ranges.at(-1)[1] = mesh.geometry.index.count
      mesh.geometry.userData.solids = ranges
    }
    mesh.layers.enable(sceneryLayer)
    mesh.layers.enable(coastLayer)
    return mesh
  }
  // Bake a local assembly into the airfield batch around its contact point.
  function fit(x, y, z, width, height = width, depth = width) {
    const first = parts.length
    return () => {
      for (const part of parts.slice(first))
        part.translate(-x, -y, -z).scale(width, height, depth).translate(x, y, z)
    }
  }
  // Give each building local coordinates without adding a scene node.
  function at(dx, dz) {
    return {
      box: (color, x, y, z, ...args) => box(color, x + dx, y, z + dz, ...args),
      drum: (color, x, y, z, ...args) => drum(color, x + dx, y, z + dz, ...args),
      put: (shape, color, x, y, z) => put(shape, color, x + dx, y, z + dz),
    }
  }
  return { box, drum, build, mark, fit, at }
}

export function airfield(p, i) {
  const g = new T.Group()
  g.position.set(p.x, 18.5, p.z)
  const { box, drum, build, mark, fit, at } = construction()
  const bulbs = []
  const roof = [0x397caa, 0xd45242, 0x149491, 0x168bba, 0xb1472f, 0x3b8190, 0x3062a5, 0xc23944, 0x885bb5][i]
  box(0x425268, 0, 0, 0, runwaySize.width, 0.36, runwaySize.length)
  box(0x849099, -45, -0.15, 0, 34, 0.49, 513)
  // The east turnout lets arriving traffic clear the centerline. Follow
  // the same S-bends used by the taxiing aircraft on both sides of the stand.
  box(0x657389, 52, 0, 0, 46, 0.35, 158)
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 18; j++) {
      const { x, z, slope } = turnout((j + 0.5) / 18)
      box(yellow, x, 0.33, sign * z, 0.48, 0.13, 5.3 * Math.hypot(1, slope), 0, 0, -sign * Math.atan(slope))
    }
    box(yellow, 52, 0.3, sign * 18, 14, 0.12, 0.58)
  }
  for (let j = -60; j <= 60; j += 20) bulbs.push([74, 0.6, j, 0x599aff])
  for (let s of [-1, 1]) {
    box(0x687688, 30 * s, 0, 0, 2, 0.31, 875)
    box(white, 16 * s, 0.23, 0, 0.68, 0.16, 875)
    for (let x = -24; x <= 24; x += 6) bulbs.push([x, 0.76, 435 * s, 0x32ffab])
    for (let x = -12; x <= 12; x += 4) box(white, x, 0.23, s * 410, 1.9, 0.16, 40)
    for (let z = -420; z <= 420; z += 30) {
      if (s === 1 && Math.abs(z) <= 75) continue
      bulbs.push([29.8 * s, 1.16, z, 0xffdf87])
      if (s === -1 && Math.abs(z) <= 240) bulbs.push([-39, 0.64, z, 0x47aaff])
      box(trim, 29.8 * s, 0.26, z, 0.95, 0.6, 0.94)
      box(0xffea91, 29.8 * s, 0.75, z, 1.02, 0.48, 1.02)
    }
    for (let end of [-1, 1]) {
      box(white, 9 * s, 0.23, 318 * end, 3.8, 0.16, 24)
      for (let j = 0; j < 3; j++) box(white, (7 + j * 2) * s, 0.23, 246 * end, 1.12, 0.16, 17)
    }
    // Runway numbers face approaching pilots at each threshold.
    for (const [digit, n] of (s === 1 ? '36' : '18').split('').entries()) {
      const cx = (digit * 11 - 5.5) * s
      const segments = { 3: 'abgcd', 6: 'afgecd', 1: 'bc', 8: 'abcdefg' }[n]
      for (const [key, x, z] of [
        ['a', 0, -8],
        ['g', 0, 0],
        ['d', 0, 8],
        ['b', 3, -4],
        ['c', 3, 4],
        ['f', -3, -4],
        ['e', -3, 4],
      ]) {
        if (segments.includes(key)) box(white, cx + x * s, 0.23, (369 + z) * s, x ? 2 : 8, 0.16, x ? 7 : 2)
      }
    }
  }
  box(yellow, -35, 0.135, 0, 0.44, 0.12, 470)
  // The staff walk runs just behind the parked tails, from the tower to
  // the hangar side doors. Keep paint and paving out of the collision mesh.
  box(0x849099, -52, -0.16, -289, 6, 0.49, 68)
  box(0x849099, -58, -0.16, -320, 12, 0.49, 6)
  box(0xb8bfb9, -52, 0.1, -42, 3.8, 0.04, 558)
  box(0xb8bfb9, -57, 0.1, -320, 10, 0.04, 3.8)
  for (let j = -2; j <= 2; j++) {
    const z = j * 100
    box(0xb8bfb9, -59, 0, z + 30, 17, 0.23, 4)
    box(0xb8bfb9, -65, 0, z + 27, 5, 0.23, 6)
    // Leave floatplanes in the harbors. Give airliners a wide stand
    // between hangars, clear of the runway edge and the baggage cart.
    const id = i * 5 + j + 3
    const parked = fleet[id].frame === 6 ? id + 5 : id
    const large = fleet[parked].modelScale > 1
    const x = large ? -47 : -43
    const stand = large ? (j < 0 ? -150 : 150) : z
    const width = large ? 21 : 9.5
    const length = large ? 29 : 13
    g.add(parkedPlane(parked, x, stand))
    for (const side of [-1, 1]) {
      box(white, x, 0.13, stand + side * width, length, 0.05, 0.22)
      box(white, x + length / 2, 0.13, stand + side * (width - 1.5), 0.22, 0.05, 3)
    }
  }
  mark('Hangar')
  for (let j = -2; j <= 2; j++) {
    const z = j * 100
    hangar(at(-76, z), roof, i, 2 - j)
    for (const s of [-1, 1]) bulbs.push([-52.7, 8.28, z + s * 13, 0xffca7a])
    box(yellow, -45, 0.135, z, 19, 0.12, 0.44)
    box(yellow, -39, 0.135, z, 0.25, 0.12, 17)
  }
  mark('Control tower')
  controlTower(at(-65, -320), roof, (x, y, z) => bulbs.push([x - 65, y, z - 320, 0xff3827]))
  const scanner = radar(construction())
  g.add(scanner)
  // A tow tractor and short baggage trailer in the gap between two stands.
  mark('Baggage cart')
  const cartZ = i % 2 ? -50 : 50
  const cart = fit(-44, 0.095, cartZ, 0.46)
  for (const offset of [-2, 2, 8, 12]) {
    for (const side of [-1, 1]) {
      const x = -44 + side * 1.85
      drum(0x202c44, x, 0.88, cartZ + offset, 0.8, 0.8, 0.7, 0, Math.PI / 2)
      drum(white, x, 0.88, cartZ + offset, 0.4, 0.4, 0.78, 0, Math.PI / 2)
    }
  }
  box(yellow, -44, 1.64, cartZ, 3.7, 1.3, 6.3)
  box(glass, -44, 3, cartZ + 0.65, 3.4, 2.2, 3.15)
  box(white, -44, 4.2, cartZ + 0.65, 4, 0.42, 3.7)
  box(red, -44, 4.68, cartZ + 0.65, 0.65, 0.55, 0.65)
  box(trim, -44, 1.35, cartZ + 5, 0.46, 0.4, 5)
  box(white, -44, 1.63, cartZ + 10, 4.1, 0.64, 6)
  for (const side of [-1, 1]) {
    box(trim, -44 + side * 1.8, 2.42, cartZ + 10, 0.26, 1.1, 6)
    box(roof, -44, 2.95, cartZ + 10 + side * 1.45, 3.3, 2, 2.4)
    box(white, -44, 2.95, cartZ + 10 + side * 1.45, 3.4, 2.06, 0.4)
  }
  cart()
  // Hooped fabric windsock and a striped marker board beside the threshold.
  mark('Windsock')
  const fabric = construction()
  const pole = fit(43, 0, 285, 0.6)
  for (let k = 0; k < 6; k++) {
    drum(k % 2 ? red : white, 43, 1.4 + k * 2.8, 285, 0.25, 0.25, 2.8)
    fabric.drum(
      k % 2 ? white : red,
      1 + k * 1.86,
      -0.35 * k,
      0,
      1.58 - 0.16 * k,
      1.74 - 0.16 * k,
      1.99,
      0,
      -1.76,
    )
  }
  pole()
  const marker = fit(41, 0, 318, 0.45)
  box(trim, 41, 1.6, 318, 7, 3.2, 1)
  box(yellow, 41, 1.7, 318.55, 6, 2.26, 0.16)
  box(trim, 41, 1.7, 318.7, 3, 0.5, 0.16)
  marker()
  const sock = fabric.build()
  sock.scale.setScalar(0.54)
  sock.userData.obstacle = 'Windsock'
  sock.position.set(43, 10.02, 285)
  const spill = pavementLights(bulbs)
  g.add(build(runway), lights(bulbs), spill, sock)
  g.update = ({ speed, windX, windZ }, t) => {
    scanner.rotation.y = t * 1.2 + i + 0.52
    if (speed > 0.01) sock.rotation.y = Math.atan2(-windZ, windX)
    sock.rotation.z = 0.12 - 1.09 / (1 + speed * windProfile(10) * 0.8) + 0.045 * Math.sin(6 * t + i)
  }
  return g
}

export function lighthouses() {
  const { box, drum, build } = construction()
  drum(0x637689, 0, -6, 0, 21, 32, 34)
  for (let k = 0; k < 5; k++) {
    drum(k % 2 ? red : white, 0, 16 + k * 10, 0, 12 - k, 13 - k, 10)
    if (k % 2 === 0)
      for (let j = 0; j < 6; j++) {
        const angle = (j * TAU) / 6,
          r = 12.3 - k
        box(glass, Math.cos(angle) * r, 16 + k * 10, Math.sin(angle) * r, 2.2, 4, 2.2)
      }
  }
  drum(trim, 0, 62, 0, 12, 9, 3)
  // The lantern sits inside a narrow service gallery.
  drum(white, 0, 63.5, 0, 12.1, 12.1, 0.55)
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16
    box(trim, 11.45 * Math.sin(a), 65, 11.45 * Math.cos(a), 0.29, 2.8, 0.29)
    const mid = a + TAU / 32
    box(trim, 11.23 * Math.sin(mid), 66.35, 11.23 * Math.cos(mid), 4.59, 0.28, 0.29, 0, 0, mid)
  }
  drum(0xffe391, 0, 68, 0, 7.2, 7.2, 10)
  for (let k = 0; k < 8; k++)
    box(trim, 7.2 * Math.sin((k * TAU) / 8), 68, 7.2 * Math.cos((k * TAU) / 8), 0.85, 10, 0.85)
  drum(trim, 0, 72.8, 0, 9.9, 9.9, 0.7)
  drum(red, 0, 76, 0, 1.7, 10, 7)
  drum(trim, 0, 81, 0, 0.38, 0.45, 5)
  // The keeper's door opens onto the circular plinth at the end of the lane.
  box(trim, 0, 13.2, 13, 2.35, 4.4, 0.6)
  box(red, 0, 13, 13.32, 1.95, 4, 0.18)
  box(white, 0, 11.03, 16.3, 3.6, 0.12, 6)
  // Share one mesh design. The bay plinth meets the lane, while the
  // offshore decks sit just above the rocky crests.
  const model = build()
  function place(x, deck, z) {
    const tower = model.clone()
    tower.scale.setScalar(0.55)
    tower.position.set(x, deck - 11 * tower.scale.y, z)
    tower.userData.lantern = new T.Vector3(0, 68, 0)
    return tower
  }
  return [place(317, 19, 504), ...lighthouseIslets.map(([x, z]) => place(x, height(x, z) + 2, z))]
}
