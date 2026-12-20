import * as T from 'three'
import { routes, nearRoute, roads, regionals, laneWidth } from './routes.js'
import { streetScene } from './streets.js'
import { settlements, nearStreet } from './world.js'
import { rightOfWay, station, localStop } from './ways.js'
import { automobile, train, localTrain, vehicleLength, stackHeight } from './vehicles.js'
import { diversion, returnTrip, shuttle, timetable } from './services.js'
import { sunlight, sunlit } from './lighting.js'
import { cream, gold, coral, blue, teal } from './models.js'

// Keep the pool on the pavement through grades and bends. Only the small
// grid under the headlight changes, and only while the lamps are on.
function headlight(root, route, nose, lane = 0) {
  const road = route.kind === 'road'
  const grid = new T.PlaneGeometry(1, 1, 4, 8)
  const glow = new T.Mesh(
    grid,
    new T.MeshBasicMaterial({
      color: 0xffda88,
      vertexColors: true,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  glow.material.forceSinglePass = true
  glow.frustumCulled = false
  glow.userData.effect = true
  root.add(glow)
  const colors = []
  for (let j = 0; j <= 8; j++)
    for (let i = -2; i <= 2; i++) {
      const strength = (1 - (i * i) / 4) * (1 - j / 8) ** 2 * Math.min(1, j)
      colors.push(strength, strength, strength)
    }
  grid.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const pos = grid.attributes.position
  return (d, way = route, direction = 1) => {
    const power = sunlight.lamps.value
    glow.visible = power > 0.02
    if (!glow.visible) return
    glow.material.opacity = power * 0.62
    for (let j = 0; j <= 8; j++) {
      const p = way.at(d + direction * (nose + Math.sign(nose) * j * (road ? 2 : 3.5)), lane)
      for (let i = -2; i <= 2; i++) {
        const x = i * (0.8 + 0.1 * j)
        pos.setXYZ(j * 5 + i + 2, p.x + x * Math.cos(p.yaw), p.y + 0.115, p.z - x * Math.sin(p.yaw))
      }
    }
    pos.needsUpdate = true
  }
}

// Reconstruct each puff at the stack's earlier position. Flying away and
// returning, or loading a saved flight, leaves no gap in the plume.
function steamTrail(parent, schedule) {
  const count = 22
  const interval = 0.17,
    lifetime = count * interval
  const vapor = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    sunlit(
      new T.MeshLambertMaterial({ flatShading: true, transparent: true, opacity: 0.62, depthWrite: false }),
    ),
    count,
  )
  parent.add(vapor)
  vapor.frustumCulled = false
  vapor.userData.effect = true
  const pose = new T.Object3D(),
    color = new T.Color()
  return (time, sky) => {
    for (let i = 0; i < count; i++) {
      const age = (time + i * interval) % lifetime
      const { way, d } = schedule.trip(time - age)
      const p = way.at(d + 5.6)
      const radius = (0.74 + age * 1.28) * Math.min(1, (lifetime - age) * 0.9)
      pose.position.set(
        p.x + age * (sky.windX + Math.cos(i * 17)),
        p.y + stackHeight + 6 * age,
        p.z + age * (sky.windZ + Math.sin(i * 27)),
      )
      pose.scale.set(radius, radius * 1.18, radius)
      pose.rotation.set(age, i, age * 0.4)
      pose.updateMatrix()
      vapor.setMatrixAt(i, pose.matrix)
      vapor.setColorAt(i, color.setScalar(Math.min(1, 0.34 + age * 0.68)))
    }
    vapor.instanceMatrix.needsUpdate = vapor.instanceColor.needsUpdate = true
  }
}
function place(body, p, direction = 1) {
  body.position.set(p.x, p.y, p.z)
  body.rotation.set(-direction * p.slope, p.yaw + (direction < 0 ? Math.PI : 0), 0, 'YXZ')
}
function railway(root, route) {
  const steam = route.kind === 'steam'
  const local = route.service
  const schedule = local ? shuttle(route) : timetable(route)
  if (local) {
    for (const stop of schedule.stops) localStop(root, route, stop)
  } else station(root, route, schedule.platform)
  const cars = local ? localTrain(root, local.color) : train(root, steam)
  const plume = steam && steamTrail(root, schedule)
  const lamp = headlight(root, route, local ? 28.5 : steam ? 7.5 : 10)
  return (time, sky) => {
    const { d, way = route, sign = 1 } = schedule.trip(time)
    // Fit the rigid car between its two bogies so its wheels follow
    // the rails even when the center of the car cuts across a bend.
    for (const { body, offset, axle } of cars) {
      const front = way.at(d - offset + axle),
        rear = way.at(d - offset - axle)
      body.position.addVectors(front, rear).multiplyScalar(0.5)
      const dx = front.x - rear.x,
        dz = front.z - rear.z
      body.rotation.set(-Math.atan2(front.y - rear.y, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0, 'YXZ')
    }
    if (sky) {
      lamp(d, way, sign)
      if (plume) plume(time, sky)
    }
  }
}
function highway(root, route) {
  if (!route.closed) {
    const loop = returnTrip(route)
    const drivers = [false, true].map((truck) => {
      const car = automobile(root, truck ? teal : gold, truck)
      car.userData.obstacle = truck ? 'Truck' : 'Car'
      const lamp = headlight(root, loop, vehicleLength(truck) / 2)
      return (time, sky) => {
        const d = loop.length * (truck ? 0.86 : 0.36) + time * 10.5
        place(car, loop.at(d))
        if (sky) lamp(d)
      }
    })
    return (time, sky) => drivers.forEach((drive) => drive(time, sky))
  }
  const cape = route.samples[0].x > 0
  const outer = diversion(route)
  // The two cars keep a fixed headway. The delivery truck has the
  // opposite lane to itself, so nobody has to pass on a blind bend.
  const cars = [
    automobile(root, cape ? gold : coral, false),
    automobile(root, cape ? blue : cream, false),
    automobile(root, cape ? coral : teal, true),
  ]
  const start = cape ? 2260 : 1260
  const drivers = cars.map((car, i) => {
    const truck = i === 2
    car.userData.obstacle = truck ? 'Truck' : 'Car'
    const direction = truck ? -1 : 1
    const lane = (-laneWidth / 2) * direction
    const way = truck ? outer : route
    const lamp = headlight(root, way, (direction * vehicleLength(truck)) / 2, lane)
    return (time, sky) => {
      const d = start + (truck ? -44 - 10 * time : 14 * time + i * route.length * 0.48)
      place(car, way.at(d, lane), direction)
      if (sky) lamp(d)
    }
  })
  return (time, sky) => drivers.forEach((drive) => drive(time, sky))
}
export function groundTransport(scene) {
  const lines = [...routes, ...regionals, ...roads, ...settlements.streets].map((route) => {
    const bounds = new T.Box3().setFromPoints(route.samples)
    if (route.branch) bounds.union(new T.Box3().setFromPoints(route.branch.samples))
    if (route.wharf) bounds.expandByScalar(75)
    const local = settlements.streets.includes(route)
    const road = route.kind === 'road'
    let group, move
    function position(time, sky) {
      if (!group) {
        group = new T.Group()
        scene.add(group)
        if (local) {
          group.userData.obstacle = route.kind === 'incline' ? 'Hill railway' : 'Road'
          move = streetScene(group, route)
        } else {
          rightOfWay(group, route).userData.obstacle = road ? 'Road' : 'Railway'
          if (route.branch) rightOfWay(group, route.branch).userData.obstacle = road ? 'Road' : 'Railway'
          move = road ? highway(group, route) : railway(group, route)
        }
      }
      group.visible = true
      move?.(time, sky)
      return group
    }
    return {
      bounds,
      position,
      hide() {
        if (group) group.visible = false
      },
    }
  })
  return {
    update(camera, time, sky) {
      for (const line of lines) {
        if (line.bounds.distanceToPoint(camera) < 2500) line.position(time, sky)
        else line.hide()
      }
    },
    solids(s, sky, visit) {
      if (!nearRoute(s.x, s.z, 35) && !nearStreet(s.x, s.z, 35)) return
      for (const line of lines) {
        if (line.bounds.distanceToPoint(s) > 145) continue
        visit(line.position(s.time + (s.parkedTime || 0)), 'Train')
      }
    },
  }
}
