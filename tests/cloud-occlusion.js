import * as T from 'three'
import { banks } from '../src/cloudBanks.js'
import { cloudLayer } from '../src/clouds.js'
import { lightPalette, sunlight } from '../src/lighting.js'
import { coastLayer } from '../src/reflections.js'
import { renderLayers } from '../src/renderLayers.js'

// A thin bank of valley fog crosses the silhouette of a peak. Adding a
// bright cloud on the far side must change only pixels outside the peak.
export default function occlusion() {
  const width = 400, height = 240
  const renderer = new T.WebGLRenderer()
  renderer.setSize(width, height)
  const camera = new T.PerspectiveCamera(56, width / height, 0.32, 11500)
  const depthTexture = new T.DepthTexture(1, 1)
  depthTexture.compareFunction = T.LessEqualCompare
  renderer.initRenderTarget(new T.WebGLRenderTarget(1, 1, { depthTexture }))
  sunlight.wingDepth.value = depthTexture
  sunlight.sunDir.value.set(0, 1, 0)
  lightPalette(0, 0)
  const fog = { ...banks.at(-1), position: { x: 0, y: 950, z: -880 } }
  const cloud = { ...banks[0], position: { x: 0, y: 1150, z: -3200 } }
  const geometry = new T.BufferGeometry().setFromPoints([
    new T.Vector3(-1100, -500, -1450),
    new T.Vector3(1100, -500, -1250),
    new T.Vector3(0, 1160, -1600),
  ])
  const gl = renderer.getContext()
  function view(...layout) {
    const scene = new T.Scene()
    const peak = new T.Mesh(geometry, new T.MeshBasicMaterial({ color: 0x101010 }))
    peak.layers.enable(coastLayer)
    scene.add(peak)
    const original = banks.splice(0, banks.length, ...layout)
    const cover = cloudLayer(scene)
    const { layers, updateLayers } = renderLayers()
    banks.splice(0, banks.length, ...original)
    return () => {
      cover(camera.position, 0, { rain: 0, driftX: 0, driftZ: 0 })
      camera.updateMatrixWorld()
      updateLayers(scene)
      cover.render(renderer, camera, 15, layers)
      renderer.render(scene, camera)
      const pixels = new Uint8Array(width * height * 4)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      return pixels
    }
  }
  const bare = view(), near = view(fog), both = view(fog, cloud)
  function changed(a, b, i) {
    return a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]
  }
  const results = []
  for (const rich of [true, false]) {
    sunlight.rich.value = rich
    camera.near = rich ? 0.32 : 0.16
    camera.updateProjectionMatrix()
    for (const z of [1100, 0, -550]) {
      camera.position.set(0, 900, z)
      camera.rotation.z = z === -550 ? 0.32 : 0
      const mask = bare(), front = near(), all = both()
      let leaks = 0, visible = 0, foreground = 0
      for (let i = 0; i < mask.length; i += 4) {
        if (mask[i] && changed(front, mask, i)) foreground++
        if (changed(front, all, i)) {
          if (mask[i]) leaks++
          else visible++
        }
      }
      results.push({ rich, z, leaks, visible, foreground, error: gl.getError() })
    }
  }
  renderer.dispose()
  return results
}
