import { Color } from 'three'
import { random, regionAt } from './world.js'
import { windowColor } from './lighting.js'

// Small settlements follow contours near the sights. Bearings in degrees,
// measured from +Z toward +X. The rest of the homes face down their slopes.
const villages = [
  // Azure Bay, along the bluff above the airfield beach.
  [-276, 440, 118],
  [-252, 461, 94],
  [-285, 470, 65],
  [-254, 493, 76],
  [-281, 516, 60],
  [-254, 531, 96],
  [-285, 552, 25],
  [-262, 574, 65],
  // Sunset Keys, on the southern bank of the oasis.
  [4449, 313, 131],
  [4477, 303, 155],
  [4474, 334, 125],
  [4522, 310, 189],
  [4552, 302, 202],
  [4526, 341, 196],
  [4553, 332, 221],
  // Emerald Reach, in the saddle below the limestone towers.
  [6142, 5443, 16],
  [6174, 5437, 7],
  [6207, 5432, 25],
  [6237, 5444, 58],
  [6160, 5469, -8],
  [6194, 5467, 9],
  [6223, 5477, 46],
  // Copper Canyon, stepped around an open court.
  [-6672, 6084, 114],
  [-6660, 6114, 83],
  [-6671, 6145, 41],
  [-6639, 6076, 12],
  [-6609, 6083, -36],
  [-6604, 6116, -85],
  [-6622, 6142, -134],
  // Mist Isles, sheltered behind the headland.
  [-6960, -1102, 11],
  [-6926, -1107, 45],
  [-6893, -1096, 61],
  [-6962, -1070, -9],
  [-6933, -1075, 30],
  [-6903, -1061, 79],
  // Polar Sound, above the ice shelf.
  [-6441, -5974, 191],
  [-6411, -5971, 166],
  [-6381, -5975, 185],
  [-6423, -5945, 140],
  [-6391, -5944, 169],
  [-6362, -5940, 206],
  // Alpine Peaks, overlooking the hanging lake.
  [-1114, -5708, -151],
  [-1084, -5714, -172],
  [-1053, -5727, -127],
  [-1033, -5705, -95],
  [-1096, -5680, -159],
  [-1064, -5687, -141],
  [-1045, -5662, -125],
  // Lavender Cape, below the dovecote.
  [5215, -6698, 18],
  [5249, -6700, -11],
  [5280, -6703, 20],
  [5312, -6706, 18],
  [5240, -6671, -25],
  [5268, -6668, 9],
  [5297, -6676, 28],
].map(([x, z, angle]) => ({ x, z, angle: (angle * Math.PI) / 180 }))

// Palm Atoll. Bungalows share a jetty running from the cay out into the lagoon.
const jettyX = -138,
  firstPier = 5538
for (const side of [-1, 1]) {
  for (const z of [firstPier, firstPier + 28, firstPier + 56]) {
    villages.push({ x: jettyX + side * 16, z, angle: (-side * Math.PI) / 2, water: true })
  }
}

export function villageLots(ix, iz, size) {
  return villages.filter(({ x, z }) => Math.floor(x / size) === ix && Math.floor(z / size) === iz)
}

const cream = 0xfff4d7,
  timber = 0x643829,
  slate = 0x35475a,
  snow = 0xeffaff
