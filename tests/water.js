import * as T from 'three'
import { ocean } from '../src/land.js'
import { sunlight } from '../src/lighting.js'

// Level flight north past Carousel Pier, with just the open water visible.
export default function water() {
  const width = 960, height = 600
  const renderer = new T.WebGLRenderer()
  renderer.setSize(width, height)
  const gl = renderer.getContext()
  const depthTexture = new T.DepthTexture(1, 1)
  depthTexture.compareFunction = T.LessEqualCompare
  renderer.initRenderTarget(new T.WebGLRenderTarget(1, 1, { depthTexture }))
  for (const key of ['hillsDepth', 'nextDepth', 'closeDepth', 'wingDepth', 'beaconDepth'])
    sunlight[key].value = depthTexture
  sunlight.sunDir.value.set(0, 1, 0)
  sunlight.mist.value.setRGB(0.45, 0.7, 1)
  sunlight.time.value = 10
  const camera = new T.PerspectiveCamera(56, width / height, 0.32, 11500)
  camera.position.set(-100, 78, -135)
  camera.rotation.x = -0.144
  const scene = new T.Scene()
  const sea = new T.PlaneGeometry(6000, 6000, 12, 12).rotateX(-Math.PI / 2)
  sea.setAttribute('depth', new T.BufferAttribute(new Float32Array(sea.attributes.position.count).fill(-140), 1))
  scene.add(new T.Mesh(sea, ocean))
  function render(offset) {
    camera.setViewOffset(width, height, 0, offset, width, height)
    renderer.render(scene, camera)
    const pixels = new Uint8Array(width * height * 4)
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    return pixels
  }
  // A half-pixel pan should interpolate between rows. Measure the RMS
  // error in red, where white glints contrast most with blue water.
  const a = render(0), b = render(0.5)
  function errorBetween(top, bottom) {
    let sum = 0
    for (let y = top; y < bottom; y++)
      for (let x = 0; x < width; x++) {
        const i = ((height - 1 - y) * width + x) * 4
        sum += (b[i] - (a[i] + a[i - width * 4]) / 2) ** 2
      }
    return Math.sqrt(sum / (width * (bottom - top)))
  }
  let glints = 0
  for (let i = 0; i < width * 150 * 4; i += 4) if (a[i] > 120) glints++
  const error = gl.getError()
  renderer.dispose()
  return { far: errorBetween(252, 300), ahead: errorBetween(300, 360), glints, error }
}
