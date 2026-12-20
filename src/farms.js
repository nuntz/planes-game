import * as T from 'three'
import { settlements } from './world.js'
import { model, cream, ink } from './models.js'
import { windowColor } from './lighting.js'

export function farmsteads(scene) {
  const farms = settlements.farms.map(({ x, y, z, angle, setback }, i) => {
    const m = model(scene, x, y + 0.18, z)
    m.group.rotation.y = angle
    const tile = [0xda5531, 0xb84e34, 0xe97035][i % 3]
    const plaster = i % 2 ? 0xffd782 : cream
    // Retaining wall and courtyard. The foundation continues into the hill.
    m.box(0xb68868, 0, -14, 0, 54, 27, 48)
    m.box(0xf3cc94, 0, -0.5, 0, 55, 1, 49)
    // Leave a cart entrance between the cypresses, aligned with the lane.
    m.box(0xd9af78, 0, -1.1, (setback + 20) / 2, 4.5, 2, setback - 26)
    for (const side of [-1, 1]) m.box(cream, side * 2.8, 0.98, 24, 0.81, 2.25, 0.81)
    function house(px, pz, w, storeys) {
      const h = storeys * 3.1
      m.box(plaster, px, h / 2, pz, w, h, 10)
      for (const s of [-1, 1]) {
        m.box(tile, px, h + 1.2, pz + s * 2.78, w + 1.3, 0.46, 6.48, 0, 0, s * 0.46)
        for (let floor = 0; floor < storeys; floor++) {
          const y = floor * 3.1 + 1.7
          for (let j = -1; j <= 1; j++) {
            if (!floor && !j && s > 0) continue
            const x = px + j * w * 0.34
            m.box(0x347b77, x, y, pz + 5.04 * s, 2.45, 1.65, 0.14)
            m.box(windowColor, x, y, pz + 5.15 * s, 1.34, 1.59, 0.12)
          }
        }
        const end = px + (s * w) / 2
        m.patch(plaster, 1, 1, (u, v) => [end, h + v * 2.59, pz + (u - 0.5) * 10 * (1 - v)])
      }
      m.box(ink, px, 1.12, pz + 5.12, 1.42, 2.24, 0.26)
      m.box(0xbf6a43, px - w * 0.3, h + 2, pz - 1.6, 1, 3.4, 1)
      m.box(cream, px - w * 0.3, h + 3.78, pz - 1.6, 1.24, 0.24, 1.24)
    }
    house(-5, -13, 22, 2)
    house(-13, 12, 14, 1)
    if (i % 2) house(14, 12, 12, 1)
    // Square dovecote with an overhanging pyramidal roof.
    m.box(cream, 16, 5, -10, 6, 10, 6)
    m.box(0xe8ae62, 16, 8, -10, 6.4, 0.45, 6.4)
    m.box(ink, 16, 1.06, -7, 1.15, 2.12, 0.23)
    for (const s of [-1, 1]) {
      for (const dx of [-1, 0, 1]) {
        m.box(ink, 16 + dx, 9, -10 + s * 3, 0.44, 0.56, 0.18)
        m.box(ink, 16 + s * 3, 9, -10 + dx, 0.18, 0.56, 0.44)
      }
    }
    m.put(new T.CylinderGeometry(0, 5.1, 3.5, 4), tile, 16, 11.62, -10, 0, Math.PI / 4)
    for (let j = 0; j < 5; j++) {
      if (j === 2) continue
      const h = 16 + 4 * Math.sin(j * 2.7 + i)
      m.drum(0x24604b, -24 + j * 11, h * 0.5, 22, 0, 2.7, h, 6)
    }
    return m.finish(true)
  })
  return (s, visit) => {
    for (const site of farms) if (site.position.distanceToSquared(s) < 82 ** 2) visit(site, 'Farmstead')
  }
}
