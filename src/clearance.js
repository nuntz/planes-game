import * as T from 'three'
import { airplane, fleet, fixedGear } from './planes.js'
import { build } from './builds.js'
import { attachGear, playerGear } from './gear.js'
import { fields, flightSurface, mix, runwaySize, waterLevel } from './world.js'

// Sample both skins so a roll can bring the fin or the upper wing down.
// Keep actual vertices, including the outermost points of thin tips. The
// larger overlapping spheres used for traffic would thicken a flying wing.
const models = new Map()
function contactModel(id) {
  if (models.has(id)) return models.get(id)
  const spec = fleet[id]
  const plane = airplane(id, true)
  plane.rotation.order = 'YXZ'
  const vertices = plane.getObjectByName('skin').geometry.attributes.position
  // The skin is a triangle soup. Share coincident corners to a centimetre.
  const unique = new Map()
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i)
    const key = Math.round(x * 100) + ',' + Math.round(y * 100) + ',' + Math.round(z * 100)
    if (!unique.has(key)) unique.set(key, new T.Vector3(x, y, z))
  }
  const points = [...unique.values()]
  // The player mesh has a longer nose on some types. Include its actual
  // keel and spine stations so a dive meets the water at the nose.
  const { rows, pod, fan } = build(spec.name, spec.frame)
  for (const [z, , top, bottom] of rows) points.push(new T.Vector3(0, bottom, z), new T.Vector3(0, top, z))
  function rim(x, y, z, r) {
    for (let i = 0; i < 32; i++) {
      const a = Math.PI * i / 16
      points.push(new T.Vector3(x + r * Math.cos(a), y + r * Math.sin(a), z))
    }
  }
  // A spinning blade sweeps the entire disc, independent of render rate.
  for (const [x, y, z] of plane.userData.propellers) rim(x, y, z, 1.63 * (x ? 0.88 : 1))
  if (spec.frame === 7) {
    for (const side of [-1, 1]) rim(side * pod.x, pod.y, pod.z, 0.625 * (pod.z ? 1 : fan ?? 1.3))
  }
  const gear = attachGear(plane, spec)
  const tires = plane.getObjectsByProperty('name', 'tire')
  const group = plane.getObjectByName('landing gear')
  const model = { plane, points, gear, tires, group }
  models.set(id, model)
  return model
}

const point = new T.Vector3()
const pavement = 18.68
const halfWidth = runwaySize.width / 2, halfLength = runwaySize.length / 2

const start = new T.Quaternion(), end = new T.Quaternion(), rotation = new T.Euler()
function attitude(q, pose) {
  return q.setFromEuler(rotation.set(pose.pitch, -pose.heading, -pose.bank, 'YXZ'))
}

// Sample fast passes and rolls between ticks. Interpolate the orientation
// on the shortest arc, including when roll wraps or an Immelmann ends.
export function surfaceContact(s, terrain, from) {
  const model = contactModel(s.plane)
  const { plane, gear } = model
  const pose = playerGear(s)
  attitude(end, pose)
  let steps = 1
  if (from) {
    attitude(start, from)
    const distance = Math.hypot(s.x - from.x, s.z - from.z)
    steps = Math.max(1, Math.ceil(distance / 1.5), Math.ceil(start.angleTo(end) / 0.08))
  }
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    if (i === steps) {
      plane.position.set(s.x, pose.altitude, s.z)
      plane.quaternion.copy(end)
    } else {
      plane.position.set(mix(from.x, s.x, t), mix(from.altitude, pose.altitude, t), mix(from.z, s.z, t))
      plane.quaternion.slerpQuaternions(start, end, t)
    }
    gear?.(i === steps ? pose.travel : mix(from.travel, pose.travel, t), pose.time, s.speed, false)
    plane.updateMatrixWorld()
    const hit = contactAt(model, terrain)
    if (hit) {
      hit.depth += plane.position.y - pose.altitude
      return hit
    }
  }
}

// Resolve the deepest contact at the first intersecting pose. A wing can
// be over the beach while the fuselage is over water.
function contactAt({ plane, points, tires, group }, terrain) {
  const centre = plane.position
  const field = fields.find((f) =>
    Math.abs(centre.x - f.x) < halfWidth + 25 && Math.abs(centre.z - f.z) < halfLength + 25
  )
  let depth = -Infinity, runwayWheel = false, level
  function probe(p, tire) {
    const { x, y, z } = p
    const strip = field && Math.abs(x - field.x) <= halfWidth && Math.abs(z - field.z) <= halfLength
    const floor = strip ? pavement : terrain?.(x, z)
    const surface = strip ? pavement : flightSurface(x, z, floor)
    const d = surface - y
    if (d < 0 || d <= depth) return
    depth = d
    runwayWheel = tire && !!strip
    level = strip ? undefined : waterLevel(x, z, floor)
  }
  const fixed = fixedGear(fleet[plane.userData.id])
  for (const p of points) probe(point.copy(p).applyMatrix4(plane.matrixWorld), fixed && p.y < -1.6)
  if (group?.visible) for (const tire of tires) {
    // Project gravity into the wheel plane. Use the unloaded strut position,
    // before the runway animation compresses it under the aircraft's weight.
    const m = tire.matrixWorld.elements
    const radius = tire.userData.radius
    point.set(0, -m[5], -m[9]).setLength(radius).applyMatrix4(tire.matrixWorld)
    probe(point, true)
  }
  if (depth >= 0) return { depth, runwayWheel, level }
}
