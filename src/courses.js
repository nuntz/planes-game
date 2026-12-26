import { valleys } from './watersheds.js'
import { bearing, dist, mix } from './math.js'

// The fourth edition keeps the river approach, then breaks the line of
// rings for a radio intercept. Calls belong to the leg about to start.
export function canopyRun() {
  const start = { x: 5120, z: 3790, y: 58 }
  const coast = 'Lead Pip around the coast'
  const towers = 'Fly between the limestone towers'
  const route = [
    [5220, 4280, 58, 'Fly low over Kingfisher River', 'Tower · Pip’s missing. Look for orange wings near the falls.'],
    [5160, 4960, 355, 'Climb over the falls', 'Tower · Pull up! We lose the signal below the ridge.'],
    [3900, 5650, 360, 'Find Pip · Faster pings mean you’re close', 'Pip · Can you hear me? I’m circling over the sea.'],
    [3490, 4900, 245, coast, 'Pip · I see you! My compass is stuck. Lead me home.'],
    [3950, 4120, 140, coast, 'Pip · Easy on the turns. That’s how I lost the others.'],
    [4800, 3780, 110, coast],
    [5660, 4070, 190, 'Turn inland with Pip', 'Pip · There’s the river again. I flew right past it!'],
    [6110, 4630, 330, towers, 'Tower · Take the gap between the towers.'],
    [6290, 5280, 274, towers],
    [6660, 5750, 225, 'Line up with the runway'],
    [6950, 6250, 175, 'Line up with the runway'],
    [7000, 6970, 78, 'Fly low over the runway', 'Pip · Runway in sight! I’ll take it from here.'],
  ].map(([x, z, y, hint, call]) => ({ x, z, y, hint, call }))
  const radioAt = 2
  route[radioAt].contact = true
  let length = 0, previous = start
  for (const [i, p] of route.entries()) {
    p.heading = bearing(previous, route[i + 1] ?? p)
    length += dist(previous, p)
    previous = p
  }
  return { start, hd: bearing(start, route[0]), route, length, goal: route.length,
    kind: 0, rescue: true, radioAt, radius: 58, type: 'Rescue', unit: 'Markers',
    description: 'Find Pip by radio and lead the way home' }
}

// The clear midday core southwest of Highwind Castle. Two climbing
// turns leave on a tangent towards the keep.
const spiral = Array.from({ length: 17 }, (_, i) => {
  const angle = i * Math.PI / 4
  return [-1653 + 230 * Math.sin(angle), -5421 + 230 * Math.cos(angle), 410 + i * 55]
})
const figures = ['roll', 'loop', 'immelmann']
const judged = { figures, judged: true, style: true, unit: 'Figures', description: 'Enter level and follow the instructor’s calls' }
const display = { style: true, type: 'Formation', unit: 'Markers', description: 'Lead through the markers with gentle turns' }

