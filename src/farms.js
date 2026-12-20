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
    m.box(0xd9af78, 0, -1.1, (setback + 20) / 2, 6.6, 2, setback - 26)
    for (const side of [-1, 1]) m.box(cream, side * 4, 1.4, 24, 1.3, 3.8, 1.3)
    function house(px, pz, w, h) {
      m.box(plaster, px, h / 2, pz, w, h, 14)
      for (const s of [-1, 1]) {
        m.box(tile, px, h + 1.7, pz + s * 4, w + 2, 1.4, 9.6, 0, 0, s * 0.48)
        for (let j = 3; j < w; j += 6) {
          m.box(0x347b77, px - w / 2 + j, h - 3.2, pz + 7.08 * s, 4.2, 3.6, 0.3)
          m.box(windowColor, px - w / 2 + j, h - 3.2, pz + 7.28 * s, 2.4, 3.6, 0.28)
        }
        const end = px + (s * w) / 2
        m.patch(plaster, 1, 1, (u, v) => [end, h + v * 3.8, pz + (u - 0.5) * 14 * (1 - v)])
      }
      m.box(ink, px, 2.4, pz + 7.18, 4, 4.8, 0.48)
      m.box(0xbf6a43, px - w * 0.3, h + 4, pz - 2, 2.5, 6, 2.5)
      m.box(cream, px - w * 0.3, h + 7, pz - 2, 3.1, 0.8, 3.1)
    }
    house(-5, -13, 32, 14)
    house(-13, 12, 18, 9)
    if (i % 2) house(14, 12, 15, 7)
    // Square dovecote with an overhanging pyramidal roof.
    m.box(cream, 16, 12, -10, 12, 24, 12)
    m.box(0xe8ae62, 16, 19, -10, 13, 1, 13)
    for (const s of [-1, 1]) {
      m.box(windowColor, 16, 21.5, -10 + s * 6, 4, 3, 0.3)
      m.box(windowColor, 16 + s * 6, 21.5, -10, 0.3, 3, 4)
    }
    m.put(new T.CylinderGeometry(0, 10.6, 7, 4), tile, 16, 27, -10, 0, Math.PI / 4)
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
