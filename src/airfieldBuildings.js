import * as T from 'three'
import { tr } from './i18n.js'
import { regions, TAU } from './world.js'
import { windowColor as glass } from './lighting.js'

const ivory = 0xfff4d9,
  steel = 0x344f6c,
  ink = 0x192e48,
  orange = 0xff582d,
  gold = 0xffbc26
const square = 2048
// One sheet for all nine fields. The paint is mixed over the local enamel
// before lighting so the signs can follow the curve of the roof.
export function airfieldPaint() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = square / 2
  const c = canvas.getContext('2d')
  c.scale(0.5, 0.5)
  const cream = '#fff6da',
    red = '#ff5229'
  function wings(x, y, r) {
    c.save()
    c.translate(x, y)
    c.scale(r, r)
    for (let i = 0; i < 2; i++) {
      c.scale(-1, 1)
      for (let j = 0; j < 3; j++) {
        c.fillStyle = j === 1 ? '#ffbd2b' : cream
        const a = 2.75 - j * 0.4,
          b = -0.52 + j * 0.4
        c.beginPath()
        c.moveTo(1.12, b)
        c.lineTo(a, b)
        c.lineTo(a - 0.29, b + 0.29)
        c.lineTo(1.12, b + 0.29)
        c.fill()
      }
    }
    for (const [radius, color] of [
      [1, cream],
      [0.82, red],
    ]) {
      c.fillStyle = color
      c.beginPath()
      c.arc(0, 0, radius, 0, TAU)
      c.fill()
    }
    c.fillStyle = cream
    c.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = (i * TAU) / 10,
        d = i % 2 ? 0.32 : 0.73
      c.lineTo(d * Math.sin(a), -d * Math.cos(a))
    }
    c.fill()
    c.restore()
  }
  // Standing seams, paired racing stripes and the air club roundel.
  for (let x = 32; x < 1024; x += 32) {
    c.fillStyle = '#0b1a373b'
    c.fillRect(x, 8, 3, 1008)
    c.fillStyle = '#ffffff30'
    c.fillRect(x + 3, 8, 2, 1008)
  }
  for (const sign of [-1, 1]) {
    c.fillStyle = cream
    c.fillRect(8, 500 + sign * 432, 1008, 24)
    c.fillStyle = '#ffb424'
    c.fillRect(8, 507 + sign * 400, 1008, 10)
  }
  // Alternate the flying club roofs with skylit workshops.
  c.drawImage(canvas, 0, 0, 512, 512, 1344, 1040, 672, 976)
  wings(512, 512, 150)
  wings(512, 1224, 174)
  function lettering(text, x, y, w, h) {
    c.save()
    c.font = 'italic 900 180px Arial, sans-serif'
    const m = c.measureText(text)
    c.translate(x, y)
    c.scale(w / (m.actualBoundingBoxRight + m.actualBoundingBoxLeft), h / m.actualBoundingBoxAscent)
    c.fillStyle = c.strokeStyle = cream
    c.lineWidth = 5
    c.strokeText(text, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent)
    c.fillText(text, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent)
    c.restore()
  }
  for (const r of regions) lettering(tr(r.name).toUpperCase(), 1056, 112 * r.id + 12, 952, 88)
  for (let j = 0; j < 5; j++) lettering('0' + (j + 1), 1056, 1024 + 196 * j, 242, 164)
  const paint = new T.CanvasTexture(canvas)
  paint.colorSpace = T.SRGBColorSpace
  paint.anisotropy = 8
  return paint
}

// Ordinary primitives use the unit UV square. Reserve [2,3] for painted faces.
function paint(shape, x, y, width, height) {
  const uv = shape.attributes.uv
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, 2 + (x + width * uv.getX(i)) / square, 1 - (y + height * (1 - uv.getY(i))) / square)
  return shape
}

