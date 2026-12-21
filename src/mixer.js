import SampleWorker from './sampleWorker.js?worker&inline'
import { soundscape } from './soundscape.js'

export function createMixer(ctx, output) {
  const bank = new Map()
  const playing = new Map()
  const cooldown = new Map()
  const gaps = { boat: 9, ship: 22, whistle: 18, horn: 18, gulls: 5 }
  let listen, music, latest, answered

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

  // Short eSpeak NG transmissions, band-limited and mixed with squelch.
  // Bundle the clips in both builds and decode only the requested language.
  const calls = import.meta.glob('./radio/*.mp3', { eager: true, query: '?inline', import: 'default' })
  let transmission
  async function radio(language, runway) {
    const key = './radio/' + language + runway + '.mp3'
    transmission = key
    if (!bank.has(key)) {
      try {
        const data = atob(calls[key].split(',')[1])
        const bytes = Uint8Array.from(data, (c) => c.charCodeAt(0))
        bank.set(key, await ctx.decodeAudioData(bytes.buffer))
      } catch {
        return
      }
    }
    if (transmission !== key) return
    stop('radio')
    play('radio', false, bank.get(key))
  }

  function play(name, loop = false, buffer = bank.get(name)) {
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
    transmission = null
    listen = null
    latest = null
    for (const name of playing.keys()) if (name !== music) stop(name)
  }

  function update(s, sky, scene) {
    listen ??= soundscape()
    const mix = listen(s, sky, scene)
    if (!mix) return
    latest = mix
    if (!mix.boat && !mix.ship) answered = false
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
      if (name !== music && name !== 'thunder' && name !== 'radio' && !mix[name]) stop(name)
    }
    for (const [name, v] of Object.entries(mix)) adjust(name, v)
  }

  function adjust(name, { level, pan, rate, approaching }) {
    const t = ctx.currentTime
    const gap = gaps[name]
    let voice = playing.get(name)
    if (!voice) {
      if (approaching !== undefined && (!approaching || answered)) return
      if (gap && (level < 0.32 || t < cooldown.get(name))) return
      if (level < 0.008) return
      voice = play(name, !gap && name !== 'thunder')
      if (!voice) return
      if (approaching) answered = true
      if (gap) cooldown.set(name, t + gap + Math.random() * 4)
      voice.pan.value = pan
      voice.source.playbackRate.value = rate
      if (!voice.source.loop) voice.gain.value = level
    }
    voice.pan.setTargetAtTime(pan, t, 0.07)
    voice.source.playbackRate.setTargetAtTime(rate, t, 0.06)
    voice.gain.setTargetAtTime(level, t, 0.09)
  }
  return { update, silence, score, radio }
}
