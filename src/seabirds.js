import * as T from 'three'
import { random, clamp, mix, TAU, flightSurface } from './world.js'
import { gullColonies } from './reactions.js'
import {
  cumulus, wrap, cellRadius, cellStrength, solarHeating, thermalColumn, axisAt, coreFraction, coreLift,
} from './cloudBanks.js'
import { airMotion, glideSink } from './dynamics.js'
import { thermalWisps } from './thermalWisps.js'
export { gullColonies }

const range = 2600
const flockSize = 6
const orbitRadius = 80
const circlingSink = glideSink(32, 0.65)

// Mark a turn a slow sailplane can sustain, even at the outside of
// the flock. Keep the birds clear of the surface and below cloud base.
export function soaringCore(bank, sky, observer, heating = solarHeating(sky)) {
  const dx = wrap(bank.position.x - (observer.x - (sky.driftX ?? 0)))
  const dz = wrap(bank.position.z - (observer.z - (sky.driftZ ?? 0)))
  // Allow one bank radius for wind lean before sampling the ground.
  if (dx * dx + dz * dz > (range + cellRadius(bank)) ** 2) return
  const column = thermalColumn(bank, sky, observer, dx, dz, heating, range)
  if (!column) return
  const { ground, ceiling, lean } = column
  const y = ground + 165 + 44 * bank.phase
  if (y + 170 > ceiling) return
  const axis = axisAt(column, sky, y)
  const distance = Math.hypot(axis.dx, y - observer.y, axis.dz)
  if (distance >= range) return
  const edge = coreFraction(axis, orbitRadius ** 2)
  const margin = coreLift(axis, edge) - circlingSink
  if (edge <= 0 || margin <= 0) return
  const x = observer.x + axis.dx, z = observer.z + axis.dz
  const clearance = y - flightSurface(x, z)
  if (clearance < 130) return
  // During a front a rain shaft can overpower the thermal. Sample the
  // same downdraught as an unshielded glider, only when cells are active.
  if (cellStrength(sky.rain) && airMotion({ x, y, z, shield: 0 }, sky, clearance).y <= circlingSink) return
  const slope = lean / (ceiling - ground)
  // Let the flock ride out short gusts. Invert the lift profile to limit
  // its offset from the instantaneous axis to the spare climbing radius.
  const peak = coreLift(axis, 1)
  const room = axis.width * Math.sqrt(1 - Math.sqrt(circlingSink / peak)) - orbitRadius
  const gustX = (sky.windX ?? 0) - (sky.meanX ?? sky.windX ?? 0)
  const gustZ = (sky.windZ ?? 0) - (sky.meanZ ?? sky.windZ ?? 0)
  const shift = Math.min(slope * (ceiling - y), room / (Math.hypot(gustX, gustZ) || 1))
  return {
    x, y, z, ground, ceiling,
    offsetX: gustX * shift, offsetZ: gustZ * shift,
    slopeX: (sky.windX ?? 0) * slope, slopeZ: (sky.windZ ?? 0) * slope,
    fade: clamp((range - distance) / 700) * clamp(margin / 1.1) ** 0.7,
    strength: axis.strength,
  }
}

// A gust can move the source across a shoreline or ridge in one frame.
// Keep the last orbit while the column dissipates. A returning updraft
// picks up the fade where it left off, even if the batch order changed.
function transitionCore(previous, current, dt) {
  if (dt < 0 || dt > 0.5) return current
  if (!current && !previous) return
  const step = dt / 3.5
  const fade = previous?.fade ?? 0
  const center = current ?? previous
  center.fade = clamp(current?.fade ?? 0, fade - step, fade + step)
  if (center.fade <= 0) return
  if (previous && current) {
    center.strength = clamp(current.strength, previous.strength - step, previous.strength + step)
    // The source may have shifted during a lull. Ease the whole tilted
    // column back onto it, including the flock's correction for gusts.
    const follow = 1 - Math.exp(-3 * dt)
    for (const key of ['x', 'y', 'z', 'ground', 'ceiling', 'slopeX', 'slopeZ', 'offsetX', 'offsetZ'])
      center[key] = mix(previous[key], current[key], follow)
  }
  return center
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
function birdShape(raptor) {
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
    const body = raptor ? 0x442e2b : 0xffffff
    if (raptor) {
      // Broad swept wings with splayed dark primaries and a rust-red fan tail.
      const elbow = [s * 1.7, 0.38, -0.55], aft = [s * 1.6, 0.29, 0.61]
      triangle(body, shoulder, elbow, aft)
      triangle(0x775048, shoulder, aft, back)
      let wrist = elbow
      for (let i = 0; i < 5; i++) {
        const tip = [s * (3.21 - i * i * 0.036), 0.42 - i * 0.06, i * 0.25 - 0.27]
        const notch = [s * (2.69 - i * i * 0.03), 0.34 - i * 0.05, i * 0.24 - 0.19]
        triangle(0x241e2d, wrist, tip, notch)
        triangle(0x342630, wrist, notch, aft)
        wrist = notch
      }
      const tail = [s * 0.59, 0.03, 1.19]
      triangle(0xab5435, back, [0, 0, 0.51], tail)
      triangle(0x853a28, [0, 0, 0.51], [0, 0, 1.36], tail)
    } else {
      const elbow = [s * 1.43, 0.48, -0.42],
        feather = [s * 1.29, 0.39, 0.31]
      const wrist = [s * 2.36, 0.31, 0.17],
        tip = [s * 3, 0.04, 0.66]
      triangle(body, shoulder, elbow, feather)
      triangle(0xe8efff, shoulder, feather, back)
      triangle(0xf4fbff, elbow, wrist, feather)
      triangle(0x243350, feather, wrist, tip)
      triangle(0xe2eef7, back, [0, 0, 1.11], [s * 0.44, 0.05, 1.2])
    }
    for (const y of [-0.19, 0.24]) {
      triangle(body, shoulder, back, [0, y, 0])
      triangle(body, shoulder, [0, y, 0], [0, 0.12, -1.02])
      triangle(body, back, [0, y, 0], [0, 0, 0.92])
    }
    triangle(0xffae23, shoulder, [0, 0.12, -1.3], [0, 0.21, -0.89])
  }
  const shape = new T.BufferGeometry()
  shape.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  shape.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return shape
}

