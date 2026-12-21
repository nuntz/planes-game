import { aircraftColors, fleet } from './planes.js'

// Dimensions in millimetres from the pilot's eye. The brow follows a
// different cross section on each airframe, from a little rounded pod
// to the airliner's full-width glare shield.
// Bow half-width, shoulder height, rake, radius, then (x, drop) pairs.
// prettier-ignore
const airframes = [
  [576, 118, 166, 23, [[0, 0], [300, 0], [390, 9], [455, 36], [515, 87], [660, 114]]],
  [520, 54, 70, 17, [[0, 0], [155, 5], [300, 23], [435, 61], [560, 116], [660, 135]]],
  [602, 212, 107, 28, [[0, 0], [398, 0], [433, 10], [470, 48], [635, 48], [660, 60]]],
  [551, 204, 220, 21, [[0, 0], [176, 0], [238, 22], [395, 22], [535, 106], [660, 106]]],
  [525, 112, 232, 14, [[0, 0], [185, 0], [310, 20], [355, 53], [401, 144], [660, 163]]],
  [570, 65, 192, 19, [[0, 0], [135, 0], [241, 17], [310, 10], [408, 29], [492, 94], [660, 120]]],
  [588, 170, 90, 24, [[0, 0], [270, 0], [401, 21], [487, 65], [660, 76]]],
  [558, 296, 125, 36, [[0, 0], [490, 0], [520, 15], [660, 15]]],
  [565, 145, 249, 24, [[0, 0], [232, 0], [270, 19], [370, 19], [445, 89], [660, 102]]],
  [570, 277, 75, 25, [[0, 0], [322, 0], [354, 19], [485, 19], [543, 77], [660, 77]]],
  [618, 196, 260, 18, [[0, 0], [138, 8], [362, 0], [425, 14], [565, 124], [660, 125]]],
  [541, 184, 128, 29, [[0, 0], [183, 0], [221, 21], [416, 21], [460, 72], [660, 80]]],
  [497, 78, 41, 18, [[0, 0], [136, 0], [209, 20], [339, 23], [420, 54], [531, 123], [660, 134]]],
]

// Individual builds keep their instrumentation, upholstery and hardware
// even when the entire fleet is wearing the same courier livery.
const builds = {
  // Racer
  Firefly: ['sprint', 'carbon', 'chrome'],
  Skipper: ['trio', 'enamel', 'ivory'],
  Mako: ['vector', 'carbon', 'ice'],
  Odyssey: ['tour', 'alloy', 'chrome'],
  Condor: ['rally', 'enamel', 'brass'],
  Aurora: ['glass', 'carbon', 'violet'],
  // Biplane
  Sunbeam: ['trio', 'walnut', 'brass'],
  Volt: ['sprint', 'alloy', 'chrome'],
  Wren: ['tour', 'oak', 'ivory'],
  Rocket: ['rally', 'enamel', 'chrome'],
  Typhoon: ['classic', 'walnut', 'copper'],
  // Twin prop
  Bluebird: ['tour', 'alloy', 'chrome'],
  Arrow: ['classic', 'enamel', 'ivory'],
  Corsair: ['trio', 'walnut', 'brass'],
  Skua: ['nav', 'slate', 'ice'],
  Arrowhead: ['rally', 'carbon', 'copper'],
  // Delta
  Marlin: ['vector', 'carbon', 'mint'],
  Merlin: ['nav', 'slate', 'violet'],
  Kestrel: ['sprint', 'carbon', 'ice'],
  Albatross: ['glass', 'alloy', 'chrome'],
  Halo: ['sweep', 'slate', 'ice'],
  // Glider
  Comet: ['trio', 'alloy', 'ivory'],
  Tiger: ['rally', 'carbon', 'chrome'],
  Sirocco: ['glass', 'enamel', 'mint'],
  Hawk: ['sprint', 'slate', 'chrome'],
  Zenith: ['vector', 'alloy', 'ice'],
  // Aerobatic
  Bumblebee: ['rally', 'carbon', 'chrome'],
  Swift: ['sprint', 'enamel', 'ivory'],
  Finch: ['trio', 'alloy', 'copper'],
  Nautilus: ['vector', 'carbon', 'ice'],
  Goldfinch: ['tour', 'slate', 'brass'],
  // Floatplane
  Nimbus: ['classic', 'oak', 'chrome'],
  Echo: ['trio', 'enamel', 'ivory'],
  Stardust: ['tour', 'walnut', 'brass'],
  Skylark: ['nav', 'alloy', 'ice'],
  Mango: ['sprint', 'oak', 'copper'],
  // Airliner
  Gull: ['nav', 'slate', 'ice'],
  Ripple: ['glass', 'carbon', 'mint'],
  Moth: ['tour', 'alloy', 'ivory'],
  Dart: ['sweep', 'slate', 'mint'],
  Lagoon: ['vector', 'enamel', 'ice'],
  // Sport jet
  Cyclone: ['glass', 'carbon', 'ice'],
  Kiwi: ['vector', 'slate', 'mint'],
  Raven: ['sweep', 'carbon', 'chrome'],
  Kite: ['sprint', 'alloy', 'violet'],
  'Albatross-II': ['nav', 'enamel', 'ice'],
  Sundog: ['sweep', 'carbon', 'mint'],
  // Bush plane
  Orion: ['rally', 'slate', 'ivory'],
  Magpie: ['classic', 'enamel', 'chrome'],
  Nova: ['nav', 'alloy', 'ice'],
  Blitz: ['tour', 'slate', 'chrome'],
  Rusty: ['trio', 'oak', 'copper'],
  // Flying wing
  Peregrine: ['sweep', 'slate', 'ice'],
  Phoenix: ['glass', 'carbon', 'copper'],
  Nomad: ['nav', 'slate', 'mint'],
  Alba: ['vector', 'enamel', 'violet'],
  'Nimbus-II': ['tour', 'carbon', 'ice'],
  // Twin boom
  'Comet-II': ['nav', 'carbon', 'chrome'],
  Tempest: ['tour', 'slate', 'ivory'],
  Cloudhopper: ['glass', 'enamel', 'violet'],
  Atlas: ['classic', 'alloy', 'chrome'],
  Frostbite: ['vector', 'slate', 'ice'],
  // Triwing
  Starling: ['classic', 'walnut', 'brass'],
  Zephyr: ['tour', 'oak', 'chrome'],
  Dash: ['rally', 'enamel', 'ivory'],
  Osprey: ['trio', 'walnut', 'copper'],
  Yeti: ['sprint', 'alloy', 'brass'],
}

