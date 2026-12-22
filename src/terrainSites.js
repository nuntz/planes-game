import { landmarkModel as model, enamel, cream, ink, gold, coral } from './models.js'
import { height, hillSites, mix } from './world.js'
import { windowColor } from './lighting.js'

export function site(root, id) {
  const p = hillSites[id]
  const ground = (x, z) => height(p.x + x, p.z + z) - p.base
  const m = model(root)
  m.group.userData.site = true

  // Short mountain service road between a summit and its lower compound.
  function road(points, width, color) {
    for (let i = 1; i < points.length; i++) {
      const [x, y, z] = points[i - 1],
        [tx, ty, tz] = points[i]
      const a = Math.atan2(tx - x, tz - z),
        length = Math.hypot(tx - x, tz - z)
      const slope = -Math.atan2(ty - y, length),
        d = Math.hypot(length, ty - y)
      m.box(color, (x + tx) / 2, (y + ty) / 2 - 1, (z + tz) / 2, width, 2, d + 2, 0, a, slope)
      for (const s of [-1, 1]) {
        const dx = width * 0.46 * s * Math.cos(a),
          dz = -width * 0.46 * s * Math.sin(a)
        m.beam(cream, [x + dx, y + 0.3, z + dz], [tx + dx, ty + 0.3, tz + dz], 0.2)
      }
      // Brace the mill's high timber trestle where it crosses the ravine.
      const trestle = id === 'mill' && width > 4
      const spans = Math.ceil(length / 16)
      for (let j = 0; j < spans; j++) {
        const u = trestle ? j / spans : (j * 16) / length,
          px = mix(x, tx, u),
          pz = mix(z, tz, u),
          top = mix(y, ty, u) - 1
        const h = Math.max(3, top - ground(px, pz) + 17)
        if (!trestle) {
          m.box(0x73656a, px, top - h / 2, pz, width * 0.71, h, 6, 0, a)
          continue
        }
        m.box(0x653c2b, px, top - 1, pz, width + 1.6, 2.2, 2.5, 0, a)
        for (const side of [-1, 1]) {
          const edge = (k, dy) => [
            mix(x, tx, k / spans) + side * width * 0.4 * Math.cos(a),
            mix(y, ty, k / spans) + dy,
            mix(z, tz, k / spans) - side * width * 0.4 * Math.sin(a),
          ]
          m.beam(0x794225, edge(j, -h - 1), edge(j, 2), 0.8)
          m.beam(cream, edge(j, 2), edge(j + 1, 2), 0.42)
          m.beam(0x603727, edge(j, -2), edge(j + 1, -2), 1)
          if (h > 12) {
            m.beam(0xa36239, edge(j, -12), edge(j + 1, -3), 0.75)
            m.beam(0x834327, edge(j, -3), edge(j + 1, -12), 0.75)
          }
        }
      }
    }
  }
  function lodge(x, y, z, c) {
    m.box(0x647388, x, y - 1.5, z, 33, 3, 23)
    m.rounded(cream, x, y + 6, z, 32, 12, 22, 1.5)
    for (const h of [2, 5.7, 9.4]) m.box(windowColor, x, y + h, z, 32.4, 1.9, 22.3)
    m.rounded(c, x, y + 12, z, 36, 1.14, 26, 0.56)
    for (let j = -4; j <= 4; j++) m.box(cream, x + j * 3.6, y + 6, z, 0.39, 11, 22.6)
    m.box(ink, x, y + 1.29, z + 11.5, 2.6, 2.6, 0.6)
    m.box(c, x, y + 3.12, z + 12, 4.4, 0.27, 2.4)
    m.drum(ink, x + 12, y + 18, z - 6, 0.3, 0.7, 12, 6)
    m.oval('*ff5745', x + 12, y + 24, z - 6, 1, 1, 1)
  }
  return { m, road, path: p.road, lodge, ground }
}

export function tramway(root) {
  const { m, lodge } = site(root, 'castle')
  const [end, y] = hillSites.castle.benches[1]
  lodge(end, y, 0, coral)
  m.box(ink, 75, 8, 0, 52, 4, 25)
  lodge(84, 10, 0, 0x4278ac)
  for (const z of [-9, 9]) {
    m.beam(ink, [98, 8, z], [62, -48, z], 2)
    m.beam(ink, [68, 7, z], [68, -67, z], 1.5)
    m.box(cream, 58, 11, z, 20, 1.4, 1)
  }
  const cable = (s, u) => {
    // Run level out of the station until the whole cabin clears the deck.
    const slope = Math.max(0, (u * 22 - 1) / 21)
    return [mix(108, end - 23, u), mix(25, y + 15, slope) - 12 * Math.sin(slope * Math.PI), s * 7]
  }
  const cars = []
  m.beam(ink, [122, 25, -12], [122, 25, 12], 1)
  for (const s of [-1, 1]) {
    m.beam(ink, [94, 22, s * 7], [94, 25, s * 7], 1)
    m.beam(ink, [end - 9, y + 12, s * 7], [end - 9, y + 15, s * 7], 1)
    m.beam(ink, [94, 25, s * 7], cable(s, 1 / 22), 0.16)
    m.beam(ink, [100, 9, s * 12], [122, 25, s * 12], 0.9)
    m.beam(ink, [end - 9, y + 15, s * 7], cable(s, 1), 0.16)
    m.box(0x708298, 105, 9, s * 7, 10, 2, 10)
    m.box(0x708298, end - 19, y - 1, s * 7, 18, 2, 10)
    for (let i = 1; i < 22; i++) m.beam(ink, cable(s, i / 22), cable(s, (i + 1) / 22), 0.16)
    const cab = model(root)
    cab.group.userData.site = true
    // The hanger still spans the full distance from cable to boarding deck.
    cab.box(ink, 0, 0, 0, 3.5, 0.48, 0.55)
    for (const side of [-1, 1]) cab.beam(ink, [side * 1.5, 0, 0], [0, -11.6, side * 1.35], 0.16)
    cab.rounded(coral, 0, -13.35, 0, 6, 3.3, 3.5, 0.76)
    cab.rounded(windowColor, 0, -13, 0, 6.1, 1.65, 3.56, 0.45)
    cab.rounded(cream, 0, -11.65, 0, 6.32, 0.46, 3.9, 0.23)
    for (const x of [-2.9, 0, 2.9]) cab.box(coral, x, -13, 0, 0.24, 1.9, 3.67)
    cars.push(cab.finish(true, enamel))
  }
  m.finish(true)
  return (t) =>
    cars.forEach((car, i) =>
      car.position.set(...cable(i ? 1 : -1, 0.5 + 0.5 * Math.cos(t * 0.062 + i * Math.PI))),
    )
}
