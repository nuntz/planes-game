import * as T from 'three'

// Use the chase camera for both the visible geometry and its shadow casters.
// Horizontal distance keeps the forest intact when looking straight down.
export const forestCenter = { value: new T.Vector2() }
export const forestRange = 2550
export const streamStep = 100
export const coverZone = 13

// Check the nearest point on the tile, leaving room for the next streaming
// check and for plants scattered past the edge. Retain loaded tiles a bit
// longer so a turn near the boundary doesn't rebuild the same forest.
export function needsDetail(x, z, i, j, size, loaded) {
  const dx = Math.max(0, Math.abs(x - (i + 0.5) * size) - size / 2)
  const dz = Math.max(0, Math.abs(z - (j + 0.5) * size) - size / 2)
  const margin = loaded ? 320 : streamStep + 30
  return dx * dx + dz * dz < (forestRange + margin) ** 2
}

const pose = new T.Matrix4()
const tint = new T.Color()

// Draw only the instances that can become visible before the next check.
// Keep the whole tile in the buffers so flying back needs no regeneration.
export function trimForest(mesh, x, z) {
  if (!mesh.boundingSphere) mesh.computeBoundingSphere()
  const data = mesh.instanceMatrix.array
  let count = 0
  let changed = false
  for (let i = 0; i < mesh.instanceMatrix.count; i++) {
    const dx = data[16 * i + 12] - x
    const dz = data[16 * i + 14] - z
    if (dx * dx + dz * dz > (forestRange + streamStep) ** 2) continue
    if (i !== count) {
      mesh.getMatrixAt(i, pose)
      mesh.getColorAt(i, tint)
      mesh.instanceMatrix.copyAt(i, mesh.instanceMatrix, count)
      mesh.instanceColor.copyAt(i, mesh.instanceColor, count)
      mesh.setMatrixAt(count, pose)
      mesh.setColorAt(count, tint)
      changed = true
    }
    count++
  }
  mesh.count = count
  if (changed) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
}

// Grow each tree about its own root. Tall crowns resolve first, with the
// existing tint as a stable source of variation even in single-species stands.
// The instance matrices stay at full size for collisions and frustum bounds.
export function vegetationShader(shader) {
  shader.uniforms.forestCenter = forestCenter
  shader.vertexShader =
    'uniform vec2 forestCenter; attribute float region;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING_COLOR
        float range = distance(forestCenter, instanceMatrix[3].xz);
        float height = instanceMatrix[1].y;
        float variation = clamp((instanceColor.r - .78) / .38, 0., 1.);
        float reach = ${forestRange}. - 560. + 390.*smoothstep(5.,33.,height) + 170.*variation;
        float fade = smoothstep(reach - 1050., reach, range);
        transformed *= 1. - fade * fade;
      #else
        // Low plants are merged into the terrain. Ease them into the
        // hillside before they become subpixel specks in the distance.
        if (region == ${coverZone}.) {
          float range = distance(forestCenter, position.xz);
          transformed.y -= 6. * smoothstep(680., 1720., range);
        }
      #endif`,
    )
}
