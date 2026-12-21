import SampleWorker from './sampleWorker.js?worker&inline'
import { soundscape } from './soundscape.js'

export function createMixer(ctx, output) {
  const bank = new Map()
  const playing = new Map()
  const cooldown = new Map()
  const gaps = { ship: 22, whistle: 18, horn: 18, gulls: 5 }
  let listen, music, latest

  // Inline the worker in the downloadable HTML as well as the web build.
  // A browser blocking workers can still run the live cockpit synth.
  try {
    const worker = new SampleWorker()
    worker.onmessage = ({ data: { name, samples, sampleRate } }) => {
      const buffer = ctx.createBuffer(1, samples.length, sampleRate)
      buffer.copyToChannel(samples, 0)
      bank.set(name, buffer)
      if (name === music) play(name)
      // The first flight frame can precede synthesis. Start a nearby
      // source as soon as its buffer arrives, even on a slow renderer.
      else if (latest?.[name]) adjust(name, latest[name])
    }
  } catch {}

  function play(name, loop = false) {
    const buffer = bank.get(name)
    if (!buffer) return
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    const pan = ctx.createStereoPanner()
    source.buffer = buffer
    source.loop = loop
    gain.gain.value = loop ? 0 : 1
    source.connect(pan).connect(gain).connect(output)
    const voice = { source, gain: gain.gain, pan: pan.pan }
    playing.set(name, voice)
    source.onended = () => {
      gain.disconnect()
      if (playing.get(name) === voice) playing.delete(name)
    }
    source.start()
    return voice
  }

  function stop(name) {
    const voice = playing.get(name)
    if (!voice) return
    const t = ctx.currentTime
    voice.gain.setTargetAtTime(0, t, 0.024)
    voice.source.stop(t + 0.15)
    playing.delete(name)
  }

  function score(track) {
    if (music === track) return
    stop(music)
    music = track
    if (music) play(music)
  }

  function silence() {
    if (!listen) return
    listen = null
    latest = null
    for (const name of playing.keys()) if (name !== music) stop(name)
  }

  function update(s, sky, scene) {
    listen ??= soundscape()
    const mix = listen(s, sky, scene)
    if (!mix) return
    latest = mix
    for (const train of ['steam', 'diesel']) {
      const v = mix[train]
      if (!v) continue
      // Let wheel beats and exhaust slow to a stop at platforms.
      const motion = v.motion ?? 0
      if (motion > 0.35) mix[train === 'steam' ? 'whistle' : 'horn'] = { ...v }
      v.rate *= 0.45 + 0.55 * motion
      v.level *= motion
    }
    for (const name of playing.keys()) {
      if (name !== music && name !== 'thunder' && !mix[name]) stop(name)
    }
    for (const [name, v] of Object.entries(mix)) adjust(name, v)
  }

  function adjust(name, { level, pan, rate }) {
    const t = ctx.currentTime
    const gap = gaps[name]
    let voice = playing.get(name)
    if (!voice) {
      if (gap && (level < 0.32 || t < cooldown.get(name))) return
      if (level < 0.008) return
      voice = play(name, !gap && name !== 'thunder')
      if (!voice) return
      if (gap) cooldown.set(name, t + gap + Math.random() * 4)
      voice.pan.value = pan
      voice.source.playbackRate.value = rate
      if (!voice.source.loop) voice.gain.value = level
    }
    voice.pan.setTargetAtTime(pan, t, 0.07)
    voice.source.playbackRate.setTargetAtTime(rate, t, 0.06)
    voice.gain.setTargetAtTime(level, t, 0.09)
  }
  return { update, silence, score }
}