export function hangar({ box, put }, color, region, bay) {
  const number = [1036, 1008 + 196 * bay, 282, 194]
  const sign = [1032, 112 * region, 1000, 112]
  const peak = bay === 2 ? 6.4 : 5.1
  const arch = (z) => 9.6 + peak * (1 - (z / 26) ** 2)
  // Sample the vault, end walls and overhanging trim at the same stations.
  const roof = new T.PlaneGeometry(45, 52, 1, 16).rotateX(-Math.PI / 2)
  const top = roof.attributes.position
  for (let i = 0; i < top.count; i++) top.setY(i, arch(top.getZ(i)))
  roof.computeVertexNormals()
  const workshop = bay % 2
  put(workshop ? paint(roof, 1349, 1048, 662, 960) : paint(roof, 8, 8, 1008, 1008), color, 0, 0, 0)
  box(steel, 0, -0.44, 0, 42.44, 1.1, 51.3)
  if (workshop) {
    box(steel, 0, 14.61, 0, 36, 0.48, 6)
    box(glass, 0, 15.22, 0, 35, 0.86, 5.12)
    box(ivory, 0, 15.81, 0, 36.44, 0.37, 6.12)
    for (let j = -4; j <= 4; j++) box(color, j * 4.26, 15.2, 0, 0.26, 1, 5.42)
  }
  const opening = [12, 4, 15, 0, 10][bay]
  for (const s of [-1, 1]) {
    const end = new T.PlaneGeometry(52, 1, 16).rotateY((s * Math.PI) / 2)
    const pos = end.attributes.position
    for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) > 0 ? arch(pos.getZ(i)) : 8.85)
    end.computeVertexNormals()
    put(end, ivory, s * 21, 0, 0)
    for (let j = -8; j < 8; j++) {
      const a = j * 3.25,
        b = a + 3.25
      const h = (arch(a) + arch(b)) / 2,
        slope = Math.atan2(arch(a) - arch(b), b - a)
      box(color, 22 * s, h - 0.31, (a + b) / 2, 1, 0.76, 3.36 / Math.cos(slope), slope)
    }
    // Continuous fascia, transom, and centrally mounted wing badge.
    box(steel, s * 21, 8.82, 0, 2.45, 0.72, 51.5)
    box(glass, s * 21, 10, 0, 0.32, 1.72, 36)
    for (let k = -4; k <= 4; k++) box(ivory, s * 21.2, 10, k * 4, 0.23, 1.76, 0.22)
    box(steel, s * 21.14, 10.94, 0, 0.43, 0.19, 36.56)
    if (workshop) {
      box(steel, s * 21.2, 12.13, 0, 0.5, 1.96, 10)
      for (let j = 0; j < 3; j++) box(color, s * 21.52, 11.61 + j * 0.55, 0, 0.55, 0.29, 9.6, 0, -s * 0.37)
    } else {
      box(color, s * 21.25, 11.14, 0, 0.68, 4.12, 11.8)
      put(
        paint(new T.PlaneGeometry(11, 3.8), 8, 1032, 1008, 384).rotateY((s * Math.PI) / 2),
        color,
        s * 21.62,
        11.16,
        0,
      )
    }

    // Long side walls face the runway thresholds. Leave the personnel
    // entrance on the paved spur and repeat the stand number at each end.
    box(ivory, 0, 4.65, s * 25, 42, 9.3, 1)
    box(steel, 0, 0.8, s * 25.5, 42, 1.6, 0.28)
    box(steel, 0, 9.34, s * 25.6, 45, 0.9, 1.12)
    box(color, 0, 8.08, s * 25.53, 42, 1.67, 0.29)
    box(glass, 0, 6.92, s * 25.6, 40, 2, 0.3)
    for (let k = -4; k <= 4; k++) box(ivory, k * 4.4, 7, s * 25.8, 0.23, 2.4, 0.3)
    box(color, -14, 4.49, s * 25.8, 10, 8.98, 0.52)
    box(gold, -8.6, 4.49, s * 25.8, 0.6, 8.98, 0.4)
    put(
      paint(new T.PlaneGeometry(8.85, 6), ...number).rotateY(s < 0 ? Math.PI : 0),
      color,
      -14,
      4.6,
      s * 26.1,
    )
    put(
      paint(new T.PlaneGeometry(23, 2.54), ...sign).rotateY(s < 0 ? Math.PI : 0),
      steel,
      5.6,
      4.37,
      s * 25.7,
    )
    box(ink, 11, 1.36, s * 25.8, 1.94, 2.72, 0.68)
    box(color, 11, 1.24, s * 26.15, 1.62, 2.45, 0.16)
    box(glass, 11, 1.8, s * 26.28, 1.22, 0.82, 0.13)
    box(gold, 11, 2.76, s * 26.26, 3, 0.21, 1.64)
    for (const x of [-20, 20]) box(steel, x, 4.5, s * 25.7, 0.4, 9, 0.42)

    // Recessed sliding doors with kick plates and inspection windows.
    box(ivory, 20, 4.4, 23 * s, 2.2, 8.8, 5)
    box(orange, 21.2, 4.4, 24 * s, 0.6, 8.8, 1.2)
    for (let j = 0; j < 3; j++) box(ivory, 21.55, 1 + j * 1.18, 24 * s, 0.16, 0.51, 1.36, s * 0.5)
    box(ink, 21.41, 4.4, 21.7 * s, 0.7, 8.8, 0.6)
    const width = 21 - opening
    const leaf = (21 + opening) * 0.5 * s
    box(color, 20.78, 4.3, leaf, 0.46, 8.6, width)
    box(steel, 21.03, 0.54, leaf, 0.25, 1.08, width)
    box(glass, 21.04, 6.53, leaf, 0.2, 1.04, width)
    box(gold, 21.03, 1.28, leaf, 0.25, 0.32, width)
    const panels = Math.round(width / 3)
    for (let j = 0; j <= panels; j++)
      box(steel, 21.16, 4.32, s * (opening + (width * j) / panels), 0.24, 8.64, 0.2)
    box(color, 21.19, 3.87, leaf, 0.24, 3.82, 5.54)
    put(paint(new T.PlaneGeometry(5.4, 3.6), ...number).rotateY(Math.PI / 2), color, 21.36, 3.87, leaf)
    box(steel, 22.18, 8.73, s * 13, 2.12, 0.43, 3.9)
    box(glass, 22.98, 8.46, s * 13, 0.6, 0.21, 3.56)
    // Protective bollards at the jambs.
    box(gold, 22.44, 0.73, 22 * s, 0.46, 1.46, 0.46)
    box(steel, 22.44, 0.95, 22 * s, 0.5, 0.36, 0.5)
  }
  box(ivory, -20.5, 4.6, 0, 1, 9.2, 50)
  if (!opening) return
  box(steel, 0.5, 0.02, 0, 42, 0.22, 49)
  box(ink, 0, 9.22, 0, 42, 0.32, 50)
  box(steel, -19.9, 4.6, 0, 0.38, 9.2, 50)
  box(glass, -19.6, 6.14, 0, 0.32, 1.88, 39)
  for (let j = -3; j <= 3; j++) {
    box(ink, -19.34, 4.6, j * 6.25, 0.64, 9.2, 0.44)
    box(steel, 14, 7.97, j * 4.3, 0.26, 4.7, 0.21, j % 2 ? 1.14 : -1.14)
  }
  box(ink, 14, 7, 0, 0.38, 0.22, 49)
  for (const x of [-12, 0, 12]) box(steel, x, 8.82, 0, 0.62, 0.58, 50)
  for (const s of [-1, 1]) {
    box(gold, 0.5, 0.16, s * 6, 41, 0.04, 0.23)
    for (const x of [-12, 0, 12]) {
      box(glass, x, 8.47, s * 7, 0.53, 0.15, 8)
    }
    // Rolling tool chests and strapped freight leave the centre lane clear.
    box(orange, -12, 1.12, s * 11, 3, 2, 5)
    box(ink, -12, 2.18, s * 11, 3.22, 0.25, 5.2)
    for (const y of [0.73, 1.22, 1.71]) box(steel, -10.47, y, s * 11, 0.14, 0.14, 4.44)
    for (let k = 0; k < 3; k++) {
      box(k === 1 ? steel : gold, 5 * k - 4, 1.5, s * 15, 4, 2.8, 4)
      box(ivory, 5 * k - 4, 1.5, s * 15, 0.42, 2.88, 4.08)
      box(ivory, 5 * k - 4, 1.5, s * 15, 4.08, 2.86, 0.42)
    }
  }
}

