import { airframes, outlines } from './airframes.js'
import { bodies, noses, pods } from './bodies.js'
import { clamp } from './math.js'

// How each aircraft is put together, beyond the dimensions of its airframe:
// paint for the wings, fin and body, then anything that differs from the
// usual engine and cockpit of its type.
// prettier-ignore
const usual = [
  { engine: 'inline', cockpit: 'bubble' },
  { engine: 'bare', cockpit: 'open' },
  { engine: 'inline', cockpit: 'bubble' },
  { intake: 'box', cockpit: 'bubble' },
  { cockpit: 'bubble' },
  { engine: 'inline', cockpit: 'bubble' },
  { engine: 'inline', cockpit: 'cabin' },
  { cockpit: 'deck' },
  { intake: 'box', cockpit: 'bubble' },
  { engine: 'inline', cockpit: 'glass' },
  { intake: 'root', cockpit: 'flush' },
  { engine: 'inline', cockpit: 'bubble' },
  { engine: 'rotary', cockpit: 'open' },
]
// prettier-ignore
const plans = {
  Firefly:        ['stripes', 'stripes'],
  Skipper:        ['tips', 'rudder', 'arrow', { cockpit: 'open' }],
  Mako:           ['slash', 'slash', 'wedge', { cockpit: 'low' }],
  Odyssey:        ['invasion', 'tip', 'invasion', { cockpit: 'long' }],
  Condor:         ['checks', 'checks', 'roundel', { engine: 'bare', cockpit: 'open' }],
  Aurora:         ['chevron', 'bolt', 'bolt', { cockpit: 'low' }],

  Sunbeam:        ['burst', 'rudder'],
  Volt:           ['checks', 'bolt', 'bolt', { cylinders: 5 }],
  Wren:           ['pins', 'solid', 'cheat', { engine: 'cowl', cockpit: 'cabin' }],
  Rocket:         ['edge', 'chevron', 'arrow', { engine: 'inline' }],
  Typhoon:        ['invasion', 'bars', 'slash', { engine: 'rotary' }],

  Bluebird:       ['tips', 'flash'],
  Arrow:          ['edge', 'slash', 'arrow', { cockpit: 'low', high: true }],
  Corsair:        ['roundel', 'bars', 'invasion', { cockpit: 'long', hang: -0.2 }],
  Skua:           ['hi', 'tip', 'hazard', { engine: 'bare', cockpit: 'cabin', out: 2.85 }],
  Arrowhead:      ['band', 'chevron', 'wedge'],

  Marlin:         ['edge', 'tip', 'slash'],
  Merlin:         ['slash', 'bars', 'wedge', { intake: 'round' }],
  Kestrel:        ['arrow', 'slash', 'arrow'],
  Albatross:      ['chevron', 'solid', 'bolt', { intake: 'root', cockpit: 'low' }],
  Halo:           ['roundel', 'wave', 'slash', { intake: 'round', cockpit: 'long' }],

  Comet:          ['hi', 'pale'],
  Tiger:          ['band', 'bars', 'cheat'],
  Sirocco:        ['arrow', 'slash', 'arrow'],
  Hawk:           ['checks', 'rudder'],
  Zenith:         ['candy', 'chevron', 'cheat', { cockpit: 'long' }],

  Bumblebee:      ['checks', 'checks', 'bees'],
  Swift:          ['candy', 'slash', 'arrow', { cockpit: 'low' }],
  Finch:          ['pins', 'solid', 'cheat', { cockpit: 'long' }],
  Nautilus:       ['hi', 'rudder', 'roundel', { engine: 'bare', cockpit: 'open' }],
  Goldfinch:      ['hazard', 'bolt', 'bolt'],

  Nimbus:         ['band', 'wave'],
  Echo:           ['stripes', 'bars', 'cheat', { cockpit: 'glass' }],
  Stardust:       ['pins', 'pale', 'arrow', { cockpit: 'open' }],
  Skylark:        ['chevron', 'solid', 'wedge', { high: true }],
  Mango:          ['half', 'wave', 'slash', { engine: 'bare', cockpit: 'glass' }],

  Gull:           ['walk', 'solid', 'belly', { banded: true }],
  Ripple:         ['tips', 'wave', 'wedge', { rear: true }],
  Moth:           ['walk', 'tip', 'cheat', { fan: 1.04 }],
  Dart:           ['edge', 'slash', 'arrow', { rear: true }],
  Lagoon:         ['band', 'bars', 'wedge'],

  Cyclone:        ['slash', 'slash', 'arrow'],
  Kiwi:           ['checks', 'tip', 'slash', { intake: 'round' }],
  Raven:          ['chevron', 'solid', 'bolt', { cockpit: 'low' }],
  Kite:           ['candy', 'chevron', 'wedge', { intake: 'round' }],
  Barracuda:      ['edge', 'bars', 'cheat', { cockpit: 'long' }],
  Sundog:         ['arrow', 'bolt', 'bolt', { cockpit: 'low' }],

  Orion:          ['hazard', 'tip', 'hazard'],
  Magpie:         ['band', 'rudder', 'cheat', { engine: 'bare' }],
  Nova:           ['invasion', 'solid', 'cheat', { cockpit: 'cabin' }],
  Blitz:          ['candy', 'bolt', 'bolt'],
  Rusty:          ['hi', 'chevron', 'cheat', { engine: 'bare', cockpit: 'cabin' }],

  Peregrine:      ['arrow', '', 'slash'],
  Phoenix:        ['edge', '', 'wedge'],
  Nomad:          ['band', '', 'cheat'],
  Alba:           ['slash', '', 'slash', { fins: 0.56 }],
  Stratus:        ['chevron', '', 'bolt', { fins: 0.26 }],

  Nightjar:       ['invasion', 'tip', 'pods'],
  Tempest:        ['checks', 'rudder', '', { cockpit: 'long' }],
  Cloudhopper:    ['tips', 'wave', 'cheat', { cockpit: 'cabin' }],
  Atlas:          ['hi', 'bars', 'wedge', { engine: 'bare', cockpit: 'cabin', high: true }],
  Frostbite:      ['slash', 'solid', 'bolt', { cockpit: 'low' }],

  Starling:       ['roundel', 'pale', 'roundel'],
  Zephyr:         ['band', 'chevron', 'arrow', { engine: 'inline' }],
  Dash:           ['checks', 'checks', '', { engine: 'bare', cylinders: 5 }],
  Osprey:         ['edge', 'rudder', 'roundel', { engine: 'inline' }],
  Yeti:           ['hi', 'solid', 'bees', { engine: 'bare' }],
}