// Wall, roof and joinery palettes. Keep strong roof colours at flying height.
const styles = [
  [
    [0xf2ad52, 0x7ecbc2, cream, 0xec8163],
    [0xd54426, 0xbd3925, 0x28617a],
    [0x156576, 0x943a30],
  ],
  [
    [cream, 0xffe2ac, 0xfbeccf],
    [0xe0a767, 0xffc688],
    [0x177695, 0x2056ab],
  ],
  [
    [0xc57941, 0xab5231, 0xe6944d],
    [0xc45423, 0x21645e, 0x25827d],
    [0xffb739, 0xfad797],
  ],
  [
    [0xffb650, 0x62cbb9, 0xf28c57, cream],
    [0xd69238, 0xc0782f, 0xf2b74b],
    [0x217987, 0xb53e26],
  ],
  [
    [0xda7347, 0xffac66, 0xb95132, 0xe88950],
    [0xfaa45e, 0xe5925a],
    [0x118082, 0x295f76],
  ],
  [
    [0xb3aea0, 0xe7d9ba, 0x8c9890],
    [0x61853c, slate, 0x495772, 0x829638],
    [0x9f3926, 0x23594b],
  ],
  [[0xe03d29, 0xffad20, 0x17709c, 0x138a81], [slate, 0x294260], [cream]],
  [
    [cream, 0xf0d090, 0xd8a36c],
    [0x713229, 0x9a4332, slate],
    [0xb63224, 0x2e6453],
  ],
  [
    [cream, 0xffbc72, 0xffda94, 0xf19469],
    [0xcd4d27, 0xeb6532, 0xad3925],
    [0x256761, 0x356196],
  ],
]
const colors = new Map()
function paint(value) {
  if (value === windowColor) return value
  if (!colors.has(value)) colors.set(value, new Color(value))
  return colors.get(value)
}

function builder(tri, x, base, z, c, s) {
  const point = ([u, y, v]) => [x + c * u + s * v, base + y, z - s * u + c * v]
  function face(color, a, b, f, g) {
    const first = point(a),
      third = point(f)
    tri(first, point(b), third, paint(color))
    if (g) tri(first, third, point(g), paint(color))
  }
  // Intervals rather than centre and size keep adjoining parts flush.
  function box(color, l, r, b, t, n, f) {
    const a = [l, t, n],
      e = [r, t, n],
      j = [r, t, f],
      k = [l, t, f]
    const A = [l, b, n],
      E = [r, b, n],
      J = [r, b, f],
      K = [l, b, f]
    face(color, a, k, j, e)
    face(color, A, E, J, K)
    face(color, A, a, e, E)
    face(color, E, e, j, J)
    face(color, J, j, k, K)
    face(color, K, k, a, A)
  }
  function post(color, u, v, b, t, r = 0.2) {
    box(color, u - r, u + r, b, t, v - r, v + r)
  }
  return { face, box, post }
}

// Village plots follow the same terrain triangles as the steps. Leave a
// break in the boundary for a path, even where the crop rows run across it.
function yard(id, grade, base, face, box, wall) {
  const garden = id === 0 || id === 7 || id === 8
  const stone = id === 5 || id === 7
  const soil = id === 8 ? 0xb4b55c : id === 1 ? 0xe9bd76 : id === 4 ? 0xcd7043 : 0
  const paving = id === 6 || id === 2 ? 0x99654b : stone ? 0xaaa397 : 0xe9c28e
  const surface = (u, v) => [u, grade(u, v) - base + 0.13, v]
  for (let u = soil ? -9 : -1.5; u < (soil ? 9 : 1.5); u += 1.5) {
    for (let v = soil ? -9 : 4.5; v < 12; v += 1.5) {
      const path = Math.abs(u + 0.75) < 1.5 && v >= 4.5
      if (!path && (v > 9 || !soil)) continue
      face(
        path ? paving : soil,
        surface(u, v),
        surface(u + 1.5, v),
        surface(u + 1.5, v + 1.5),
        surface(u, v + 1.5),
      )
    }
  }
  if (id === 2 || id === 6) return
  const border = garden && !stone ? 0x377239 : stone ? 0x817970 : wall
  for (const side of [-1, 1]) {
    // Stepped walls and clipped hedges drop with the hillside.
    for (let i = 0; i < 5; i++) {
      const u = side * (i < 3 ? 3 + i * 2.4 : 8),
        v = i < 3 ? 10 : 8 - (i - 3) * 2.7
      const h = grade(u, v) - base
      const dx = i < 3 ? 1.21 : 0.7,
        dz = i < 3 ? 0.7 : 1.36
      box(border, u - dx, u + dx, h - 1.6, h + 1.28, v - dz, v + dz)
      if (i === 0 || i === 2)
        box(stone ? 0xb3aba0 : garden ? 0x7aa642 : cream, u - dx, u + dx, h + 1.28, h + 1.56, v - dz, v + dz)
    }
  }
}

