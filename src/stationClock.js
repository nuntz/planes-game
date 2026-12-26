import { model, ink, gold, coral } from './models.js'

// A pair of dials shares one brass case. Keep the rim and hour marks in
// the building mesh. Only the hands need to turn with the local sky.
export function stationClock(m, x, y, z, size, depth, across = false) {
  const yaw = across ? Math.PI / 2 : 0
  const dx = Math.cos(yaw),
    dz = -Math.sin(yaw)
  function disc(color, radius, offset, n = 32) {
    const r = radius * size
    m.drum(color, x, y, z, r, r, 2 * (depth + offset * size), n, across ? yaw : 0, across ? 0 : Math.PI / 2)
  }
  disc(ink, 1.16, 0.04)
  disc(gold, 1.04, 0.09)
  disc('*fff3ca', 0.91, 0.13)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    const u = 0.74 * Math.sin(a) * size
    m.box(
      ink,
      x + u * dx,
      y + 0.74 * Math.cos(a) * size,
      z + u * dz,
      (i % 3 ? 0.07 : 0.12) * size,
      0.18 * size,
      2 * (depth + 0.15 * size),
      -a,
      yaw,
    )
  }
  disc(coral, 0.13, 0.23, 12)

  function hand(name, length, side) {
    const offset = side * (depth + 0.19 * size)
    const h = model(m.group, x - offset * dz, y, z + offset * dx)
    h.group.name = name + ' hand'
    h.group.rotation.y = yaw
    h.box(ink, 0, (length * size) / 2, 0, 0.11 * size, length * size, 0.05 * size)
    return h.finish()
  }
  const faces = [-1, 1].map((side) => ({
    side,
    short: hand('Hour', 0.48, side),
    long: hand('Minute', 0.73, side),
  }))
  return (hour) => {
    for (const { side, short, long } of faces) {
      short.rotation.z = (-side * hour * Math.PI) / 6
      long.rotation.z = -side * hour * 2 * Math.PI
    }
  }
}
