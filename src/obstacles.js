import * as T from 'three'
import { airplane } from './planes.js'
import { runwayOffset } from './gear.js'
import { Trace } from './traffic.js'

// The scenery builder merges nearby parts into a single draw. Bound short
// runs of triangles in model space so a wing near a railing only tests the
// nearby parts. Streamed tiles release their entries with their geometry.
const batches = new WeakMap()
function blocks(geometry) {
  const positions = geometry.attributes.position
  const cached = batches.get(geometry)
  if (cached?.version === positions.version) return cached.list
  const list = [],
    index = geometry.index
  const count = index ? index.count : positions.count
  const point = new T.Vector3()
  for (const [offset, limit, label] of geometry.userData.solids ?? [[0, count]]) {
    for (let first = offset; first < limit; first += 72) {
      const end = Math.min(first + 72, limit),
        box = new T.Box3()
      for (let i = first; i < end; i++)
        box.expandByPoint(point.fromBufferAttribute(positions, index ? index.getX(i) : i))
      list.push({ box, first, end, label })
    }
  }
  batches.set(geometry, { list, version: positions.version })
  return list
}

const triangle = new T.Triangle()
const closest = new T.Vector3(),
  ray = new T.Ray()
function hitsEdge(a, b, length, r2) {
  return ray.distanceSqToSegment(a, b, closest) <= r2 && closest.distanceToSquared(ray.origin) <= length
}

// A sphere swept over a step makes a capsule. Its closest approach to
// a triangle is at an end, an edge, or where the centre crosses the face.
function touches(start, end, radius) {
  const r2 = radius * radius
  if (
    triangle.closestPointToPoint(start, closest).distanceToSquared(start) <= r2 ||
    triangle.closestPointToPoint(end, closest).distanceToSquared(end) <= r2
  )
    return true
  const length = start.distanceToSquared(end)
  if (!length) return false
  ray.origin.copy(start)
  ray.direction.subVectors(end, start).normalize()
  const { a, b, c } = triangle
  return (
    (ray.intersectTriangle(a, b, c, false, closest) && closest.distanceToSquared(start) <= length) ||
    hitsEdge(a, b, length, r2) ||
    hitsEdge(b, c, length, r2) ||
    hitsEdge(c, a, length, r2)
  )
}

