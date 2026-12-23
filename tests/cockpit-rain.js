import * as T from 'three'
import { pilotView } from '../src/camera.js'
import { cockpit } from '../src/cockpit.js'
import { colorGrade } from '../src/grade.js'
import { sunlight } from '../src/lighting.js'
import { conditions, weatherStart } from '../src/weather.js'

// Hold the scene still and vary only the water on the glass.
export default function cockpitRain() {
  const w = 480, h = 300
  const renderer = new T.WebGLRenderer()
  renderer.setSize(w, h)
  const gl = renderer.getContext()
  const grade = colorGrade(renderer)
  // The bloom pass expects shadow samplers even under overcast skies.
  const depthTexture = new T.DepthTexture(1, 1)
  depthTexture.compareFunction = T.LessEqualCompare
  renderer.initRenderTarget(new T.WebGLRenderTarget(1, 1, { depthTexture }))
  for (const key of ['hillsDepth', 'nextDepth', 'closeDepth', 'wingDepth', 'beaconDepth'])
    sunlight[key].value = depthTexture
  const scene = new T.Scene()
  scene.background = new T.Color(0x87bbee)
  scene.add(new T.AmbientLight(0xffffff, 2))
  const camera = new T.PerspectiveCamera(72, w / h, 0.16, 11500)
  const cabin = cockpit(scene)
  const player = new T.Group()
  player.userData = { id: 1, livery: 'factory' }
  player.position.y = 300
  const s = { plane: 1, speed: 60, x: 0, z: 0 }
  const sky = conditions({ dayTime: 440, weatherTime: weatherStart('Squall') })
  function draw(rich, wet) {
    sky.rain = wet ? 1 : 0
    s.cell = wet && !rich ? 1 : 0
    grade.update(camera, player, s, sky, 4, { enabled: rich, motion: true, inside: true, snow: 0 })
    grade.render(scene, camera, rich, null, 0)
    const pixels = new Uint8Array(w * h * 4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    return pixels
  }
  const results = []
  // Looking down brings the panel up to the middle of the screen.
  for (const [rich, plane, pitch] of [[false, 1, 0], [true, 7, -0.4]]) {
    s.plane = player.userData.id = plane
    pilotView(camera, player, 0, pitch)
    camera.updateMatrixWorld()
    cabin.update(true, camera, player, s)
    const dry = draw(rich, false), wet = draw(rich, true)
    let panel = 0, glass = 0
    for (let y = 0; y < h; y++) {
      for (let x = w / 4; x < 3 * w / 4; x++) {
        const i = 4 * (y * w + x)
        if (dry[i] === wet[i] && dry[i + 1] === wet[i + 1] && dry[i + 2] === wet[i + 2]) continue
        if (y < h * (pitch ? 0.5 : 0.16)) panel++
        if (y > h * 0.6) glass++
      }
    }
    results.push({ rich, plane, panel, glass, error: gl.getError() })
  }
  renderer.dispose()
  return results
}
