import { instruments, sampleRate } from './samples.js'

// Build once per session, away from the render loop. Transfer the PCM
// directly, then release the worker and its synthesis scratch space.
for (const [name, render] of Object.entries(instruments)) {
  const samples = render()
  self.postMessage({ name, samples, sampleRate }, [samples.buffer])
}
self.close()
