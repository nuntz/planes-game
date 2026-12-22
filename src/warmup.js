import * as T from 'three'

// Landmarks and their shaders used to be built on first approach, which held
// up the frame. Use the wait before takeoff instead, one model at a time so
// the idling aircraft keeps moving. Anything still missing is built on
// approach as before.
const interval = 6

export function warmup(renderer, scene, camera, sources) {
  // Programs depend on whether the result goes to the screen or a buffer.
  const offscreen = new T.WebGLRenderTarget(1, 1)
  const waiting = [...sources]
  let frame = 0
  function compile(group) {
    const target = renderer.getRenderTarget()
    renderer.setRenderTarget(offscreen)
    renderer.compile(group, camera, scene)
    renderer.setRenderTarget(target)
  }
  return (s) => {
    if (!waiting.length || frame++ % interval) return
    // Effects and markers are already in the scene, waiting for their cue.
    if (frame === 1) return compile(scene)
    const { group, fade } = waiting[0](s) ?? {}
    if (!group) return waiting.shift()
    if (fade) {
      fade(0.5)
      compile(group)
      fade(1)
    }
    compile(group)
  }
}
