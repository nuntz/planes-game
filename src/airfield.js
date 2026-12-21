import * as T from 'three'
import { coastLayer } from './reflections.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { airplane, fleet, paintGeometry, stationaryPropellers, axleHeight, tailDown } from './planes.js'
import { attachGear } from './gear.js'
import { sceneryLayer, sunlit, windowColor } from './lighting.js'
import { lights, pavementLights } from './atmosphere.js'
import { lighthouseIslets } from './relief.js'
import { height, runwaySize, TAU, turnout } from './world.js'

const finish = sunlit(new T.MeshLambertMaterial({ vertexColors: true }), true)
// Keep the runway in the airfield batch. Coordinates are local so the
// touchdown marks and paving joints line up at every airport.
const runway = finish.clone()
runway.defines = { ...finish.defines }
runway.onBeforeCompile = (shader) => {
  finish.onBeforeCompile(shader)
  const local = 'uniform float wetness; varying vec3 apron;\n'
  shader.vertexShader =
    local + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\napron=position;')
  shader.fragmentShader =
    local +
    shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
    if (abs(apron.y-.18)<.001) {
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
      vec3 view=normalize(cameraPosition-sunPosition);
      float sheen=.22*pow(1.-abs(view.y),4.);
      diffuseColor.rgb=mix(diffuseColor.rgb,mist*.36,sheen*(.32+wetness));
      diffuseColor.rgb*=1.-.23*wetness;
    }`,
      )
      .replace(
        'vec3 ray=sunPosition-cameraPosition;',
        `
      if(wetness>0. && abs(apron.y-.18)<.001 && landingPower>0.) {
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

// Pose the same undercarriage used by arrivals, then bake the stationary
// parts together. The tire contact plane is the top of the west apron.
function parkedPlane(id, z) {
  const spec = fleet[id]
  const plane = airplane(id, true)
  stationaryPropellers(plane)
  const gear = attachGear(plane, spec)
  const depth = gear ? 1.81 : axleHeight(tailDown)
  if (!gear) plane.rotation.x = tailDown
  plane.position.y = 18.68 + depth
  gear?.(1, 0, 0)
  plane.position.y = 0
  plane.updateMatrixWorld()
  const parts = []
  plane.traverse((part) => {
    if (!part.isMesh) return
    const g = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone()
    g.deleteAttribute('uv')
    parts.push(g.applyMatrix4(part.matrixWorld))
  })
  const parked = new T.Mesh(mergeGeometries(parts), finish)
  parked.userData.obstacle = 'Parked plane'
  parked.position.set(-43, 0.095 + depth, z)
  parked.rotation.y = -Math.PI / 2
  parked.layers.enable(sceneryLayer)
  return parked
}

// The pavement, paint and buildings share a single static draw per airfield.
function construction() {
  const parts = []
  function put(shape, color, x, y, z, rx, rz) {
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
  return { box, drum, build, mark, fit }
}

export function airfield(p, i) {
  const g = new T.Group()
  g.position.set(p.x, 18.5, p.z)
  const { box, drum, build, mark, fit } = construction()
  const towerScale = 0.55,
    hangarHeight = 0.56
  const bulbs = [[-65, 75.5 * towerScale, -320, 0xff3827]]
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
  for (let z = -350; z <= 350; z += 50) box(white, 0, 0.23, z, 1.12, 0.16, 25)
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
    for (const side of [-1, 1]) {
      box(white, -43, 0.13, z + side * 9.5, 13, 0.05, 0.22)
      box(white, -36.5, 0.13, z + side * 8, 0.22, 0.05, 3)
    }
  }
  mark('Hangar')
  for (let j = -2; j <= 2; j++) {
    const z = j * 100
    const hangar = fit(-76, 0, z, 1, hangarHeight, 1)
    box(0xf4e8cd, -76, 8, z, 42, 16, 51)
    for (const s of [-1, 1]) {
      box(roof, -76, 18.8, z + 13 * s, 45, 1.9, 27.95, s * 0.23)
      box(trim, -76, 1.6, z + 25.42 * s, 42, 3.2, 0.42)
      box(glass, -76, 10.8, z + 25.57 * s, 38, 4.1, 0.33)
      for (let k = -2; k <= 2; k++) box(white, -76 + 7 * k, 10.8, z + 25.8 * s, 0.56, 4.32, 0.36)
      box(red, -54.8, 7, z + s * 22, 1, 14, 2)
      box(roof, -54.65, 6, z + s * 16, 1, 12, 8)
      box(trim, -53.9, 13.4, z + s * 12, 2.4, 0.6, 3.6)
      box(glass, -53.1, 12.95, z + s * 12, 0.86, 0.48, 3)
      bulbs.push([-52.6, 12.8 * hangarHeight, z + s * 12, 0xffca7a])
    }
    // Stepped gable, recessed door and clerestory above the apron.
    box(trim, -65, 2.1, z + 25.8, 1.7, 4.2, 0.6)
    box(roof, -65, 2, z + 26.16, 1.45, 4, 0.2)
    box(glass, -65, 2.92, z + 26.3, 1.1, 1.4, 0.16)
    box(yellow, -64.5, 2, z + 26.4, 0.17, 0.38, 0.25)
    for (let n = 0; n < 5; n++) box(0xe8e3d4, -76, 16.5 + n, z, 42, 1.1, 44 - n * 8)
    box(0x192f48, -54.96, 6.7, z, 0.26, 13.4, 39)
    box(glass, -54.88, 15, z, 0.45, 2.5, 42)
    for (let k = -2; k <= 2; k++) box(white, -54.5, 15, z + k * 8, 0.35, 2.6, 0.74)
    hangar()
    box(yellow, -45, 0.135, z, 19, 0.12, 0.44)
    box(yellow, -39, 0.135, z, 0.25, 0.12, 17)
    // Leave the floatplanes in the harbors.
    const id = i * 5 + j + 3
    g.add(parkedPlane(fleet[id].frame === 6 ? id + 5 : id, z))
  }
  mark('Control tower')
  // Glazed control room, observation deck and radio aerial.
  const tower = fit(-65, 0, -320, towerScale)
  box(white, -65, 24, -320, 15, 48, 15)
  box(trim, -57.5, 2.45, -320, 0.8, 4.9, 5)
  box(glass, -57, 2.25, -320, 0.3, 4.5, 4)
  box(white, -56.75, 2.25, -320, 0.22, 4.5, 0.22)
  box(roof, -56, 5, -320, 4, 0.5, 7)
  box(roof, -65, 23, -312.4, 5, 46, 0.45)
  box(trim, -65, 47, -320, 28, 3, 28)
  box(glass, -65, 53, -320, 24, 10, 24)
  for (let j = -2; j <= 2; j++) {
    box(white, -65 + 6 * j, 53, -307.8, 0.55, 10, 0.46)
    box(white, -52.8, 53, -320 + 6 * j, 0.46, 10, 0.55)
  }
  box(red, -65, 59, -320, 28, 3, 28)
  drum(trim, -65, 67, -320, 0.36, 0.65, 14)
  drum(red, -65, 74, -320, 1, 1, 2)
  tower()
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
  g.setWind = ({ speed, windX, windZ }, t) => {
    if (speed > 0.01) sock.rotation.y = Math.atan2(-windZ, windX)
    sock.rotation.z = 0.12 - 1.09 / (1 + speed * 0.8) + 0.045 * Math.sin(6 * t + i)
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
