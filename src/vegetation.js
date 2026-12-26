import * as T from 'three'

// Use the chase camera for both the visible geometry and its shadow casters.
// Horizontal distance keeps the forest intact when looking straight down.
export const forestCenter = { value: new T.Vector2() }
export const forestRange = 2550
// Keep the streaming cutoff in step with the fade in both vertex shaders.
const heightBonus = 390, tintBonus = 170
const reachSpan = heightBonus + tintBonus
export const streamStep = 100
export const coverZone = 13
export const bladeZone = 15

// Check the nearest point on the tile, leaving room for the next streaming
// check and for plants scattered past the edge. Retain loaded tiles a bit
// longer so a turn near the boundary doesn't rebuild the same forest.
export function needsDetail(x, z, i, j, size, loaded, range = forestRange) {
  const dx = Math.max(0, Math.abs(x - (i + 0.5) * size) - size / 2)
  const dz = Math.max(0, Math.abs(z - (j + 0.5) * size) - size / 2)
  const margin = loaded ? 320 : streamStep + 30
  return dx * dx + dz * dz < (Math.min(range, forestRange) + margin) ** 2
}

const pose = new T.Matrix4()
const tint = new T.Color()

// Draw only the instances that can become visible before the next check.
// Keep the whole tile in the buffers so flying back needs no regeneration.
export function trimForest(mesh, x, z) {
  if (!mesh.boundingSphere) mesh.computeBoundingSphere()
  const data = mesh.instanceMatrix.array
  const colors = mesh.instanceColor.array
  let count = 0
  let changed = false
  for (let i = 0; i < mesh.instanceMatrix.count; i++) {
    const dx = data[16 * i + 12] - x
    const dz = data[16 * i + 14] - z
    const distance2 = dx * dx + dz * dz
    if (distance2 > (forestRange + streamStep) ** 2) continue
    // At full fade the vertex shader collapses the entire tree to its root.
    // Match its reach, allowing a metre for GPU rounding at the boundary.
    if (distance2 > (forestRange - reachSpan + streamStep) ** 2) {
      const height = data[16 * i + 5]
      const variation = T.MathUtils.clamp((colors[3 * i] - 0.78) / 0.38, 0, 1)
      const reach = forestRange - reachSpan + heightBonus * T.MathUtils.smoothstep(height, 5, 33) + tintBonus * variation
      if (distance2 > (reach + streamStep + 1) ** 2) continue
    }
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
export function vegetationShader(shader, lighting) {
  shader.uniforms.treeWind = lighting.wind
  shader.uniforms.treeTime = lighting.time
  shader.uniforms.forestCenter = forestCenter
  shader.vertexShader =
    'uniform vec2 forestCenter, treeWind; uniform float treeTime; attribute float region;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING_COLOR
        float range = distance(forestCenter, instanceMatrix[3].xz);
        float height = instanceMatrix[1].y;
        float variation = clamp((instanceColor.r - .78) / .38, 0., 1.);
        float reach = ${forestRange}. - ${reachSpan}. + ${heightBonus}.*smoothstep(5.,33.,height) + ${tintBonus}.*variation;
        float fade = smoothstep(reach - 1050., reach, range);
        // Sway in world wind, converted back to each tree's local axes.
        // The base stays fixed and neighbouring crowns ride the same gust.
        float wave=dot(instanceMatrix[3].xz,vec2(.047,.031))+treeTime*1.76;
        float bend=.0036*(.64+.28*sin(wave)+.12*sin(2.3*wave+variation*6.));
        vec2 axis=normalize(instanceMatrix[0].xz);
        vec2 breeze=vec2(dot(treeWind,axis),dot(treeWind,vec2(-axis.y,axis.x)));
        transformed.xz+=breeze*bend*pow(max(0.,position.y),2.);
        transformed *= 1. - fade * fade;
      #else
        // Low plants are merged into the terrain. Ease them into the
        // hillside before they become subpixel specks in the distance.
        if (region == ${coverZone}. || region == ${bladeZone}. || region == ${bladeZone + 1}.) {
          if (region == ${bladeZone + 1}.) {
            float wave=dot(position.xz,vec2(.083,.14))+treeTime*1.74;
            transformed.xz+=treeWind*(.03+.023*sin(wave));
          }
          float range = distance(forestCenter, position.xz);
          transformed.y -= 6. * smoothstep(680., 1720., range);
        }
      #endif`,
    )
}

// Soft contact shade beneath the forest, independent of the long shadows
// at sunset. Repaint only when streaming, aligned to the same two-metre
// lattice so neither the contact points nor the overlaps swim on a turn.
const span = 512
const shade = new Uint8Array(span * span)
const map = new T.DataTexture(shade, span, span, T.RedFormat)
map.magFilter = map.minFilter = T.LinearFilter
export const groundShade = { value: map }
export const shadeOrigin = { value: new T.Vector2() }

function footprint(x, z, radius) {
  const u = (x - shadeOrigin.value.x) * 0.5 - 0.5
  const v = (z - shadeOrigin.value.y) * 0.5 - 0.5
  const r = radius * 0.5
  if (u < -r || v < -r || u >= span + r || v >= span + r) return
  for (let j = Math.max(0, Math.ceil(v - r)); j <= Math.min(span - 1, v + r); j++) {
    for (let i = Math.max(0, Math.ceil(u - r)); i <= Math.min(span - 1, u + r); i++) {
      const falloff = 1 - ((i - u) ** 2 + (j - v) ** 2) / (r * r)
      if (falloff <= 0) continue
      const k = j * span + i
      shade[k] = Math.max(shade[k], 255 * falloff * falloff)
    }
  }
}

export function shadeUnderPlants(x, z, tiles) {
  shadeOrigin.value.set(Math.round(x / 2) * 2 - span, Math.round(z / 2) * 2 - span)
  shade.fill(0)
  for (const tile of tiles) {
    const stones = tile.userData.stones
    if (!stones) continue
    for (let i = 0; i < stones.length; i += 3) footprint(stones[i], stones[i + 1], stones[i + 2])
    for (const part of tile.children) {
      if (!part.isInstancedMesh) continue
      const poses = part.instanceMatrix.array
      for (let i = 0; i < part.count * 16; i += 16)
        footprint(poses[i + 12], poses[i + 14], poses[i + 5] * 0.56)
    }
  }
  map.needsUpdate = true
}