// Only these flights supersede the second edition charts below.
// An event fires once at the specified progress (the last gate by default).
export const stories = {
  6: { corridor: 125, margin: 38, description: 'Skim the dunes past The Scarlet Gull' },
  9: { event: 'dive', at: 18, chart: [3, 72, '', -19,16, -19,-14, -8,-14, -10,14] },
  10: { flyby: true },
  11: { event: 'final', rival: true, chart: [5, 600, '--B-B---R-R-', 24,4, 26,-20, -21,-23, -24,24, 10,32, 10,26, 10,21] },
  12: { corridor: 46, margin: 12, description: 'Follow Kingfisher River below the trees' },
  13: { radio: true, description: 'Find the squadron by radio' },
  15: { event: 'chase', at: 7, chart: [0, 460, '', 4,-22, 20,-20, 20,-9, 20,23, -14,24, -20,-15, 4,-22] },
  17: { event: 'final', observer: true, chart: [1, 880, '', -27,-21, -4,-26, 21,-12, 25,21, 10,33, 10,30, 10,21] },
  18: { corridor: 90, postcard: 'turtle', guide: 'silver', type: 'Pursuit', description: 'Follow the silver plane to Turtle Lagoon',
    chart: [0, 100, '', -27,8, -20,-14, -8,-17, 2.6,0] },
  20: { figures: ['roll', 'loop', 'roll', 'loop'], type: 'Mirror flight', unit: 'Figures',
    description: 'Watch the pilot, then copy each figure', chart: [2, 800, '', -22,0, 22,0] },
  21: { corridor: 80, guide: 'trail', type: 'Hide and seek', description: 'Follow the vapour trail',
    chart: [0, 100, '', 3,18, -19,20, -21,-18, 11,-21, 22,-3, -4,0] },
  23: { corridor: 73, guide: 'opposite', type: 'Duet', event: 'farewell', at: 100,
    description: 'Cross in the middle of each eight' },
  24: { event: 'eruption', at: 4, description: 'Cross the sea to Copper Narrows',
    chart: [4, 710, '-B-BB----', 86,-27, 68,-22, 34,-24, 14,-12, 1,-13, -14,-13, -25,-3] },
  25: { corridor: 50, margin: 105, closing: 85, description: 'Stay under the falling ceiling' },
  26: { event: 'final', at: 9, diversion: true, call: 'Rehearsal cancelled. Land at Copper Canyon now.', description: 'Rehearse the airshow circuit',
    chart: [5, 550, '--R--B-------', -26,18, -14,31, 10,32, 10,23, 10,3, 22,-5, 26,-21] },
  27: { radio: true, event: 'regroup', description: 'Find three pilots by radio', chart: [1, 3800, '', 23,-24, 22,16, -13,24] },
  28: { event: 'pass', description: 'Race upriver to Canyon Launchpad',
    chart: [4, 470, '-B--B---', 21,-12, 1,-13, -10,-14, -10,-8, -5,-3] },
  29: { corridor: 100, guide: 'scout', type: 'Pursuit', event: 'final', at: 100,
    description: 'Follow the scout around the clouds',
    chart: [0, 110, '', 24,-17, -16,-21, -22,16, -10,24, 10,25, 10,21] },
  30: { drops: true, runway: true, event: 'final', par: 128, hour: 6,
    description: 'Take off, drop supplies, then land',
    sites: [[-5000,566,20.6], [-5000,3090], [-3610,1930]] },
  31: { weather: 'Mist', beams: true, hour: 19, description: 'Follow the beams · Boost through blue rings',
    chart: [4, 645, '--B----B-', -27,-24, -12,-28, 12,-29, 26,-23, 27,16] },
  32: { drops: true, event: 'cargo', boats: true, hour: 9, par: 90,
    description: 'Drop supplies on the moving boats',
    sites: [[-8550,-3270], [-8540,-2370], [-8500,-480], [-8460,1590]] },
  33: { weather: 'Mist', corridor: 95, guide: 'lights', type: 'Pursuit', hour: 19,
    description: 'Follow the guide’s lights',
    chart: [0, 100, '', -26,-15, -27,18, -12,26, 18,28, 26,8] },
  34: { weather: 'Mist', survey: true, type: 'Navigation', unit: 'Distance', hour: 14, par: 75,
    description: 'Mark a route around the fog banks',
    sites: [[-8600,2800,202], [-3990,2800,202]] },
  35: { drops: true, anyOrder: true, convoy: 34, event: 'final', hour: 18.4, par: 139,
    description: 'Three drops in any order, then land',
    sites: [[-8810,2800,195], [-7420,2720], [-5810,3620], [-3830,3190]] },
  36: { lights: true, type: 'Navigation', unit: 'Lights', hour: 21,
    description: 'Fly over each light as it comes on',
    sites: [[-8750,-8000,410], [-8400,-6040,355], [-6498,-5927,365], [-5881,-5639,342],
      [-5122,-5247,300], [-3720,-4680,290]] },
  37: { drops: true, event: 'cargo', flares: true, hour: 22, par: 106,
    description: 'Drop supplies over the flares',
    sites: [[-8740,-8600], [-7370,-8320], [-4850,-8620], [-3410,-7370]] },
  38: { arch: true, offset: .29, postcard: 'ice', type: 'Navigation', unit: 'Distance', hour: 23, par: 99,
    description: 'Fly through the arch at Penguin Passage',
    sites: [[-6330,2270,1350], [-6330,-4950,36]] },
  39: { wing: true, hour: 0, type: 'Formation', description: 'Hold the right wing through the turns',
    chart: [3, 65, '', -22,16, -25,-20, 17,-26, 24,13, 4,24] },
  40: { rival: true, pacer: true, hour: 1, description: 'Race the pacer · Boost through blue rings' },
  41: { event: 'final', peel: true, hour: 2, description: 'Gather the night crew, then land',
    chart: [1, 1130, '', -22,-24, 20,-22, 26,14, 20,28, 10,28, 10,21] },
  42: { climb: true, style: true, type: 'Thermal climb', unit: 'Markers', hour: 13,
    description: 'Circle in lift, then climb to Highwind Castle',
    sites: [[-2170,-5191,250], ...spiral, [0,-5900,1540]] },
  43: { team: true, chart: [1, 1590, '', -26,-16, -3,-26, 25,-11, 24,22] },
  44: { ...judged, chart: [2, 550, '', -22,23, 21,23], hour: 14 },
  45: { event: 'pass', lake: true, style: true, type: 'Low flight',
    call: 'Pull out low over the lake.', description: 'Dive from Highwind Castle and skim the lake',
    chart: [0, 440, '', 0,1, -4,16, -18,23, -12,14, -12.7,6] },
  46: { team: true, rival: true, hour: 15, description: 'Race the field · Boost through blue rings' },
  47: { ...display, relief: true, escorts: 2, hour: 16,
    sites: [[-2500,-7360,840], [-1640,-7710,940], [-420,-7820,1070], [730,-7620,1190],
      [1390,-6940,1310], [1310,-6210,1430], [700,-5870,1530], [0,-5900,1540]] },
  48: { runway: true, escorts: 2, hour: 15, style: true, type: 'Low flight', unit: 'Markers',
    description: 'Take off and fly low along the crowd line',
    sites: [[7000,-4746,20.6], [7000,-5030,56], [7024,-5430,56]] },
  50: { ...judged, escorts: 4, hour: 16, chart: [2, 550, '', 10,19, 10,-23] },
  51: { exchange: true, event: 'lead', at: 32, hour: 17,
    chart: [3, 64, '', 1,-22, 26,1, 2,25, -24,1] },
  52: { ...display, escorts: 6, hour: 17.5,
    sites: [[9180,-6070,310], [9080,-4760,280], [8570,-3750,240], [7850,-3390,204],
      [7240,-3540,184], [7000,-4000,158], [7000,-4640,98], [7000,-5390,70]] },
  // One beat from each chapter. The last two straighten the formation
  // onto the south approach before handing control to the runway guide.
  53: { ...display, finale: true, event: 'final', escorts: 8, hour: 17.9,
    description: 'Follow the calls and bring the team home',
    sites: [[9400,-930,225], [9000,-1230,180], [8530,-1580,88], [8050,-1940,105],
      [7620,-2270,134], [7310,-2560,78], [7100,-2910,86], [7000,-3360,182], [7000,-3910,164]] },
}

