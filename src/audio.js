let ctx, engine, master, filtered
let unavailable = false
export function wake() {
  if (unavailable) return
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
  master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)
  filtered = ctx.createBiquadFilter()
  filtered.type = 'lowpass'
  filtered.frequency.value = 220
  filtered.connect(master)
  engine = [1, 1.017, 2.02].map((ratio) => {
    const o = ctx.createOscillator()
    o.type = 'sawtooth'
    o.connect(filtered)
    o.start()
    return { o, ratio }
  })
  const n = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const data = n.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const wind = ctx.createBufferSource()
  wind.buffer = n
  wind.loop = true
  wind.connect(filtered)
  wind.start()
}
export function motor(s, audible) {
  if (!ctx) return
  const t = ctx.currentTime
  master.gain.setTargetAtTime(audible ? 0.028 : 0, t, 0.1)
  filtered.frequency.setTargetAtTime(160 + 3 * s.speed + (s.boost ? 270 : 0), t, 0.2)
  for (let { o, ratio } of engine)
    o.frequency.setTargetAtTime((32 + s.speed * 0.65 + (s.plane % 5) * 3) * ratio, t, 0.09)
}
export function sound(notes) {
  if (!ctx) return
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
    g.connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.57)
  })
}