export function controlTower({ box, drum, put }, color, lamp) {
  // Foot of the tower and the low operations wing behind it.
  box(steel, -3, -0.37, 0, 18, 1.34, 15)
  box(ivory, -7, 2.74, 0, 9, 5, 13.4)
  box(ink, -7, 0.72, 0, 9.2, 1, 13.6)
  box(glass, -7, 3.4, 0, 9.16, 2.06, 13.55)
  box(color, -7, 5.16, 0, 10, 0.7, 14.6)
  box(ivory, -7, 5.53, 0, 9.7, 0.16, 14.3)
  for (const s of [-1, 1]) {
    for (let j = 0; j < 4; j++) box(steel, -11 + 2.68 * j, 3.4, s * 6.85, 0.23, 2.2, 0.24)
    box(steel, -8.4, 6.06, 3.42 * s, 3.78, 0.96, 3.42)
    drum(ink, -8.4, 6.56, 3.42 * s, 1.3, 1.3, 0.18)
  }

  // Deep vertical recesses between the four projecting white piers.
  box(ivory, 0, 11, 0, 7.7, 22, 7.7)
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) box(ivory, s * 3.42, 11, t * 3.42, 1.72, 22, 1.72)
    box(color, 0, 11, s * 3.9, 5.2, 22, 0.34)
    box(ink, 0, 12, s * 4.1, 2.7, 18, 0.25)
    box(color, s * 3.9, 11, 0, 0.34, 22, 5.2)
    for (let j = 0; j < 5; j++) {
      box(glass, 0, 5.2 + 3.24 * j, s * 4.26, 2.1, 2.32, 0.18)
      box(glass, 4.09 * s, 5.7 + 2.26 * j, 0, 0.21, 1.08, 3.5)
    }
    box(color, 4.29 * s, 18.06, 0, 0.6, 4.1, 8.18)
    put(
      paint(new T.PlaneGeometry(8.04, 3.35), 8, 1032, 1008, 384).rotateY((s * Math.PI) / 2),
      color,
      4.61 * s,
      18.1,
      0,
    )
    box(gold, 4.32 * s, 15.94, 0, 0.68, 0.34, 8.23)
  }
  box(steel, 0, 0.94, 0, 8.86, 1.32, 8.86)
  box(ink, 4.48, 1.8, 0, 0.28, 3.16, 4.7)
  box(glass, 4.67, 1.7, 0, 0.18, 2.96, 4.16)
  box(ivory, 4.78, 1.68, 0, 0.16, 2.86, 0.14)
  box(steel, 5.27, 3.38, 0, 2.57, 0.36, 6.4)
  box(gold, 5.27, 3.64, 0, 2.66, 0.2, 6.58)

  // Flare into the watch floor, with a glazed equipment storey under the catwalk.
  drum(steel, 0, 21.43, 0, 6.32, 6.32, 1.1)
  drum(ivory, 0, 22.74, 0, 8.23, 6.32, 1.58)
  drum(color, 0, 23.76, 0, 8.23, 8.23, 0.5)
  drum(glass, 0, 24.81, 0, 7.38, 7.38, 1.68)
  drum(ink, 0, 25.88, 0, 9.6, 9.12, 0.69)
  drum(ivory, 0, 26.36, 0, 9.6, 9.6, 0.33)
  drum(color, 0, 27.14, 0, 6.92, 6.92, 1.27)
  drum(steel, 0, 27.83, 0, 6.98, 6.98, 0.22)
  const step = TAU / 12
  for (let i = 0; i < 12; i++) {
    const a = i * step,
      mid = a + step / 2
    const x = Math.sin(a),
      z = Math.cos(a)
    if (i % 3 === 0) {
      box(orange, 8.52 * x, 34.34, 8.52 * z, 0.46, 0.56, 0.46)
      lamp(8.52 * x, 34.73, 8.52 * z)
    }
    box(steel, 7.34 * x, 24.8, 7.34 * z, 0.4, 1.7, 0.4)
    box(steel, 9.26 * x, 27.13, 9.26 * z, 0.15, 1.32, 0.15)
    for (const h of [26.98, 27.78])
      box(h > 27 ? gold : steel, 8.95 * Math.sin(mid), h, 8.95 * Math.cos(mid), 4.86, 0.13, 0.13, 0, 0, mid)
    // Each outward-canted pane has its own reflection.
    const pane = new T.PlaneGeometry(1, 1)
    const p = pane.attributes.position
    for (let k = 0; k < p.count; k++) {
      const angle = p.getX(k) > 0 ? a + step : a
      const high = p.getY(k) > 0
      const r = high ? 8.36 : 6.92
      p.setXYZ(k, r * Math.sin(angle), high ? 32.55 : 27.9, r * Math.cos(angle))
    }
    pane.computeVertexNormals()
    put(pane, glass, 0, 0, 0)
    const frame = new T.BoxGeometry(0.27, 4.95, 0.35).rotateX(0.3).rotateY(a)
    put(frame, ink, 7.66 * x, 30.22, 7.66 * z)
  }
  drum(steel, 0, 32.65, 0, 9.2, 9.2, 0.42)
  drum(orange, 0, 33.45, 0, 9.14, 9.14, 1.2)
  // A two-row obstruction checkerboard wraps the whole eave.
  for (let i = 0; i < 12; i++) {
    const a = (i + 0.5) * step
    for (let j = -1; j <= 1; j += 2) {
      const band = new T.PlaneGeometry(2.36, 0.61).translate(1.18 * j, 0.3 * j, 8.85).rotateY(a)
      put(band, ivory, 0, 33.45, 0)
    }
  }
  drum(ivory, 0, 34.13, 0, 8.89, 9.2, 0.21)
  drum(color, 0, 34.64, 0, 6.06, 8.89, 0.84)
  drum(steel, 0, 35.16, 0, 5.82, 5.82, 0.32)
  drum(ivory, 0, 35.66, 0, 1.4, 2.04, 0.84)
  drum(ink, 0, 36.72, 0, 0.52, 0.65, 1.4)
  for (const s of [-1, 1]) {
    const h = s > 0 ? 6 : 3.6
    drum(ivory, -3, 35.64, 4.22 * s, 0.32, 0.51, 1)
    drum(steel, -3, 36 + h / 2, 4.22 * s, 0.09, 0.19, h)
    drum(orange, -3, 36 + h, 4.22 * s, 0.25, 0.25, 0.54)
    lamp(-3, 36.38 + h, 4.22 * s)
  }
}

