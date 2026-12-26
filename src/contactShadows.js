import * as T from 'three'

// Footprints in local metres, independent of the collision meshes. Vehicles
// already follow the road grade. Hooves need the local tangent to the hill,
// and a boat's contact stays level even when the hull pitches and rolls.
export function footprint(body, width, length, surface = {}) {
  body.userData.footprint = { width, length, ...surface }
}

const range = 360
export function contactShadows(scene) {
  const geometry = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const material = new T.ShaderMaterial({
    // A mirrored harbour also reverses the winding of its moored boat.
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 offset;
      varying float strength;
      void main(){
        offset=uv*2.-1.;
        float d=distance(cameraPosition,instanceMatrix[3].xyz);
        strength=.52*(1.-smoothstep(145.,${range}.,d));
        gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 offset;
      varying float strength;
      void main(){
        float shade=1.-smoothstep(.025,1.,dot(offset,offset));
        gl_FragColor=vec4(.009,.016,.035,shade*strength);
        #include <colorspace_fragment>
      }`,
  })
  // A single draw for nearby objects on both quality tiers. The shadow
  // pass has already updated their world matrices, including parent scales.
  const shadows = new T.InstancedMesh(geometry, material, 64)
  shadows.instanceMatrix.setUsage(T.DynamicDrawUsage)
  shadows.userData.effect = true
  shadows.frustumCulled = false
  shadows.count = 0
  scene.add(shadows)
  const center = new T.Vector3(),
    matrix = new T.Matrix4(),
    size = new T.Vector3()
  return (eye, footprints) => {
    shadows.count = 0
    function project(body) {
      const mark = body.userData.footprint
      if (!mark || shadows.count === shadows.instanceMatrix.count) return
      if (center.setFromMatrixPosition(body.matrixWorld).distanceToSquared(eye) >= range * range) return
      const { width, length, water, pavement, dx = 0, dz = 0 } = mark
      matrix.copy(body.matrixWorld)
      const m = matrix.elements
      if (pavement !== undefined) {
        // A wheel or skid can lift clear while the others still carry weight.
        const lift = T.MathUtils.smoothstep(Math.abs(m[13] - pavement), 0.05, 0.32)
        if (lift === 1) return
        m[1] = m[9] = 0
        m[13] = pavement + 0.006
        matrix.scale(size.set(1 - lift, 1, 1 - lift))
      } else if (water) {
        m[1] = m[9] = 0
        m[13] = (mark.level ?? 0) + 0.035
      } else {
        m[1] += dx * m[0] + dz * m[2]
        m[9] += dx * m[8] + dz * m[10]
        m[13] += 0.12
      }
      matrix.scale(size.set(width, 1, length))
      shadows.setMatrixAt(shadows.count++, matrix)
    }
    if (footprints) footprints.forEach(project)
    else scene.traverseVisible(project)
    shadows.visible = shadows.count > 0
    if (shadows.visible) shadows.instanceMatrix.needsUpdate = true
  }
}
