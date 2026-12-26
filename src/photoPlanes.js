import * as T from 'three'
import { parkOnApron } from './airfield.js'
import { aircraftColors, buildAirplane, disposeAirplane } from './planes.js'
import { sceneryLayer, sunlit } from './lighting.js'

function photoCopy(model, skin) {
  const plane = model.clone()
  const parked = skin.userData.parked
  if (parked) {
    parkOnApron(plane)
    plane.position.copy(skin.position)
    plane.quaternion.premultiply(skin.quaternion)
  } else plane.scale.setScalar(1) // The traffic parent already sets size and attitude.

  const paints = new Map()
  const running = !parked && skin.parent.userData.phase !== 'parked'
  plane.traverse((part) => {
    // Traffic keeps its own beacons, landing lights, animated gear and propellers.
    if (part.isSprite || (part.name === 'core' && !running)) part.visible = false
    if (!part.isMesh || part.material.transparent) return
    if (parked) part.layers.enable(sceneryLayer)
    const material = part.material
    if (material.isShaderMaterial) return
    if (!paints.has(material)) paints.set(material, sunlit(material.clone()))
    part.material = paints.get(material)
  })
  return { plane, paints }
}

// A shot can show more liveries than the hangar cache holds. Share each build
// across the frame, and release its paint when the last copy leaves the view.
export function photoPlanes(scene) {
  const models = new Map()
  const copies = new Map()
  const frustum = new T.Frustum()
  const projection = new T.Matrix4()

  function model(skin) {
    const id = skin.userData.photoPlane
    const colors = aircraftColors(id, skin.parent.userData.livery)
    const key = id + '-' + colors.livery
    if (!models.has(key)) models.set(key, buildAirplane(id, false, colors))
    return key
  }

  // Build the next cast without attaching it to the scene. A whole
  // squadron's geometry and paint can take hundreds of milliseconds.
  function prepare(cast, renderer) {
    for (const plane of cast) {
      const key = model(plane.children[0])
      models.get(key).traverse(part => {
        if (part.material?.map) renderer.initTexture(part.material.map)
      })
    }
  }

  function update(camera, cast, intro) {
    if (!camera && !cast && !copies.size && !models.size) return
    const visible = new Set()
    if (cast) {
      for (const plane of cast) if (plane.visible) visible.add(plane.children[0])
    } else if (camera) {
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      // Include the edges of the longest shutter exposure.
      for (const plane of frustum.planes) plane.constant += 5
      scene.traverseVisible((part) => {
        if (part.userData.photoPlane === undefined) return
        // The rest of the scene updates after the replacements are attached.
        part.updateWorldMatrix(true, false)
        if (frustum.intersectsObject(part)) visible.add(part)
      })
    }
    for (const [skin, { paints }] of copies) {
      if (visible.has(skin)) continue
      for (const paint of paints.values()) paint.dispose()
      copies.delete(skin)
    }
    const used = new Set()
    for (const skin of visible) {
      const key = model(skin)
      used.add(key)
      if (!copies.has(skin)) copies.set(skin, photoCopy(models.get(key), skin))
      const { plane, paints } = copies.get(skin)
      for (const paint of paints.values()) {
        paint.opacity = skin.material.opacity
        paint.transparent = paint.opacity < 1
      }
      skin.visible = false
      skin.parent.add(plane)
      plane.updateMatrixWorld()
    }
    for (const [key, plane] of models) {
      if (intro || used.has(key)) continue
      disposeAirplane(plane)
      models.delete(key)
    }
  }

  function restore() {
    for (const [skin, { plane }] of copies) {
      plane.removeFromParent()
      skin.visible = true
    }
  }
  return { prepare, update, restore }
}
