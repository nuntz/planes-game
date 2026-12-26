import * as T from 'three'
import { clamp, courseFor, flightSurface, mix } from './world.js'
import { fleet } from './planes.js'

export const flightViews = ['Chase', 'Wide', 'Overhead', 'Cockpit']

// A lens in aircraft coordinates. Look input rotates the pilot's head,
// independently of the airframe's full pitch, roll and heading.
export function pilotView(camera, plane, yaw, pitch) {
  const airliner = fleet[plane.userData.id].frame === 7
  camera.position
    .set(0, airliner ? 1.65 : 1.49, airliner ? -4.05 : -1.74)
    .multiply(plane.scale)
    .applyQuaternion(plane.quaternion)
    .add(plane.position)
  camera.quaternion.copy(plane.quaternion)
  camera.rotateY(-clamp(yaw, -1.48, 1.48))
  camera.rotateX(pitch - 0.07)
}

function aboveGround(p, height) {
  p.y = Math.max(p.y, flightSurface(p.x, p.z) + height)
}

export function chaseView(camera, plane, gear, s, mode, orbit, lookHeight, bank, crash, reduced = false) {
  const { altitude, pitch } = gear
  const t = crash && !reduced ? crash.age : 0
  const pull = 1 - Math.exp(-t * 3)
  const sweep = (s.bank < 0 ? -1 : 1) * 0.59 * pull * t
  const kick = t * Math.exp(-11 * t)
  const m = courseFor(s)
  const display = m?.exchange || m?.escorts || m?.wing || m?.pacer || m?.peel || m?.rescue
  const distance = mode === 'Wide' ? (display ? 85 : 27) : mode === 'Overhead' ? 15 : m?.rescue ? 46 : display ? 40 : 17.6
  const team = m?.style && m.escorts || m?.exchange
  const fan = m?.finale && s.phase === 'final' ? clamp((s.time - s.phaseStart) / 9) : 0
  const back =
    (team && mode === 'Chase' ? mix(Math.max(38, 16 * (m.escorts || 1) + 14), 46, fan) : distance) *
      Math.max(1, 1.33 / camera.aspect) *
      Math.max(1, plane.userData.span / 6.5) * plane.scale.x +
    (pull * 10 + t * 3 - kick * 55) * plane.scale.x
  const low = gear.down || gear.departing || s.afloat || fleet[s.plane].frame === 6
  const follow = low ? mix(0.29, 0.85, T.MathUtils.smoothstep(altitude, 22, 52)) : 0.85
  // Follow the half roll around to the outbound heading, including
  // during replay where only the final aircraft attitude is available.
  const heading = (gear.course ?? gear.heading) + orbit + sweep + (Math.cos(pitch) < 0 ? gear.bank : 0)
  // Slide slightly into the turn so the nose leads the tail while the
  // sight stays on course. Release the offset for manual looks and landings.
  const lead =
    crash || mode === 'Overhead'
      ? 0
      : bank * 0.48 * Math.max(0, 1 - Math.abs(orbit)) * T.MathUtils.smoothstep(altitude, 35, 80)
  // Let the nose move against a steady horizon. Keep the usual camera
  // response to pilot input and follow only 15% of gust-induced pitch.
  const viewPitch = pitch - 0.85 * (s.gustPitch ?? 0)
  const chase = 0.31 - lookHeight + (mode === 'Overhead' ? 0.38 : 0) - Math.sin(viewPitch) * follow
  const theta = mix(chase, 0.36, pull)
  camera.position.set(
    s.x - Math.sin(heading + lead) * back * Math.cos(theta),
    altitude + Math.sin(theta) * back,
    s.z + Math.cos(heading + lead) * back * Math.cos(theta),
  )
  aboveGround(camera.position, 3)
  const look = Math.atan2(camera.position.y - altitude, back * Math.cos(theta))
  camera.rotation.set(-look + 0.166 - 0.085 * pull, -heading, bank * (1 - pull), 'YXZ')
  if (m?.wing && mode !== 'Overhead') camera.rotateY(.085 * clamp(1 - Math.abs(orbit)))
  if (t) {
    // Follow the wreck's forward momentum as the camera swings out.
    const travel = (s.flipLevel !== undefined ? 5 : clamp(s.speed * 0.065, 2, 7)) * plane.scale.x * pull
    camera.rotateY(Math.sin(sweep + orbit) * travel / back)
    const down = s.splashLevel === undefined ? 0 : Math.atan2(altitude - s.splashLevel, back)
    camera.rotateX(kick * Math.sin(t * 55) - down * (1 - Math.exp(-18 * t)) * 0.74)
    camera.rotateZ(kick * Math.sin(t * 32))
  }
}

