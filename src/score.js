import { clamp } from './math.js'

// The worker renders four bars at a time. Schedule one section ahead so
// even a very slow frame can't pull the layers apart or delay the downbeat.
export function createScore(ctx, output, worker) {
  const bus = ctx.createGain()
  const duck = ctx.createGain()
  bus.connect(duck).connect(output)
  const layers = Array.from({ length: 4 }, () => {
    const gain = ctx.createGain()
    gain.connect(bus)
    return gain
  })
  const [, hook, drums, shimmer] = layers
  // Leave the bass and kick in the centre. Only the melody and the top
  // of the chords throw echoes to the sides.
  function echo(source, seconds, side, level) {
    const delay = ctx.createDelay()
    const pan = ctx.createStereoPanner()
    const send = ctx.createGain()
    delay.delayTime.value = seconds
    pan.pan.value = side
    send.gain.value = level
    source.connect(delay).connect(send).connect(pan).connect(bus)
  }
  echo(hook, 0.3375, -0.83, 0.33)
  echo(hook, 0.675, 0.83, 0.17)
  echo(shimmer, 0.018, 0.74, 0.58)
  echo(shimmer, 0.225, -0.74, 0.29)

  let track, request = 0, index = 0, offset = 0
  let pending = false, duckUntil = 0
  let queue = []
  function load() {
    if (!track || pending || queue.length >= 2) return
    pending = true
    worker.postMessage({ part: track === 'finish' ? -1 : index, request: ++request })
  }
  function accept({ request: id, part, samples, sampleRate }) {
    if (id !== request) return
    pending = false
    const at = Math.max(ctx.currentTime + 0.025, queue.at(-1)?.end || 0)
    const from = part < 0 ? 0 : offset
    const sources = samples.map((data, i) => {
      const source = ctx.createBufferSource()
      source.buffer = ctx.createBuffer(1, data.length, sampleRate)
      source.buffer.copyToChannel(data, 0)
      const fade = ctx.createGain()
      if (!queue.length) {
        fade.gain.setValueAtTime(0, at)
        fade.gain.linearRampToValueAtTime(1, at + (from ? 0.09 : 0.008))
      }
      source.connect(fade).connect(layers[i])
      source.start(at, from)
      return { source, fade }
    })
    const start = at - from
    queue.push({ sources, part, start, end: start + sources[0].source.buffer.duration })
    sources[0].source.onended = () => {
      queue.shift()
      if (part >= 0) load()
    }
    if (part >= 0) {
      index = part + 1
      offset = 0
      load()
    }
  }

  function mix(s, sky, glider) {
    const race = s.run || s.id >= 0
    const push = s.boost || s.drafting || s.near ? 1 : clamp((s.streak || 0) / 4)
    const drive = (race ? 0.91 : s.delivery ? 0.56 : 0.24) + push * 0.54
    const t = ctx.currentTime
    const level = s.parked || s.lesson || s.stalled ? 0.24 : glider ? 0.46 : race ? 1.1 : 0.82
    bus.gain.setTargetAtTime(level, t, 0.18)
    hook.gain.setTargetAtTime(race ? 1 : 0.78, t, 0.29)
    drums.gain.setTargetAtTime(drive * (1 - sky.night * 0.25), t, 0.17)
    shimmer.gain.setTargetAtTime(0.22 + drive * 0.71 + push * 0.39 + sky.night * 0.29, t, 0.12)
  }

  function play(name) {
    if (name === track) return
    const t = ctx.currentTime
    const change = !name || !track || name === 'finish' || track === 'finish'
    track = name
    if (change) {
      const active = queue.find((item) => item.end > t)
      if (active && active.part >= 0) {
        index = active.part
        offset = Math.max(0, t - active.start)
      }
      for (const item of queue) {
        for (const { source, fade } of item.sources) {
          source.onended = null
          fade.gain.cancelScheduledValues(t)
          fade.gain.setTargetAtTime(0, t, 0.016)
          source.stop(t + 0.08)
        }
      }
      queue = []
      pending = false
      request++
      duckUntil = 0
      if (!name) bus.gain.setTargetAtTime(0, t, 0.016)
      duck.gain.cancelScheduledValues(t)
      duck.gain.setTargetAtTime(1, t, 0.065)
      load()
    }
    if (name === 'menu' || name === 'finish') {
      const win = name === 'finish'
      bus.gain.setTargetAtTime(win ? 1.25 : 0.86, t, 0.055)
      hook.gain.setTargetAtTime(1, t, 0.08)
      drums.gain.setTargetAtTime(win ? 0.93 : 0.44, t, 0.08)
      shimmer.gain.setTargetAtTime(win ? 1.1 : 0.47, t, 0.08)
    }
  }

  function dip(seconds) {
    const t = ctx.currentTime
    if (track !== 'flight' || t + seconds < duckUntil) return
    duckUntil = t + seconds
    duck.gain.cancelScheduledValues(t)
    duck.gain.setTargetAtTime(seconds > 1 ? 0.22 : 0.56, t, 0.022)
    duck.gain.setTargetAtTime(1, t + seconds, 0.21)
  }
  return { accept, play, mix, dip }
}
