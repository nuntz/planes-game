import { clamp, dist, height, settlements, TAU } from './world.js'
import { discoveryPosition, landmarks } from './explore.js'
import { airborne, gullColonies } from './reactions.js'
import { plungePools } from './watersheds.js'

const vessel = landmarks.find((p) => p.id === 'ship')
const mill = landmarks.find((p) => p.id === 'mill')
const falls = [
  ...plungePools,
  // Lower shelves of Cloudmill Falls and the east-facing basalt springs.
  { x: mill.x - 52, y: mill.base - 77, z: mill.z + 128 },
  { x: -6908, y: 0, z: -323 },
  { x: -7016, y: 100, z: -331 },
]
const docks = settlements.streets.filter((way) => way.wharf).map((way) => way.wharf)
const spokes = Array.from({ length: 8 }, (_, i) => [Math.cos((i * TAU) / 8), Math.sin((i * TAU) / 8)])

// Look for a sea-level crossing, including when flying just offshore.
// A low altitude alone would put breaking waves throughout the open sea.
export function shoreline(s, ground = height) {
  if (s.y >= 285) return
  const h = ground(s.x, s.z)
  let nearest,
    range = 285
  for (const [dx, dz] of spokes) {
    let prev = h,
      start = 0
    for (const r of [90, 285]) {
      const end = ground(s.x + dx * r, s.z + dz * r)
      if (prev > 0 !== end > 0) {
        const d = start + ((r - start) * prev) / (prev - end)
        if (d < range) {
          range = d
          nearest = { x: s.x + dx * d, y: 0, z: s.z + dz * d }
        }
        break
      }
      if (range <= r) break
      prev = end
      start = r
    }
  }
  return nearest
}

function pan(s, p, right) {
  const lateral = (p.x - s.x) * right[0] + (p.y - s.y) * right[1] + (p.z - s.z) * right[2]
  return (0.87 * lateral) / Math.max(24, dist(s, p))
}

// One voice per family, even in dense towns and formations. Retain the
// last distance only for the same object so switching pilots can't chirp.
export function soundscape() {
  let last = {},
    sampled = -Infinity,
    bolt
  return (s, sky, scene) => {
    const now = s.time + (s.parkedTime || 0)
    const dt = now - sampled
    if (dt < 0) {
      last = {}
      bolt = null
    }
    if (scene.strike) {
      const { x, z } = scene.strike
      const p = { x, y: clamp(s.y, 0, 1200), z }
      bolt = { p, at: now + dist(s, p) / 343 }
    }
    if (dt >= 0 && dt < 0.06) return
    sampled = now
    const voices = {}
    function hear(name, p, range, volume = 1, moving = false) {
      if (!p || !volume || Math.abs(s.x - p.x) >= range || Math.abs(s.z - p.z) >= range) return
      const d = dist(s, p)
      if (d >= range || d >= voices[name]?.distance) return
      const before = last[name]
      const track = moving && before?.p === p && dt > 0 && dt < 0.5
      const closing = track ? (before.distance - d) / dt : 0
      const rate = 343 / (343 - clamp(closing, -145, 100))
      const level = volume * (1 - d / range) ** 1.6
      voices[name] = { level, pan: pan(s, p, scene.right), rate, p, distance: d }
    }
    if (sky.rain > 0) voices.drops = { level: sky.rain, pan: 0, rate: 1 }
    hear('surf', shoreline(s), 285)
    for (const p of falls) hear('falls', p, 455)
    for (const p of gullColonies) hear('gulls', p, 430, (1 - sky.night) * (1 - sky.rain))
    for (const p of settlements.lots) hear('town', p, 230, 1 - 0.85 * sky.night)
    for (const p of docks) hear('port', p, 330)
    // Read the posed hulls, including mirrored harbours and moving cutters.
    // One nearby crew answers for a whole fleet.
    if (!s.run && !s.parked && !s.takeoff && s.y < 130)
      hear('ship', { ...discoveryPosition(vessel, s.time), y: vessel.base + 8 }, 530)
    if (airborne(s) && s.y < 100) {
      for (const boat of scene.boats ?? []) {
        if (!boat.parent.visible) continue
        const m = boat.matrixWorld.elements
        hear('boat', { x: m[12], y: m[13] + 5, z: m[14] }, 370, 1.25)
      }
    }
    for (const name of ['boat', 'ship']) {
      const v = voices[name]
      if (!v) continue
      const ahead = (v.p.x - s.x) * Math.sin(s.heading) - (v.p.z - s.z) * Math.cos(s.heading)
      v.approaching = ahead >= -8 && v.distance < (name === 'boat' ? 155 : 220)
    }
    for (const { visible, userData, position } of scene.planes) {
      if (!visible || userData.ghost || userData.phase === 'parked' || userData.propulsion === 'glider')
        continue
      hear(userData.propulsion, position, 490, userData.phase === 'taxi' ? 0.4 : 1, true)
    }
    for (const { root, steam, position } of scene.trains) {
      if (!root.visible) continue
      const key = steam ? 'steam' : 'diesel'
      hear(key, position, 560, 1, true)
      const train = voices[key]
      if (train?.p !== position) continue
      train.at = { x: position.x, y: position.y, z: position.z }
      if (last[key]?.p === position && dt > 0) {
        const speed = dist(position, last[key].at) / dt
        train.motion = clamp(speed / (steam ? 14 : 18))
      }
    }
    if (bolt && now >= bolt.at) {
      voices.thunder = { level: 1, pan: pan(s, bolt.p, scene.right) * 0.6, rate: 1 }
      bolt = null
    }
    last = voices
    return voices
  }
}
