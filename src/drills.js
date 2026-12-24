import { clamp, fields, training } from './world.js'
import { figureFinished } from './objectives.js'
import { launch } from './flight.js'

export const lessons = {
  delivery: 'Takeoff & landing',
  turns: training.turns.name,
  pitch: training.pitch.name,
  timing: training.timing.name,
  show: 'Air show',
  stall: 'Stall recovery',
  final: 'Short final',
  solo: training.solo.name,
}
export const syllabus = Object.keys(lessons)
export const lessonName = s => lessons[s.lesson.drill ?? 'delivery']
export const completed = save => syllabus.filter(id => save.school?.[id] != null).length
export const figures = ['roll', 'loop', 'immelmann', 'roll']
const strip = fields[8]
const starts = {
  show: { x: 6400, y: 760, z: 6200 },
  stall: { x: -6000, y: 860, z: 6400, speed: 40 },
  final: { x: strip.x, y: 208, z: strip.z + 1050, field: 8 },
}

export function startDrill(drill) {
  return {
    ...launch(-1), ...training[drill]?.start, ...starts[drill], heading: 0,
    lesson: { drill, leg: 0, retries: 0, hits: [], waiting: drill !== 'timing' },
  }
}

// Estimate where Firefly will cross after centering the stick. Pitch
// settles in about 0.2 s. A bank keeps turning as the wings level.
function correction(s, gate) {
  if (s.lesson.drill === 'pitch') return gate.y - s.y - s.speed * Math.sin(s.pitch) * 0.19
  const heading = clamp(s.heading + s.bank * 0.11, -1.4, 1.4)
  return gate.x - s.x - (s.z - gate.z) * Math.tan(heading)
}

function ringCue(s, gate) {
  const { drill, started } = s.lesson
  const seconds = (s.z - gate.z) / s.speed
  if (drill === 'solo' && !started) return 'solo'
  if (drill === 'timing' || (drill === 'solo' && gate.action)) {
    if (gate.action === 'boost') return seconds > 1.8 ? 'charge' : 'boost'
    if (seconds > 1) return 'pink'
    return s.rollReady > seconds ? 'through' : 'roll'
  }
  if (drill === 'solo') return 'aim'
  const error = correction(s, gate)
  if (Math.abs(error) < 10) return 'straight'
  return drill === 'pitch' ? error > 0 ? 'up' : 'down' : error > 0 ? 'right' : 'left'
}

export function drillCue(s) {
  const { drill, leg, flying } = s.lesson
  const course = training[drill]
  if (course) return ringCue(s, course.route[s.progress])
  if (drill === 'show') return flying ? 'watch' : figures[leg]
  if (drill === 'stall') return ['break', 'unload', 'power', 'recover'][leg]
  if (s.parked) return 'landed'
  if (s.y < 30) return 'flare'
  return s.z > strip.z + 610 ? 'glide' : 'slow'
}

export function drillProgress(s) {
  const { drill, leg } = s.lesson
  const course = training[drill]
  if (course) return clamp(1 - (s.z - course.route[s.progress].z) / 315)
  if (drill === 'show') return s.arc
    ? s.arc.angle / (s.arc.half ? Math.PI : 2 * Math.PI) : Math.abs(s.roll) / (2 * Math.PI)
  if (drill === 'stall') return clamp([s.liftRatio ?? 0, 1 - s.pitch / 0.68, (s.speed - 24) / 31, (s.pitch + 0.2) / 0.32][leg])
  return clamp([(1050 - s.z + strip.z) / 440, (610 - s.z + strip.z) / 200, (30 - s.y) / 9, 1 - s.speed / 50][leg])
}