export function createObstacles(...sources) {
  let player,
    trace,
    step = 0,
    hit,
    lastFlight,
    lastTime
  const previous = new WeakMap()
  const path = new T.Box3(),
    bounds = new T.Box3(),
    prior = new T.Box3(),
    local = new T.Box3(),
    face = new T.Box3()
  const inverse = new T.Matrix4(),
    relative = new T.Matrix4(),
    instance = new T.Matrix4()
  const starts = [],
    sweeps = []
  const treeExtent = new T.Vector3(21, 48, 21),
    position = new T.Vector3()
  const read = (v, geo, i, matrix) =>
    v.fromBufferAttribute(geo.attributes.position, geo.index ? geo.index.getX(i) : i).applyMatrix4(matrix)

  function test(geo, matrix, old) {
    if (!geo.boundingBox || geo.attributes.position.version !== 0) geo.computeBoundingBox()
    bounds.copy(geo.boundingBox).applyMatrix4(matrix)
    if (old) bounds.union(prior.copy(geo.boundingBox).applyMatrix4(old))
    if (!bounds.intersectsBox(path)) return false
    // A sail can flatten or flip when the wind changes. Do not extrapolate
    // a sweep through a singular transform.
    const move = old && Math.abs(matrix.determinant() / old.determinant() - 1) < 0.1
    if (move) relative.copy(old).invert().premultiply(matrix)
    bounds.makeEmpty()
    for (let i = 0; i < trace.hull.length; i++) {
      const start = starts[i].copy(trace.start[i])
      // Follow a moving object's reference frame through the step. A
      // rotating blade can sweep across an otherwise stationary wing.
      if (move) start.applyMatrix4(relative)
      const box = sweeps[i]
        .makeEmpty()
        .expandByPoint(start)
        .expandByPoint(trace.end[i])
        .expandByScalar(trace.radiusAt(i))
      bounds.union(box)
    }
    local.copy(bounds).applyMatrix4(inverse.copy(matrix).invert())
    if (!local.intersectsBox(geo.boundingBox)) return false
    for (const { box, first, end, label } of blocks(geo)) {
      if (!box.intersectsBox(local)) continue
      for (let j = first; j < end; j += 3) {
        read(triangle.a, geo, j, matrix)
        read(triangle.b, geo, j + 1, matrix)
        read(triangle.c, geo, j + 2, matrix)
        face.makeEmpty().expandByPoint(triangle.a).expandByPoint(triangle.b).expandByPoint(triangle.c)
        if (!face.intersectsBox(bounds)) continue
        for (let i = 0; i < trace.hull.length; i++) {
          if (face.intersectsBox(sweeps[i]) && touches(starts[i], trace.end[i], trace.radiusAt(i))) {
            hit = label
            return true
          }
        }
      }
    }
    return false
  }

  function meshHit(mesh) {
    const matrix = mesh.matrixWorld,
      geo = mesh.geometry
    if (mesh.isInstancedMesh) {
      // Forest tiles store world-space transforms. Even the widest palm
      // fits within 21 m horizontally and 48 m vertically of its trunk.
      const nearby = prior.copy(path).expandByVector(treeExtent)
      const data = mesh.instanceMatrix.array
      // The draw count can still reflect the previous camera after a respawn.
      for (let i = 0; i < mesh.instanceMatrix.count; i++) {
        const j = 16 * i + 12
        if (!nearby.containsPoint(position.fromArray(data, j))) continue
        mesh.getMatrixAt(i, instance)
        if (test(geo, instance.premultiply(matrix))) return true
      }
      return false
    }
    let frame = previous.get(mesh)
    if (!frame) {
      frame = { pose: new T.Matrix4() }
      previous.set(mesh, frame)
    }
    const old = frame.step === step - 1 && !matrix.equals(frame.pose) ? frame.pose : undefined
    const contact = test(geo, matrix, old)
    frame.pose.copy(matrix)
    frame.step = step
    return contact
  }

  function intersects(part) {
    if (!part.visible || part.userData.effect) return false
    if ((part.isMesh && meshHit(part)) || part.children.some(intersects)) {
      hit ??= part.userData.obstacle
      return true
    }
    return false
  }
  function visit(root, name) {
    if (hit) return
    root.updateWorldMatrix(true, true)
    if (intersects(root)) hit ??= name
  }
  function sample(s) {
    player.position.copy(s)
    player.position.y += runwayOffset(s)
    player.rotation.set(s.pitch, -s.heading, -s.bank - s.roll, 'YXZ')
    trace.sample(player)
    player.position.y = s.y // Keep the flight coordinates for the next continuity check.
  }
  function begin(s) {
    step++
    // A reload, respawn or teleport has no continuous path from the last pose.
    if (lastFlight !== s || lastTime !== s.time || !player.position.equals(s)) step++
    if (player?.userData.id !== s.plane) {
      player = airplane(s.plane, true)
      player.userData.id = s.plane
      trace = new Trace(player)
      trace.radius = Math.max(...trace.hull.map((ball) => ball[3])) * player.scale.x
      for (let i = starts.length; i < trace.hull.length; i++) {
        starts.push(new T.Vector3())
        sweeps.push(new T.Box3())
      }
    }
    sample(s)
  }
  function check(s, sky) {
    sample(s)
    path.makeEmpty()
    for (let i = 0; i < trace.hull.length; i++) path.expandByPoint(trace.start[i]).expandByPoint(trace.end[i])
    path.expandByScalar(trace.radius)
    hit = undefined
    lastFlight = s
    lastTime = s.time
    for (const source of sources) {
      source(s, sky, visit)
      if (hit) return hit
    }
  }
  return { begin, check, terrain: sources.find(source => source.terrain)?.terrain }
}
