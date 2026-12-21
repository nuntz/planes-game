import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { lights } from './atmosphere.js'
import { sunlight, sunlit } from './lighting.js'
import { ink, model, patchGeometry, teal } from './models.js'
import { height, settlements, TAU } from './world.js'

const white = 0xfffdf7,
  red = 0xff3829,
  steel = 0x87a5be
const enamel = sunlit(
  new T.MeshPhongMaterial({ vertexColors: true, side: T.DoubleSide, shininess: 36, specular: 0x424c59 }),
)

// Follow the airfoil from the trailing edge around the rounded leading edge
// and back. The blade untwists and sweeps back as it narrows towards the tip.
const foil = [
  [1, 0], [0.62, 0.72], [0.3, 1], [0.09, 0.75], [0, 0],
  [0.09, -0.69], [0.3, -0.84], [0.62, -0.53], [1, 0],
]
function section(radius, leading, trailing, thickness, pitch, bend) {
  return foil.map(([u, v]) => {
    const x = leading + u * (trailing - leading)
    return [x, radius, bend + v * thickness - pitch * x]
  })
}

function blade(m, angle, markers) {
  const x = -Math.sin(angle),
    y = Math.cos(angle)
  m.drum(ink, 3.8 * x, 3.8 * y, 0, 1.17, 1.37, 2.6, 12, angle)
  m.drum(steel, 4.78 * x, 4.78 * y, 0, 1.36, 1.36, 0.45, 12, angle)
  m.drum(white, 5.45 * x, 5.45 * y, 0, 1.15, 1.29, 0.9, 12, angle)

  const rows = [
    section(5.45, -1, 1, 0.94, 0.4, 0),
    section(7, -1.35, 1.55, 1.03, 0.38, 0),
    section(10, -1.73, 2.55, 0.93, 0.28, 0.05),
    section(13, -1.81, 2.56, 0.79, 0.21, 0.1),
    section(22, -1.6, 1.89, 0.57, 0.13, 0.22),
    section(27, -1.25, 1.77, 0.47, 0.09, 0.34),
    section(28.6, -1.08, 1.77, 0.44, 0.08, 0.4),
    section(30.4, -0.83, 1.8, 0.4, 0.07, 0.48),
    section(33.6, -0.03, 1.95, 0.33, 0.05, 0.69),
    section(34.5, 0.62, 1.94, 0.26, 0.05, 0.81),
  ]
  // Adjacent paint bands meet on the same section, including the underside.
  const edges = foil.length - 1
  for (const [first, last, color] of [
    [0, 5, white],
    [5, 6, red],
    [6, 7, white],
    [7, 9, red],
  ]) {
    const shape = patchGeometry(edges, last - first, (u, v) =>
      rows[first + Math.round(v * (last - first))][Math.round(u * edges)],
    )
    m.put(shape, color, 0, 0, 0, angle)
  }
  // Mark both faces near the tip so the airfoil can't hide the light on approach.
  for (const z of [0.25, 1.02]) markers.push([x * 33.6 + y, y * 33.6 - x, z, 0xa02c15])
  const tip = rows.at(-1)
  const cap = patchGeometry(edges / 2, 1, (u, v) => tip[Math.round((v ? 2 - u : u) * edges / 2)])
  m.put(cap, red, 0, 0, 0, angle)
}

function makeRotor(parent) {
  const m = model(parent, 0, 76, 5)
  const markers = []
  for (let i = 0; i < 3; i++) blade(m, (i * TAU) / 3, markers)
  // Spinner profile, measured along the shaft.
  function shell(color, profile) {
    const points = profile.map(([z, r]) => new T.Vector2(r, z))
    m.put(new T.LatheGeometry(points, 20), color, 0, 0, 0, 0, 0, Math.PI / 2)
  }
  shell(white, [[-2.2, 0], [-2.2, 2.68], [-1.56, 3.28], [0, 3.58], [1.28, 3.38], [2.04, 3.06]])
  shell(ink, [[2.04, 3.06], [2.36, 2.92]])
  shell(white, [[2.36, 2.92], [3.02, 2.57]])
  shell(red, [[3.02, 2.57], [3.53, 2.19], [4.01, 1.64], [4.37, 0.87], [4.49, 0]])
  return { blades: m.finish(true, enamel), tips: lights(markers) }
}

function makeMast(parent) {
  const m = model(parent)
  // Stepped concrete footing, access hatch and painted lower sleeve.
  m.drum(ink, 0, -4.5, 0, 6.6, 10, 12, 16)
  m.drum(steel, 0, 1.85, 0, 6.15, 6.6, 0.7, 16)
  m.drum(white, 0, 2.39, 0, 5.9, 6.15, 0.38, 16)
  m.drum(ink, 0, 2.91, 0, 4.25, 4.6, 0.66, 16)
  m.drum(teal, 0, 6.62, 0, 3.8, 4.25, 6.76, 16)
  m.box(white, 0, 4.93, 4.14, 2.12, 3.38, 0.52)
  m.box(ink, 0, 4.82, 4.44, 1.68, 3.16, 0.15)
  m.box(steel, 0, 2.91, 5, 2.14, 0.66, 1.35)
  m.drum(white, 0, 41, 0, 1.97, 3.8, 62, 16)
  m.drum(teal, 0, 11.76, 0, 3.82, 3.84, 0.74, 16)
  m.drum(teal, 0, 71.86, 0, 2.52, 2.08, 1.68, 16)
  m.drum(ink, 0, 73, 0, 2.47, 2.47, 0.6, 16)

  // Rounded nacelle with a recessed grille, side vents and a roof beacon.
  m.put(new RoundedBoxGeometry(5.9, 5.8, 9.2, 2, 1.4), white, 0, 76, -1.9)
  m.put(new RoundedBoxGeometry(5.76, 5.66, 2.75, 1, 0.88), teal, 0, 76, -6.29)
  m.box(ink, 0, 76, -7.68, 4.06, 3.1, 0.14)
  for (let i = -2; i <= 2; i++) m.box(steel, 0, 76 + i * 0.58, -7.81, 3.84, 0.2, 0.26)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++)
      m.box(ink, side * 2.96, 76.32, -3.88 + i * 0.73, 0.09, 1.64, 0.38, 0, 0, -0.32)
    m.box(teal, side * 2.96, 74.99, -1.85, 0.1, 0.49, 6.1)
  }
  m.drum(ink, 0, 76, 2.72, 2.46, 2.55, 1.28, 16, 0, Math.PI / 2)
  m.drum(ink, 0, 79.5, -4, 0.46, 0.72, 1.36)
  m.drum(red, 0, 80.49, -4, 0.36, 0.43, 0.62)
  return m.finish(true, enamel)
}

export function windTurbines(scene) {
  // Share both meshes across the wind farms, with independent rotor pivots.
  const templates = new T.Group()
  const base = makeMast(templates)
  const { blades, tips } = makeRotor(templates)
  const beacons = []
  const turbines = []
  for (const { x, z } of settlements.turbines) {
    const y = height(x, z)
    if (y < 4) continue
    const tower = base.clone()
    const rotor = blades.clone()
    const markers = tips.clone()
    rotor.add(markers)
    tower.add(rotor)
    beacons.push([x, y + 80.86, z - 4, 0xff4334])
    tower.position.set(x, y, z)
    scene.add(tower)
    turbines.push({
      tower,
      spin(time, weather) {
        markers.visible = sunlight.lamps.value > 0.01
        rotor.rotation.z = x * 0.5 + time * 0.34 + (weather?.windTravel ?? 0) * 0.12
      },
    })
  }
  scene.add(lights(beacons))
  return turbines
}