export function drillInput(s, input) {
  const { steer = 0, lift = 0, boost = 0, brake = 0 } = input
  // Boost + Roll and Brake + Roll are separate figures on touch.
  const roll = input.loop || input.immelmann ? 0 : input.roll || 0
  const l = s.lesson
  const { drill, leg } = l
  const cue = drillCue(s)
  if (drill === 'show') {
    if (l.flying) return {}
    if (!input[cue] || (cue === 'roll' && (boost || brake))) return null
    l.flying = true
    return { [cue]: input[cue] }
  }
  if (drill === 'stall') {
    // Set approach power for the exercise. At the break the pilot
    // must unload the wings before using power and easing out.
    if (leg === 0) return lift > 0.06 ? { lift: 1, brake: 1 } : null
    if (leg === 1) return lift < 0.06 && !brake ? { lift: -0.3 } : null
    if (leg === 2) return boost && !brake ? { boost } : null
    return lift > 0.06 ? { lift: 0.25 } : null
  }
  if (drill === 'final') {
    if (s.parked) return {}
    if (!l.started && lift > -0.06) return null
    l.started = true
    // The instructor only holds the centreline. Let the pilot fly
    // the slope and choose when to brake and level off.
    return { lift: clamp(lift, -0.44, 0.44), brake }
  }
  if (drill === 'timing') {
    if ((leg < 2 || l.reason) && ((cue === 'boost' && !boost) || (cue === 'roll' && !roll))) return null
    return { boost, roll }
  }
  if (drill === 'solo') {
    if (!l.started && !steer && !lift && !boost && !roll) return null
    l.started = true
    return { lift, steer, boost, brake, roll }
  }
  const pitch = drill === 'pitch'
  const axis = pitch ? lift : steer
  const direction = cue === 'straight' ? 0 : cue === 'right' || cue === 'up' ? 1 : -1
  // Remove the pauses for the last two gates. Never steer for the pilot.
  if (leg < 2 || l.reason) {
    if (!l.started && direction && axis * direction <= 0) return null
    if (axis * direction < 0 || (!direction && Math.abs(axis) > 0.02)) return null
  }
  l.started = true
  return pitch ? { lift: lift * 0.7 } : { steer: steer * 0.48 }
}

// Return to a known flyable approach, preserving earlier rings and
// precision awards. Avoid restoring a bad heading or an empty boost tank.
function retry(s, reason) {
  const { drill, retries } = s.lesson
  const next = startDrill(drill)
  next.time = s.time
  const course = training[drill]
  if (course && s.progress) {
    const { x, y, z } = course.route[s.progress - 1]
    Object.assign(next, { x, y, z, progress: s.progress, centers: s.centers, perfect: s.perfect })
    next.lesson.leg = s.progress
    next.lesson.hits = s.lesson.hits
  }
  Object.assign(next.lesson, { retries: retries + 1, reason })
  return next
}

// Called after the same physics tick as a race. Return a new attempt,
// 'finish', or nothing. A lesson can never finish a Tour mission.
export function drillStep(s, event) {
  const l = s.lesson
  const { drill, leg } = l
  const course = training[drill]
  if (event === 'complete') return 'finish'
  if (event === 'crash') return retry(s, drill === 'final' ? 'early' : 'low')
  if (course) {
    if (event === 'pass') {
      l.leg = s.progress
      l.started = drill === 'solo'
      delete l.reason
      return
    }
    const g = course.route[s.progress]
    const dx = s.x - g.x, dy = s.y - g.y
    if (s.parked || s.z <= g.z || Math.abs(s.heading) > 1.35 || Math.abs(dx) > 360 || Math.abs(dy) > 290) {
      const horizontal = dx > 0 ? 'wideRight' : 'wideLeft'
      const vertical = dy > 0 ? 'high' : 'low'
      return retry(s, s.miss || (Math.abs(dx) > Math.abs(dy) ? horizontal : vertical))
    }
  } else if (drill === 'show') {
    if (l.flying && figureFinished(s)) {
      l.flying = false
      if (++l.leg === figures.length) return 'finish'
    }
  } else if (drill === 'stall') {
    if (leg === 0 && s.stalled) l.leg++
    if (leg === 1 && !s.stalled && s.pitch < 0) l.leg++
    if (leg === 2 && s.speed >= 55) l.leg++
    if (leg === 3 && s.verticalSpeed > 3) return 'finish'
  } else {
    if (s.parked) {
      if (s.landing.speed > 49) return retry(s, 'fast')
      l.leg = 3
      if (!s.speed) return 'finish'
    } else if (s.z < strip.z - 240 || s.y > 260) return retry(s, 'high')
    else l.leg = s.y < 30 ? 2 : s.z <= strip.z + 610 ? 1 : 0
  }
}