export class PhotoCamera {
  position = new T.Vector3()
  facing = new T.Euler(0, 0, 0, 'YXZ')
  motion = new T.Vector3()
  constructor(clip) {
    this.clip = clip
    this.reset()
  }
  reset() {
    this.aperture = this.miniature = 0
    this.shutter = this.exposure = this.roll = 0
    this.hour = null
    this.hidePlane = false
    this.rings = !!this.clip?.rings
    this.select(this.clip ? 'Chase' : 'Orbit')
  }
  select(mode) {
    this.mode = mode
    this.yaw = mode === 'Orbit' ? -0.72 : 0
    this.pitch = mode === 'Orbit' ? -0.23 : 0
    this.distance = 1
    if (mode === 'Free') {
      // Detach without a jump, even from a banked cockpit.
      this.yaw = -this.facing.y
      this.pitch = this.facing.x
      this.roll = T.MathUtils.radToDeg(this.facing.z)
    } else {
      this.fov = mode === 'Cockpit' ? 72 : mode === 'Orbit' ? 45 : mode === 'Fly-by' ? 32 : 56
      this.roll = 0
    }
  }
  look(dx, dy) {
    this.yaw += dx
    this.pitch = clamp(this.pitch + dy, -1.54, 1.54)
    if (this.mode === 'Chase') this.pitch = clamp(this.pitch, -0.55, 0.55)
    if (this.mode === 'Cockpit') this.yaw = clamp(this.yaw, -1.48, 1.48)
  }
  move(right, up, forward) {
    this.motion.set(right, 0, -forward).applyEuler(this.facing)
    this.motion.y += up
    this.position.add(this.motion)
  }
  place(camera, plane, gear, s, seconds) {
    const p = camera.position
    if (this.mode === 'Free') {
      aboveGround(this.position, 1.2)
      p.copy(this.position)
      camera.rotation.set(this.pitch, -this.yaw, 0, 'YXZ')
    } else if (this.mode === 'Orbit') {
      const radius =
        19 * this.distance * Math.max(1, 1.24 / camera.aspect) * Math.max(1, plane.userData.span / 6) * plane.scale.x
      camera.rotation.set(this.pitch, -gear.heading - this.yaw, 0, 'YXZ')
      p.set(0, 0, radius).applyQuaternion(camera.quaternion).add(plane.position)
      aboveGround(p, 1)
      camera.lookAt(plane.position)
    } else if (this.mode === 'Fly-by') {
      // A fixed trackside vantage for each shot. Seeking to the same
      // timestamp always gives the same pan, independent of playback speed.
      const shot = Math.floor(seconds / 4)
      const pass = this.clip.sample(Math.min(this.clip.duration, shot * 4 + 2))
      const side = (shot % 2 ? -1 : 1) * 36 * Math.max(1, 0.95 / camera.aspect) * plane.scale.x
      p.set(pass.x + side * Math.cos(pass.heading), pass.y + 6, pass.z + side * Math.sin(pass.heading))
      aboveGround(p, 3)
      camera.lookAt(plane.position)
    } else if (this.mode === 'Cockpit') {
      pilotView(camera, plane, this.yaw, this.pitch)
    } else {
      chaseView(camera, plane, gear, s, this.mode, this.yaw, this.pitch, 0)
    }
    camera.rotateZ(T.MathUtils.degToRad(this.roll))
    this.position.copy(p)
    this.facing.setFromQuaternion(camera.quaternion)
    camera.fov = this.fov
  }
}