// Line points describe a continuous track. The river surveys run from
// the falls towards the estuary. Reverse the samples to head upstream.
export function lowRoute(id, region, story) {
  if (story.chart) return chart(id, region, story).route
  if (story.guide === 'opposite') {
    // Two laps, equal arcs on either side of the crossing.
    return Array.from({ length: 193 }, (_, j) => {
      const t = j * Math.PI / 48
      return { x: region.x - 1270 * Math.sin(t), z: region.z + 680 * Math.sin(2 * t), y: 88 }
    })
  }
  if (id === 12 || id === 25) {
    const upstream = id === 12
    const name = upstream ? 'Kingfisher River' : 'Copper Narrows'
    const points = valleys.find(v => v.name === name).sections
      .filter(p => p.d >= 350 && (p.d - 350) % 20 === 0)
      .map(({ x, y, z }) => ({ x, y: y + (upstream ? 21 : 49), z }))
    return upstream ? points.reverse() : points
  }
  if (id === 10) return [2200, -2150].map(z => ({ x: 4210, y: 230, z }))
  return [
    [4350, 1550, 165], [4280, 950, 182], [4280, 330, 177], [4440, -320, 175],
    [4650, -780, 196], [5050, -890, 174], [5520, -810, 215], [5980, -760, 174],
    [6470, -820, 126], [7100, -977, 145], [7550, -1160, 150],
    [8020, -1320, 142], [8450, -1480, 100],
  ].map(([x, z, y]) => ({ x, z, y }))
}

