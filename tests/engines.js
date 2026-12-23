import { motor, wake } from '../src/audio.js'
import { advance, launch } from '../src/flight.js'
import { fleet } from '../src/planes.js'

function flights() {
  const states = fleet.flatMap(({ id, speed, topSpeed }) => [
    { plane: id, mode: 'idle', speed: 0 },
    { plane: id, mode: 'cruise', speed },
    { plane: id, mode: 'boost', speed: topSpeed, boost: true },
  ])
  // Sample the actual airspeed and throttle reached with the triggers released.
  for (const { name, id } of fleet) {
    if (!['Firefly', 'Typhoon', 'Cyclone'].includes(name)) continue
    for (const manual of [false, true]) {
      for (const lift of [1, 0, -1]) {
        const s = { ...launch(-1, id), manual, y: 1400 }
        for (let i = 0; i < 180; i++) advance(s, { lift }, 1 / 60)
        const path = lift > 0 ? 'climb' : lift < 0 ? 'dive' : 'level'
        states.push({ ...s, mode: (manual ? 'manual ' : 'assisted ') + path })
      }
    }
  }
  return states
}

// Fly the same graph through the whole hangar, including changes between
// engines on the same frame. Allow time for the turbines to settle.
export default async function engines() {
  const rate = 48000, seconds = 3
  const cases = flights()
  const ctx = new OfflineAudioContext(1, (seconds * cases.length + 1) * rate, rate)
  const meter = ctx.createAnalyser()
  meter.fftSize = 32768
  meter.smoothingTimeConstant = 0
  meter.connect(ctx.destination)
  Object.defineProperty(ctx, 'destination', { value: meter })
  const live = window.AudioContext
  window.AudioContext = function () { return ctx }
  try {
    wake()
  } finally {
    window.AudioContext = live
  }

  const scene = { planes: [], trains: [], right: [1, 0, 0] }
  const sky = { rain: 0, night: 0 }
  const bins = new Float32Array(meter.frequencyBinCount)
  const results = []
  let render, time = 0
  for (const { mode, ...state } of cases) {
    const { name, propulsion } = fleet[state.plane]
    const s = { x: 0, y: 1800, z: 0, roll: 0, bank: 0, ...state, time }
    motor(s, true, sky, scene)
    time += seconds
    const pause = ctx.suspend(time)
    if (render) await ctx.resume()
    else render = ctx.startRendering()
    await pause
    meter.getFloatFrequencyData(bins)
    let high = 0, total = 0, peak = 0
    for (let i = 0; i < bins.length; i++) {
      const energy = 10 ** (bins[i] / 10)
      total += energy
      if (i * rate / meter.fftSize > 1100) high += energy
      if (bins[i] > bins[peak]) peak = i
    }
    results.push({ name, propulsion, mode, hz: peak * rate / meter.fftSize, high: high / total })
  }
  await ctx.resume()
  const samples = (await render).getChannelData(0)
  // Include switches in the peak check, but measure level after the fade.
  let peak = 0
  for (const x of samples) peak = Math.max(peak, Math.abs(x))
  results.forEach((row, i) => {
    const end = (i + 1) * seconds * rate
    let power = 0
    for (let j = end - 2 * rate; j < end; j++) power += samples[j] ** 2
    row.db = 10 * Math.log10(power / (2 * rate))
  })
  return { results, peak }
}
