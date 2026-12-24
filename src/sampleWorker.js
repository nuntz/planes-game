import { instruments, sampleRate } from './samples.js'
import { parts, perform } from './band.js'

// Render the music only on demand. Send PCM directly to the audio context.
// Keep the two short cues, which have to answer the game at once.
const cues = new Map()
function cue(part) {
  if (!cues.has(part)) cues.set(part, perform(part))
  return cues.get(part)
}
self.onmessage = ({ data: { request, part } }) => {
  const short = part >= parts.length - 2
  const music = short ? cue(part) : perform(part)
  self.postMessage({ request, ...music }, short ? [] : music.samples.map((data) => data.buffer))
}

for (const [name, render] of Object.entries(instruments)) {
  const samples = render()
  self.postMessage({ name, samples, sampleRate }, [samples.buffer])
}
setTimeout(cue, 4000, parts.length - 1)
setTimeout(cue, 8000, parts.length - 2)
