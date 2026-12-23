import { instruments, sampleRate } from './samples.js'
import { trio } from './trio.js'

// Render the music only on demand. Send PCM directly to the audio context.
let perform
self.onmessage = ({ data: { request, part } }) => {
  perform ??= trio()
  const music = perform(part)
  self.postMessage({ request, sampleRate, ...music }, music.samples.map((data) => data.buffer))
}

for (const [name, render] of Object.entries(instruments)) {
  const samples = render()
  self.postMessage({ name, samples, sampleRate }, [samples.buffer])
}