const metals = {
  chrome: ['#b2c5d3', '#ffcb39'],
  ivory: ['#e8dbc1', '#ff662b'],
  brass: ['#efb964', '#ffe5a6'],
  copper: ['#e18f66', '#ffab59'],
  ice: ['#7598ba', '#5ae5ff'],
  mint: ['#6696a7', '#65ffbd'],
  violet: ['#a49ec7', '#eca1ff'],
}

function instruments(layout) {
  const dial = (kind, x, y, size) => ({ kind, x, y, w: size, h: size, round: true })
  const screen = (kind, x, y, w, h) => ({ kind, x, y, w, h })
  const ball = (x, y, size) => dial('attitude', x, y, size)
  const speed = (x, y, size) => dial('speed', x, y, size)
  const alt = (x, y, size) => dial('altitude', x, y, size)
  const rose = (x, y, size) => dial('compass', x, y, size)
  const tape = (x, y, w) => screen('heading', x, y, w, 40)
  switch (layout) {
    case 'sprint':
      return [speed(-229, 467, 200), ball(0, 439, 150), tape(0, 566, 185), alt(229, 467, 200)]
    case 'trio':
      return [speed(-221, 479, 168), ball(0, 443, 158), alt(221, 479, 168), tape(0, 574, 208)]
    case 'rally':
      return [
        speed(-225, 475, 174),
        screen('attitude', 0, 438, 206, 148),
        tape(0, 565, 206),
        alt(225, 475, 174),
      ]
    case 'classic':
      return [rose(-312, 489, 146), speed(-122, 467, 170), ball(91, 463, 188), alt(302, 481, 166)]
    case 'tour':
      return [speed(-299, 478, 166), ball(-86, 464, 188), alt(126, 463, 174), rose(320, 489, 150)]
    case 'vector':
      return [
        screen('speed', -244, 469, 153, 166),
        screen('attitude', 0, 438, 260, 148),
        tape(0, 565, 260),
        screen('altitude', 244, 469, 153, 166),
      ]
    case 'glass':
      return [dial('climb', -268, 476, 157), screen('flight', 0, 468, 304, 202), rose(268, 476, 157)]
    case 'nav':
      return [screen('flight', -151, 467, 373, 193), screen('map', 204, 467, 271, 193)]
    case 'sweep':
      return [
        screen('flight', 0, 468, 394, 202),
        dial('climb', -310, 469, 152),
        screen('map', 318, 469, 162, 162),
      ]
  }
}

export function panelDesign(id, finish) {
  const spec = fleet[id]
  const [layout, surface, hardware] = builds[spec.name]
  const [metal, light] = metals[hardware]
  const [width, shoulder, rake, radius, profile] = airframes[spec.frame]
  return {
    ...spec,
    ...aircraftColors(id, finish),
    width,
    shoulder,
    rake,
    radius,
    profile,
    surface,
    metal,
    light,
    ivory: hardware === 'ivory',
    gauges: instruments(layout),
  }
}
