import { navigationLights } from './navigationLights.js'
import { displayPose } from './display.js'
import { wingStation } from './navigation.js'
import { plumeStrength } from './eruption.js'
import { storyWeather, cutaway } from './storyWeather.js'
import { demonstration, radioTarget, revealDuration } from './objectives.js'
import { smoke } from './deliveries.js'
import { vapor } from './vapor.js'
import { openingCamera, radioWaves, shotPose } from './openings.js'
import { flyover } from './formation.js'
import { photoPlanes } from './photoPlanes.js'
import { ringBadges } from './ringSymbols.js'
import { adaptiveQuality } from './quality.js'
import { chaseView, pilotView, flightViews } from './camera.js'
import { cockpit } from './cockpit.js'
import { sunlight, shadowPass, aircraftLayer, sunlit, updateLandingLights } from './lighting.js'
import { exploring, guide, discoveryPosition } from './explore.js'
import { createSights, rainbowRibbon } from './sights.js'
import { floatWake } from './marine.js'
import { createTraffic, services } from './traffic.js'
import { contrail, gateSparks, precisionTarget, ring, slipstream, trail, touchdownMist } from './flightEffects.js'
import { createBurst } from './crash.js'
import * as T from 'three'
import { contactShadows } from './contactShadows.js'
import { edgeBlur, shutterExposure } from './motionBlur.js'
import { condensation, propWash } from './aircraftWeather.js'
import { regionalWeather } from './regionalWeather.js'
import { sprayBows } from './waterfalls.js'
import { colorGrade } from './grade.js'
import { airplane, attachPropellers, attachSurfaces, fleet } from './planes.js'
import { arrivalLights, rainCurtain, trafficLights } from './atmosphere.js'
import { createObstacles } from './obstacles.js'
import { seaReflections } from './reflections.js'
import { landscape } from './land.js'
import { attachGear, playerGear, trafficGear } from './gear.js'
import { zone } from './contracts.js'
import { fields, courseFor, dist, clamp, mix, flightSurface } from './world.js'
import { target, runway, touchdownAge } from './flight.js'
import { aimAtGate, hasRings, sweetSpot } from './racing.js'
import { warmup } from './warmup.js'
import { renderLayers } from './renderLayers.js'

// A free camera can inspect the gear and blades far from the pilot.
function showHardware(plane, pilot, photo) {
  return photo ? plane.children[0].visible : plane.position.distanceToSquared(pilot) < 850 ** 2
}

