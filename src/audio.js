import { random, clamp, mix, TAU } from './math.js'
import { language } from './i18n.js'
import { build } from './builds.js'
import { fleet } from './planes.js'
import { topSpeed } from './flight.js'
import { varioTone } from './vario.js'
import { assistedTrim } from './dynamics.js'
import { createMixer } from './mixer.js'

let enabled = true,
  inOpening = false,
  track
let ctx, output, mixer, master, prop, jet, wind, windPan, windTone, rain, airframe, noiseBuffer
let vario
let unavailable = false
export function wake() {
  if (unavailable || !enabled) return
  try {
    initialize()
  } catch {
    // A browser may deny audio access. Steering still needs to work.
    unavailable = true
    ctx = null
  }
}
function initialize() {
  if (!window.AudioContext) return
  if (ctx) {
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume().catch(() => {})
    return
  }
  ctx = new AudioContext()
  output = gain(ctx.destination, 1)
  master = gain(output, 0)
  mixer = createMixer(ctx, output)
  mixer.music?.play(track)

  // Reuse one noise source for the airflow, exhaust rumble and turbine hiss.
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
  const data = noiseBuffer.getChannelData(0)
  const rng = random(817)
  for (let i = 0; i < data.length; i++) data[i] = rng() * 2 - 1
  const noise = ctx.createBufferSource()
  noise.buffer = noiseBuffer
  noise.loop = true
  noise.start()
  windPan = ctx.createStereoPanner()
  windPan.connect(master)
  wind = gain(windPan, 0)
  windTone = filter(wind, 'bandpass', 620)
  noise.connect(windTone)

  airframe = gain(master, 0)
  const rattle = filter(airframe, 'bandpass', 115)
  rattle.Q.value = 2
  noise.connect(rattle)
  rain = gain(master, 0)
  noise.connect(filter(rain, 'highpass', 3200))

  // Pulse the gain on the audio clock, even between slow WebGL frames.
  // The loop subtracts up to one from unity with soft edges to avoid clicks.
  const level = gain(master, 0)
  const gate = gain(level, 1)
  const pulse = ctx.createBufferSource()
  pulse.buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const envelope = pulse.buffer.getChannelData(0)
  for (let i = 0; i < envelope.length; i++)
    envelope[i] = -clamp(12 * Math.sin(TAU * i / envelope.length))
  const depth = gain(gate.gain, 0)
  pulse.connect(depth)
  pulse.loop = true
  pulse.start()
  vario = { pitch: tone(gate, 'sine', 1).pitch, level: level.gain, depth: depth.gain, beats: pulse.playbackRate }

  // A scattering of short, soft-edged noise bursts. Run them on the audio
  // clock so a slow frame can't turn exhaust crackle into continuous static.
  const bursts = ctx.createBufferSource()
  bursts.buffer = ctx.createBuffer(1, data.length, ctx.sampleRate)
  const pops = bursts.buffer.getChannelData(0)
  let decay = 0, sample = 0
  for (let i = 0; i < pops.length; i++) {
    if (rng() < 24 / ctx.sampleRate) decay = 1
    sample += 0.45 * (data[i] - sample)
    pops[i] = sample * decay * (1 - decay) * 4
    decay *= 1 - 240 / ctx.sampleRate
  }
  bursts.loop = true
  bursts.start()

  const propBus = gain(master, 0)
  const beat = gain(propBus, 1)
  const cowling = filter(beat, 'lowpass', 450)
  const blades = filter(propBus, 'lowpass', 180)
  // Alternate strong and weak beats over two firing cycles.
  const lope = ctx.createPeriodicWave([0, 0, 0, 0], [0, 0.45, 1, 0.32])
  prop = {
    level: propBus.gain,
    cutoff: cowling.frequency,
    pulse: tone(beat.gain, lope),
    piston: tone(cowling, 'triangle'),
    twin: tone(cowling, 'triangle'),
    harmonic: tone(cowling, 'sine'),
    sub: tone(cowling, 'triangle'),
    blade: tone(blades, 'sawtooth'),
    edge: blades.frequency,
    exhaust: feed(bursts, beat),
  }

  // Put the intake and the fan behind the same skin as the turbine.
  const jetBus = gain(master, 0)
  const skin = filter(jetBus, 'lowpass', 15000)
  const rumble = filter(skin, 'lowpass', 220)
  const hiss = filter(skin, 'bandpass', 1400)
  const intake = filter(skin, 'bandpass', 180)
  intake.Q.value = 8
  jet = {
    level: jetBus.gain,
    cutoff: skin.frequency,
    roar: feed(noise, rumble),
    hiss: feed(noise, hiss),
    resonance: hiss.frequency,
    width: hiss.Q,
    moan: feed(noise, intake),
    intake: intake.frequency,
    turbine: tone(skin, 'sine'),
    second: tone(skin, 'sine'),
    fan: tone(skin, 'sawtooth'),
    crackle: feed(bursts, skin),
  }
}

