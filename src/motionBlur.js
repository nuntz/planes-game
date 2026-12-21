import * as T from 'three'
import { sunlight } from './lighting.js'

// Reciprocal seconds. Zero selects a single sharp frame.
export const shutterSpeeds = [0, 250, 125, 60, 30, 15]

export function edgeBlur(s, clearance) {
  if (s.parked || s.takeoff || s.landing || s.done) return 0
  const low = 1 - T.MathUtils.smoothstep(clearance, 12, 95)
  const fast = T.MathUtils.smoothstep(s.speed, 65, 100)
  const boost = s.boost ? T.MathUtils.smoothstep(s.speed, 45, 108) : 0
  return Math.max(fast * low, boost * (0.72 + 0.28 * low))
}

// Use local recorded motion, including drift, without sampling through a
// teleport or a change of aircraft. A still has just the flight vector.
function velocity(s, { clip, time }) {
  if (clip) {
    const a = clip.sample(time - 1 / 60)
    const b = clip.sample(time + 1 / 60)
    const elapsed = b.at - a.at
    const delta = new T.Vector3().subVectors(b, a)
    if (
      elapsed <= 0 ||
      a.plane !== b.plane ||
      a.penalty !== b.penalty ||
      a.crashes !== b.crashes ||
      delta.length() > 130 * elapsed
    )
      return new T.Vector3()
    return delta.divideScalar(elapsed)
  }
  const pitch = s.parked ? 0 : s.pitch
  const run = s.speed * Math.cos(pitch)
  return new T.Vector3(run * Math.sin(s.heading), s.speed * Math.sin(pitch), -run * Math.cos(s.heading))
}

// Translate the subject and lens together during the exposure. Keep the
// selected attitude, camera cut and distant cloud layer fixed. The aircraft
// shadow projection must follow the plane or it will shadow its own wings.
export function shutterExposure(studio, s, view, player, cabin, trails) {
  const duration = 1 / shutterSpeeds[studio.lens.shutter]
  const travel = velocity(s, studio).multiplyScalar(duration)
  const samples = studio.save ? 9 : studio.step ? 3 : 5
  const stride = travel.clone().applyQuaternion(view.quaternion.clone().invert()).divideScalar(samples)
  stride.x *= view.projectionMatrix.elements[0] * 0.5
  stride.y *= view.projectionMatrix.elements[5] * 0.5
  const origin = player.position.clone()
  const eye = view.position.clone()
  const wing = sunlight.wingMatrix.value.clone()
  const shift = new T.Matrix4()
  const delta = new T.Vector3()
  return {
    samples,
    stride,
    toPlane: player.matrixWorld.clone().invert().multiply(view.matrixWorld),
    visible: player.visible,
    place(fraction) {
      const seconds = fraction * duration
      delta.copy(travel).multiplyScalar(fraction)
      if (trails) {
        trails.position.copy(delta)
        trails.updateMatrixWorld()
      }
      view.position.copy(eye).add(delta)
      if (cabin?.visible) {
        cabin.position.copy(view.position)
        cabin.updateMatrixWorld()
      }
      player.position.copy(origin).add(delta)
      player.propellers?.sample(seconds)
      sunlight.planeCenter.value.copy(player.position)
      sunlight.wingMatrix.value.copy(wing).multiply(shift.makeTranslation(-delta.x, -delta.y, -delta.z))
      view.updateMatrixWorld()
      player.updateMatrixWorld()
    },
  }
}
