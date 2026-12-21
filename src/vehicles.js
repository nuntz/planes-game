import { footprint } from './contactShadows.js'
import { model, ink, cream, coral, light } from './models.js'

export { train, localTrain, stackHeight } from './trains.js'

const tire = 0x20202f,
  silver = 0xbbc8cd
const across = Math.PI / 2

export const vehicleLength = (truck) => (truck ? 9.4 : 4.4)

export function automobile(root, paint, truck) {
  const m = model(root)
  const half = vehicleLength(truck) / 2
  footprint(m.group, truck ? 4.6 : 3.7, half * 3.05)
  m.box(tire, 0, truck ? 0.53 : 0.43, 0, truck ? 2.3 : 1.74, 0.29, half * 2)
  if (truck) {
    m.box(paint, 0, 1.83, 3.32, 2.37, 2.36, 2.76)
    m.box(0x233953, 0, 2.37, 3.34, 2.42, 1.02, 2.8)
    m.box(paint, 0, 3.04, 3.32, 2.49, 0.32, 2.89)
    m.box(ink, 0, 1.26, 4.72, 1.38, 0.54, 0.1)
    m.box(cream, 0, 2.2, -1.45, 2.49, 2.95, 6.5)
    m.box(paint, 0, 1.76, -1.45, 2.51, 0.78, 6.51)
    m.box(paint, 0, 3.68, -1.45, 1.05, 0.06, 6.5)
    for (const s of [-1, 1]) {
      m.box(paint, 1.14 * s, 2.28, 4.65, 0.18, 1.36, 0.21)
      m.box(silver, s * 0.19, 2.2, -4.73, 0.07, 2.9, 0.07)
    }
  } else {
    m.box(paint, 0, 0.67, 0, 1.82, 0.64, 4.4)
    m.box(0x1f3f59, 0, 1.18, -0.18, 1.63, 0.62, 2.39)
    // Contrasting roofs and belt lines show the cabin from a banked turn.
    const trim = paint === cream ? coral : cream
    m.box(trim, 0, 1.53, -0.19, 1.71, 0.17, 2)
    m.box(trim, 0, 0.85, 0, 1.85, 0.14, 4.38)
    m.box(0x1f3f59, 0, 1.16, 1, 1.62, 0.71, 0.38, 0, 0, -0.57)
    m.box(paint, 0, 1.22, -0.21, 1.7, 0.57, 0.14)
    m.box(silver, 0, 0.47, 2.21, 1.75, 0.16, 0.1)
  }
  for (const s of [-1, 1]) {
    const r = truck ? 0.51 : 0.32
    for (const z of truck ? [-3.55, -2.32, 3.34] : [-1.38, 1.39]) {
      const x = s * (truck ? 1.08 : 0.79)
      m.drum(tire, x, r, z, r, r, 0.24, 12, across)
      m.drum(silver, x + s * 0.13, r, z, r * 0.54, r * 0.54, 0.04, 8, across)
    }
    const lamp = s * (truck ? 0.92 : 0.65)
    m.box(light, lamp, truck ? 1.21 : 0.76, half, 0.4, 0.23, 0.17)
    m.box('*ff341b', lamp, truck ? 0.95 : 0.78, -half, 0.31, 0.22, 0.17)
  }
  return m.finish(true)
}
