import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { paintGeometry } from './planes.js'
import { TAU, clamp, random } from './math.js'
import { panelDesign } from './panels.js'
import { instruments } from './instruments.js'

const ink = '#101a28',
  seal = '#080f1a',
  steel = '#445262',
  sides = [-1, 1]

// Bake the veneer, instrument shadows and signwriting once per aircraft.
function fascia(d, outline, scale) {
  const canvas = document.createElement('canvas')
  canvas.width = 2640
  canvas.height = 860
  const c = canvas.getContext('2d')
  c.scale(2, 2)
  c.translate(660, -270)
  const { surface, paint, metal, trim } = d
  const wood = surface === 'oak' || surface === 'walnut'
  const color = {
    oak: '#ce7c3d',
    walnut: '#8e4024',
    slate: '#495872',
    alloy: '#95a6b0',
    enamel: paint,
    carbon: '#2e3846',
  }[surface]
  c.fillStyle = color
  c.fillRect(-660, 270, 1320, 430)
  const rng = random(d.id + 35)
  if (wood) {
    for (let i = 0; i < 510; i++) {
      const y = 274 + rng() * 425
      c.strokeStyle = rng() < 0.5 ? '#38111345' : '#ffe2aa41'
      c.lineWidth = 0.3 + rng() ** 4 * 3
      c.beginPath()
      c.moveTo(-660, y)
      for (let x = -660; x <= 660; x += 10)
        c.lineTo(x, y + 8 * Math.sin(x / 154 + y / 51) + 2 * Math.sin(x / 64 + y / 23) + rng())
      c.stroke()
    }
  } else if (surface === 'carbon') {
    c.fillStyle = '#07132155'
    for (let y = 270; y < 700; y += 4) for (let x = -660 + (y % 8); x < 660; x += 8) c.fillRect(x, y, 4, 4)
  } else if (surface === 'alloy') {
    for (let i = 0; i < 1800; i++) {
      c.fillStyle = rng() < 0.5 ? '#07132122' : '#ffffff33'
      c.fillRect(rng() * 1320 - 700, 270 + rng() * 430, rng() * 220, 0.6)
    }
  }
  const shade = c.createLinearGradient(0, 293, 0, 629)
  shade.addColorStop(0, '#050b17cd')
  shade.addColorStop(0.24, '#00000008')
  shade.addColorStop(0.65, '#00000028')
  shade.addColorStop(1, '#030918ac')
  c.fillStyle = shade
  c.fillRect(-660, 270, 1320, 430)
  c.lineJoin = 'round'
  for (const [offset, thickness, tint] of [
    [26, 15, paint],
    [39, 4, trim],
    [48, 2, trim],
  ]) {
    c.strokeStyle = tint
    c.lineWidth = thickness
    c.beginPath()
    for (const [x, y] of outline) c.lineTo(x, y + offset)
    c.stroke()
  }

  // Winged nameplate, with the same race number as the wing decal.
  const badge = 92 + d.name.length * 4
  for (const side of sides) {
    c.save()
    c.scale(side, 1)
    for (let i = 0; i < 3; i++) {
      c.fillStyle = ink
      c.fillRect(badge - 6, 319 + i * 9, 65 - i * 12, 9)
      c.fillStyle = metal
      c.fillRect(badge, 320 + i * 9, 57 - i * 12, 5)
    }
    c.restore()
  }
  c.fillStyle = metal
  c.beginPath()
  c.roundRect(-badge, 314, badge * 2, 36, 17)
  c.fill()
  c.fillStyle = ink
  c.beginPath()
  c.roundRect(-badge + 3, 317, badge * 2 - 6, 30, 15)
  c.fill()
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = 'italic 900 28px "Barlow Condensed", Arial, sans-serif'
  c.fillStyle = '#fffcf1'
  const name = d.name.toUpperCase()
  const space = Math.min(2 * badge - 60, c.measureText(name).width + 46)
  c.fillText(name, -19, 333, space - 40)
  c.fillStyle = d.light
  c.fillText(d.number, space / 2 - 11, 333)

  c.translate(0, 350 * (1 - scale))
  c.scale(scale, scale)
  for (const g of d.gauges) {
    c.beginPath()
    if (g.round) c.arc(g.x, g.y, g.w / 2 + 16, 0, TAU)
    else c.roundRect(g.x - g.w / 2 - 15, g.y - g.h / 2 - 15, g.w + 30, g.h + 30, 15)
    c.shadowColor = '#020816f5'
    c.shadowOffsetY = 11
    c.shadowBlur = 21
    c.fillStyle = seal
    c.fill()
  }
  c.shadowColor = 'transparent'
  const map = new T.CanvasTexture(canvas)
  map.anisotropy = 4
  map.colorSpace = T.SRGBColorSpace
  const shape = new T.Shape([...outline, [660, 700], [-660, 700]].map(([x, y]) => new T.Vector2(x, -y)))
  const face = new T.ShapeGeometry(shape)
  const { position, uv } = face.attributes
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, (position.getX(i) + 660) / 1320, (position.getY(i) + 700) / 430)
  return new T.Mesh(
    face.translate(0, 0, -740),
    new T.MeshPhongMaterial({
      map,
      emissiveMap: map,
      emissive: 0x545454,
      shininess: 18,
      specular: 0x111111,
    }),
  )
}

