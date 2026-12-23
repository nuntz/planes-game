import { random, clamp, TAU } from './math.js'
import { language } from './i18n.js'
import { fleet } from './planes.js'
import { topSpeed } from './flight.js'
import { varioTone } from './vario.js'
import { canTow } from './dynamics.js'
import { createMixer } from './mixer.js'

let enabled = true,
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
  mixer.score(track)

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
  vario = { pitch: tone(gate, 'sine', 1), level: level.gain, depth: depth.gain, beats: pulse.playbackRate }

  // Modulate the piston harmonics together to give the prop a distinct beat.
  const propBus = gain(master, 0)
  const blades = gain(propBus, 1)
  const cowling = filter(blades, 'lowpass', 450)
  prop = {
    level: propBus.gain,
    cutoff: cowling.frequency,
    pulse: tone(blades.gain, 'sine', 0.35),
    // Keep a strong fundamental through the trough of the exhaust beat.
    // Only the detuned exhaust needs the bright sawtooth harmonics.
    piston: tone(cowling, 'triangle', 0.65),
    exhaust: tone(cowling, 'sawtooth', 0.35),
    harmonic: tone(cowling, 'triangle', 0.28),
  }

  // Broad exhaust noise under a quieter pair of turbine tones.
  const jetBus = gain(master, 0)
  const rumble = filter(gain(jetBus, 3.8), 'lowpass', 220)
  const hiss = filter(gain(jetBus, 1.45), 'bandpass', 1400)
  noise.connect(rumble)
  noise.connect(hiss)
  jet = {
    level: jetBus.gain,
    hiss: hiss.frequency,
    turbine: tone(jetBus, 'sine', 0.065),
    overtone: tone(jetBus, 'sine', 0.026),
  }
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

function tone(output, type, level) {
  const node = ctx.createOscillator()
  node.type = type
  node.connect(gain(output, level))
  node.start()
  return node.frequency
}

// All channels, including already scheduled chimes, pass through one fader.
export function audioMode(on, music, panel) {
  enabled = on
  const browsing = ['map', 'hangar', 'album', 'paint', 'deliveries', 'school'].includes(panel)
  const finished = ['complete', 'delivered', 'graduate', 'runResult'].includes(panel)
  track = on && music ? (finished ? 'finish' : browsing ? 'menu' : null) : null
  if (!ctx) return
  output.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.015)
  mixer.score(track)
  if (!on || panel) quiet()
}

function quiet() {
  master.gain.setTargetAtTime(0, ctx.currentTime, 0.035)
  vario.level.setTargetAtTime(0, ctx.currentTime, 0.01)
  mixer.silence()
}

export function motor(s, audible, sky, scene, call, audioVario) {
  if (!ctx) return
  if (!enabled || !audible) return quiet()
  mixer.update(s, sky, scene)
  if (call) mixer.radio(language, call.runway)
  const { propulsion, frame } = fleet[s.plane]
  const t = ctx.currentTime
  const power = s.manual && !s.parked && !s.takeoff && s.throttle != null
    ? 0.55 * Math.sqrt(s.throttle)
    : s.speed / fleet[s.plane].topSpeed + (s.boost ? 0.16 : 0)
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

  const cue = audioVario && propulsion === 'glider' && !canTow(s) && !s.parked && !s.takeoff
    ? varioTone(s.verticalSpeed || 0)
    : null
  vario.level.setTargetAtTime(cue ? 0.19 : 0, t, 0.01)
  if (cue) {
    vario.pitch.setTargetAtTime(cue.pitch, t, 0.025)
    vario.depth.setTargetAtTime(cue.beats ? 1 : 0, t, 0.01)
    if (cue.beats) vario.beats.setTargetAtTime(cue.beats, t, 0.025)
  }

  // Crossfade the engine buses when changing planes.
  prop.level.setTargetAtTime(running && propulsion === 'prop' ? 0.8 + power * 0.3 : 0, t, 0.07)
  jet.level.setTargetAtTime(running && propulsion === 'jet' ? 0.55 + power * 0.65 : 0, t, 0.07)
  if (propulsion === 'prop') {
    const fundamental = 38 + power * 65 + (frame % 5) * 3
    prop.cutoff.setTargetAtTime(270 + 440 * power, t, 0.12)
    prop.pulse.setTargetAtTime(fundamental / 4, t, 0.09)
    prop.piston.setTargetAtTime(fundamental, t, 0.09)
    prop.exhaust.setTargetAtTime(fundamental * 1.014, t, 0.09)
    prop.harmonic.setTargetAtTime(fundamental * 2, t, 0.09)
  } else if (propulsion === 'jet') {
    const pitch = (280 + 460 * power) * (frame === 7 ? 0.76 : 1)
    jet.hiss.setTargetAtTime(750 + 1450 * power, t, 0.24)
    jet.turbine.setTargetAtTime(pitch, t, 0.36)
    jet.overtone.setTargetAtTime(pitch * 2.03, t, 0.4)
  }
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

export function impactSound() {
  if (!ctx || !enabled) return
  const t = ctx.currentTime,
    source = ctx.createBufferSource()
  source.buffer = noiseBuffer
  const volume = gain(output, 0.24)
  volume.gain.exponentialRampToValueAtTime(0.0001, t + 1.2)
  const rumble = filter(volume, 'lowpass', 2500)
  rumble.frequency.exponentialRampToValueAtTime(95, t + 0.54)
  source.connect(rumble)
  source.start(t)
  source.stop(t + 1.2)
}