export function radar({ box, build }) {
  // The scanner spins about the centre of its mounting plate.
  box(ink, 0, 0, 0, 8.14, 0.38, 0.74)
  box(orange, 0, 1.26, -0.24, 8.18, 2.26, 0.27, -0.18)
  for (let j = -3; j <= 3; j++) box(ivory, j * 1.2, 1.26, -0.23, 0.17, 2.38, 0.47, -0.18)
  box(ink, 0, 2.42, -0.44, 8.32, 0.22, 0.46)
  box(steel, 0, 0.12, -0.72, 1.8, 0.64, 1.84)
  box(ivory, 0, 0.02, 1.43, 0.17, 0.17, 2.88)
  box(steel, 0, 0.68, 2.76, 0.19, 1.44, 0.19)
  box(gold, 0, 1.31, 2.66, 0.48, 0.48, 0.58)
  const head = build()
  head.userData.obstacle = 'Control tower'
  head.position.set(-65, 37.28, -320)
  return head
}

// Applied to the finished airfield, before fog. Apron coordinates are local.
export const buildingLight = `
  // Each angled cab pane catches a different part of the sky. The
  // height gradient leaves a dark sill below the reflected horizon.
  if (distance(vColor.rgb,windowColor)<.001) {
    vec3 view=normalize(cameraPosition-sunPosition);
    vec3 n=normalize((vec4(normal,0.)*viewMatrix).xyz);
    vec3 ref=reflect(-view,n);
    float shine=pow(max(dot(ref,sunDir),0.),65.)*(1.-cloud);
    float edge=pow(1.-clamp(dot(n,view),0.,1.),3.);
    vec3 tint=mix(vec3(.09,.52,.78),vec3(1.,.36,.13),dusk);
    if(apron.y>27.) {
      float h=vUv.y;
      float horizon=h-.38+.34*(ref.y+.44);
      float facing=.5+.5*dot(n.xz,sunDir.xz);
      float sky=smoothstep(-.025,.025,horizon);
      float streak=1.-smoothstep(.0,.17,abs(horizon-.03));
      float shade=1.-smoothstep(.8,1.,h);
      vec3 pane=tint*(.038+.38*edge+(.56-.43*h)*sky);
      pane+=skyPearl*(.038*sky+.23*streak)+skyBeam*shine;
      pane*=.57+.66*facing;
      pane*=.55+.45*shade;
      vec3 inside=mix(vec3(.014,.06,.13),vec3(1.,.53,.16),smoothstep(.14,.86,h));
      // Backlit console silhouettes sit a short way behind the glass.
      float offset=dot(view.xz,vec2(n.z,-n.x));
      float desk=abs(vUv.x-.5-.15*offset);
      float screen=(1.-smoothstep(.19,.22,desk))*smoothstep(.24,.26,h)*(1.-smoothstep(.42,.44,h));
      float stand=(1.-smoothstep(.03,.05,desk))*(1.-smoothstep(.31,.35,h));
      inside*=1.-.93*max(screen,stand);
      inside+=vec3(.19,.68,.84)*(1.-smoothstep(.0,.025,abs(h-.19)))*smoothstep(.14,.2,desk);
      float glint=abs(vUv.x-.48*h+offset*1.6-.2);
      pane+=skyPearl*.12*(1.-smoothstep(.02,.07,glint))*(1.-cloud);
      outgoingLight=mix(pane,inside*.86+pane*.1,lamps);
    } else {
      outgoingLight+=tint*(.074+.16*edge+.07*ref.y)*(1.-lamps)+shine*skyBeam;
    }
  }
  // Warm pools beneath the strip lights. Fade into the apron light
  // at the open end, with cooler shadows against the workshop walls.
  if(apron.x< -55.5 && apron.y<9. && abs(apron.z)<230.) {
    float z=abs(mod(apron.z+50.,100.)-50.);
    float depth=smoothstep(55.5,66.,-apron.x);
    vec2 delta=vec2(z-7.,mod(apron.x+82.,12.)-6.);
    float pool=exp2(-dot(delta*delta,vec2(.032,.046)));
    float interior=(1.-smoothstep(20.,24.6,z))*depth;
    outgoingLight*=1.-.42*interior;
    outgoingLight+=vec3(1.,.61,.26)*(.06+diffuseColor.rgb)*pool*interior*(.27+lamps);
  }
  if(vUv.x>1.5 && apron.y<21.) outgoingLight+=diffuseColor.rgb*.22*lamps;
`
