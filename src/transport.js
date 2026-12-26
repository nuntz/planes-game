import { vapor } from './vapor.js'
import * as T from 'three'
import { routes, nearRoute, roads, regionals, laneWidth } from './routes.js'
import { streetScene } from './streets.js'
import { settlements, nearStreet } from './world.js'
import { rightOfWay } from './ways.js'
import { station, localStop } from './stations.js'
import { automobile, vehicleLength } from './vehicles.js'
import { train, localTrain, stackHeight, driverRadius } from './trains.js'
import { diversion, returnTrip, shuttle, timetable } from './services.js'
import { sunlight } from './lighting.js'
import { cream, gold, coral, blue, teal } from './models.js'

// Give approaching pilots a view of each platform between the trees.
// Use the timetable locations so a relocated stop keeps its clearing.
export const stationClearings = [
  ...routes.filter((r) => r.kind !== 'road').map((r) => ({ ...r.at(timetable(r).platform), radius: 59 })),
  ...regionals.flatMap((r) => shuttle(r).stops.map((d) => ({ ...r.at(d), radius: 53 }))),
  ...settlements.streets.filter((r) => r.kind === 'incline').flatMap((r) =>
    [0, r.length].map((d) => ({ ...r.at(d), radius: 28 }))),
]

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

// One batch of depth-tested, overlapping discs connects the lenses to
// the pool on the track. Keep it in the leading cab's frame on curves.
function railBeam(root, cars, steam, local) {
  const offsets = steam ? [0] : local ? [-0.77, 0.77] : [-0.65, 0.65]
  const steps = 22
  const beam = vapor(steps + offsets.length)
  beam.name = 'Headlight beam'
  const warm = new T.Color(1, 0.67, 0.29)
  const nose = local ? 9.48 : steam ? 7.62 : 10.19
  const height = local ? 2.01 : steam ? 2.45 : 2.47
  root.add(beam)
  return (sign) => {
    const power = sunlight.lamps.value
    beam.visible = power > 0.02
    if (!beam.visible) return
    const cab = sign > 0 ? cars[0] : cars.at(-1)
    beam.position.copy(cab.body.position)
    beam.quaternion.copy(cab.body.quaternion)
    if (sign < 0) beam.rotateY(Math.PI)
    for (let i = 0; i < offsets.length; i++)
      beam.setPuff(i, offsets[i], height, nose, steam ? 1.65 : 1.14, warm, power * 0.36)
    for (let i = 0; i < steps; i++) {
      const f = i / steps
      beam.setPuff(
        offsets.length + i,
        0,
        height * (1 - f),
        nose + f * 14,
        1.07 + f * 3,
        warm,
        power * 0.089 * (1 - f) ** 2,
      )
    }
    beam.refresh()
  }
}