function birdMaterial(ground, raptor) {
  const material = ground.clone()
  if (raptor) {
    material.defines = { ...material.defines, SOARING: 1 }
    material.transparent = true
    material.depthWrite = false
    material.forceSinglePass = true
  }
  material.onBeforeCompile = (shader) => {
    ground.onBeforeCompile(shader)
    shader.vertexShader =
      `attribute float phase; uniform float time;
      #ifdef SOARING
        attribute float visibilityFactor;
        varying float birdOpacity;
      #endif
      ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float span = abs(position.x);
      #ifdef SOARING
        birdOpacity = visibilityFactor;
        float beat = .58*smoothstep(.86,.99,sin(phase+time*.53));
      #else
        float beat = smoothstep(-.14,.66,sin(phase+time*.98));
      #endif
      float stroke = phase+time*(8.8+sin(phase))-.35*span;
      float angle = beat*.64*sin(stroke)+.06*sin(phase+time*2.);
      float arm = span>.6 ? span-.23 : 0.;
      transformed.x += sign(position.x)*arm*(cos(angle)-1.);
      transformed.y += arm*sin(angle);
    `,
      )
    if (raptor)
      shader.fragmentShader = 'varying float birdOpacity;\n' + shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.a *= birdOpacity;',
      )
  }
  return material
}

export function seabirds(scene, ground) {
  const shape = birdShape(false)
  const phases = new T.InstancedBufferAttribute(new Float32Array(13), 1)
  for (let i = 0; i < phases.count; i++) phases.setX(i, i * 4.03)
  shape.setAttribute('phase', phases)
  const material = birdMaterial(ground, false)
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
  const paths = cumulus.map((bank) => {
    const turn = bank.phase < 0.5 ? 1 : -1
    return Array.from({ length: flockSize }, (_, i) => {
      const radius = 38 + rng() * (orbitRadius - 38)
      const speed = 12 + rng() * 5
      return {
        start: rng() * TAU,
        rx: radius, rz: radius * (0.69 + rng() * 0.31),
        rate: turn * speed / radius,
        rise: (i - 2.5) * 12 + 7 * rng(),
        wave: 4 + rng() * 4,
        delay: (i * 0.38) / (flockSize - 1),
        facing: -1,
        bank: turn * Math.atan((speed * speed) / (9.81 * radius)),
      }
    })
  })
  const wisps = thermalWisps(scene)
  const soaring = new T.InstancedMesh(birdShape(true), birdMaterial(ground, true), flockSize * cumulus.length)
  // Keep the same cadence when another bank enters or leaves the batch.
  const beats = new T.InstancedBufferAttribute(new Float32Array(soaring.count), 1)
  const opacity = new T.InstancedBufferAttribute(new Float32Array(soaring.count), 1)
  soaring.geometry.setAttribute('phase', beats)
  soaring.geometry.setAttribute('visibilityFactor', opacity)
  soaring.userData.effect = true
  soaring.frustumCulled = false
  scene.add(soaring)
  const pose = new T.Object3D()
  const centers = new Array(cumulus.length)
  let lastTime = -Infinity, lastPhase, lastSpeed, lastHour
  return (camera, time, weather, now = time, passes, run) => {
    soaring.count = 0
    wisps.reset()
    const heating = !run && solarHeating(weather)
    // A forecast change with the clock stopped starts a fresh scene.
    const cut = time === lastTime &&
      (weather.thermalPhase !== lastPhase || weather.speed !== lastSpeed || weather.hour !== lastHour)
    const dt = cut ? Infinity : time - lastTime
    if (!heating) centers.fill(undefined)
    lastTime = time
    lastPhase = weather.thermalPhase
    lastSpeed = weather.speed
    lastHour = weather.hour
    for (let j = 0; heating && j < cumulus.length; j++) {
      const bank = cumulus[j]
      const current = soaringCore(bank, weather, camera.position, heating)
      const center = transitionCore(centers[j], current, dt)
      centers[j] = center
      if (!center) continue
      wisps.add(center, bank.phase)
      for (const orbit of paths[j]) {
        soar(pose, orbit, 0, time + 25 * bank.phase)
        pose.rotation.z += 0.15 * Math.sin(orbit.start + time * 0.71)
        pose.position.x += center.offsetX + center.slopeX * pose.position.y
        pose.position.z += center.offsetZ + center.slopeZ * pose.position.y
        pose.position.add(center)
        // Preserve a readable wingspan at glide-planning distances.
        const distance = pose.position.distanceTo(camera.position)
        const { x, y, z } = pose.position
        const clearance = clamp((y - flightSurface(x, z) - 35) / 65)
        pose.scale.setScalar(0.61 + distance / 305)
        const fade = T.MathUtils.smoothstep(center.fade, orbit.delay, orbit.delay + 0.62)
        opacity.setX(soaring.count, fade * clearance)
        pose.updateMatrix()
        beats.setX(soaring.count, orbit.start * 4)
        soaring.setMatrixAt(soaring.count++, pose.matrix)
      }
    }
    soaring.visible = soaring.count > 0
    if (soaring.visible) {
      beats.needsUpdate = opacity.needsUpdate = true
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