const v = new T.Vector3()
export function createView(canvas, quality = 'auto', records = {}) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
  })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(56, 1, 0.32, 11500)
  // The shadow, reflection and colour cameras share one scene pose.
  // Render passes must not recursively update the entire world again.
  scene.matrixWorldAutoUpdate = false
  const grade = colorGrade(renderer)
  const auto = adaptiveQuality(matchMedia('(pointer: coarse)').matches)
  function sampleFrame(now) {
    if (quality !== 'auto') return
    if (now == null) auto.reset()
    else if (auto.sample(now)) resize()
  }
  function setQuality(value) {
    quality = value
    auto.reset()
    resize()
  }
  let exporting = false
  function resize() {
    exporting = false
    sunlight.rich.value = quality === 'high' || (quality === 'auto' && auto.high)
    camera.aspect = innerWidth / innerHeight
    const limit = sunlight.rich.value ? 2300000 : 1050000
    renderer.setPixelRatio(
      Math.min(
        sunlight.rich.value ? 1.6 : 1,
        devicePixelRatio,
        Math.sqrt(limit / (innerWidth * innerHeight)),
      ),
    )
    renderer.setSize(innerWidth, innerHeight)
    camera.updateProjectionMatrix()
  }
  resize()
  addEventListener('resize', resize)
  const boats = []
  const land = landscape(scene, boats),
    traffic = createTraffic(),
    burst = createBurst(scene)
  const waves = radioWaves(scene)
  const weatherEffects = storyWeather(scene)
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const signals = navigationLights(scene, reducedMotion)
  const trafficPaint = sunlit(traffic.all[0].children[0].material.clone())
  for (const plane of traffic.all) plane.children[0].material = trafficPaint
  const airTraffic = new T.Group()
  const effects = new T.Group()
  scene.add(airTraffic, effects)
  airTraffic.add(...traffic.all.filter((plane) => !traffic.course.includes(plane)))
  // The nine challengers have deterministic paths, even during a replay seek.
  const challengers = new T.Group()
  challengers.add(...traffic.course)
  scene.add(challengers)
  const formation = flyover(scene)
  let wisp
  const actors = {
    signals: (pose, mission) => signals(pose, mission, camera),
    formation, teamPilot: traffic.teamPilot, roundup: traffic.roundup, leader: traffic.leader,
    // Allocating a mesh consumes randomness also used by the traffic timetable.
    // Leave earlier chapters alone until this subject is actually on camera.
    get smoke() {
      if (!wisp) {
        wisp = vapor(26)
        scene.add(wisp)
      }
      return wisp
    },
  }
  const photos = photoPlanes(scene)
  const sparks = gateSparks(effects)
  const mist = touchdownMist(effects)
  const sights = createSights(scene, boats)
  const rain = rainCurtain(scene)
  const regions = regionalWeather(scene)
  const bows = sprayBows(scene)
  const beacons = trafficLights(airTraffic, traffic.all)
  // Fade traffic into the haze without changing the route.
  const crossings = traffic.planes.map((plane) => {
    const mesh = plane.children[0],
      solid = mesh.material,
      faint = sunlit(solid.clone())
    faint.transparent = true
    return (pilot) => {
      const d = plane.position.distanceToSquared(pilot)
      const fade = 1 - T.MathUtils.smoothstep(d, 3800 ** 2, 6100 ** 2)
      plane.userData.fade = fade
      mesh.material = fade === 1 ? solid : faint
      faint.opacity = fade
      mesh.visible = fade > 0
    }
  })
  const contrails = traffic.planes.map(() => contrail(airTraffic))
  const jetTrail = contrail(effects)
  const badge = ringBadges()
  const targetZone = precisionTarget()
  scene.add(targetZone.mesh)
  const rings = Array.from({ length: 5 }, (_, i) =>
    ['', 'roll', 'boost', 'parcel'].map((action) => {
      const gate = ring(action, !i)
      if (i) gate.children[0].material.opacity = 0.79 - i * 0.16
      if (action) {
        gate.userData.badge = badge(action)
        gate.add(gate.userData.badge)
      }
      return gate
    }),
  )
  for (const g of rings.flat()) scene.add(g)
  const lowGates = [ring('', true), ring('', false)]
  scene.add(...lowGates)
  const markings = new T.Group()
  const paint = new T.MeshBasicMaterial({ color: 0x57ffae })
  const stripe = new T.PlaneGeometry(46, 4)
  for (const z of [zone.near, zone.far]) {
    const bar = new T.Mesh(stripe, paint)
    bar.rotation.x = -Math.PI / 2
    bar.position.z = z
    markings.add(bar)
  }
  scene.add(markings)
  const wingTrails = new T.Group()
  effects.add(wingTrails)
  const ribbons = [rainbowRibbon(wingTrails, -1), rainbowRibbon(wingTrails, 1)]
  const trails = [trail(wingTrails, 0.134, 0.68), trail(wingTrails, 0.134, 0.68)]
  const propellers = traffic.all.map(attachPropellers)
  const teamGear = traffic.roundup.slice(0, 2).map(p => attachGear(p, fleet[p.userData.id]))
  const playerWash = floatWake(effects)
  const cone = condensation()
  const wash = propWash(scene)
  const arrivals = traffic.planes.map((plane, i) => {
    const spec = fleet[services[i].id]
    const gear = services[i].water ? null : attachGear(plane, spec)
    const lamps = arrivalLights(airTraffic, plane)
    const wash = services[i].water ? floatWake(airTraffic) : null
    const shadow = new T.Mesh(
      plane.children[0].geometry,
      new T.MeshBasicMaterial({
        color: 0x142c46,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    )
    airTraffic.add(shadow)
    return (time, pilot, photo) => {
      const { speed, water } = plane.userData
      const { x, y, z } = plane.position
      const near = plane.visible && showHardware(plane, pilot, photo)
      if (gear) gear(near ? trafficGear(pilot.itineraries[i], time) : 0, time, speed)
      wash?.(plane, speed, time)
      const floor = water ? 0.16 : 18.84
      lamps(camera, floor)
      const h = y - floor
      shadow.visible = near && h < 32
      if (shadow.visible) {
        const sun = sunlight.sunDir.value
        shadow.position.set(x - (h * sun.x) / sun.y, floor, z - (h * sun.z) / sun.y)
        shadow.rotation.y = plane.rotation.y
        shadow.scale.copy(plane.scale)
        shadow.scale.y = 0.001
        shadow.material.opacity = 0.18 * (1 - clamp(h / 32)) * (1 - sunlight.night.value * 0.83)
      }
    }
  })
  const rival = new T.Mesh(
    airplane(1, true).children[0].geometry,
    new T.MeshBasicMaterial({
      color: 0xffce30,
      transparent: true,
      opacity: 0.64,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  rival.userData.ghost = true
  rival.userData.id = 1
  scene.add(rival)
  const stream = slipstream(scene)
  const contacts = contactShadows(scene)
  const { layers, footprints, updateLayers } = renderLayers()
  const shadows = shadowPass(renderer, layers, land.projector)
  const reflectSea = seaReflections(renderer, layers)
  const finishes = new WeakMap()
  const warm = warmup(renderer, scene, camera, [
    (s) => sights.warm(s),
    () => ({ group: land.warm(camera.position) }),
  ])
  let cabin,
    livePlane,
    playbackPlane,
    bank = 0,
    angle = 0,
    pose = 1
  function project(point) {
    const a = v.copy(point).applyMatrix4(camera.matrixWorldInverse)
    if (a.z >= -1e-6) return null
    a.applyMatrix4(camera.projectionMatrix)
    return { x: (a.x + 1) * innerWidth * 0.5, y: (1 - a.y) * innerHeight * 0.5 }
  }
  function render(
    s,
    t,
    dt,
    sky,
    finish,
    {
      ready = false,
      mode = 0,
      orbit = 0,
      visited = [],
      crash = null,
      alwaysRainbow,
      trailColor,
      blurEdges = false,
      velocity,
      passes,
      pace,
      lookHeight = 0,
      studio,
      intro, shots,
    },
  ) {
    // Render stills at print resolution without paying the cost in flight.
    // Leave the result on screen until the next draw to avoid a blank frame.
    if (studio?.save && !exporting) {
      const pixels = sunlight.rich.value ? 3686400 : 2073600
      const ratio = Math.min(
        4096 / Math.max(innerWidth, innerHeight),
        Math.sqrt(pixels / (innerWidth * innerHeight)),
      )
      if (ratio > renderer.getPixelRatio()) {
        renderer.setPixelRatio(ratio)
        exporting = true
      }
    } else if (exporting && !studio?.save) resize()
    const replay = studio?.clip
    const lens = studio?.lens
    const photo = studio && !replay
    let player = replay ? playbackPlane : livePlane
    if (livePlane) livePlane.visible = !replay
    if (playbackPlane) playbackPlane.visible = !!replay
    const reliefOpening = intro && s.id === 30
    const iceOpening = intro && s.id === 36
    airTraffic.visible = !replay && !reliefOpening && !iceOpening
    const m = courseFor(s)
    challengers.visible = !!(s.run || m?.flyby)
    if (replay && challengers.visible) traffic.placeCourse(s)
    effects.visible = !lens?.hidePlane && !replay
    if (player?.userData.id !== s.plane || player.userData.livery !== finish) {
      if (player) scene.remove(player)
      player = airplane(s.plane, false, finish)
      if (replay) playbackPlane = player
      else livePlane = player
      player.userData.id = s.plane
      player.canopy = player.getObjectByName('canopy')
      scene.add(player)
      player.gear = attachGear(player, fleet[s.plane])
      player.propellers = attachPropellers(player)
      player.surfaces = attachSurfaces(player)
      player.landingLights = player.children.filter((part) => part.name === 'landing')
      player.traverse((part) => {
        if (!part.isMesh || part.material.transparent) return
        part.layers.enable(aircraftLayer)
        // The hangar preview shares geometry but uses its own lighting.
        if (part.material.isShaderMaterial) return
        if (!finishes.has(part.material)) finishes.set(part.material, sunlit(part.material.clone()))
        part.material = finishes.get(part.material)
      })
    }
    const view = lens?.mode ?? flightViews[mode]
    const reveal = s.phase === 'eruption' && s.reveal < revealDuration
    // Move in for the example only in level flight. Give the pilot the
    // regular view back for every response and any evasive manoeuvre.
    const show = !!(m?.style && m.region.id === 8 && !replay)
    const runwayTeam = show && (m.runway || m.finale && s.phase === 'final') && s.y < 48
    const curtain = m?.finale && s.done && !studio
    const example = m?.figures && !m.judged && !ready && !s.done && !s.spin && !s.arc &&
      Math.abs(s.bank) < .3 && Math.abs(s.pitch) < .2 && s.y > 450 &&
      s.time - s.cueStart >= 1.4 && demonstration(s, m).waiting < 0
    const cinematic = !studio && !crash && (intro || example || reveal || s.phase === 'farewell' || s.phase === 'cargo')
    const inside = view === 'Cockpit' && !crash && !cinematic && !curtain
    player.canopy.visible = !inside
    const flip = crash?.pose.flipLevel !== undefined
    player.visible = (!crash || flip) && !lens?.hidePlane
    if (!studio && (ready || crash)) player.surfaces()
    if (!studio) {
      sparks.update(s, !crash && !ready && !s.done && !reducedMotion.matches)
      mist(s, flip ? crash.age : touchdownAge(s), fleet[s.plane], (!crash || flip) && !reducedMotion.matches)
    }
    const gear = replay
      ? { ...s, altitude: s.y, down: s.travel > 0, time: s.at }
      : studio && s.gear
        ? s.gear
        : playerGear(s)
    const { altitude, pitch } = gear
    if (!studio) pose = intro || s.parked || s.takeoff ? 0 : mix(pose, ready ? 1 : 0, 1 - Math.exp(-dt * 5))
    const sway = replay || inside || (studio && flightViews[mode] === 'Cockpit') ? 0 : pose
    const idle = reducedMotion.matches ? 0 : sway
    const roll = mix(-gear.bank, -0.215, sway) + idle * Math.sin(t * 0.72) * 0.025
    player.position.set(s.x, altitude + idle * 0.09 * Math.sin(t * 3), s.z)
    player.rotation.set(pitch + sway * 0.12, -gear.heading + sway * 0.24, roll, 'YXZ')
    if (flip) {
      // The submerged wheels arrest the nose. Let the tail carry forward
      // over it, then settle upside down while the camera holds on impact.
      const t = reducedMotion.matches ? 1 : clamp(crash.age / 0.86)
      const angle = Math.PI * t * (2 - t)
      const slide = 4 * Math.sin(angle) + 5 * t
      player.position.set(
        s.x + slide * Math.sin(s.heading),
        s.flipLevel + 0.6 + (s.y - s.flipLevel - 0.6) * (1 - t) + 1.25 * Math.sin(angle),
        s.z - slide * Math.cos(s.heading),
      )
      player.rotation.set(pitch * (1 - t) - angle, -s.heading, roll * (1 - t), 'YXZ')
    }
    player.gear?.(gear.travel, gear.time, s.speed, !!(s.parked || s.takeoff))
    const running = !s.parked || s.speed > 0
    const rpm = flip ? 0 : s.parked ? clamp(s.speed / 40) : s.boost ? 1.25 : 1
    player.propellers?.(dt, rpm, true, replay ? s.at : undefined)
    player.children.forEach((c) => {
      if (c.name === 'thrust' || c.name === 'core') c.visible = running
      if (c.name === 'thrust') c.scale.setScalar((s.boost ? 2.9 : 1.42) + 0.08 * Math.sin(47 * t))
      if (c.name === 'core') {
        c.material.color.set(s.boost ? 0xfff1ba : 0xff8b27)
        c.children[0].visible = s.boost
      }
    })
    player.updateMatrixWorld()
    burst(crash, player, reducedMotion.matches)
    if (!studio) {
      jetTrail(player, sky, player.userData.propulsion === 'jet')
      const span = player.userData.span
      const rainbow = !crash && !s.parked && exploring(s) && (alwaysRainbow || s.explore?.rainbow > s.time)
      for (const ribbon of ribbons) ribbon(player, rainbow)
      const frame = fleet[s.plane]
      const speed = T.MathUtils.smoothstep(s.speed, frame.speed + 10, frame.topSpeed)
      const power = s.boost ? 1 : speed * 0.58
      const load = Math.max(Math.abs(s.bank) * 0.55, Math.abs(Math.sin(s.roll / 2)))
      const ink = show && !reducedMotion.matches
      const wake = ink ? .8 : Math.max(power, load * 0.76)
      const length = crash || s.parked || rainbow ? 0 : (ink ? 88 : 12 + 35 * wake) * T.MathUtils.smoothstep(s.speed, 31, 48)
      trails.forEach((fn, i) => fn(player, i ? span : -span, show && !ink ? 0 : length, wake, undefined,
        ink ? trailColor ?? smoke[i ? 3 : 1].color : trailColor, ink ? 5 : 1))
      bank = reducedMotion.matches ? 0 : mix(bank, -s.bank * 0.17, 1 - Math.exp(-4 * dt))
      angle = reducedMotion.matches ? 0 : mix(angle, power * 7, 1 - Math.exp(-4 * dt))
    }
    // Predict the terrain from the actual lenses (including portrait framing)
    // on a scratch pose. The real camera is placed immediately afterwards.
    let pathAhead
    if (shots) {
      const pose = { ...s }
      pathAhead = []
      for (const shot of shots.slice(shots.indexOf(intro.shot))) {
        for (let i = 0; i <= 8; i++) {
          openingCamera(camera, player, gear, pose, shotPose(shot, i / 8, pose))
          pathAhead.push({ ...camera.position, rainFront: shot.rainFront })
        }
      }
    }
    camera.near = inside ? 0.16 : 0.32
    camera.fov = inside ? 72 : 56 + angle
    if (lens) lens.place(camera, player, gear, s, studio.time)
    else if (intro) openingCamera(camera, player, gear, s, intro)
    else if (curtain) {
      // A static two-shot leaves the lower third for the last radio call.
      // Look from Silver's side so the lead wing clears its wheels.
      const silver = displayPose(s, m, 0)
      const sign = Math.cos(s.heading), x = (s.x + silver.x) / 2
      const distance = Math.max(29, 45 / camera.aspect)
      camera.fov = 43
      camera.position.set(x - .39 * distance * sign, 21 + .19 * distance, s.z - distance * sign)
      camera.lookAt(x, 21 - distance * .12, (s.z + silver.z) / 2)
    }
    else if (cinematic) cutaway(camera, s)
    else if (inside) pilotView(camera, player, orbit, lookHeight)
    else chaseView(camera, player, gear, s, view, orbit, lookHeight, bank, crash, reducedMotion.matches)
    if (inside) cabin ??= cockpit(scene)
    cabin?.update(inside && player.visible, camera, player, s)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const trafficTime = s.time + (s.parkedTime || 0)
    // Even at zero pressure the real rim has smoking vents and molten rock.
    const dormant = !!intro && (s.id === 24 || reliefOpening || s.id === 42)
    scene.userData.lava(!dormant)
    const pressure = plumeStrength(records, s, reducedMotion.matches)
    scene.userData.volcano(pressure, reducedMotion.matches, t, dormant)
    if (s.phase === 'eruption') sky = { ...sky, ash: pressure, mist: reveal ? 0 : sky.mist }
    weatherEffects(s, m, reducedMotion.matches, pressure, intro?.shot.rainFront)
    if (wisp) wisp.visible = false
    waves(intro, camera)
    // Place the borrowed night signals before the landscape aims its projector.
    const station = iceOpening && intro.shot.follow
      ? intro.shot.follow.place(actors, intro.time, intro.focus)
      : signals(s, m, camera, studio)
    if (m?.hour != null) sky = { ...sky, station, fog: intro?.shot.fog, steady: reducedMotion.matches }
    const prepareAhead = land(camera, t, sky, s.time, trafficTime, passes, s.run, intro)
    updateLandingLights(player, camera, altitude)
    cone(player, s, sky, !inside && !reducedMotion.matches)
    wash(player, s, !reducedMotion.matches)
    for (const part of player.children) {
      if (part.name === 'navigation') part.material.opacity = 0.16 + 0.84 * sunlight.lamps.value
    }
    sights(lens?.mode === 'Free' ? { ...s, ...camera.position } : s, sky)
    formation(s, sky, lens?.hidePlane, show, reducedMotion.matches, intro)
    const snow = regions(camera, sky, !reducedMotion.matches)
    bows(camera, sky)
    sunlight.shaftRain.value = s.cell || 0
    rain(sky, dt, replay ? s.at : undefined, snow, s.cell)
    let cast
    if (!replay) {
      // Stage the next close-up before shot one. Normal traffic placement
      // below resets these actors before anything is drawn.
      if (shots && intro.shot === shots[0] && shots[1].follow && !iceOpening) {
        traffic.place(s, sky)
        const next = shotPose(shots[1], 0, { ...s })
        const planes = next.shot.follow.place(actors, next.time, next.focus)
        if (planes) photos.prepare(planes, renderer)
      }
      if (!crash && !studio) traffic.place(s, sky)
      if (!iceOpening) cast = intro?.shot.follow?.place(actors, intro.time, intro.focus)
      teamGear.forEach((move, i) => {
        const beside = show && (m.runway || m.finale && !i)
        const hull = traffic.roundup[i].children[0]
        if (beside && runwayTeam) hull.layers.enable(aircraftLayer)
        else hull.layers.disable(aircraftLayer)
        move?.(beside ? gear.travel : 0, gear.time, s.speed, s.parked || s.takeoff)
      })
      for (const fade of crossings) fade(photo ? camera.position : s)
      for (const update of arrivals) update(trafficTime, s, photo)
      if (!studio) playerWash(player, s.afloat ? s.speed : 0, trafficTime, s.waterLevel)
      beacons()
    }
    if (!replay || challengers.visible) propellers.forEach((spin, i) => {
      const other = traffic.all[i]
      if (!spin || !other.visible || (replay && other.parent !== challengers)) return
      const { phase } = other.userData
      spin(
        dt,
        phase === 'parked' ? 0 : phase === 'taxi' ? 0.4 : 1,
        showHardware(other, cast ? camera.position : s, photo),
        replay ? s.at : undefined,
      )
    })
    const gap = pace ? dist(s, pace) : 0
    rival.visible = gap > 12 && gap < 2600
    if (rival.visible) {
      const id = pace.plane ?? 1
      if (rival.userData.id !== id) {
        rival.userData.id = id
        const model = airplane(id, true)
        rival.geometry = model.children[0].geometry
        rival.scale.copy(model.scale)
      }
      rival.material.color.set(pace.plane === undefined ? 0xffce30 : 0x53ffe9)
      rival.material.opacity =
        0.62 * T.MathUtils.smoothstep(gap, 12, 40) * (1 - T.MathUtils.smoothstep(gap, 1700, 2600))
      rival.position.copy(pace)
      rival.rotation.set(pace.pitch, -pace.heading, -pace.bank, 'YXZ')
    }
    stream(studio || crash || inside || ready || cinematic ? 0 : angle / 7)
    const job = s.delivery
    markings.visible = !curtain && !studio && (s.phase === 'final' || s.lesson?.drill === 'final' || (!!job?.id && (!job.leg || job.gate === 2)))
    if (markings.visible) {
      const field = fields[job?.to ?? s.field]
      markings.position.set(field.x, 18.92, field.z)
      markings.rotation.y = Math.cos(s.heading) > 0 ? 0 : Math.PI
    }
    lowGates.forEach((r, i) => {
      const point = m?.style && m.lowPass && (m.runway || s.phase === 'pass')
        ? m.lowPass.markers[s.progress - (m.runway ? 0 : m.route.length) + i] : job?.leg?.markers[job.gate + i]
      r.visible = !studio && !intro && !!point
      if (point) {
        r.position.copy(point)
        r.scale.set(108, 65, 1)
        r.lookAt(camera.position.x, point.y, camera.position.z)
      }
    })
    let active
    const flyby = s.run || m?.flyby
    if (!studio && (!m || flyby)) {
      const inbound = flyby && traffic.course.find((p) => p.position.z < s.z)
      const g = flyby ? inbound?.position : guide(s) || runway(s, visited)
      if (g) {
        const point = discoveryPosition(g, s.time)
        active = { pos: project(point), radius: 6, g: point, d: dist(s, point) }
        if (inbound && !crash && !ready) active.approach = traffic.predict(s, sky, inbound)
      }
    }
    const opening = m?.finale && !s.progress
    const guidance = !opening && m?.sites || m?.wing || m?.figures || s.phase === 'pass' || m?.corridor || radioTarget(s, m) || s.phase === 'chase' || s.phase === 'final'
    if (guidance && !m.figures && s.phase !== 'regroup' && !cinematic && !studio && !s.done) {
      const g = m.wing ? wingStation(s, target(s)).aim : target(s)
      active = { pos: project(g), radius: 26, g, d: dist(s, g) }
    }
    rings.forEach((row, j) => {
      row.forEach((r) => (r.visible = false))
      if ((studio && !lens.rings) || !m || s.done) return
      if (cinematic) return
      if (guidance || flyby) {
        // The remaining plain rings are the translucent preview meshes.
        // Keep them on their old line while the new target takes over.
        const fade = 1 - (s.time - s.phaseStart) / 1.4
        if (j && (s.phase === 'chase' || m.diversion) && fade > 0 && !reducedMotion.matches) {
          const gate = m.route[m.at + j - 1], r = row[0]
          if (!gate) return
          r.visible = true
          r.position.copy(gate)
          r.rotation.set(0, -gate.heading, 0)
          r.scale.setScalar(opening ? 66 : m.radius)
          r.children[0].material.opacity = (0.79 - j * 0.16) * fade
        }
        return
      }
      if (opening && j) return
      if (m.rescue && !s.formation && s.progress + j >= m.radioAt) return
      if (j) row[0].children[0].material.opacity = 0.79 - j * 0.16
      const chase = m.kind === 3,
        tag = m.kind === 1
      if ((chase && j) || (tag && j > 2)) return
      const g = target(s, s.progress + j)
      if (!g) return
      let r = row[g.action === 'roll' ? 1 : g.action === 'boost' ? 2 : g.action === 'parcel' ? 3 : 0]
      r.visible = !chase
      if (r.userData.badge) r.userData.badge.visible = !tag
      if (!j) r.userData.finish.value = (!m.event || s.phase === 'eruption') && !tag && s.progress === m.goal - 1
      r.position.copy(g)
      // Roundup uses proximity. Its marker must stay readable even when the
      // circling aircraft is flying across the pilot's view.
      if (tag) r.lookAt(camera.position)
      else r.rotation.set(0, -g.heading, 0)
      r.scale.setScalar(opening ? 66 : m.radius)
      if (!j && !studio) {
        r.userData.pointers.rotation.z = g.action === 'roll' ? s.time * 1.2 : Math.PI / 4
        let pos = project(g)
        const radius = chase ? 28 : pos ? Math.abs(project({ ...g, y: g.y + m.radius })?.y - pos.y) : 0
        active = { pos, radius, g, d: dist(s, g) }
      }
    })
    targetZone.mesh.visible = false
    if (active && m && !flyby && !ready && !crash && !s.parked && !s.takeoff) {
      if (!guidance && hasRings(m)) {
        const sight = aimAtGate(s, active.g, sky, m.radius)
        const opacity = targetZone.place(active.g, m.radius, active.d, !!sight?.centered)
        if (opacity && active.pos && sight && !sight.centered) {
          // Anchor the arrow to the scoring circle on the predicted side of
          // the miss. Project in the gate plane so oblique approaches and
          // banked cockpit views keep the same alignment as the arcs.
          const error = sight.offset / m.radius
          const edge = project(v.lerpVectors(active.g, sight.point, sweetSpot / error))
          if (edge) active.correction = { edge, error, opacity }
        }
      } else {
        active.aim = project({
          x: s.x + 300 * Math.sin(s.heading) * Math.cos(s.pitch),
          z: s.z - 300 * Math.cos(s.heading) * Math.cos(s.pitch),
          y: s.y + 300 * Math.sin(s.pitch),
        })
      }
    }
    // Project a direction, independent of camera position or zoom distance.
    // Free flight can have no target at all after visiting every airfield.
    const path = velocity && !s.parked && !s.takeoff && project(v.copy(camera.position).add(velocity))
    const focus = lens?.mode === 'Free' ? camera.position : player.position
    const rich = sunlight.rich.value
    const ground = rich ? flightSurface(focus.x, focus.z) : 0
    // Include the high-detail photo models in every secondary view.
    photos.update(photo && camera, cast, intro)
    updateLayers(scene)
    if (!replay && !studio) contrails.forEach((fn, i) => fn(traffic.planes[i], sky))
    // Include the staggered wingmen in the runway shadow map.
    shadows(player.position, exploring(s), sky.dayTime, ground, focus, runwayTeam ? 2.3 : player.scale.x)
    contacts(camera.position, footprints)
    reflectSea(camera, t, !!studio)
    const clouds = land.clouds(renderer, camera, Math.min(80, camera.position.distanceTo(player.position)), layers)
    // Let the GPU start the depth and cloud passes while Three prepares the colour pass.
    renderer.getContext().flush()
    const motion = !reducedMotion.matches && !crash
    const edge =
      rich && motion && blurEdges && !cinematic && !studio && !inside && !ready ? edgeBlur(s, altitude - ground) : 0
    const shutter =
      motion && lens?.shutter ? shutterExposure(studio, s, camera, player, cabin, wingTrails) : null
    const optics = rich && (quality === 'high' || auto.optics)
    grade.update(camera, player, s, sky, dt, { enabled: optics, motion, studio, snow, clouds, inside })
    grade.render(scene, camera, rich, lens, edge, shutter)
    // Only speculative work can overlap the draw. Required tiles are already in the scene.
    renderer.getContext().flush()
    prepareAhead?.()
    if (photo || cast) photos.restore()
    if (pathAhead) land.plan(pathAhead, intro.shot === shots[0])
    if (ready && !studio) warm(s)
    return { active: crash ? undefined : active, path: cinematic ? null : path }
  }
  function pass(s) {
    sparks.emit(s, livePlane, courseFor(s).route[s.progress - 1].action)
  }
  function deflect(input, s, dt) {
    if (s.manual && s.takeoff && !s.afloat) livePlane?.surfaces(input, 0, dt)
    else if (s.parked || s.takeoff) {
      const t = touchdownAge(s)
      const lift = s.takeoff
        ? 0.65 * T.MathUtils.smoothstep(s.speed, 14, 30) * (1 - T.MathUtils.smoothstep(s.speed, 34, 50))
        : 0.53 * (1 - T.MathUtils.smoothstep(t, 0, 0.9))
      const brake = s.takeoff ? 0.42 : T.MathUtils.smoothstep(s.speed, 0, 16)
      livePlane?.surfaces({ lift, brake }, 0, dt)
    } else if (s.arc) {
      livePlane?.surfaces({ lift: s.arc.twist ? 0 : 1 }, s.arc.twist ? 1 : 0, dt)
    } else livePlane?.surfaces(input, s.spin, dt)
  }
  const soundScene = {
    planes: traffic.all,
    boats,
    trains: land.trains,
    right: camera.matrixWorld.elements,
    get strike() {
      return land.strike
    },
  }
  return {
    render,
    setQuality,
    sampleFrame,
    primeOpening(frame) {
      openingCamera(camera, null, null, null, frame)
      land.prime(camera.position, frame.shot.rainFront)
    },
    prepareTerrain: land.work,
    reducedMotion,
    get autoHigh() {
      return auto.high
    },
    pass,
    deflect,
    traffic,
    soundScene,
    obstacles: createObstacles(land.solids, sights),
  }
}
