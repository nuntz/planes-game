import * as T from 'three'
import { random, clamp, TAU } from './world.js'

export const gullColonies = [
  [202, 91, 145],
  [156, 210, 690],
  [-6660, 113, -278],
  [-150, 86, 5950],
].map(([x, y, z]) => ({ x, y, z }))

// The body faces -Z. The black-tipped outer wing flexes a little behind
// the inner wing on each stroke. One instanced draw serves each flock.
export function seabirds(scene, ground) {
  const positions = [],
    colors = []
  function triangle(color, a, b, c) {
    positions.push(...a, ...b, ...c)
    const tint = new T.Color(color)
    for (let i = 0; i < 3; i++) colors.push(tint.r, tint.g, tint.b)
  }
  for (const s of [-1, 1]) {
    const shoulder = [s * 0.23, 0.05, -0.49],
      back = [s * 0.18, 0, 0.48]
    const elbow = [s * 1.43, 0.48, -0.42],
      feather = [s * 1.29, 0.39, 0.31]
    const wrist = [s * 2.36, 0.31, 0.17],
      tip = [s * 3, 0.04, 0.66]
    triangle(0xffffff, shoulder, elbow, feather)
    triangle(0xe8efff, shoulder, feather, back)
    triangle(0xf4fbff, elbow, wrist, feather)
    triangle(0x243350, feather, wrist, tip)
    for (const y of [-0.19, 0.24]) {
      triangle(0xffffff, shoulder, back, [0, y, 0])
      triangle(0xffffff, shoulder, [0, y, 0], [0, 0.12, -1.02])
      triangle(0xffffff, back, [0, y, 0], [0, 0, 0.92])
    }
    triangle(0xffae23, shoulder, [0, 0.12, -1.3], [0, 0.21, -0.89])
    triangle(0xe2eef7, back, [0, 0, 1.11], [s * 0.44, 0.05, 1.2])
  }
  const shape = new T.BufferGeometry()
  shape.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  shape.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const material = ground.clone()
  material.onBeforeCompile = (shader) => {
    ground.onBeforeCompile(shader)
    shader.vertexShader =
      'uniform float time;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float span = abs(position.x);
      float phase = float(gl_InstanceID)*4.03;
      float beat = smoothstep(.0,.72,sin(phase+time*1.17));
      transformed.y += beat*(span-.2)*.34*sin(phase+time*10.-span*.38);
    `,
      )
  }
  const rng = random(298)
  const flocks = gullColonies.map(({ x, y, z }) => {
    const birds = new T.InstancedMesh(shape, material, 13)
    birds.position.set(x, y, z)
    birds.userData.effect = true
    birds.boundingSphere = new T.Sphere(new T.Vector3(), 190)
    scene.add(birds)
    const paths = Array.from({ length: birds.count }, () => ({
      start: rng() * TAU,
      radius: 68 + 99 * rng(),
      speed: 13 + 4 * rng(),
      rise: 47 * rng() - 21,
    }))
    return { birds, paths }
  })
  const pose = new T.Object3D()
  return (camera, time, weather) => {
    for (const { birds, paths } of flocks) {
      const size =
        clamp((1600 - birds.position.distanceTo(camera.position)) / 660) *
        (1 - weather.night) *
        (1 - weather.rain)
      birds.visible = size > 0.02
      if (!birds.visible) continue
      paths.forEach(({ start, radius, speed, rise }, i) => {
        const a = start + (time * speed) / radius
        pose.position.set(radius * Math.sin(a), rise + 7 * Math.sin(2 * a), radius * Math.cos(a))
        pose.rotation.set(
          Math.atan((14 * Math.cos(2 * a)) / radius),
          a - Math.PI / 2,
          Math.atan((speed * speed) / (9.81 * radius)),
          'YXZ',
        )
        pose.scale.setScalar(0.52 * size)
        pose.updateMatrix()
        birds.setMatrixAt(i, pose.matrix)
      })
      birds.instanceMatrix.needsUpdate = true
    }
  }
}
