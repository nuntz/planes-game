import { trainingCourses } from './training.js'
import { lanes } from './flyby.js'
import { canopyRun, chart, stories, lowRoute } from './courses.js'
import { carve, caldera, volcano, reach } from './watersheds.js'
import { cascadeLevel } from './cascades.js'
import { highlands } from './highlands.js'
import { earthworks, plan } from './settlements.js'
import { dunes, farmland, relief, lakeLevel, basin, littoral } from './relief.js'
import { bearing, clamp, dist, mix, random, TAU } from './math.js'
export { TAU, clamp, mix, random, turn, dist, bearing } from './math.js'

const rng = random(9876),
  noise = Array.from({ length: 65536 }, () => rng() * 2 - 1)
const at = (x, z) => noise[(x & 255) + ((z & 255) << 8)]
function n(x, z, s) {
  x /= s
  z /= s
  let i = Math.floor(x),
    j = Math.floor(z)
  x -= i
  z -= j
  return mix(mix(at(i, j), at(i + 1, j), x), mix(at(i, j + 1), at(i + 1, j + 1), x), z)
}
export const regions = [
  ['Azure Bay', 0, 0, '#9dd852', '#29875d'],
  ['Sunset Keys', 1, 0, '#ffd061', '#bb6741'],
  ['Emerald Reach', 1, 1, '#8adf69', '#196466'],
  ['Palm Atoll', 0, 1, '#ccdf66', '#1e9e79'],
  ['Copper Canyon', -1, 1, '#fcad62', '#b24e3b'],
  ['Mist Isles', -1, 0, '#a9ce99', '#386c76'],
  ['Polar Sound', -1, -1, '#fcffff', '#81b5d0'],
  ['Alpine Peaks', 0, -1, '#8bc570', '#345977'],
  ['Lavender Cape', 1, -1, '#d198cf', '#5f5490'],
].map(([name, x, z, grass, rock], id) => ({ name, x: x * 6000, z: z * 6000, grass, rock, id }))
export function regionAt(x, z) {
  return regions.find((r) => Math.abs(x - r.x) <= 3000 && Math.abs(z - r.z) <= 3000) || regions[0]
}
const islands = [],
  fields = []
for (let r of regions) {
  const add = (x, z, w, d, h) => islands.push([r.x + x, r.z + z, w, d, h])
  const a = r.id * 1.947
  let count = [0, 8, 6, 11, 6, 9, 5, 5, 9][r.id]
  if (!count) {
    add(-1050, -470, 707, 1090, 455)
    add(-650, 520, 478, 880, 130)
    add(1010, -170, 667, 990, 460)
    add(710, 670, 461, 460, 125)
    add(1380, -930, 645, 920, 680)
    add(-400, -2320, 860, 520, 360)
    add(1800, 1700, 910, 760, 410)
    add(-1290, 2080, 760, 590, 370)
    add(-2270, -1650, 600, 910, 690)
    add(540, -1820, 340, 320, 115)
  } else {
    for (let j = 0; j < count; j++) {
      let t = a + (j * TAU) / count,
        rad = 1270 + rng() * 650
      add(
        Math.sin(t) * rad,
        Math.cos(t) * rad,
        460 + rng() * 550,
        550 + rng() * 640,
        (200 + 620 * rng()) * [1, 0.5, 0.84, 0.28, 1, 0.87, 0.65, 1.38, 0.62][r.id],
      )
    }
    if (r.id !== 3) add(0, 0, 800, 730, r.id === 7 ? 1230 : 120 + rng() * 420)
  }
  fields.push({ x: r.x + (r.id ? 1000 : -440), z: r.z + (r.id ? 910 : 540) })
}
export { fields, islands }
export const runwaySize = { width: 58, length: 880 }
export function runwayIndex(point) {
  return fields.findIndex((field) =>
    Math.abs(point.x - field.x) <= runwaySize.width / 2 &&
    Math.abs(point.z - field.z) <= runwaySize.length / 2
  )
}