// Each chart gives the event, gate spacing in metres (or seconds in pursuit),
// gate sequence and a line of bends in hundreds of metres east/south of centre.
// A dash is a plain gate. B/R mark boosts and rolls. P marks a supply drop.
const charts = [
  // Sunset Keys. Long downwind straights, a pass by the Scarlet Gull and
  // paired bursts with room between them to recharge in the turns.
  [4, 555, '-B--BB---', -26,18, 24,18, 28,6, 23,-13, 16,-15, -9,-9],
  [1, 800, '', -18,-20, 22,-19, 28,10],
  [2, 530, '--RR---', 21,-20, -20,-20, -19,17, 15,19, 14,-9, -5,-9],
  [3, 95, '', -22,10, -21,-19, 19,-23, 26,2, 8,18],
  [4, 510, '-BBB----', -24,-25, -26,22, -10,28, 1,22, 0,5],
  [5, 650, '--B-B---R-R-', -26,0, -14,25, 25,18, 27,-21, -23,-24, -26,1],

  // Emerald Reach. Weave between the limestone towers, follow Kingfisher
  // River upstream and cross the temple terrace from two directions.
  [0, 420, '', 3,-28, 3,-6, 2,1, -14,7, -24,-2, -17,-24, -8,-26, -8,-7],
  [1, 770, '', 22,1, 22,24, -6,13, -26,13, -21,-13],
  [2, 460, '-R---R-R', -24,24, -26,-3, -5,-22, 20,-24],
  [3, 112, '', -8,-24, 4,-22, 3,2, 22,16, 6,27, -23,18, -6,0],
  [0, 505, '', 22,-6, 22,20, 4,25, -10,1],
  [1, 950, '', -27,-21, -4,-26, 21,-12, 24,21, -6,18, -4,8, -6,-10, -24,-6],

  // Palm Atoll. Two chases, a low figure eight over Turtle Lagoon and
  // an ever tighter spiral back to the centre of the reef.
  [3, 70, '', 1,0, 15,-15, 27,0, 12,16, -12,-16, -27,0, -13,14],
  [0, 590, '', 24,0, 12,22, -14,26, -25,0],
  [2, 485, '-R-R---', -21,0, -14,-18, 14,-16, 23,1, 10,17, -11,14, -13,-5, 5,-8, 8,4, 0,6],
  [3, 125, '', 3,18, -19,20, -21,-18, 11,-21, 22,-3, -4,0],
  [4, 595, '--BB--B', -26,8, -5,-5, 20,9, 27,-14],
  [0, 425, '', -22,-4, -13,-18, 14,16, 23,5, 15,-15, -12,14, -22,5, 3,0],

  // Copper Canyon. Leave the Caldera, cross open sea to Copper Narrows,
  // then fly the river both ways and climb out past the launchpad.
  [4, 710, '-B-BB----', 86,-27, 68,-17, 34,-19, 14,-12, 1,-13, -14,-13, -25,-3],
  [0, 455, '', -23,2, -25,-15, -12,-14, 0,-13, 13,-12, 26,-13],
  [5, 520, '--R--B-B-', -15,25, 22,16, 25,-22, -18,-21, -24,7, -4,16],
  [1, 880, '', 23,-24, 22,16, -13,24],
  [4, 575, '-B--BB-B--', 26,-5, 15,-13, -2,-13, -25,-14, -24,13, 1,24, 25,11],
  [3, 118, '', 12,0, 22,21, -19,22, -23,-13, 20,-14, 24,-1],

  // Mist Isles. Scout the fjord and reunite the relief squadron between
  // supply runs. Leave long approaches for levelling the wings.
  [6, 590, '--P---P-', -26,-10, -13,-10, 14,-4, 24,16],
  [4, 690, '--B---', 5,25, -21,19, -25,-19],
  [6, 535, '-P---', -24,19, 1,14, 24,22, 27,-12, 6,-23, -21,-17, -26,2],
  [3, 86, '', -26,-10, -2,-10, 18,-22, 25,9, 5,21, -19,13],
  [0, 535, '', -27,14, 16,22, 26,4, 11,-18],
  [6, 610, '--P--P--P---', 24,23, -23,20, -22,-24, 21,-20, 19,6, -20,2],

  // Polar Sound. Long night navigation legs between islands. Sweep
  // across Blue Ice Sound and regroup above Penguin Passage.
  [0, 920, '', 27,26, -24,24, -27,-19, -5,-27, 23,-17],
  [6, 910, '--P---', 25,-23, 25,24, -25,19, -21,-16, 1,-25],
  [0, 790, '', -26,1, -26,-23, 2,-27, 4,-12, 0,15],
  [3, 140, '', -4,11, -24,12, -23,-19, 12,-23, 24,1, 15,10],
  [4, 830, '-B----BB', -22,24, 22,23, 24,-24],
  [1, 1080, '', -21,-25, 23,-21, 26,19, -27,22, -21,-9],

  // Alpine Peaks. Wind up to Highwind Castle, dive out over the tarn
  // and alternate climbing and descending passes in the rehearsal.
  [0, 530, '', -19,25, -28,-16, 13,-27, 23,4, -6,17, -15,-7, 4,-9, 9,2, 0,1],
  [1, 820, '', -26,-16, -3,-26, 25,-11, 24,22],
  [2, 580, '--R-R---RR-', -7,-26, -17,17, 6,25, 23,9, 22,-21, 6,-22, -12,13],
  [0, 490, '', 0,1, -7,-16, -6,-28, -25,-23, -27,9],
  [4, 680, '--B---BB', -24,19, -27,-14, 7,-25],
  [2, 535, '-R---RR---R-', -22,-14, 10,15, 21,13, 20,-17, 6,-16, -10,16, -21,17, -18,-7, 0,1],

  // Lavender Cape. Cross the crowd line from different bearings, then
  // lead the formation in two lobes meeting above Moonwatch Dome.
  [5, 580, '-B-R---RR--B', -25,0, -18,-23, 26,-24, 24,16],
  [1, 940, '', -25,25, 21,19, 27,-17],
  [2, 500, '-R--RR--R-R--', -15,24, -25,0, 18,-19, 27,0, -20,10, -20,-21, 3,-25],
  [3, 105, '', 1,-22, 26,1, 2,25, -24,1],
  [5, 550, '--BB-R---R-B-', 27,0, -22,0, -27,-24, 18,-22],
  [5, 510, '-R--B-R---BB--RR-B--', 0,19, -5,7, 0,0, 14,-18, 22,-2, 15,16, -15,-16, -22,2, -14,18, 0,0, 0,-19],
]

