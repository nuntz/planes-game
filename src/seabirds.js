import * as T from 'three'
import { random, clamp, TAU, flightSurface } from './world.js'
import { gullColonies } from './reactions.js'
import {
  cumulus, wrap, cellRadius, cellStrength, solarHeating, thermalCore, coreFraction, coreLift,
} from './cloudBanks.js'
import { airMotion, glideSink } from './dynamics.js'
export { gullColonies }

const range = 2600
const orbitRadius = 80
const circlingSink = glideSink(32, 0.65)

// Mark a turn a slow sailplane can sustain, even at the outside of
// the flock. Keep the birds clear of the surface and below cloud base.
export function soaringCore(bank, sky, observer, heating = solarHeating(sky)) {
  const dx = wrap(bank.position.x - (observer.x - (sky.driftX ?? 0)))
  const dz = wrap(bank.position.z - (observer.z - (sky.driftZ ?? 0)))
  // Allow one bank radius for wind lean before sampling the ground.
  if (dx * dx + dz * dz > (range + cellRadius(bank)) ** 2) return
  const y = 0.45 * bank.base
  const axis = thermalCore(bank, sky, { x: observer.x, y, z: observer.z }, dx, dz, heating, range)
  if (!axis) return
  const distance = Math.hypot(axis.dx, y - observer.y, axis.dz)
  if (distance >= range) return
  const edge = coreFraction(axis, orbitRadius ** 2)
  if (edge <= 0 || coreLift(axis, edge) <= circlingSink) return
  const x = observer.x + axis.dx, z = observer.z + axis.dz
  const clearance = y - flightSurface(x, z)
  if (clearance < 150) return
  // During a front a rain shaft can overpower the thermal. Sample the
  // same downdraught as an unshielded glider, only when cells are active.
  if (cellStrength(sky.rain) && airMotion({ x, y, z, shield: 0 }, sky, clearance).y <= circlingSink) return
  return { x, y, z, distance }
}

// Bend the normal orbit outward and upwards, then ease back onto it.
// Add the derivative to the tangent so the beak follows the escape path.
export function soar(bird, orbit, i, time, pass, now = time) {
  const { rx, rz, rise, wave, rate, facing } = orbit
  const a = orbit.start + rate * time
  let bank = orbit.bank + (facing > 0 ? 0.17 * Math.sin(a) : 0)
  const x = rx * Math.sin(a),
    z = rz * Math.cos(a)
  bird.position.set(x, rise + wave * Math.sin(2 * a), z)
  let vx = rate * rx * Math.cos(a),
    vz = -rate * rz * Math.sin(a)
  let vy = rate * 2 * wave * Math.cos(2 * a)
  const age = now - pass?.at
  const t = age - (i % 5) * 0.073
  if (t > 0 && t < 9) {
    const start = a - rate * age
    const side =
      Math.sign(pass.across + rx * Math.sin(start) * pass.cos + rz * Math.cos(start) * pass.sin) || 1
    const spread = side * (47 + (i % 4) * 9)
    const dx = spread * pass.cos + 18 * pass.sin
    const dz = spread * pass.sin - 18 * pass.cos
    const dy = 22 + (i % 3) * 10
    const interval = t < 2.6 ? 2.6 : -6.4
    const u = t < 2.6 ? t / interval : (t - 9) / interval
    const amount = u * u * (3 - 2 * u),
      speed = (6 * u * (1 - u)) / interval
    bird.position.x += dx * amount
    bird.position.y += dy * amount
    bird.position.z += dz * amount
    vx += dx * speed
    vy += dy * speed
    vz += dz * speed
    bank -= side * speed
  }
  bird.rotation.set(
    -facing * Math.atan2(vy, Math.hypot(vx, vz)),
    Math.atan2(vx * facing, vz * facing),
    bank,
    'YXZ',
  )
}