// Detect either final, before the threshold. The wider release corridor
// prevents repeated cycling as the pilot corrects a crosswind approach.
export function runwayApproach(s, holding = false) {
  if (s.y > (holding ? 185 : 155)) return false
  const forward = Math.cos(s.heading)
  return fields.some((field) => {
    const offset = Math.abs(s.x - field.x),
      along = s.z - field.z
    if (holding) return offset < 210 && Math.abs(along) < 1100
    if (offset < 90 && Math.abs(along) < runwaySize.length / 2 + 45) return true
    return offset < 145 && Math.abs(along) < 920 && along * forward > 0 && Math.abs(forward) > 0.85
  })
}

// The pavement markings and the aircraft follow the same turnout, from
// the centerline (u=0) to the stopping point on the east apron (u=1).
export function turnout(u) {
  return { x: 52 * u * u * (3 - 2 * u), z: 94 * (1 - u), slope: (52 * 6 * u * (1 - u)) / 94 }
}

export const settlements = plan(fields)
const works = earthworks(settlements)
export const nearStreet = works.near
// The hanging lake is painted on a level terrain patch. Elsewhere water
// has a separate mesh above a submerged bed. Dry ground has no water level.
export function waterLevel(x, z, floor = height(x, z)) {
  if (floor === lakeLevel && basin(x, z) <= 1) return lakeLevel
  const level = reach(x, z)?.y ?? cascadeLevel(x, z, hillSites.mill) ?? 0
  if (floor < level) return level
}

