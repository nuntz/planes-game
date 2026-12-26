import * as T from 'three'

// The secondary cameras only draw meshes on additional layers. Collect
// those branches once, preserving their world matrices and real parents.
// A selected parent already includes its descendants in Three's traversal.
export function renderLayers() {
  const layers = new T.Scene()
  layers.matrixWorldAutoUpdate = false
  const trees = [], footprints = []
  function visit(object, included) {
    if (!object.visible) return
    object.updateWorldMatrix(false, false)
    if (object.userData.footprint) footprints.push(object)
    if (!included && (object.layers.mask & ~1)) {
      const list = object.isInstancedMesh ? trees : layers.children
      list.push(object)
      included = true
    }
    const children = object.children
    for (let i = 0; i < children.length; i++) visit(children[i], included)
  }
  return {
    layers,
    footprints,
    updateLayers(scene) {
      layers.children.length = trees.length = footprints.length = 0
      visit(scene, false)
      // Avoid repeatedly switching the depth shader's instancing variant.
      layers.children.push(...trees)
    },
  }
}
