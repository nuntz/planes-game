import { startDrill, drillInput, drillProgress, drillCue } from './drills.js'
import { clamp, fields } from './world.js'
import { contracts } from './deliveries.js'
import { launch, startDelivery } from './flight.js'

// Keep the first board's straight, clear route available even after a
// refresh. The pupil flies Firefly so the same cues work for every fleet.
const starter = { completed: 0 }
export const lessonOffer = contracts(1, starter)[0]
export function startLesson(id = 'delivery') {
  if (id !== 'delivery') return startDrill(id)
  const { from, to } = lessonOffer
  const flight = startDelivery(launch(0), starter, from, to, lessonOffer)
  flight.lesson = { leg: 'climb' }
  return flight
}

export const crossingSpeed = 2.5
const lineup = 2300
const approach = 1550
const descent = 1100
const braking = 565
const distance = (s) => s.z - fields[lessonOffer.to].z

// Coach through the regular controls, never by moving the aircraft.
// The instructor holds the runway heading and trims the glide slope.
// Returning null holds the simulation (including par) for the pupil.
export function lessonInput(s, input) {
  if (s.lesson.drill) return drillInput(s, input)
  const { lift: pitch = 0, boost = 0, brake = 0 } = input
  const lesson = s.lesson
  const d = distance(s)
  if (s.unloading || s.landing) return {}
  if (lesson.leg === 'climb') {
    if (s.y < 245) {
      if (pitch < 0.06 && !s.takeoff) return null
      // Stay below the sustained climb limit even straight after rotation.
      return { lift: 0.58 }
    }
    lesson.leg = 'level'
  }
  if (lesson.leg === 'level') {
    if (pitch > 0.06) return null
    lesson.leg = 'cruise'
  }
  if (lesson.leg === 'cruise') {
    if (d > descent) {
      if (boost && d > approach) lesson.boosted = true
      return { boost: d > approach ? boost : 0 }
    }
    lesson.leg = 'descend'
  }
  if (lesson.leg === 'descend') {
    if (d > braking) {
      if (pitch > -0.06) return null
    } else lesson.leg = 'brake'
  }
  if (lesson.leg === 'brake' && !brake) return null
  // Aim just inside the green bars, then ease off for the assisted flare.
  const slope = (s.y - 29) / Math.max(40, d - 305)
  const lift = -clamp(Math.atan(slope) / 0.68, 0.12, 0.55)
  return { lift, brake: lesson.leg === 'brake' }
}

// Compress the straight crossing only. Keep the contract clock, energy
// and physics in simulation seconds. Both runway sequences run at 1×.
export function crossing(s) {
  return s.lesson?.leg === 'cruise' && distance(s) > approach
}

// Each bar measures what the pupil is doing, including the last few
// metres of the flare. A waiting prompt never advances its own bar.
export function lessonProgress(s) {
  if (s.lesson.drill) return drillProgress(s)
  if (s.landing || s.unloading) return 1
  if (s.lesson.leg === 'climb') return clamp((s.y - 20.6) / (245 - 20.6))
  if (s.lesson.leg === 'level') return 0
  const d = distance(s)
  if (s.lesson.leg === 'cruise' && d > lineup)
    return clamp((lessonOffer.distance - d) / (lessonOffer.distance - lineup))
  if (s.lesson.leg !== 'brake') return clamp((lineup - d) / (lineup - braking))
  return clamp((braking - d) / (braking - 288))
}

export function lessonCue(s) {
  if (s.lesson.drill) return drillCue(s)
  if (s.unloading || s.landing) return 'landed'
  const { leg, boosted } = s.lesson
  if (leg === 'climb') return s.parked || s.takeoff ? 'takeoff' : 'climb'
  if (leg !== 'cruise') return leg
  const d = distance(s)
  if (d > 5100) return 'marker'
  if (d > 3900) return boosted ? 'recharge' : 'boost'
  if (d > 3150) return 'cargo'
  if (d > lineup) return 'postcards'
  if (d > approach) return 'lineup'
  return 'approach'
}
