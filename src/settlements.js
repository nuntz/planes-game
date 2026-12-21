import { path, routes, roads, branches, regionals, grade as mainGrade } from './routes.js'

// Surveyed streets use the same [east, elevation, south] coordinates as the
// main roads. Place a plot by its frontage, so its garden gate, driveway and
// house always turn with the road. Keep the high country free of stray cabins.
export function plan(fields) {
  const streets = [],
    lots = [],
    villages = [],
    farms = [],
    turbines = []
  const point = (way, d, side = 0) => {
    const { x, y, z } = way.at(d, side)
    return [x, y, z]
  }
  function street(name, points, kind = 'lane') {
    const way = path(kind, [], points, false)
    if (kind === 'incline') {
      // Clamp the spline at the platforms, then round the break in grade
      // over ten metres either side. Rails and terrain share this profile.
      const { samples } = way
      const low = points[0][1],
        high = points.at(-1)[1]
      const y = samples.map((p) => Math.max(low, Math.min(high, p.y)))
      for (const [i, p] of samples.entries()) {
        if (i * way.step < 12) p.y = low
        else if ((y.length - 1 - i) * way.step < 12) p.y = high
        else {
          let sum = 0
          for (let j = -5; j <= 5; j++) sum += y[i + j] * (6 - Math.abs(j))
          p.y = sum / 36
        }
      }
      for (const [i, p] of samples.entries()) {
        const a = samples[i - 1] || p,
          b = samples[i + 1] || p
        p.slope = Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z))
      }
    }
    way.name = name
    streets.push(way)
    return way
  }
  function wharf(way, yaw) {
    way.wharf = { ...way.at(0), yaw }
    return way
  }
  function plot(way, d, side, setback) {
    const { x, y, z, yaw } = way.at(d, side * setback)
    return { x, y, z, angle: yaw - (side * Math.PI) / 2, setback, way, d }
  }
  function row(way, side, first, count, spacing = 34) {
    // Leave a meeting point on the verge between homes in each block.
    // Isolated roadside cottages don't host village events.
    for (let i = 1; count >= 3 && i < count; i += 3)
      villages.push(way.at(first + (i - 0.5) * spacing, side * 9))
    for (let i = 0; i < count; i++) {
      const d = first + i * spacing
      lots.push(plot(way, d, side, (way.kind === 'road' ? 24 : 20) + ((i * 7) % 5)))
    }
  }
  // A service street behind the hangars, with a turn onto the tower walk.
  const airports = fields.map(({ x, z }, i) => {
    const west = x - 113
    const way = street('Airfield ' + i, [
      [x - 52, 18.61, z - 270],
      [west + 12, 18.61, z - 270],
      [west, 18.61, z - 254],
      [west, 18.61, z - 145],
      [west, 18.61, z + 236],
    ])
    if (i !== 0) row(way, -1, 147, 4, 41)
    return way
  })
  const gate = (i) => point(airports[i], airports[i].length)

  // Azure Bay. The promenade climbs behind the airfield to join the loop.
  const bay = street('Carousel Pier', [
    [-452, 11, -175],
    [-493, 12, -162],
    [-522, 15, -82],
    [-546, 18, 62],
    [-553, 18.61, 152],
    [-553, 18.61, 224],
    point(airports[0], 70),
  ])
  row(bay, -1, 180, 4, 38)
  const climb = street('Orchard Hill', [
    gate(0),
    [-556, 25, 880],
    [-564, 41, 995],
    [-563, 56, 1116],
    [-588, 67, 1181],
    [-642, 77, 1198],
    point(routes[2], 844),
  ])
  row(climb, 1, 54, 4, 31)
  row(routes[2], -1, 352, 5, 35)
  row(routes[2], 1, 1410, 4, 39)
  const ridge = street(
    'West wind farm',
    [point(branches[2], 525), [-1234, 118, 319], [-1150, 129, 310], [-1050, 125, 317], [-961, 117, 346]],
    'track',
  )
  for (const d of [91, 195, 290]) turbines.push(plot(ridge, d, -1, 22))
  // East shore. An old keeper's road curls inland to the rail crossing.
  const light = street('Lighthouse', [
    [317, 19, 514],
    [348, 24, 538],
    [389, 33, 511],
    [406, 46, 431],
    [438, 59, 370],
    [472, 70, 307],
    [475, 77, 214],
    [468, 80, 139],
    [476, 84, 46],
    [510, 89, -9],
    [561, 97, 12],
    [586, 101, 93],
    [563, 99, 227],
    [529, 84, 319],
    point(routes[0], 300),
  ])
  light.crossing = true
  row(light, 1, 208, 3, 39)
  row(light, 1, 540, 2, 34)
  const station = street('Steam station', [
    point(routes[0], 300),
    [546, 81, 461],
    [520, 87, 535],
    [518, 93, 602],
    [545, 93, 703],
    [615, 89, 786],
    [685, 82, 848],
    point(routes[0], 1238, -17),
  ])
  row(station, 1, 305, 4, 35)
  turbines.push({ ...plot(station, 218, 1, 21), x: 539, z: 601 })
  const east = street(
    'East wind farm',
    [point(station, 79), [605, 80, 493], [677, 84, 535], [758, 87, 585], [834, 86, 673]],
    'track',
  )
  for (const d of [61, 153, 244]) turbines.push(plot(east, d, 1, 19))

  // Sunset Keys. The oasis village arcs around the water, well below the
  // dune crests. The east station serves the fishing port on the other key.
  const oasis = street(
    'Salt pond',
    [
      [4380, 31, 213],
      [4412, 25, 270],
      [4471, 19, 312],
      [4540, 19, 326],
      [4610, 25, 297],
      [4676, 37, 253],
      [4707, 49, 196],
      [4696, 58, 115],
    ],
    'track',
  )
  row(oasis, 1, 76, 7, 36)
  row(oasis, -1, 115, 5, 38)
  wharf(
    street(
      'Dune post road',
      [[4090, 4, 182], [4149, 15, 172], [4245, 29, 163], [4322, 35, 179], point(oasis, 0)],
      'track',
    ),
    -Math.PI / 2,
  )
  wharf(street('Sunset harbour', [[6795, 4, 1009], [6831, 11, 1048], [6858, 18.6, 1116], gate(1)]), Math.PI)
  row(roads[0], 1, 430, 5, 40)
  row(roads[0], -1, 1170, 4, 45)

  // Emerald Reach. The processional stairs lead to an inclined railway.
  row(roads[2], 1, 50, 6, 35)
  row(roads[2], -1, 176, 4, 37)
  const temple = street(
    'Temple of the Sun',
    [
      [6460, 80, 7305],
      [6441, 80, 7305],
      [6360, 171, 7305],
      [6240, 283, 7305],
      [6090, 385, 7305],
      [5910, 537, 7305],
      [5820, 630.2, 7305],
      [5800, 630.2, 7305],
      [5775, 630.2, 7305],
    ],
    'incline',
  )
  const jungle = street('Parrot Bend', [
    gate(2),
    [6868, 18.61, 7127],
    [6813, 31, 7074],
    [6771, 38, 7032],
    [6671, 49, 7008],
    [6556, 54, 7022],
    [6473, 59, 7077],
    [6460, 70, 7190],
    [6460, 80, 7280],
    point(temple, 0),
  ])
  row(jungle, -1, 185, 4, 37)
  row(jungle, 1, 294, 3, 46)

  // Palm Atoll. A sandy cart lane meets the shore end of the stilt jetty.
  wharf(
    street(
      'Lagoon jetty',
      [
        [-243, 4, 5470],
        [-210, 8, 5485],
        [-163, 7, 5482],
        [-138, 4.5, 5505],
      ],
      'track',
    ),
    Math.PI,
  )
  const palms = street(
    'Palm strand',
    [gate(3), [846, 26, 7183], [758, 39, 7210], [647, 54, 7240], [560, 64, 7218], [499, 69, 7150]],
    'track',
  )
  row(palms, 1, 109, 6, 42)
  wharf(
    street(
      'Lagoon ferry',
      [
        [520, 4, 6800],
        [510, 21, 6900],
        [539, 40, 7007],
        [536, 57, 7090],
        [504, 69, 7139],
        point(palms, palms.length),
      ],
      'track',
    ),
    Math.PI,
  )

  // Copper Canyon. The freight yard and the launch range are on separate
  // mesas. Freight reaches the former, a cable railway climbs the latter.
  const depot = street(
    'Freight exchange',
    [
      point(routes[1], 1785, -17),
      [-8060, 115, 6130],
      [-7954, 118, 6153],
      [-7850, 123, 6205],
      [-7730, 121, 6200],
    ],
    'track',
  )
  row(depot, -1, 87, 7, 42)
  row(depot, 1, 148, 4, 43)
  const rocket = street(
    'Canyon Launchpad',
    [
      [-5600, 98, 6290],
      [-5617, 98, 6279],
      [-5713, 205, 6214],
      [-5803, 319, 6170],
      [-5860, 430, 6154],
      [-5898, 497.4, 6142],
      [-5914, 497.4, 6139],
      [-5945, 497.4, 6139],
    ],
    'incline',
  )
  const copper = street('Redstone Pass', [
    point(airports[4], 69),
    [-5132, 18.61, 6634],
    [-5163, 25, 6585],
    [-5225, 43, 6497],
    [-5274, 60, 6401],
    [-5378, 76, 6354],
    [-5505, 90, 6308],
    [-5574, 98, 6299],
    point(rocket, 0),
  ])
  row(copper, -1, 315, 6, 39)
  row(copper, 1, 360, 4, 42)

  // Mist Isles. A pair of bends around the shoulder below the windmill.
  const mill = street('Cloudmill Falls', [
    [-5912, 209.2, 92],
    [-5869, 209.2, 85],
    [-5832, 203, 79],
    [-5795, 192, 123],
    [-5828, 180, 182],
    [-5926, 162, 206],
    [-5970, 151, 271],
    [-5932, 138, 336],
    [-5820, 120, 338],
    [-5692, 99, 293],
    [-5580, 83, 306],
    [-5450, 72, 347],
    [-5322, 60, 318],
    [-5200, 45, 305],
    [-5119, 30, 378],
    [-5113, 19, 485],
    point(airports[5], 69),
  ])
  row(mill, -1, 359, 4, 38)
  row(mill, -1, 615, 6, 41)
  row(roads[1], -1, 551, 5, 38)
  row(roads[1], 1, 812, 4, 35)
  street('Eastmoor', [
    point(roads[1], roads[1].length),
    [-5423, 126, 1790],
    [-5396, 122, 1707],
    point(regionals[2], regionals[2].length - 52, -14),
  ])

  // Polar Sound. Keep the animal colony and the sea ice undisturbed.
  const polar = street('Sound road', [
    point(roads[3], roads[3].length),
    [-5660, 77, -5890],
    [-5560, 58, -5947],
    [-5430, 45, -5985],
    [-5320, 39, -6013],
    [-5194, 34, -5950],
    [-5120, 27, -5842],
    [-5113, 19, -5730],
    point(airports[6], 69),
  ])
  row(polar, 1, 64, 5, 38)
  row(roads[3], -1, 49, 6, 40)
  row(roads[3], 1, 920, 4, 49)

  // Alpine Peaks. Transfer at the snow lodge for the summit cable cars.
  const alpine = street(
    'Highwind Castle',
    [
      [515, 43, -5472],
      [515, 43, -5495],
      [504, 205, -5600],
      [482, 335, -5720],
      [470, 483, -5810],
      [470, 518, -5839],
      [470, 518, -5852],
      [470, 518, -5872],
    ],
    'incline',
  )
  const snow = street('Snowport', [
    point(airports[7], 69),
    [862, 19, -5396],
    [786, 21, -5454],
    [672, 30, -5488],
    [582, 39, -5472],
    [537, 43, -5472],
    point(alpine, 0),
  ])
  row(snow, -1, 155, 4, 39)
  const lake = street(
    'Tarn village',
    [
      [-1240, 406, -5686],
      [-1182, 404, -5684],
      [-1094, 406, -5688],
      [-1000, 410, -5724],
      [-981, 414, -5778],
    ],
    'track',
  )
  row(lake, 1, 41, 4, 51)
  row(lake, -1, 54, 6, 41)
  wharf(street('Boathouse', [[-1344, 392, -5652], [-1290, 399, -5665], point(lake, 0)], 'track'), Math.PI)

  // Lavender Cape. The farm courtyards open onto the high road and the
  // lower orchards follow the railway to the observatory's approach.
  const stars = street('Moonwatch Dome', [
    [6210, 210, -5972],
    [6259, 210, -5973],
    [6282, 207, -5989],
    [6291, 200, -6028],
    [6240, 181, -6122],
    [6170, 164, -6201],
    [6200, 149, -6275],
    [6255, 129, -6380],
    [6320, 111, -6463],
    [6320, 101, -6571],
    [6264, 102, -6674],
    point(regionals[0], regionals[0].length - 52, -14),
  ])
  const violet = wharf(
    street('Violet Quay', [
      [6704, 4, -5530],
      [6734, 12, -5580],
      [6810, 22, -5610],
      [6869, 23, -5540],
      [6880, 19, -5438],
      point(airports[8], 69),
    ]),
    -Math.PI / 2,
  )
  row(violet, 1, 81, 3, 39)
  row(stars, 1, 329, 4, 41)
  row(stars, -1, 790, 3, 42)
  row(roads[4], -1, 300, 5, 36)
  row(branches[3], 1, 218, 5, 34)
  for (const [way, d, side, setback = 55] of [
    [branches[3], 455, -1, 45],
    [routes[3], 332, 1],
    [routes[3], 765, -1],
    [routes[3], 1150, 1],
    [routes[3], 1610, -1],
    [roads[4], 704, 1],
    [routes[3], 1900, 1],
  ])
    farms.push(plot(way, d, side, setback))
  // Isolated crofts and roadside cottages fill out the longer drives.
  for (const [way, side, d] of [
    [roads[0], -1, 1560],
    [roads[0], 1, 1650],
    [roads[1], 1, 227],
    [roads[1], -1, 1395],
    [roads[2], -1, 921],
    [roads[2], 1, 1105],
    [roads[2], -1, 1196],
    [roads[3], 1, 350],
    [roads[3], 1, 852],
    [roads[4], -1, 642],
    [routes[2], 1, 865],
    [routes[2], -1, 1020],
    [routes[3], -1, 1352],
    [routes[3], 1, 532],
  ])
    row(way, side, d, 1)
  for (const road of [east, ridge, oasis, depot, lake, ...airports]) road.turnaround = true
  return { streets, lots, villages, farms, turbines }
}