function feed(source, output) {
  const volume = gain(output, 0)
  source.connect(volume)
  return volume.gain
}

function gain(output, level) {
  const node = ctx.createGain()
  node.gain.value = level
  node.connect(output)
  return node
}

function filter(output, type, frequency) {
  const node = ctx.createBiquadFilter()
  node.type = type
  node.frequency.value = frequency
  node.Q.value = 0.8
  node.connect(output)
  return node
}

function tone(output, type, level = 0) {
  const node = ctx.createOscillator()
  if (typeof type === 'string') node.type = type
  else node.setPeriodicWave(type)
  if (!level) node.frequency.value = 0
  const volume = gain(output, level)
  node.connect(volume)
  node.start()
  return { pitch: node.frequency, level: volume.gain }
}

// All channels, including already scheduled chimes, pass through one fader.
export function audioMode(on, music, panel) {
  enabled = on
  const takingControl = inOpening && !panel && on && music
  inOpening = panel === 'opening'
  const browsing = ['title', 'main', 'free', 'flightSky', 'tour', 'challenges', 'intro', 'opening', 'hangar', 'album', 'paint', 'deliveries', 'school'].includes(panel)
  const finished = ['complete', 'delivered', 'graduate', 'runResult'].includes(panel)
  track = on && music ? (panel === 'ending' ? panel : finished ? 'finish' : browsing ? 'menu' : null) : null
  if (!ctx) return
  output.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.015)
  // Let the theme recede under the engine as the pilot takes control.
  mixer.music?.play(track, takingControl ? 0.5 : undefined)
  if (!on || panel && panel !== 'opening') quiet()
}

function quiet() {
  master.gain.setTargetAtTime(0, ctx.currentTime, 0.035)
  vario.level.setTargetAtTime(0, ctx.currentTime, 0.01)
  mixer.silence()
}

const voices = []

// Levels are relative to the old engine buses, including the different
// amounts of noise passed by each intake.
const jets = {
  3: { pitch: 1, roar: 4.5, hiss: 1.25, whine: 0.04, cutoff: 16000 },
  7: { pitch: 0.75, roar: 3.6, hiss: 1.65, whine: 0.062, cutoff: 5200 },
  8: { pitch: 1.75, roar: 2.35, hiss: 2.25, whine: 0.13, cutoff: 16000 },
  10: { pitch: 0.63, roar: 3.4, hiss: 1.45, whine: 0.05, cutoff: 1150 },
}

function voice({ name, frame, propulsion }) {
  const spec = build(name, frame)
  // Keep the same slight tuning offset through repaints and fleet reordering.
  let seed = 0
  for (const letter of name) seed = Math.imul(seed, 31) + letter.charCodeAt(0)
  const rng = random(seed)
  const pitch = (0.975 + 0.05 * rng()) / Math.sqrt(spec.length * spec.scale)
  if (propulsion === 'jet') {
    const { intake, rear, twin } = spec
    const jet = jets[frame]
    const mouth = intake === 'round' ? 1.14 : intake === 'root' ? 0.84 : 1
    return {
      ...jet,
      pitch: pitch * jet.pitch,
      resonance: pitch * mouth * (frame === 8 ? 1.45 : 1),
      width: frame === 8 ? 2.6 : 0.8,
      cutoff: rear ? 3000 : jet.cutoff,
      rear, twin, wing: frame === 10, delta: frame === 3,
    }
  }
  const { engine, cylinders, twin, wooden } = spec
  const radial = engine === 'bare' || engine === 'cowl', rotary = engine === 'rotary'
  return {
    idle: pitch * (rotary ? 84 : radial ? 36 : 53),
    range: pitch * (rotary ? 10 : radial ? 52 : 80),
    cutoff: engine === 'cowl' ? 155 : radial ? 340 : rotary ? 430 : 540,
    beat: radial ? 0.68 : rotary ? 0.24 : 0.1,
    piston: (radial ? 0.56 : rotary ? 0.68 : 0.71) * (twin ? 0.93 : 1),
    harmonic: (radial ? 0.16 : rotary ? 0.33 : 0.27) * (0.85 + 0.3 * rng()),
    sub: radial ? 0.42 : 0,
    exhaust: engine === 'bare' ? 0.48 : 0,
    cylinders, twin, wooden, rotary,
  }
}

