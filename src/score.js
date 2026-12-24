// The menus play two tunes in turn, with a short pause after the first and
// a long silence after both. In the air, only a discovery gets a phrase.
const programs = { menu: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], ending: [5, 6], finish: [12], unlock: [13] }
export const openings = [0, 7]
const pause = 12, rest = 150

export function createScore(ctx, output, worker, opening = 0) {
  let track, request = 0, pending = false
  let queue = []
  // Return to the menu tune at the bar where the player left it.
  let index = opening, offset = 0, saved = { index, offset }

  function load() {
    if (!track || pending || queue.length >= 2 || index >= programs[track].length) return
    pending = true
    worker.postMessage({ part: programs[track][index], request: ++request })
  }

  function accept({ request: id, samples, sampleRate, length, bars }) {
    if (id !== request || !track) return
    pending = false
    const from = bars.findLast((at) => at <= offset) ?? 0
    const at = Math.max(ctx.currentTime + 0.03, queue.at(-1)?.next ?? 0)
    const source = ctx.createBufferSource()
    source.buffer = ctx.createBuffer(samples.length, samples[0].length, sampleRate)
    samples.forEach((data, channel) => source.buffer.copyToChannel(data, channel))
    const fade = ctx.createGain()
    if (from) {
      fade.gain.setValueAtTime(0, at)
      fade.gain.linearRampToValueAtTime(1, at + 0.25)
    }
    source.connect(fade).connect(output)
    source.start(at, from)
    const start = at - from, end = start + length
    const item = { source, fade, index, start, end, next: end }
    queue.push(item)
    source.onended = () => {
      queue = queue.filter((other) => other !== item)
      load()
    }
    offset = 0
    index++
    if (track === 'menu') {
      index %= programs.menu.length
      if (openings.includes(index)) item.next += index === opening ? rest : pause
    }
    load()
  }

  function play(name) {
    if (name === track) return
    const t = ctx.currentTime
    if (track === 'menu') {
      // Parts overlap while the last notes ring. Take the newest one playing.
      const active = queue.findLast((item) => item.start <= t) ?? queue[0]
      if (active) {
        saved = t < active.end
          ? { index: active.index, offset: Math.max(0, t - active.start) }
          : { index: (active.index + 1) % programs.menu.length, offset: 0 }
      }
    }
    for (const { source, fade } of queue) {
      source.onended = null
      fade.gain.cancelScheduledValues(t)
      fade.gain.setTargetAtTime(0, t, 0.09)
      source.stop(t + 0.8)
    }
    queue = []
    pending = false
    request++
    track = name
    ;({ index, offset } = name === 'menu' ? saved : { index: 0, offset: 0 })
    load()
  }
  return { accept, play }
}