// Reconstruct each puff at the stack's earlier position. Flying away and
// returning, or loading a saved flight, leaves no gap in the plume.
function steamTrail(parent, schedule) {
  const count = 48,
    interval = 0.09,
    lifetime = count * interval
  const plume = vapor(count + 12),
    color = new T.Color()
  plume.name = 'Steam'
  parent.add(plume)
  return (time, sky) => {
    // Sample the exhaust on a fixed clock, oldest first. The jet retains
    // the engine's forward speed briefly before the wind takes it.
    const now = schedule.trip(time)
    const speed = Math.max(0, (now.distance - schedule.trip(time - 0.1).distance) * 10)
    const power = Math.min(1, speed / 14)
    for (let i = 0; i < count; i++) {
      const tick = Math.floor(time / interval) - (count - i - 1)
      const age = time - tick * interval
      const { way, d } = schedule.trip(tick * interval)
      const drift = 1 - Math.exp(-age * 4)
      const p = way.at(d + 5.6 + speed * age * (1 - drift))
      const curl = Math.sin(tick * 1.74)
      const spread = (1 + power) * age
      const fade = 1 - T.MathUtils.smoothstep(age, lifetime * 0.43, lifetime)
      plume.setPuff(
        i,
        p.x + age * drift * sky.windX + spread * 0.38 * curl,
        p.y + stackHeight + age * (3.35 + power * 1.83) + drift * (1.05 + age * 0.58 * curl),
        p.z + age * drift * sky.windZ + spread * 0.38 * Math.cos(tick * 1.74),
        0.85 + spread * (1.06 + 0.29 * Math.sin(tick * 0.89)),
        color.setScalar(0.4 + 0.55 * drift + curl * 0.17),
        ((0.19 + power * 0.48) * fade) / (1 + age * 0.24),
      )
    }
    // Short, alternating releases at rail height along the cylinders.
    for (let i = 0; i < 12; i++) {
      const side = i % 2 ? 1 : -1
      const age = (time + i * 0.054) % 0.648
      const { way, d, distance } = schedule.trip(time - age)
      const p = way.at(d + 5.65, side * (1.27 + age * 2.45))
      const pulse = 0.5 + 0.5 * side * Math.cos(distance / driverRadius)
      plume.setPuff(
        count + i,
        p.x,
        p.y + 0.58 + age,
        p.z,
        0.39 + age * 1.8,
        color.setScalar(1.2),
        Math.min(1, speed) * pulse * (0.63 - age * 0.96),
      )
    }
    plume.refresh()
  }
}
function place(body, p, direction = 1) {
  body.position.set(p.x, p.y, p.z)
  body.rotation.set(-direction * p.slope, p.yaw + (direction < 0 ? Math.PI : 0), 0, 'YXZ')
}
function railway(root, route, trains) {
  const steam = route.kind === 'steam'
  const local = route.service
  const schedule = local ? shuttle(route) : timetable(route)
  let clock
  if (local) {
    for (const stop of schedule.stops) localStop(root, route, stop)
  } else clock = station(root, route, schedule.platform)
  const cars = local ? localTrain(root, local.color) : train(root, steam)
  trains.push({ root, steam, position: cars[0].body.position })
  const plume = steam && steamTrail(root, schedule)
  const lamp = headlight(root, route, local ? 28.75 : steam ? 7.6 : 10.15)
  const beam = railBeam(root, cars, steam, local)
  return (time, sky) => {
    const { d, way = route, sign = 1, distance = d } = schedule.trip(time)
    // Fit the rigid car between its two bogies so its wheels follow
    // the rails even when the center of the car cuts across a bend.
    for (const { body, offset, axle, drive } of cars) {
      const front = way.at(d - offset + axle),
        rear = way.at(d - offset - axle)
      body.position.addVectors(front, rear).multiplyScalar(0.5)
      const dx = front.x - rear.x,
        dz = front.z - rear.z
      body.rotation.set(-Math.atan2(front.y - rear.y, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0, 'YXZ')
      drive?.(distance, sign)
    }
    if (sky) {
      if (sky.hour != null) clock?.(sky.hour)
      lamp(d, way, sign)
      beam(sign)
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
  const trains = []
  const lines = [...routes, ...regionals, ...roads, ...settlements.streets].map((route) => {
    const bounds = new T.Box3().setFromPoints(route.samples)
    if (route.branch) bounds.union(new T.Box3().setFromPoints(route.branch.samples))
    if (route.wharf) bounds.expandByScalar(75)
    const local = settlements.streets.includes(route)
    const road = route.kind === 'road'
    let group, move
    function build() {
      if (!group) {
        group = new T.Group()
        group.visible = false
        scene.add(group)
        if (local) {
          group.userData.obstacle = route.kind === 'incline' ? 'Hill railway' : 'Road'
          move = streetScene(group, route)
        } else {
          rightOfWay(group, route).userData.obstacle = road ? 'Road' : 'Railway'
          if (route.branch) rightOfWay(group, route.branch).userData.obstacle = road ? 'Road' : 'Railway'
          move = road ? highway(group, route) : railway(group, route, trains)
        }
      }
      return group
    }
    function position(time, sky) {
      build().visible = true
      move?.(time, sky)
      return group
    }
    return {
      bounds,
      position,
      // Trains join the sound mix as soon as they exist. Leave those until
      // the camera is close enough to hear them.
      get waiting() {
        return local && !group
      },
      build,
      hide() {
        if (group) group.visible = false
      },
    }
  })
  return {
    trains,
    // Keep future routes hidden (and trains silent) until position runs.
    prepare(path) {
      for (const camera of path) {
        for (const line of lines) if (line.bounds.distanceToPoint(camera) < 2500) line.build()
      }
    },
    // Build the nearest missing village street, still hidden.
    warm(camera) {
      const away = (line) => line.bounds.distanceToPoint(camera)
      const [line] = lines.filter((line) => line.waiting).sort((a, b) => away(a) - away(b))
      if (!line) return
      const group = line.build()
      group.visible = false
      return group
    },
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