function enginePower(s, plane, boost) {
  if (s.parked) return 0
  if (s.takeoff) return 0.9
  if (s.manual && s.throttle != null) return 0.55 * Math.sqrt(s.throttle)
  if (!s.speed) return 0
  const cruise = plane.speed / plane.topSpeed
  // Assisted jets spool up as the speed governor adds thrust in a climb.
  // Limit its influence so even a steep dive leaves room to throttle back.
  const trim = plane.propulsion === 'jet' ? 0.12 * Math.tanh(assistedTrim(s, plane) / 4) : 0
  if (boost) return mix(cruise + trim, 1.16, boost)
  return mix(cruise + trim, cruise * 0.35, s.stick?.brake || 0)
}

function propSpeed(s, plane, power, boost) {
  if (s.parked || s.takeoff || !s.speed) return power
  // Slower airflow loads the blades in a climb. A dive can drive the
  // shaft faster without opening the throttle. Reserve part of the boost
  // revs for the airspeed gained as the plane accelerates to top speed.
  const flow = clamp((s.speed - plane.speed) / 18, -1, 1)
  return Math.max(0, power + 0.18 * (flow - boost))
}

function pistons(v, power, rpm, speed, t) {
  // Fade between mixes without restarting oscillators or resetting their phase.
  if (prop.voice !== v) {
    prop.voice = v
    prop.pulse.level.setTargetAtTime(v.beat, t, 0.07)
    prop.piston.level.setTargetAtTime(v.piston, t, 0.07)
    prop.twin.level.setTargetAtTime(v.twin ? 0.25 : 0, t, 0.07)
    prop.harmonic.level.setTargetAtTime(v.harmonic, t, 0.07)
    prop.sub.level.setTargetAtTime(v.sub, t, 0.07)
    prop.exhaust.setTargetAtTime(v.exhaust, t, 0.07)
  }
  const hz = v.idle + v.range * rpm
  const lag = 0.035
  prop.cutoff.setTargetAtTime(v.cutoff * (1 + 1.3 * power), t, lag)
  prop.pulse.pitch.setTargetAtTime(hz / v.cylinders, t, lag)
  prop.piston.pitch.setTargetAtTime(hz, t, lag)
  prop.twin.pitch.setTargetAtTime(hz * 1.005, t, lag)
  prop.harmonic.pitch.setTargetAtTime(hz * 2, t, lag)
  prop.sub.pitch.setTargetAtTime(hz / 2, t, lag)

  // Two wooden blades or three metal ones pass per shaft revolution.
  const blade = hz * (v.wooden ? 4 : 6) / v.cylinders
  const edge = clamp((speed - 0.8) * 5)
  prop.blade.pitch.setTargetAtTime(blade, t, lag)
  prop.blade.level.setTargetAtTime((v.wooden ? 0.18 : 0.25) + edge * 0.09, t, 0.07)
  prop.edge.setTargetAtTime(blade * (v.wooden ? 1.2 : 4) * (1 + edge * 2), t, lag)
}