// The body faces -Z. The black-tipped outer wing flexes a little behind
// the inner wing on each stroke. One instanced draw serves each flock.
export function seabirds(scene, ground) {
  const positions = [],
    colors = []
  function triangle(color, a, b, c) {
    positions.push(...a, ...b, ...c)
    const tint = new T.Color(color)
    for (let i = 0; i < 3; i++) colors.push(tint.r, tint.g, tint.b)
  }
  for (const s of [-1, 1]) {
    const shoulder = [s * 0.23, 0.05, -0.49],
      back = [s * 0.18, 0, 0.48]
    const elbow = [s * 1.43, 0.48, -0.42],
      feather = [s * 1.29, 0.39, 0.31]
    const wrist = [s * 2.36, 0.31, 0.17],
      tip = [s * 3, 0.04, 0.66]
    triangle(0xffffff, shoulder, elbow, feather)
    triangle(0xe8efff, shoulder, feather, back)
    triangle(0xf4fbff, elbow, wrist, feather)
    triangle(0x243350, feather, wrist, tip)
    for (const y of [-0.19, 0.24]) {
      triangle(0xffffff, shoulder, back, [0, y, 0])
      triangle(0xffffff, shoulder, [0, y, 0], [0, 0.12, -1.02])
      triangle(0xffffff, back, [0, y, 0], [0, 0, 0.92])
    }
    triangle(0xffae23, shoulder, [0, 0.12, -1.3], [0, 0.21, -0.89])
    triangle(0xe2eef7, back, [0, 0, 1.11], [s * 0.44, 0.05, 1.2])
  }
  const shape = new T.BufferGeometry()
  shape.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  shape.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const material = ground.clone()
  material.onBeforeCompile = (shader) => {
    ground.onBeforeCompile(shader)
    shader.vertexShader =
      'uniform float time;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float span = abs(position.x);
      float phase = float(gl_InstanceID)*4.03;
      float beat = smoothstep(.0,.72,sin(phase+time*1.17));
      transformed.y += beat*(span-.2)*.34*sin(phase+time*10.-span*.38);
    `,
      )
  }
  const rng = random(298)
  const flocks = gullColonies.map((site) => {
    const birds = new T.InstancedMesh(shape, material, 13)
    birds.position.copy(site)
    birds.userData.effect = true
    birds.boundingSphere = new T.Sphere(new T.Vector3(), 265)
    scene.add(birds)
    const paths = Array.from({ length: birds.count }, () => {
      const start = rng() * TAU,
        radius = site.radius ? 48 + (site.radius - 48) * rng() : 68 + 99 * rng(),
        speed = 13 + 4 * rng()
      return {
        start,
        rx: radius,
        rz: radius,
        rate: speed / radius,
        rise: 47 * rng() - 21,
        wave: 7,
        facing: -1,
        bank: Math.atan((speed * speed) / (9.81 * radius)),
      }
    })
    return { birds, paths, site }
  })
  // Dark, long-winged silhouettes distinguish soaring birds from coastal gulls.
  const paths = Array.from({ length: 6 }, (_, i) => {
    const radius = orbitRadius - (i % 3) * 9
    return {
      start: (i * TAU) / 6,
      rx: radius, rz: radius,
      rate: 0.23, rise: 0, wave: 0, facing: -1, bank: 0.55,
    }
  })
  const plumage = ground.clone()
  plumage.onBeforeCompile = ground.onBeforeCompile
  plumage.color.set(0x392b32)
  const soaring = new T.InstancedMesh(shape, plumage, paths.length * cumulus.length)
  soaring.userData.effect = true
  soaring.frustumCulled = false
  scene.add(soaring)
  const pose = new T.Object3D()
  return (camera, time, weather, now = time, passes, run) => {
    soaring.count = 0
    const heating = !run && solarHeating(weather)
    for (const bank of heating ? cumulus : []) {
      const center = soaringCore(bank, weather, camera.position, heating)
      if (!center) continue
      // Preserve a readable wingspan at glide-planning distances.
      const size = (0.65 + center.distance / 290) * clamp((range - center.distance) / 500)
      for (const orbit of paths) {
        soar(pose, orbit, 0, time + 25 * bank.phase)
        pose.position.add(center)
        pose.scale.setScalar(size)
        pose.updateMatrix()
        soaring.setMatrixAt(soaring.count++, pose.matrix)
      }
    }
    soaring.visible = soaring.count > 0
    if (soaring.visible) {
      soaring.instanceMatrix.clearUpdateRanges()
      soaring.instanceMatrix.addUpdateRange(0, 16 * soaring.count)
      soaring.instanceMatrix.needsUpdate = true
    }
    for (const { birds, paths, site } of flocks) {
      const size =
        clamp((1600 - birds.position.distanceTo(camera.position)) / 660) *
        (1 - weather.night) *
        (1 - weather.rain)
      birds.visible = size > 0.02
      if (!birds.visible) continue
      const pass = passes?.get(site)
      paths.forEach((orbit, i) => {
        soar(pose, orbit, i, time, pass, now)
        pose.scale.setScalar(0.52 * size)
        pose.updateMatrix()
        birds.setMatrixAt(i, pose.matrix)
      })
      birds.instanceMatrix.needsUpdate = true
    }
  }
}
