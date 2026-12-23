import { motor, wake } from '../src/audio.js'
import { fleet } from '../src/planes.js'

// Fly the same graph through the whole hangar, including changes between
// engines on the same frame. Allow time for the turbines to settle.
export default async function engines() {
  const rate = 48000, seconds = 3
  const ctx = new OfflineAudioContext(1, (seconds * fleet.length * 3 + 1) * rate, rate)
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
  for (const { name, id, speed, topSpeed, propulsion } of fleet) {
    for (const mode of ['idle', 'cruise', 'boost']) {
      const boost = mode === 'boost'
      const s = { plane: id, time, x: 0, y: 1800, z: 0, roll: 0, bank: 0, boost }
      s.speed = boost ? topSpeed : mode === 'idle' ? 0 : speed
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