// Index the construction corridor once. Roads get a level cross-section
// and a sloping verge, plots get a small terrace facing their own street.
export function earthworks({ streets, lots, farms, turbines }) {
  const cells = new Map()
  const key = (x, z) => Math.floor(x / 64) * 1024 + Math.floor(z / 64)
  function index(p, flat, edge, pad, depth = 0.6) {
    const entry = {
      p,
      flat,
      edge,
      pad,
      depth,
      dx: pad ? 0 : Math.sin(p.yaw) * Math.tan(p.slope),
      dz: pad ? 0 : Math.cos(p.yaw) * Math.tan(p.slope),
    }
    for (let i = Math.floor((p.x - edge) / 64); i <= Math.floor((p.x + edge) / 64); i++)
      for (let j = Math.floor((p.z - edge) / 64); j <= Math.floor((p.z + edge) / 64); j++) {
        const k = i * 1024 + j
        if (!cells.has(k)) cells.set(k, [])
        cells.get(k).push(entry)
      }
  }
  for (const way of streets)
    for (const p of way.samples)
      index(p, 13, way.kind === 'incline' ? 78 : 62, false, way.kind === 'incline' ? 1.3 : 0.6)
  for (const p of lots) index(p, 14, 52, true)
  for (const p of farms) index(p, 36, 75, true)
  for (const p of turbines) index(p, 10, 41, true)
  // Reserve space along the jetties without changing the seabed.
  for (const { wharf: p } of streets)
    if (p)
      for (let d = 6; d <= 72; d += 6) {
        const q = { x: p.x + d * Math.sin(p.yaw), z: p.z + d * Math.cos(p.yaw), pier: true }
        index(q, 8, 66, true)
      }
  const smooth = (t) => (t >= 1 ? 1 : t * t * (3 - 2 * t))
  function grade(x, z, ground) {
    const entries = cells.get(key(x, z))
    if (!entries) return mainGrade(x, z, ground)
    let track,
      lot,
      trackD = Infinity,
      lotD = Infinity
    for (const entry of entries) {
      const d = (entry.p.x - x) ** 2 + (entry.p.z - z) ** 2
      if (entry.p.pier || d > entry.edge ** 2) continue
      if (entry.pad) {
        if (d < lotD) {
          lotD = d
          lot = entry
        }
      } else if (d < trackD) {
        trackD = d
        track = entry
      }
    }
    let formed = 0
    if (lot) {
      const weight = smooth((lot.edge - Math.sqrt(lotD)) / (lot.edge - lot.flat))
      ground += (lot.p.y - 0.6 - ground) * weight
      formed = weight
    }
    if (track) {
      const { p, edge, flat, dx, dz } = track
      const target = p.y + Math.max(-5, Math.min(5, (x - p.x) * dx + (z - p.z) * dz)) - track.depth
      const d = Math.sqrt(trackD)
      const weight = smooth((edge - d) / (edge - flat))
      ground += (target - ground) * weight
      formed = Math.max(formed, weight)
    }
    // Narrow the through road's verge gradually as it meets a new terrace.
    return mainGrade(x, z, ground, 41 - 19 * formed)
  }
  function near(x, z, radius) {
    const entries = cells.get(key(x, z))
    if (!entries) return false
    return entries.some(
      ({ p, pad, flat }) => (p.x - x) ** 2 + (p.z - z) ** 2 < (radius + (pad ? flat - 5 : 0)) ** 2,
    )
  }
  return { grade, near }
}