function turbines(v, power, boost, t) {
  if (jet.voice !== v) {
    jet.voice = v
    jet.cutoff.setTargetAtTime(v.cutoff, t, 0.09)
    jet.roar.setTargetAtTime(v.roar, t, 0.08)
    jet.hiss.setTargetAtTime(v.hiss, t, 0.08)
    jet.width.setTargetAtTime(v.width, t, 0.08)
    jet.moan.setTargetAtTime(v.wing ? 4 : 0, t, 0.08)
    jet.turbine.level.setTargetAtTime(v.whine, t, 0.08)
    jet.second.level.setTargetAtTime(v.whine * (v.twin ? 0.8 : 0.35), t, 0.08)
  }
  const lag = 0.42
  const hz = (280 + 460 * power) * v.pitch
  jet.resonance.setTargetAtTime((750 + 1450 * power) * v.resonance, t, lag)
  jet.turbine.pitch.setTargetAtTime(hz, t, lag)
  jet.second.pitch.setTargetAtTime(hz * (v.twin ? 1.003 : 2.03), t, lag)
  jet.fan.pitch.setTargetAtTime(hz * 0.47, t, lag)
  jet.fan.level.setTargetAtTime(v.twin ? 0.25 * clamp((power - 0.68) * 3) : 0, t, v.twin ? lag : 0.07)
  jet.intake.setTargetAtTime(hz * 0.68, t, lag)
  jet.crackle.setTargetAtTime(v.delta && boost ? 0.95 : 0, t, 0.08)
}

export function motor(s, audible, sky, scene, call, audioVario) {
  if (!ctx) return
  if (!enabled || !audible) return quiet()
  mixer.update(s, sky, scene)
  if (call) mixer.radio(language, call.runway)
  const plane = fleet[s.plane], { propulsion } = plane
  const t = ctx.currentTime
  const running = !s.parked || s.speed > 0
  master.gain.setTargetAtTime(0.05, t, 0.08)
  const load = s.turbulence || 0
  airframe.gain.setTargetAtTime(9 * load, t, 0.045)
  const rush = 1.8 * load + (sky?.speed || 0) * (0.08 + 0.045 * (sky?.surge || 0))
  // The airflow sweeps across the stereo field with the wings and peaks
  // inverted. Tie the envelope to attitude so it pauses with the flight.
  const roll = (1 - Math.cos(s.roll)) * 0.5
  windPan.pan.setTargetAtTime(0.53 * Math.sin(s.roll) + 0.12 * s.bank, t, 0.045)
  windTone.frequency.setTargetAtTime(620 + roll * 970 + (s.boost ? 320 : 0), t, 0.075)
  wind.gain.setTargetAtTime(0.25 + s.speed / 95 + rush + roll * 0.85, t, 0.09)
  rain.gain.setTargetAtTime(sky.rain * 0.21 + (s.cell || 0) ** 3 * 0.68, t, 0.09)

  const cue = audioVario && propulsion === 'glider' && !s.parked && !s.takeoff
    ? varioTone(s.verticalSpeed || 0)
    : null
  vario.level.setTargetAtTime(cue ? 0.19 : 0, t, 0.01)
  if (cue) {
    vario.pitch.setTargetAtTime(cue.pitch, t, 0.025)
    vario.depth.setTargetAtTime(cue.beats ? 1 : 0, t, 0.01)
    if (cue.beats) vario.beats.setTargetAtTime(cue.beats, t, 0.025)
  }

  // Crossfade the buses, keeping the outgoing voice at its last pitch.
  const v = running && propulsion !== 'glider' ? (voices[s.plane] ??= voice(plane)) : null
  const boost = s.boost ? (s.stick?.boost ?? 1) : 0
  const power = enginePower(s, plane, boost)
  let propLevel = 0, jetLevel = 0
  if (v && propulsion === 'prop') {
    propLevel = v.rotary ? 0.7 + power * 0.45 : 0.8 + power * 0.3
    pistons(v, power, propSpeed(s, plane, power, boost), s.speed / plane.topSpeed, t)
  } else if (v) {
    // At high power much of the buried engines' hiss is above the cutoff.
    const trim = v.wing ? 1 + 0.55 * power : v.rear ? 0.94 : 1
    jetLevel = (0.55 + power * 0.65) * trim
    turbines(v, power, s.boost, t)
  }
  prop.level.setTargetAtTime(propLevel, t, 0.07)
  jet.level.setTargetAtTime(jetLevel, t, 0.07)
}

