import { instruments, sampleRate } from './samples.js'
import { remix } from './remix.js'

// Render the score only on demand. Send PCM directly to the audio context.
let renderSection
self.onmessage = ({ data: { request, part } }) => {
  renderSection ??= remix()
  const samples = renderSection(part)
  self.postMessage({ request, part, samples, sampleRate }, samples.map((data) => data.buffer))
}

for (const [name, render] of Object.entries(instruments)) {
  const samples = render()
  self.postMessage({ name, samples, sampleRate }, [samples.buffer])
}