// Leading edge of the wing, x units out from the centreline.
function leading(name, x) {
  const [span, chord, tip, sweep, , outline] = airframes[name]
  const [bend, , bulge] = outlines[outline], t = x / span, knee = t / 0.56
  return -0.54 + sweep * t + bend * knee - 0.51 * (chord + (tip - chord) * t + bulge * knee)
}

const cache = new Map()
export function build(name, frame) {
  if (cache.has(name)) return cache.get(name)
  const [wing, fin, body = '', extra] = plans[name]
  const spec = bodies[frame], base = spec.length
  const made = { ...spec, cylinders: 7, ...usual[frame], ...extra, wing, fin, body }
  const { engine, intake } = made
  made.twin = [2, 7, 11].includes(frame)
  made.wooden = made.cockpit === 'open' || (made.finish === 'fabric' && engine !== 'cowl')
  const scale = airframes[name][7] / base
  // Keep the engine and cockpit in place on the propeller planes and stretch
  // the tail. Lengthen just the nose of a jet, and all of the larger bodies.
  const tip = spec.rows[0][0]
  const stretch = (z) =>
    [2, 4, 7].includes(frame) ? z * scale
      : [3, 8, 10].includes(frame) ? (z < -2 ? -2 + ((z + 2) * (tip * scale + 2)) / (tip + 2) : z)
        : z > 0 && frame !== 11 ? z * scale : z
  const at = (rows) => rows.map(([z, ...rest]) => [stretch(z), ...rest])
  let { rows } = spec
  if (engine !== usual[frame].engine && ![2, 11].includes(frame))
    rows = [...noses[engine], ...rows.filter(([z]) => z > -1.9)]
  made.rows = at(rows)
  made.hoops = spec.hoops.map(stretch)
  made.lines = spec.lines.map(([z, y, end, h]) => [stretch(z), y, stretch(end), h])
  made.scale = scale
  if (spec.ring) made.ring = stretch(spec.ring)
  if (spec.radome) made.radome = stretch(spec.radome)
  if (spec.glare) made.glare = spec.glare.map(stretch)
  made.stretch = stretch
  made.plain = !made.banded && (spec.plain || !!body)

  // Nacelles, booms and ducts. Ducts start clear of the wing's leading edge.
  let duct = pods[intake === 'root' ? 10 : frame]
  if (intake) {
    const first = intake === 'root' ? 'Peregrine' : frame === 3 ? 'Marlin' : 'Cyclone'
    const x = intake === 'root' ? 1.12 : frame === 3 ? 0.5 : 0.95
    const shift = leading(name, x) - leading(first, x)
    made.sweep = intake === 'root' ? (leading(name, 1.5) - leading(name, 0.7)) / 0.8 : 0
    duct = duct.map(([z, w, top, keel, n, k, x]) => {
      const move = intake === 'root' ? shift : Math.min(frame === 8 ? 0 : 0.6, shift) * clamp((-z - 1) / 1.1)
      // Half-round intakes, with a cone in the mouth.
      return intake === 'round' ? [z + move, w * 1.12, top, keel, 2, 2, x - 0.03] : [z + move, w, top, keel, n, k, x]
    })
  } else if (frame === 11) duct = duct.map(([z, ...rest]) => [z > 0 ? z * scale : z, ...rest])
  if (engine === 'bare' && [2, 11].includes(frame))
    duct = [[-1.81, 0.3, 0.3, -0.3], [-1.78, 0.5, 0.5, -0.52], [-1.3, 0.52, 0.51, -0.57], ...duct.filter(([z]) => z > -0.9)]
  made.duct = duct
  // Bare engines sit on a blunt drum, well ahead of the wing.
  made.fore = engine === 'bare' ? 0.5 : 0
  // Turbofans hang below the wing, or sit either side of the tail.
  made.pod = made.rear ? { x: 1.5, y: 0.56, z: 3.55 * scale } : { x: made.out ?? 2.56, y: made.hang ?? (frame === 7 ? -0.7 : 0), z: 0 }
  cache.set(name, made)
  return made
}