export function sound(notes) {
  if (!ctx || !enabled) return
  notes.forEach((f, i) => {
    const t = ctx.currentTime + i * 0.093,
      o = ctx.createOscillator(),
      g = ctx.createGain()
    o.frequency.value = f
    o.type = 'sine'
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.095, t + 0.016)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.53)
    o.connect(g)
    g.connect(output)
    o.start(t)
    o.stop(t + 0.57)
  })
}

// The last bars of the menu tune for a new postcard or plane. Return false
// when there's no music, so the game can fall back to a chime.
export function unlockSound() {
  if (!ctx || !enabled || !mixer.music) return false
  mixer.music.play(null)
  mixer.music.play('unlock')
  return true
}

export function gateSound(s) {
  if (!ctx || !enabled) return
  // Climb a pentatonic scale on successive centered gates. A short sweep
  // of filtered wind gives faster passes a sharper leading edge.
  const root = [392, 523, 587, 659, 784, 880, 1047][Math.min(6, s.streak || 0)]
  sound(s.streak ? [root, root * 1.25, root * 1.5] : [root, root * 1.5])
  const t = ctx.currentTime
  const source = ctx.createBufferSource()
  source.buffer = noiseBuffer
  const volume = gain(output, 0)
  volume.gain.linearRampToValueAtTime((0.09 * s.speed) / topSpeed, t + 0.055)
  volume.gain.exponentialRampToValueAtTime(0.0001, t + 0.45)
  const rush = filter(volume, 'bandpass', 2200)
  rush.frequency.exponentialRampToValueAtTime(260, t + 0.32)
  source.connect(rush)
  source.start(t)
  source.stop(t + 0.46)
}

export function tyreSound(skid) {
  if (!ctx || !enabled || !skid) return
  const t = ctx.currentTime
  const source = ctx.createBufferSource()
  source.buffer = noiseBuffer
  const volume = gain(output, 0)
  volume.gain.linearRampToValueAtTime(0.32 * Math.abs(skid), t + 0.025)
  volume.gain.exponentialRampToValueAtTime(0.0001, t + 0.48)
  const squeal = filter(volume, 'bandpass', 1700)
  squeal.Q.value = 4
  squeal.frequency.exponentialRampToValueAtTime(430, t + 0.35)
  source.connect(squeal)
  source.start(t)
  source.stop(t + 0.5)
}

export function impactSound(water) {
  if (!ctx || !enabled) return
  mixer.music?.play(null)
  const now = ctx.currentTime
  function burst(delay, attack, duration, level, from, to, type) {
    const t = now + delay
    const source = ctx.createBufferSource()
    source.buffer = noiseBuffer
    const volume = gain(output, 0)
    volume.gain.setValueAtTime(0, t)
    volume.gain.linearRampToValueAtTime(level, t + attack)
    volume.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    const band = filter(volume, type, from)
    band.frequency.setValueAtTime(from, t)
    band.frequency.exponentialRampToValueAtTime(to, t + duration * 0.62)
    source.connect(band)
    source.start(t, delay * 2)
    source.stop(t + duration)
  }
  burst(0, 0.004, 0.31, 0.23, 4200, 380, 'lowpass')
  burst(0.035, 0.043, 1.29, 0.58, 820, 80, 'lowpass')
  if (water) {
    burst(0.05, 0.22, 1.28, 0.29, 780, 4300, 'bandpass')
    burst(0.59, 0.13, 0.74, 0.15, 3600, 900, 'bandpass')
    return
  }
  const bass = ctx.createOscillator()
  bass.frequency.setValueAtTime(144, now)
  bass.frequency.exponentialRampToValueAtTime(37, now + 0.34)
  const boom = gain(output, 0)
  boom.gain.linearRampToValueAtTime(0.21, now + 0.023)
  boom.gain.exponentialRampToValueAtTime(0.0001, now + 1.2)
  bass.connect(boom)
  bass.start(now)
  bass.stop(now + 1.2)
  // Secondary ignition and the lighter crackle of flying fragments.
  burst(0.26, 0.024, 0.88, 0.38, 1700, 155, 'lowpass')
  for (let i = 0; i < 8; i++)
    burst(0.12 + i * 0.092 + 0.03 * Math.cos(i * 4), 0.003, 0.17, 0.09 - i * 0.008, 4600, 720, 'bandpass')
}
