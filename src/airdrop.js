import * as T from 'three'
import { model, enamel, cream, ink, gold, coral, light } from './models.js'
import { vapor } from './vapor.js'
import { TAU, clamp } from './math.js'

// One set of meshes for all the drops. Keep the lifting straps on the
// pallet when the rigging goes slack at touchdown.
export function supplyModels() {
  const root = new T.Group()
  const crate = model(root)
  crate.rounded(0xd47a27, 0, 0, 0, 4.6, 3.1, 3.8, .2)
  crate.box(ink, 0, -1.62, 0, 4.85, .25, 4)
  for (const side of [-1, 1]) {
    crate.box(gold, 0, side * 1.34, 0, 4.74, .32, 3.94)
    crate.box(ink, side * 1.58, 0, 0, .36, 3.25, 4.02)
    crate.box(ink, 0, 0, side * 1.25, 4.82, 3.24, .35)
    for (const end of [-1, 1]) {
      crate.box(cream, side * 1.58, .6, end * 2.02, .47, .45, .08)
      crate.box(cream, side * 2.42, .6, end * 1.25, .08, .45, .47)
    }
    crate.box(cream, 0, 0, side * 1.91, 1.6, 1.5, .05)
    crate.box(ink, 0, 0, side * 1.95, .36, 1.1, .05)
    crate.box(ink, 0, 0, side * 1.95, 1.1, .36, .05)
  }

  // Twelve fabric gores bulge between the lines. Leave a spill vent in
  // the crown and scallop the hem where the suspension lines pull tight.
  const chute = model(root)
  function canopy(u, v) {
    const angle = TAU * (u + 1 / 24), arch = 1.45 * v
    const billow = Math.sin(TAU * u * 6) ** 2
    const radius = (6.4 + .42 * billow) * Math.cos(arch)
    return [radius * Math.sin(angle), 7.4 + 4.5 * Math.sin(arch) + billow * (.47 - .35 * v), radius * Math.cos(angle)]
  }
  chute.panels(72, 12, canopy, (i, j) => {
    if (j === 0 || j === 11) return 0xd43c1e
    return Math.floor(i / 6) % 3 ? 0xff531e : cream
  })
  for (let i = 0; i < 12; i++) {
    const u = i / 12
    const end = canopy(u, 0)
    chute.beam(cream, [Math.sign(end[0]) * 1.58, 1.5, Math.sign(end[2]) * 1.25], end, .052)
  }
  return { crate: crate.finish(false, enamel), chute: chute.finish(false, enamel) }
}

export function supplyDrop(root, models) {
  const load = models.crate.clone(), rig = models.chute.clone()
  root.add(load)
  load.add(rig)
  return (drop, time, still) => {
    const age = drop && (time - drop.time) / drop.duration
    load.visible = !!drop && age <= 1.5
    if (!load.visible) return
    // Let the aircraft clear the pack before the canopy opens.
    const t = clamp(age)
    const open = T.MathUtils.smoothstep(time - drop.time, .24, .8)
    load.position.lerpVectors(drop.start, drop.end, 1 - (1 - t) ** 5)
    load.position.y = T.MathUtils.lerp(drop.start.y - 3, drop.end.y + 1.75, t ** 1.35)
    load.rotation.z = still ? 0 : .16 * Math.sin(10 * t) * (1 - t)
    rig.visible = age < 1 && open > 0
    rig.scale.set(.25 + .75 * open, open, .25 + .75 * open)
    rig.position.y = 1.5 * (1 - open)
  }
}

// A working pontoon with a clear centre, deck markings and lit corners.
export function pontoon(root) {
  const m = model(root)
  m.box(ink, 0, .25, 0, 40, 2.7, 31)
  m.box(0x667e90, 0, 1.7, 0, 40.2, .5, 31.2)
  m.box(cream, 0, 2, 0, 17, .1, 4)
  m.box(cream, 0, 2, 0, 4, .11, 17)
  m.ring(gold, 0, 2, 0, 10.7, .22, Math.PI / 2)
  for (const side of [-1, 1]) {
    m.box(gold, 0, 2, side * 14.8, 40, .15, .5)
    m.box(coral, 0, 1, side * 15.55, 40, .48, .1)
    for (const end of [-1, 1]) {
      const x = end * 16, z = side * 8
      m.box(coral, x, 3.35, z, 4.4, 2.8, 7)
      m.box(cream, x, 4.8, z, 4.6, .3, 7.2)
      for (const d of [-1, 1]) {
        m.box(ink, x + d * 1.6, 3.4, z, .25, 3, 7.2)
        m.box(ink, x + d * 1.6, 5, z, .25, .12, 7.2)
        m.drum(ink, x + d * 2, .6, side * 15.8, .65, .65, 2.6)
      }
      m.drum(gold, x, 2.7, side * 14, .3, .45, 1.5)
      m.drum(light, x, 3.8, side * 14, .5, .5, .8)
    }
  }
  return m.finish(false, enamel)
}

// A signal rocket trails red smoke down to the deck. Sample the wisps
// and embers by age so a paused scene or a replay needs no particle state.
export function distressFlare(root) {
  const plume = vapor(60)
  root.add(plume)
  const red = new T.Color(0xff3717), ember = new T.Color(0xffaf39)
  const smoke = new T.Color(), ash = new T.Color(0x9c9bab)
  return (time, radius) => {
    plume.visible = radius > 0
    if (!radius) return
    for (let i = 0; i < 32; i++) {
      const a = (i / 32 + time * .072) % 1
      const x = a * (-9 + 1.6 * Math.sin(17 * a + time))
      smoke.copy(red).lerp(ash, Math.sqrt(a))
      plume.setPuff(i, x, 32 - 30 * a, Math.sin(a * 14 + time) * a,
        1 + a * 3, smoke, .69 * (1 - a))
    }
    for (let i = 32; i < 58; i++) {
      const a = (i * .618 + time * .8) % 1
      plume.setPuff(i, Math.sin(i * 19) * a * 4, 32 - 11 * a * a, Math.cos(i * 19) * a * 4,
        .18, ember, 1 - a * a)
    }
    plume.setPuff(58, 0, 32, 0, radius * 8, red, .26)
    plume.setPuff(59, 0, 32, 0, radius * 3, red, .68)
    plume.refresh()
  }
}