// Round the bends with quadratic arcs, then space gates by distance along
// the line. Pursuit also needs a smooth join at the start of its next lap.
export function chart(id, region, story) {
  const [kind, step, sequence, ...points] = story?.chart ?? charts[id - 6]
  const loop = kind === 3
  const line = []
  let length = 0
  const n = points.length
  for (let i = 0; i < n; i += 2) {
    function sample(j, t) {
      const a = points[j]
      const before = !i && !loop ? a : points[(j + n - 2) % n]
      const after = i === n - 2 && !loop ? a : points[(j + 2) % n]
      return a + ((before - a) * (1 - t) ** 2 + (after - a) * t ** 2) / 2
    }
    for (let k = i ? 1 : 0; k <= 40; k++) {
      const x = region.x + 100 * sample(i, k / 40)
      const z = region.z + 100 * sample(i + 1, k / 40)
      const prev = line.at(-1)
      if (prev) length += Math.hypot(x - prev.x, z - prev.z)
      line.push({ x, z, length })
    }
  }
  const legs = Math.round(length / (loop ? 455 : step))
  let cursor = 1
  const route = Array.from({ length: legs + (loop ? 0 : 1) }, (_, j) => {
    const distance = length * j / legs
    while (cursor < line.length - 1 && line[cursor].length < distance) cursor++
    const a = line[cursor - 1], b = line[cursor]
    const t = (distance - a.length) / (b.length - a.length)
    const x = mix(a.x, b.x, t), z = mix(a.z, b.z, t)
    let y = [120, 225, 330, 200, 115, 230, 135][kind]
    if (region.id === 3) y = 92
    if (id === 42 || id === 45) y = mix(250, 1540, id === 42 ? j / legs : 1 - j / legs)
    const action = { B: 'boost', R: 'roll', P: 'parcel' }[sequence[j % (sequence.length || 1)]] || ''
    return { x, y, z, action }
  })
  return { kind, route, goal: loop ? step : route.length }
}