function build(cabin, d, scale) {
  const { frame, paint, trim, metal, width, radius, shoulder, rake } = d
  const vintage = d.surface === 'walnut' || d.surface === 'oak'
  const pad = vintage ? '#52271d' : '#222f41'
  const square = frame === 7 || frame === 9
  const jet = d.propulsion === 'jet'
  const stacked = frame === 1 || frame === 12
  const bubble = frame === 4 || frame === 5
  const rimColor = jet ? ink : paint
  const parts = []
  // Model in mm, with positive Y down and positive depth into the nose.
  function add(g, color, x = 0, y = 0, z = 0) {
    if (g.index) g = g.toNonIndexed()
    g.deleteAttribute('uv')
    parts.push(paintGeometry(g.translate(x, -y, -z), color))
  }
  const box = (color, x, y, z, w, h, depth, bevel = 0) =>
    add(
      bevel ? new RoundedBoxGeometry(w, h, depth, 1, bevel) : new T.BoxGeometry(w, h, depth),
      color,
      x,
      y,
      z,
    )
  function disc(color, x, y, z, r, depth, rear = r, segments = 32) {
    add(new T.CylinderGeometry(r, rear, depth, segments).rotateX(Math.PI / 2), color, x, y, z)
  }
  function screw(x, y, z, r = 5) {
    disc(seal, x, y, z, r + 2, 2, r + 3, 12)
    disc(metal, x, y, z - 2, r, 3, r + 1, 12)
    add(new T.BoxGeometry(r * 1.5, 1.7, 1).rotateZ(Math.sin(x + y) * 2.2), ink, x, y, z - 4)
  }
  function pipe(color, points, thickness, steps = 32) {
    const curve = new T.CatmullRomCurve3(points.map(([x, y, z]) => new T.Vector3(x, -y, -z)))
    add(new T.TubeGeometry(curve, steps, thickness, 10), color)
  }

  // Lay out the clear opening on a plane 650 mm ahead, then rake it
  // back into the roof. Sweep the whole section along the same curve
  // so the seal, pinstripe and padded edge stay concentric in a turn.
  const arch = [
    [width + 6, 335, 673],
    [width, 116, 644],
    [width * (square ? 0.89 : 0.91), -shoulder, 615 - rake * 0.32],
    [width * (square ? 0.82 : 0.65), square ? -333 : -326, 610 - rake * 0.64],
    [width * (square ? 0.66 : 0.36), square ? -368 : -427, 590 - rake * 0.87],
    [0, square ? -379 : -460, 580 - rake],
  ]
  if (bubble) {
    // Wrap the framing around the pilot for a clear view in a steep bank.
    arch[1][0] += 87
    arch[2][0] += 151
    arch[3][0] += 156
    arch[3][1] -= 54
    arch[4][1] -= 90
    arch[5][1] -= 92
  } else if (jet && !square) {
    arch[2][0] *= 0.82
    arch[3][0] *= 0.81
    arch[4][1] += 31
    arch[5][1] += 36
  } else if (stacked) {
    arch[2][0] -= 6
    arch[3][1] += 55
    arch[4][1] += 75
    arch[5][1] += 80
  }
  const path = new T.CatmullRomCurve3(
    [
      ...arch,
      ...arch
        .slice(0, -1)
        .reverse()
        .map(([x, y, z]) => [-x, y, z]),
    ].map((p) => new T.Vector3(...p)),
  )
  function rim(t, shift, depth) {
    const { x, y, z } = path.getPoint(t)
    const normal = path.getTangent(t)
    const ratio = (z + depth) / 650
    const offset = (shift * radius) / Math.hypot(normal.x, normal.y)
    return [(x - offset * normal.y) * ratio, (y + offset * normal.x) * ratio, z + depth]
  }
  const section = [
    [-1.26, 14, seal],
    [-1.12, -4, metal],
    [-1.04, -5, pad],
    [-0.89, -12, ink],
    [-0.62, -16, paint],
    [-0.45, -20, rimColor],
    [0.43, -20, jet ? d.light : trim],
    [0.56, -19, paint],
    [0.74, -16, steel],
    [0.96, -13, ink],
    [1.16, 2, seal],
    [1.22, 16, seal],
    [-1.26, 14],
  ]
  for (let i = 1; i < section.length; i++) {
    const g = new T.PlaneGeometry(1, 1, 80, 1)
    for (let j = 0; j < 2; j++) {
      const [shift, depth] = section[i + j - 1]
      for (let k = 0; k <= 80; k++) {
        const [x, y, z] = rim(k / 80, shift, depth)
        g.attributes.position.setXYZ(k + j * 81, x, -y, -z)
      }
    }
    g.computeVertexNormals()
    add(g, section[i - 1][2])
  }
  // Reflected skylight falls away from the inside edge of the glass.
  const glass = new T.PlaneGeometry(1, 1, 80, 2)
  const tint = []
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i <= 80; i++) {
      const t = i / 80
      const wide = 1 + 0.6 * Math.sin(t * TAU * 3)
      const [x, y, z] = rim(t, -1.2 - [0, 5, 41 * wide][row] / radius, 6)
      glass.attributes.position.setXYZ(i + row * 81, x, -y, -z)
      tint.push(0.55, 0.88, 1, [0.33, 0.115, 0][row])
    }
  }
  glass.setAttribute('color', new T.Float32BufferAttribute(tint, 4))
  cabin.add(
    new T.Mesh(
      glass,
      new T.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
      }),
    ),
  )
  const fasteners = square
    ? [0.06, 0.11, 0.16, 0.209, 0.313, 0.392]
    : jet || bubble
      ? [0.046, 0.073, 0.286, 0.31]
      : [0.05, 0.107, 0.169, 0.235, 0.308, 0.386, 0.465]
  for (const s of sides) {
    for (const t of fasteners) {
      const [x, y, z] = rim(t, 0, -22)
      screw(s * x, y, z, Math.min(5, radius * 0.165))
    }
    if (stacked) {
      // Flying wires run out to the interplane struts.
      const end = frame === 1 ? 60 : -270
      pipe(
        metal,
        [
          [s * width, 335, 670],
          [s * 1480, end, -1020],
        ],
        4,
        2,
      )
      pipe(
        ink,
        [
          [s * width, 335, 670],
          [s * 1480, 1520, -1020],
        ],
        5,
        2,
      )
    }
    if (square || frame === 6 || frame === 2) {
      const [x, y, z] = rim(0.205, 0.65, 2)
      pipe(
        ink,
        [
          [s * x, y, z],
          [s * 602, -345, 302],
          [s * 613, -366, -620],
        ],
        18,
      )
    }
    const outer = s * (width + 22)
    box(ink, outer, 637, 18, 102, 576, 1580)
    box(paint, outer, 368, 12, 126, 78, 1570, 14)
    box(trim, outer - s * 63, 366, 12, 6, 10, 1530)
    box(pad, outer - s * 33, 332, 10, 62, 31, 1540, 14)
    box(metal, outer + s * 32, 329, 10, 36, 9, 1540, 4)
    box(ink, outer + s * 31, 324, 10, 13, 4, 1524)
    for (let k = -3; k <= 3; k++) box(steel, outer - s * 53, 592, 199 * k, 21, 398, 24, 5)
    box(steel, outer - s * 73, 449, 27, 58, 81, 267, 14)
    box(ink, outer - s * 73, 408, 27, 39, 6, 224, 3)
    box(metal, outer - s * 73, 384, 31, 12, 66, 15)
    box(s < 0 ? '#ff5333' : '#ffc033', outer - s * 73, 350, 31, 63, 37, 54, 11)

    if (frame === 6 || frame === 9 || frame === 11) {
      // Grab handles on the high sill of the utility aircraft.
      pipe(
        metal,
        [
          [outer, 346, 510],
          [outer, 280, 488],
          [outer, 280, 324],
          [outer, 346, 302],
        ],
        11,
      )
      pipe(
        pad,
        [
          [outer, 274, 461],
          [outer, 274, 352],
        ],
        15,
        2,
      )
    }
    // Reinforced feet where the bow meets the sill.
    const post = s * (width + 6)
    box(ink, post, 313, 663, radius * 2 + 35, 120, 76, 16)
    box(paint, post, 312, 626, radius * 2 + 31, 95, 14, 7)
    screw(post, 283, 617, 8)
    if (frame === 0) {
      for (let i = -2; i <= 2; i++)
        for (let j = 0; j < 2; j++) box((i + j) % 2 ? ink : trim, post + i * 11, 302 + j * 11, 618, 11, 11, 3)
    } else if (jet) {
      for (let j = 0; j < 3; j++)
        add(new T.BoxGeometry(8, 18, 4).rotateZ(-s * 0.45), ink, post + (j - 1) * 13, 306, 618)
    } else screw(post, 310, 617, 5)
  }

  const firstPanelPart = parts.length
  const lift = Math.min(52, (1 - scale) * 160)
  const outline = [
    ...d.profile
      .slice(1)
      .reverse()
      .map(([x, y]) => [-x, 283 + y]),
    ...d.profile.map(([x, y]) => [x, 283 + y]),
  ]
  const face = fascia(d, outline, scale)
  face.position.y = lift
  cabin.add(face)
  // Sweep the glare shield from the windscreen to a rolled, piped lip.
  function strip(color, y1, z1, y2, z2) {
    const g = new T.PlaneGeometry(1, 1, outline.length - 1, 1)
    outline.forEach(([x, y], i) => {
      g.attributes.position.setXYZ(i, x, -y - y1, -z1)
      g.attributes.position.setXYZ(i + outline.length, x, -y - y2, -z2)
    })
    g.computeVertexNormals()
    add(g, color)
  }
  strip(ink, 94, 880, 14, 829)
  strip(pad, 14, 829, -2, 738)
  strip(paint, -2, 738, 1, 716)
  strip(paint, 1, 716, 7, 708)
  strip(trim, 7, 708, 12, 708)
  strip(pad, 12, 708, 17, 711)
  strip(seal, 17, 711, 19, 740)
  box(ink, 0, 607, 803, 1320, 275, 121)
  box(pad, 0, 745, 729, 1310, 118, 75, 14)
  box(ink, 0, 872, 0, 1230, 189, 1550)
  const firstBezel = parts.length
  for (const { round, w, h, x, y } of d.gauges) {
    // The front of the glass is 19 mm proud of the panel. Build out
    // from the socket to the polished bezel, then back to the gasket.
    for (const [color, lip, z, depth] of [
      [seal, 15, 737, 6],
      [steel, 13, 732, 6],
      [metal, 11, 728, 5],
      [ink, 6, 725, 4],
      [seal, 2, 723, 3],
    ]) {
      if (round) disc(color, x, y, z, w / 2 + lip, depth, w / 2 + lip + 1.6, 56)
      else box(color, x, y, z, w + lip * 2, h + lip * 2, depth, 2)
    }
    for (const a of sides)
      for (const b of sides) {
        if (round) screw(x + a * (w / 2 + 10) * 0.707, y + b * (h / 2 + 10) * 0.707, 724, 3)
        else screw(x + a * (w / 2 + 8), y + b * (h / 2 + 8), 725, 3)
      }
  }

  // Keep the whole instrument cluster in the portrait sightline without
  // distorting circles, moving the pilot or narrowing the cockpit.
  const offset = -350 * (1 - scale)
  for (const part of parts.slice(firstBezel)) part.scale(scale, scale, 1).translate(0, offset, 0)
  const edge = Math.max(...d.gauges.map((g) => Math.abs(g.x) + g.w / 2))
  for (const s of sides) {
    const x = s * Math.min(width - 92, 475)
    for (const p of [192, 351, 409]) screw(p * s, 599, 737)
    for (const p of [199, 277]) screw(p * s, 344, 737)
    if (Math.abs(x) < edge + 72) {
      for (let k = 0; k < 4; k++) screw(s * (width - 81), 413 + k * 52, 737)
      continue
    }
    const y = frame === 4 || frame === 12 ? 502 : 470
    if (jet) {
      // Twin encoder knobs and recessed banks of avionics keys.
      box(seal, x, 490, 732, 96, 194, 14, 6)
      for (let j = -1; j <= 1; j++) {
        for (const k of sides) {
          box(steel, x + k * 21, 448 + j * 30, 720, 37, 25, 15, 5)
          box(j === k ? d.light : metal, x + k * 21, 448 + j * 30, 711, j ? 17 : 9, 3, 3)
        }
      }
      disc(metal, x, 538, 722, 34, 11, 38)
      disc(steel, x, 538, 704, 29, 27, 31, 18)
      disc(ink, x, 538, 689, 25, 5)
      box(trim, x, 521, 685, 4, 13, 3)
      continue
    }
    // Adjustable vents and a bank of guarded switches.
    disc(seal, x, y, 734, 45, 12, 48)
    disc(metal, x, y, 726, 41, 7, 43)
    disc(ink, x, y, 721, 35, 6)
    for (let i = -2; i <= 2; i++) box(steel, x, y + 12 * i, 716, 66 - 5 * i * i, 6, 8, 2)
    box(metal, x, y, 712, 22, 7, 9, 3)
    box(ink, x, y + 85, 733, 107, 59, 13, 6)
    for (let k = -1; k <= 1; k++) {
      const at = x + k * 32
      disc(metal, at, y + 88, 721, 12, 9, 13, 6)
      disc(seal, at, y + 88, 715, 8, 7)
      const up = s === k ? 1 : -1
      pipe(
        metal,
        [
          [at, y + 88, 710],
          [at, y + 88 + up * 17, 685],
        ],
        4,
        2,
      )
      box(k === s ? '#ff5a39' : trim, at, y + 88 + up * 17, 684, 14, 15, 15, 5)
    }
  }

  if (lift) for (const part of parts.slice(firstPanelPart)) part.translate(0, lift, 0)

  // The lower console comes into view when looking down in the seat.
  box(steel, 0, 688, 666, 426, 135, 197, 18)
  box(ink, 0, 679, 566, 392, 93, 19, 9)
  for (let i = -2; i <= 2; i++) {
    disc(metal, i * 73, 675, 550, 28, 14)
    disc(ink, i * 73, 675, 532, 24, 29, 25, 16)
    box(i ? trim : paint, i * 73, 660, 515, 4, 13, 4)
  }
  const yoke = [2, 6, 7, 9, 11].includes(frame)
  pipe(
    steel,
    [
      [0, 847, 309],
      [0, 675, 348],
      [0, 497, 328],
    ],
    26,
  )
  if (yoke) {
    for (const s of sides) {
      pipe(
        ink,
        [
          [0, 506, 309],
          [165 * s, 518, 281],
          [207 * s, 447, 273],
          [197 * s, 385, 273],
        ],
        25,
      )
      box(paint, s * 197, 385, 273, 53, 22, 53, 10)
    }
    box(pad, 0, 500, 292, 147, 98, 90, 22)
    disc(metal, 0, 500, 241, 32, 14)
    disc(paint, 0, 500, 234, 26, 9)
  } else {
    box(pad, 0, 479, 329, 71, 184, 85, 31)
    box(ink, 0, 395, 315, 100, 89, 99, 23)
    disc(metal, 16, 387, 263, 22, 14)
    disc('#f62e19', 16, 387, 253, 16, 12)
  }
  const body = new T.Mesh(
    mergeGeometries(parts),
    new T.MeshPhongMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      shininess: 32,
      specular: 0x313744,
    }),
  )
  cabin.add(body)
  return instruments(cabin, d, scale, offset + lift)
}

// The seat stays fixed to the airframe while the pilot looks around.
// Keep one active set of GPU resources, including during replay cuts.
export function cockpit(scene) {
  const cabin = new T.Group()
  scene.add(cabin)
  cabin.scale.setScalar(0.001)
  let id, finish, scale, update
  cabin.update = (visible, camera, plane, s) => {
    cabin.visible = visible
    if (!visible) return
    const fit = clamp(Math.floor(camera.aspect * 12) / 10, 0.3, 1)
    if (id !== s.plane || finish !== plane.userData.livery || fit !== scale) {
      for (const mesh of cabin.children) {
        mesh.geometry.dispose()
        mesh.material.map?.dispose()
        mesh.material.dispose()
      }
      cabin.clear()
      id = s.plane
      finish = plane.userData.livery
      scale = fit
      update = build(cabin, panelDesign(id, finish), scale)
    }
    cabin.position.copy(camera.position)
    cabin.quaternion.copy(plane.quaternion)
    update(plane, s)
  }
  return cabin
}