// Emit directly into the terrain batch, including its collision ranges.
// All dimensions are local metres with the entrance on the +Z wall.
export function house(tri, { x, z, angle, water }, ground) {
  const id = regionAt(x, z).id
  const rng = random(Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(z * 10), 19349663))
  const pick = (a) => a[Math.floor(rng() * a.length)]
  const [wall, roof, accent] = styles[id].map(pick)
  const village = angle !== undefined
  const slopeX = ground(x - 6, z) - ground(x + 6, z),
    slopeZ = ground(x, z - 6) - ground(x, z + 6)
  angle ??= Math.hypot(slopeX, slopeZ) < 0.8 ? rng() * Math.PI * 2 : Math.atan2(slopeX, slopeZ)
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const grade = (u, v) => ground(x + c * u + s * v, z - s * u + c * v)
  const tropical = id === 2 || id === 3,
    flat = id === 1 || id === 4
  const w = (id === 2 ? 8 : id === 6 || id === 3 ? 5 : 6) + rng() * 2,
    d = 4.2 + rng() * 1.5
  const high = Math.max(grade(0, 0), grade(-w, d), grade(w, d), grade(-w, -d), grade(w, -d))
  const base = water ? 4.5 : high + (tropical ? 1.4 : 0.24)
  // On the downhill face a full storey can fit beneath the upper floor.
  const walkout = !tropical && base - grade(0, d) >= 3.65
  const entry = walkout ? -3.6 : 0
  const { box, face, post } = builder(tri, x, base, z, c, s)
  if (village && !water) yard(id, grade, base, face, box, wall)
  const sides = [-1, 1]
  const trim = tropical || id === 7 ? timber : cream
  const tall = id === 7 || (!walkout && !tropical && !flat && id !== 5 && rng() < 0.46)
  const eave = tall ? 7.6 : flat ? 5 : 4.6
  const rise =
    id === 6 ? 6.6 : id === 2 ? 6 + rng() * 2.5 : id === 3 ? 4 + rng() * 3 : id === 5 ? 4 : 3.6 + rng() * 1.6
  const ridge = eave + rise
  // Framed openings are flush sheets to keep distant villages inexpensive.
  function opening(u, y, v, side, end = false, door = false) {
    function panel(color, width, b, t, offset) {
      const p = (a, h) => (end ? [v + side * offset, h, u + a] : [u + a, h, v + side * offset])
      face(color, p(-width, b), p(width, b), p(width, t), p(-width, t))
    }
    const sill = y + (door ? 0 : 1)
    panel(flat ? cream : trim, 1.26, sill - 0.18, y + 3.27, 0.045)
    panel(door ? accent : windowColor, 1, sill, y + 3.04, 0.095)
    if (door) panel(windowColor, 0.64, y + 1.74, y + 2.7, 0.15)
    else if (id === 8 || id === 0 || id === 7) {
      panel(accent, 1.76, sill - 0.08, y + 3.18, 0.025)
      panel(trim, 0.09, sill, y + 3.04, 0.15)
    }
  }

  const porch = !walkout && !flat && !tropical && id !== 7 && id !== 8 && (id === 6 || rng() < 0.6)
  if (tropical) {
    // Ventilated floors, deep shade and a railed veranda on piles.
    const edge = d + 2.4
    box(0x9c5835, -w - 1, w + 1, -0.55, 0, -d - 1, edge)
    for (const side of sides) {
      const u = side * (w + 0.55)
      for (const v of [-d, 0, edge - 0.35])
        post(timber, u, v, water ? -25 : -14, v > 0 ? eave - 0.5 : 0, 0.29)
      box(timber, Math.min(u, side * 1.65), Math.max(u, side * 1.65), 1.17, 1.45, edge - 0.5, edge - 0.2)
      post(timber, side * 1.65, edge - 0.35, 0, 1.45)
    }
    if (water) {
      box(0xb87645, -1.5, 1.5, -0.48, 0, edge, 14.4)
      // Split the walkway into spans so the boardwalk has solid supports.
      if (x < jettyX) {
        const length = z === firstPier ? 33 : 14
        box(0xb87645, -14, length, -0.49, 0, 14.4, 17.6)
        for (const v of [14.5, 17.5])
          for (const u of z === firstPier ? [-9, 7, 23] : [-9, 7]) post(timber, u, v, -25, 0.7, 0.25)
      }
    }
  } else {
    const stone = id === 4 ? 0xb45436 : id === 1 || id === 8 ? 0xd09563 : 0x867d77
    box(stone, -w - 0.16, w + 0.16, -16, 0, -d - 0.16, d + 0.16)
    if (walkout) {
      box(trim, -w - 0.26, w + 0.26, -0.34, 0, -d - 0.26, d + 0.26)
      opening(0, entry, d + 0.16, 1, false, true)
      for (const side of sides) {
        if (base - grade(side * w * 0.64, d) > 3) opening(side * w * 0.64, entry, d + 0.16, 1)
        if (base - grade(side * w, 0) > 3) opening(0, entry, side * (w + 0.16), side, true)
      }
    }
  }
  if (!water) {
    const front = d + (tropical ? 2.4 : porch ? 1.9 : 0.15)
    const drop = Math.max(0.5, base + entry - grade(0, front + 3))
    const steps = Math.min(10, Math.ceil(drop / 0.44))
    for (let i = 0; i < steps; i++)
      box(
        tropical ? timber : 0xc4ad90,
        -1.55,
        1.55,
        entry - drop - 3,
        entry - (i * drop) / steps,
        front + i * 0.49,
        front + (i + 1) * 0.49,
      )
  }
  box(wall, -w, w, 0, eave, -d, d)
  for (const side of sides) {
    for (const y of tall ? [0, 3.8] : [0]) {
      opening(0, y, side * w, side, true)
      for (const u of [-w * 0.64, 0, w * 0.64])
        opening(u, y, side * d, side, false, u === 0 && y === entry && side === 1)
    }
  }
  const hand = pick(sides)
  if (flat) {
    // A usable terrace with low parapets, a stair room and a shaded roof.
    function terrace(l, r, n, f, y) {
      box(roof, l - 0.18, r + 0.18, y, y + 0.35, n - 0.18, f + 0.18)
      for (const u of [l, r]) box(wall, u - 0.21, u + 0.21, y + 0.3, y + 1.24, n, f)
      for (const v of [n, f]) box(wall, l - 0.2, r + 0.2, y + 0.3, y + 1.24, v - 0.2, v + 0.2)
    }
    terrace(-w, w, -d, d, eave)
    const room = w * (rng() < 0.5 ? 0.42 : 0.57),
      center = hand * (w - room - 0.5)
    const top = eave + 3.9
    box(wall, center - room, center + room, eave + 0.35, top, -d + 0.5, 1)
    terrace(center - room, center + room, -d + 0.5, 1, top)
    opening(center, eave + 0.35, 1, 1, false, true)
    opening(center, eave + 0.35, -d + 0.5, -1)
    if (id === 4) {
      // Exposed viga ends and a timber ladder up to the roof.
      for (let u = -w + 1; u < w; u += 2) box(timber, u - 0.22, u + 0.22, 4, 4.42, -d - 0.62, d + 0.62)
      if (rng() < 0.55) {
        // A low storeroom against one end of the main adobe block.
        const u = hand * (w + 1.65)
        box(wall, u - 1.8, u + 1.8, -12, 3.55, -d + 0.8, d - 1)
        terrace(u - 1.8, u + 1.8, -d + 0.8, d - 1, 3.55)
        opening(u, 0.05, d - 1, 1, false, true)
      }
      const a = -hand * (w - 1.15)
      for (const side of sides) post(timber, a + side * 0.78, d + 0.65, -9, 7.3, 0.14)
      for (let i = 1; i <= 8; i++)
        box(timber, a - 0.8, a + 0.8, i * 0.74, i * 0.74 + 0.18, d + 0.55, d + 0.78)
    } else {
      // Some stair towers have a glazed blue cupola.
      if (rng() < 0.52) {
        const radius = Math.min(2.35, room - 0.35)
        const dome = (i, h) => [
          center + radius * Math.cos((i * Math.PI) / 5) * Math.cos(h),
          top + 0.35 + radius * Math.sin(h),
          0.75 - d / 2 + radius * Math.sin((i * Math.PI) / 5) * Math.cos(h),
        ]
        for (let i = 0; i < 10; i++) {
          face(accent, dome(i, 0), dome(i + 1, 0), dome(i + 1, 0.8), dome(i, 0.8))
          face(accent, dome(i, 0.8), dome(i + 1, 0.8), dome(i, Math.PI / 2))
        }
      }
      const a = -hand * w * 0.53
      for (const u of [a - 2, a + 2]) for (const v of [-2.7, 2.7]) post(accent, u, v, 5.3, 8.5, 0.14)
      for (let i = -2; i <= 2; i++)
        box(i % 2 ? cream : accent, a - 2.45, a + 2.45, 8.5, 8.76, i * 1.25 - 0.625, i * 1.25 + 0.625)
    }
    return
  }

  // Gables, hips and layered thatch share one roof profile. The visible
  // fascia follows the roof, including the short ends of the hips.
  const over = tropical ? 2.7 : id === 7 ? 2 : 0.9
  const width = w + over,
    depth = d + over
  const hip = tropical || (id === 8 && rng() < 0.62) || (id === 0 && rng() < 0.28)
  const cap = hip ? Math.max(0.8, width - depth * (id === 2 ? 0.62 : 1)) : width
  const roofTop = (id === 7 && base > 430) || (id === 6 && rng() < 0.74) ? snow : roof
  const low = eave - 0.45
  const tiers = id === 3 ? pick([3, 4, 5]) : id === 2 ? 2 : 1
  for (const side of sides) {
    if (!hip) {
      face(wall, [side * w, eave, -d], [side * w, eave, d], [side * w, ridge, 0])
      opening(0, eave - 0.52, side * w, side, true)
    }
    for (let i = 0; i < tiers; i++) {
      const a = i / tiers,
        b = (i + 1) / tiers
      const y = low + (ridge - low) * a,
        t = low + (ridge - low) * b
      const l = width + (cap - width) * a,
        r = width + (cap - width) * b
      const n = depth * (1 - a),
        f = depth * (1 - b)
      const lip = i ? 0.46 : 0
      const A = [-l - lip, y, side * (n + lip)],
        B = [l + lip, y, side * (n + lip)]
      const C = [r, t, side * f],
        D = [-r, t, side * f]
      face(roofTop, A, B, C, D)
      face(tropical ? timber : roof, A, B, [B[0], y - 0.46, B[2]], [A[0], y - 0.46, A[2]])
      if (hip) {
        const u = side * (l + lip),
          v = side * r
        face(roofTop, [u, y, -n - lip], [u, y, n + lip], [v, t, f], f ? [v, t, -f] : undefined)
        face(timber, [u, y, -n - lip], [u, y, n + lip], [u, y - 0.46, n + lip], [u, y - 0.46, -n - lip])
      } else {
        for (const sign of sides) {
          const u = side * width
          face(
            trim,
            [u, low, sign * depth],
            [u, ridge, 0],
            [u, ridge - 0.45, 0],
            [u, low - 0.45, sign * depth],
          )
        }
      }
    }
  }
  box(tropical ? timber : roofTop, -cap - 0.15, cap + 0.15, ridge - 0.2, ridge + 0.25, -0.32, 0.32)
  if (id === 2) {
    for (const sign of sides) {
      const u = sign * cap
      face(
        accent,
        [u, ridge + 0.3, -0.36],
        [u + sign * 1.55, ridge + 1.55, -0.36],
        [u + sign * 0.75, ridge - 0.25, -0.36],
        [u, ridge - 0.25, -0.36],
      )
      post(accent, u, 0, ridge - 0.28, ridge + 0.65, 0.4)
    }
  }
  if (tropical) return
  function chimney(side) {
    const u = side * (w - 1.65)
    const stack = id === 5 ? 0x827870 : 0xa34c37
    post(stack, u, -1.45, eave, ridge + 1.22, 0.78)
    post(cream, u, -1.45, ridge + 1.22, ridge + 1.67, 0.98)
    post(slate, u, -1.45, ridge + 1.67, ridge + 1.85, 0.55)
  }
  if (id !== 8 || rng() < 0.6) chimney(hand)
  if (id === 5 && rng() < 0.55) chimney(-hand)
  if (!hip && (id === 0 || id === 6 || id === 7) && rng() < 0.62) {
    // A dormer cut into the front roof plane, opposite the chimney.
    const u = -hand * w * 0.47,
      v = d * 0.87,
      y = ridge - ((ridge - low) * v) / depth
    const peak = y + 2.85
    box(wall, u - 1.3, u + 1.3, y - 0.08, y + 1.84, v - 1.9, v)
    face(wall, [u - 1.3, y + 1.84, v], [u + 1.3, y + 1.84, v], [u, peak, v])
    face(
      cream,
      [u - 0.92, y + 0.12, v + 0.06],
      [u + 0.92, y + 0.12, v + 0.06],
      [u + 0.92, y + 1.69, v + 0.06],
      [u - 0.92, y + 1.69, v + 0.06],
    )
    face(
      windowColor,
      [u - 0.69, y + 0.26, v + 0.1],
      [u + 0.69, y + 0.26, v + 0.1],
      [u + 0.69, y + 1.52, v + 0.1],
      [u - 0.69, y + 1.52, v + 0.1],
    )
    for (const sign of sides) {
      const edge = u + sign * 1.57
      face(
        roofTop,
        [edge, y + 1.75, 0],
        [edge, y + 1.75, v + 0.38],
        [u, peak + 0.2, v + 0.38],
        [u, peak + 0.2, 0],
      )
    }
  }
  if (id === 7) {
    // Continuous timber gallery, projecting beams and upper-storey boards.
    box(timber, -w - 0.4, w + 0.4, 3.38, 3.8, -d - 0.3, d + 2.25)
    for (let i = -4; i <= 4; i++) post(timber, (i * w) / 4, d + 2, 3.8, 5.2, 0.14)
    box(timber, -w - 0.3, w + 0.3, 4.94, 5.28, d + 1.8, d + 2.2)
    for (const u of [-w, w]) for (const v of [-d, d]) post(timber, u, v, 0, eave, 0.27)
    for (let i = -3; i <= 3; i++) post(timber, (i * w) / 3, d, 3.8, eave, 0.17)
    for (const sign of sides) {
      const u = sign * w * 0.6
      box(timber, u - 1.75, u + 1.75, 4.36, 4.82, d + 2.16, d + 2.72)
      box(0x468335, u - 1.68, u + 1.68, 4.82, 5.12, d + 2.22, d + 2.67)
      box(0xf53a2e, u - 1.56, u + 1.56, 5.12, 5.39, d + 2.23, d + 2.58)
    }
  } else if (id === 8) {
    // A vine-covered pergola along the sunny wall of the villa.
    const u = hand * w * 0.65
    for (const a of [u - 2.2, u + 2.2]) post(timber, a, d + 3.6, -14, 3.65 + entry, 0.17)
    box(timber, u - 2.5, u + 2.5, 3.47 + entry, 3.72 + entry, d + 3.37, d + 3.85)
    for (let i = -2; i <= 2; i++) box(timber, u + i, u + i + 0.23, 3.72 + entry, 3.97 + entry, d, d + 4.15)
    for (let i = 0; i < 3; i++)
      box(
        i % 2 ? 0x689037 : 0x7ea43a,
        u - 2.4 + i * 1.55,
        u - 0.77 + i * 1.55,
        3.97 + entry,
        4.25 + entry,
        d + 0.3,
        d + 3.5 - rng(),
      )
  } else if (porch) {
    // Projecting entrance with a cross gable and contrasting bargeboards.
    const f = d + 1.9
    box(wall, -2.05, 2.05, 0, 3.4, d, f)
    box(0x897c74, -2.05, 2.05, -10, 0, d + 0.15, f)
    face(wall, [-2.05, 3.4, f], [2.05, 3.4, f], [0, 5.24, f])
    opening(0, 0, f, 1, false, true)
    for (const side of sides) {
      const u = side * 2.44
      face(roofTop, [u, 3.27, d - 0.45], [u, 3.27, f + 0.48], [0, 5.5, f + 0.48], [0, 5.5, d - 0.45])
      face(trim, [u, 3.27, f + 0.48], [0, 5.5, f + 0.48], [0, 5.16, f + 0.48], [u, 2.93, f + 0.48])
    }
  }
}