// Lava also blocks flight, but cannot support floats.
export function flightSurface(x, z, floor = height(x, z)) {
  if ((x - volcano.x) ** 2 + (z - volcano.z) ** 2 < volcano.lakeRadius ** 2)
    return Math.max(volcano.level, floor)
  return waterLevel(x, z, floor) ?? floor
}
const summits = highlands((x, z) => works.grade(x, z, naturalHeight(x, z)))
export const hillSites = summits.sites
export function height(x, z) {
  const natural = naturalHeight(x, z)
  if (natural === lakeLevel && basin(x, z) <= 1) return natural
  return works.grade(x, z, summits.grade(x, z, natural))
}
function naturalHeight(x, z) {
  let f = 1e5,
    approach = Infinity
  for (let p of fields) {
    let u = Math.abs(x - p.x),
      v = Math.abs(z - p.z)
    // Cut a tapered approach through ridges at the ends of each runway.
    // Leave the surrounding hills intact beyond the extended centerline.
    if (u < 340 && v > 480 && v < 1950 && !(p === fields[7] && z < p.z - 1060)) {
      const side = Math.max(0, u - 65) / 275
      approach = 18 + (v - 480) * 0.125 + side * side * 1150 + Math.max(0, v - 1540) * 3
    }
    if (u < 400 && v < 850) f = Math.min(f, Math.max(u - 98, v - 480))
  }
  if (f <= 0) return 18
  let a = x + 85 * n(x, z, 295) + 26 * n(z, x, 90),
    b = z + 103 * n(z, x, 370) + 32 * n(x, z, 95),
    h = -110
  for (let i of islands) {
    let dx = (a - i[0]) / i[2]
    if (Math.abs(dx) > 1.35) continue
    let dz = (b - i[1]) / i[3],
      k = 1 - Math.sqrt(dx * dx + dz * dz)
    if (k > -0.35) h = Math.max(h, k * (i[4] + 80) - 34)
  }
  if (h > -110) {
    // Sand and cultivated slopes have less small-scale rock relief.
    const smooth = x < 3000 ? 0 : z < -3000 ? farmland(x, z) : dunes(x, z)
    const detail = n(x, z, 175) * 65 + n(x, z, 67) * 25 + n(z, x, 30) * 10
    h += detail * clamp((h + 100) / 150) * (1 - 0.88 * smooth * clamp(h / 72))
    if (h > 20 && h < 410) h += 12 * Math.sin((h - 20) / 30) * clamp((410 - h) / 110)
  }
  h = littoral(x, z, relief(x, z, h))
  h = carve(x, z, caldera(x, z, h))
  return Math.min(approach, Math.max(mix(18, h, clamp(f / 150)), 18 - f * 0.41))
}
export const types = [
  ['Circuit', 'Fly through the gold rings', 'Rings'],
  ['Roundup', 'Catch each plane to grow your formation', 'Planes'],
  ['Airshow', 'Roll through pink rings with Q or E', 'Rings'],
  ['Pursuit', 'Stay within 180 m of the lead plane', 'Seconds'],
  ['Sprint', 'Boost through blue rings with Shift', 'Rings'],
  ['Grand tour', 'Mix rolls and boosts on a long circuit', 'Rings'],
  ['Airdrop', 'Level your wings at the parcel markers', 'Rings'],
  ['Low flight', 'On course', 'Distance'],
  ['Flyby Run', 'Skim past within 10 m · Boost for more', 'Planes'],
]
const titles = [
  ['First Flight', 'Bay Patrol', 'Sky Dancers', 'Slipstream', 'Cove Rush', 'Azure Classic'],
  ['Trade Winds', 'Golden Flock', 'Sun Spiral', 'Sun Chaser', 'Sand Skimmer', 'Sunset Special'],
  ['Canopy Run', 'Parrot Parade', 'Jungle Gym', 'Green Ghost', 'Fern Express', 'Emerald Cup'],
  ['Coral Circuit', 'Island Hoppers', 'Palm Twist', 'Tropic Trail', 'Reef Rocket', 'Lagoon Loop'],
  ['Canyon Carve', 'Dust Devils', 'Copper Coil', 'Wild Goose', 'Redline', 'Mesa Marathon'],
  ['Fog Cutter', 'Sea Scouts', 'Cloud Ballet', 'Silhouette', 'Mist Runner', 'Silver Lining'],
  ['Ice Floes', 'Snow Geese', 'Cold Snap', 'White Shadow', 'Glacier Dash', 'Polar Night'],
  ['Summit Run', 'Peak Patrol', 'High Wire', 'Air Thin', 'Snow Streak', 'Alpine Crown'],
  ['Lilac Laps', 'Purple Martins', 'Violet Spin', 'Afterglow', 'Cape Escape', 'Plane Perfection'],
]
function mission(region, slot, courseVersion) {
  const i = region.id, id = i * 6 + slot
  if (courseVersion === 4 && id === 12)
    return { id, region, name: titles[i][slot], courseVersion, ...canopyRun() }
  const story = courseVersion === 3 && stories[id]
  // Open destinations have no intermediate gates or prescribed turns.
  if (story?.sites) {
    const [start, ...route] = story.sites.map(([x, z, y = 76]) => ({ x, y, z }))
    const length = route.reduce((sum, p, j) => sum + dist(route[j - 1] ?? start, p), 0)
    if (story.finale) route[0].heading = bearing(start, route[0])
    const lowPass = id === 48 ? { markers: route, ceiling: 90 } : undefined
    return { id, region, name: titles[i][slot], courseVersion, lowPass, kind: 9, type: 'Airdrop', unit: 'Parcels',
      start, hd: bearing(start, route[0]) + (story.offset || 0), route, length, radius: 125,
      goal: story.arch || story.survey ? 100 : route.length + Number(!!story.event), ...story }
  }
  if (story?.corridor || story?.flyby) {
    const route = lowRoute(id, region, story)
    if (story.guide) {
      // Smooth a safe vertical profile through the curves, even at boost speed.
      for (const p of route) {
        delete p.action
        p.y = Math.max(p.y, height(p.x, p.z) + 100)
      }
      for (let pass = 0; pass < 2; pass++) {
        route.reverse()
        for (let j = 1; j < route.length; j++) {
          const a = route[j - 1], b = route[j]
          b.y = Math.max(b.y, a.y - Math.hypot(a.x - b.x, a.z - b.z) * 0.21)
        }
      }
    }
    const start = route.shift(), hd = bearing(start, route[0])
    let length = 0, previous = start
    for (const p of route) {
      length += Math.hypot(p.x - previous.x, p.z - previous.z)
      p.along = length
      p.heading = bearing(previous, p)
      previous = p
    }
    const kind = story.flyby ? 8 : 7
    const [type, description, unit] = types[kind]
    return { id, region, name: titles[i][slot], kind, type, description, unit, courseVersion,
      start, route, hd, length, radius: story.corridor || 10, goal: story.flyby ? lanes.length : story.event ? 101 : 100, ...story }
  }
  const plan = courseVersion && chart(id, region, story)
  const kind = plan ? plan.kind : slot
  const [type, description, unit] = types[kind]
  let route = plan?.route
  if (!id) {
    route = [
      [0, 280, 785],
      [-45, 261, 425],
      [-128, 236, 36],
      [-140, 224, -410],
      [18, 245, -818],
      [345, 321, -1110],
      [791, 410, -1260],
      [1170, 551, -1120],
    ].map(([x, y, z]) => ({ x, y, z }))
  } else if (!plan) {
    route = []
    const count = [21, 16, 22, 26, 23, 32][kind],
      radius = [2040, 1850, 1940, 1900, 2100, 2440][kind]
    for (let j = 0; j < count; j++) {
      let t = (j / count) * TAU * (id % 2 ? -1 : 1),
        a = t + id * 1.187
      let rad = radius + Math.sin(t * 3 + id) * [320, 370, 240, 160, 300, 280][kind]
      let x = region.x + Math.cos(a) * rad,
        z = region.z + Math.sin(a) * rad * (kind === 5 ? 1 : 0.89)
      let y = kind === 3 ? 520 : 140 + 80 * Math.sin(4 * a) + [0, 80, 255, 0, 35, 90][kind]
      route.push({ x, y, z })
    }
  }
  if (!plan) {
    // Keep the Trade Winds gates above the mast throughout the Scarlet Gull's orbit.
    if (id === 6) {
      route[16].y = 230
      route[17].y = 192
    }
    // Take Parrot Parade over the temple crown. Swing Green Ghost out around
    // the southern terrace so there's room to follow on either wing.
    if (id === 13) route[2].y = route[3].y = 945
    if (id === 15) for (const j of [13, 14, 15]) route[j].z += 200
  } else {
    // Clear the structures as well as the ground beneath each pass.
    const site = hillSites[['', '', 'temple', '', 'rocket', 'mill', '', 'castle', 'stars'][i]]
    for (const p of route) {
      if (site && Math.hypot(site.x - p.x, site.z - p.z) < 580)
        p.y = Math.max(p.y, site.base + 300)
      if (i === 1 && Math.hypot(p.x - 8020, p.z + 1320) < 580) p.y = Math.max(225, p.y)
    }
  }
  if (story?.lake) {
    const markers = [-5780, -5900].map(z => ({ x: -1270, y: lakeLevel + 48, z }))
    plan.lowPass = { markers, ceiling: lakeLevel + 88 }
    route.at(-1).y = lakeLevel + 150
  } else if (story?.event === 'pass') {
    const pad = hillSites.rocket, ceiling = Math.ceil(pad.base + 260)
    const markers = [-145, 95].map(dx => ({ x: pad.x + dx, y: ceiling - 65, z: pad.z }))
    plan.lowPass = { markers, ceiling }
    route.at(-1).y = markers[0].y
  }
  if (story?.wing) for (const p of route) p.y = 475
  if (story?.figures) for (const p of route) p.y = story.judged && i === 7 ? 1050 : 680
  if (story?.event === 'dive') for (const p of route) p.y = 95
  if (story?.event === 'chase') for (const p of route) p.y = 570
  const first = route[0],
    hd = id ? bearing(first, route[1]) : 0
  const start = { x: first.x - Math.sin(hd) * 315, y: first.y, z: first.z + Math.cos(hd) * 315 }
  // Build a climb envelope from ridges between gates, then propagate in both directions.
  const path = [start, ...route]
  if (kind === 3) path.push(first)
  for (let j = 1; j < path.length; j++) {
    const a = path[j - 1],
      b = path[j]
    for (let k = 0; k <= 16; k++) {
      let x = mix(a.x, b.x, k / 16),
        z = mix(a.z, b.z, k / 16)
      const floor =
        Math.max(height(x, z), height(x + 65, z), height(x - 65, z), height(x, z + 65), height(x, z - 65)) +
        (story?.event === 'dive' ? 62 : kind === 1 ? 185 : 133)
      a.y = Math.max(a.y, floor - 7 * k)
      b.y = Math.max(b.y, floor - 7 * (16 - k))
    }
  }
  for (let pass = 0; pass < 4; pass++) {
    for (let j = 1; j < path.length; j++) {
      let a = path[j - 1],
        b = path[j],
        d = Math.hypot(a.x - b.x, a.z - b.z) * 0.29
      b.y = Math.max(b.y, a.y - d)
      a.y = Math.max(a.y, b.y - d)
    }
    path.reverse()
  }
  if (kind === 3) path.pop()
  if (story?.event === 'final' && !story.at) {
    const end = route.at(-1)
    end.action = ''
    // Leave a straight descent down the extended runway centreline.
    route.at(-2).x = end.x
  }
  if (story?.event === 'dive') start.y = first.y + 180
  const length = route.reduce((l, p, j) => l + dist(path[j], p), 0)
  route.forEach((p, j) => {
    p.heading = bearing(path[j], route[j + 1] || p)
    p.action ??=
      (kind === 2 || kind === 5) && j % 3 === 1
        ? 'roll'
        : (kind === 4 || kind === 5) && j % 3 === 2
          ? 'boost'
          : ''
  })
  let goal = plan?.goal ?? (kind === 3 ? 90 + i * 8 : route.length)
  if (story?.figures) goal = story.figures.length
  if (plan?.lowPass) goal += plan.lowPass.markers.length
  if (['regroup', 'final', 'chase'].includes(story?.event)) goal = (story.at ?? route.length) + 1
  return {
    name: titles[i][slot],
    courseVersion,
    escorts: courseVersion && ({ 48: 2, 50: 4, 52: 6, 53: 8 })[id],
    id,
    kind,
    region,
    type,
    unit,
    description,
    route,
    start,
    hd,
    length,
    radius: kind === 1 ? 78 : id === 0 ? 52 : Math.max(49, 78 - i * 3),
    ...story,
    lowPass: plan?.lowPass,
    goal,
  }
}

export const missions = regions.flatMap(r => titles[r.id].map((_, slot) => {
  const id = r.id * 6 + slot
  return mission(r, slot, id === 12 ? 4 : stories[id] ? 3 : r.id ? 2 : undefined)
}))

// Old checkpoints, replays and shared times still refer to the original
// course. Only build its terrain envelope when someone actually flies it.
const original = [], second = [], third = []
export const training = trainingCourses(regions)
export function courseFor({ id, courseVersion, lesson }) {
  if (lesson?.drill && Object.hasOwn(training, lesson.drill)) return training[lesson.drill]
  const current = missions[id]
  if (!current?.courseVersion || courseVersion === current.courseVersion) return current
  if (courseVersion === 3 && current.courseVersion > 3) return third[id] ??= mission(current.region, id % 6, 3)
  if (courseVersion === 2) return second[id] ??= mission(current.region, id % 6, 2)
  return original[id] ??= mission(current.region, id % 6)
}
