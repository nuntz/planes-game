import assert from 'node:assert/strict'
import test from 'node:test'
import { lessonCue, lessonInput, startLesson, lessonProgress, crossing } from '../src/school.js'
import { briefing, graduation, graduateBadge, lessonPrompt } from '../src/schoolUI.js'
import { deliver, migrateCourier } from '../src/deliveries.js'
import { advance, target } from '../src/flight.js'
import { conditions, tickWeather, pinnedSky } from '../src/weather.js'
import { drillStep, syllabus, lessons } from '../src/drills.js'
import { flightKeys } from '../src/keyboard.js'
import { bearing, turn, courseFor } from '../src/world.js'
import { setLanguage, tr } from '../src/i18n.js'

function fly(account, boost) {
  const clock = { dayTime: 0, weatherTime: 360 }
  const sky = conditions(clock)
  let s = startLesson()
  const seen = new Set()
  let wall = 0
  for (let i = 0; i < 7200; i++) {
    const cue = lessonCue(s)
    if (!seen.has(cue)) {
      seen.add(cue)
      s = JSON.parse(JSON.stringify(s))
      if (['takeoff', 'climb', 'level', 'descend', 'brake'].includes(cue) && !s.takeoff) {
        const before = structuredClone(s)
        for (let j = 0; j < 25; j++) {
          assert.equal(lessonInput(s, { lift: cue === 'level' ? 1 : 0, roll: 1, boost: 1 }), null)
        }
        assert.deepEqual(s, before)
      }
    }
    const lift = cue === 'climb' || cue === 'takeoff' ? 0.7 : cue === 'descend' ? -1 : 0
    const command = lessonInput(s, {
      lift,
      brake: cue === 'brake',
      boost: cue === 'boost' && boost,
      steer: 1,
    })
    if (!command) continue
    wall += 1 / (crossing(s) ? 150 : 60)
    tickWeather(clock, 1 / 60, sky, s.delivery || s.lesson.bill)
    assert.equal(sky.name, 'Clear')
    const event = advance(s, command, 1 / 60, null, sky)
    if (event === 'touchdown') {
      assert.equal(s.landing.x, 7000)
      assert.ok(deliver(s, account))
      s = JSON.parse(JSON.stringify(s))
      assert.equal(deliver(s, account), undefined)
    }
    if (event === 'delivered') {
      assert.deepEqual(clock, { dayTime: 0, weatherTime: 360 })
      assert.ok(wall < 70 && wall > 50)
      assert.equal(s.crashes, 0)
      assert.equal(s.speed, 0)
      assert.ok(seen.has('postcards') && seen.has('cargo') && seen.has('landed'))
      return s.lesson.bill
    }
  }
  assert.fail('lesson did not reach rollout')
}

test('the guided crossing waits for real controls and pays once at touchdown without an assisted best', () => {
  const account = migrateCourier({})
  const bill = fly(account, false)
  assert.equal(bill.to, 8)
  assert.equal(bill.from, 1)
  assert.equal(bill.cargo, 'Perishable')
  assert.equal(bill.shortField, 25)
  assert.ok(bill.elapsed <= bill.par)
  assert.ok(bill.total >= 45)
  assert.equal(account.coins, bill.total)
  assert.equal(account.completed, 1)
  assert.equal(account.streak, undefined)
  assert.equal(account.bests, undefined)
  assert.match(
    graduation(bill, account, () => ''),
    /Lagoon Express/,
  )
})

test('practice cannot farm coins, rank, streak or times and keeps the last solo receipt', () => {
  const account = {
    ...migrateCourier({}),
    completed: 5,
    streak: 4,
    coins: 78,
    bests: {},
    last: { total: 54 },
  }
  const before = structuredClone(account)
  const bill = fly(account, true)
  assert.equal(bill.total, 0)
  assert.ok(bill.practice)
  assert.deepEqual(account, before)
})

test('the instructor follows the current device, pitch inversion and language', () => {
  const s = startLesson()
  const save = { controls: { padInvert: true, mouseInvert: true }, climbKey: 'S' }
  const key = (mode) => lessonPrompt(s, mode, save).key
  assert.equal(key('keyboard'), 'S / ↓')
  assert.equal(key('gamepad'), 'Stick down')
  assert.equal(key('touch'), 'Stick up')
  assert.equal(key('mouse'), 'Drag down')
  s.lesson.leg = 'descend'
  assert.equal(key('gamepad'), 'Stick up')
  assert.equal(key('keyboard'), 'W / ↑')
  try {
    setLanguage('fr')
    assert.equal(key('keyboard'), 'Z / ↑')
    migrateCourier(save)
    const lesson = briefing(save, () => '', true)
    assert.match(lesson, /pêches/)
    assert.ok(lesson.includes('<kbd class="keyboardHint">Z / ↑</kbd>'))
    assert.ok(lesson.includes('<kbd class="padHint">' + key('gamepad') + '</kbd>'))
    s.lesson.leg = 'brake'
    assert.equal(key('gamepad'), 'LT')
    assert.equal(key('keyboard'), 'Espace')
    assert.equal(key('touch'), 'Frein')
  } finally {
    setLanguage('en')
  }
})

// Sample prompts every 1/6 second, including keyboard ramp-up, the
// instructor's pauses and the real forecast for each training area.
function practice(id, pilot) {
  let s = startLesson(id)
  const clock = { dayTime: 80, weatherTime: 120 }
  const sky = conditions(clock, {}, pinnedSky(s, {}))
  const keys = flightKeys()
  const seen = new Set()
  let held = []
  for (let i = 0; i < 2600; i++) {
    const cue = lessonCue(s)
    const stage = s.lesson.leg
    if (!seen.has(stage)) {
      assert.equal(stage, seen.size)
      seen.add(stage)
      s = JSON.parse(JSON.stringify(s))
    }
    assert.ok(Number.isFinite(lessonProgress(s)))
    if (!(i % 10)) {
      const next = pilot(s, cue)
      for (const key of held) if (!next.includes(key)) keys.release(key)
      for (const key of next) keys.press(key)
      held = next
    }
    const dt = 1 / 60
    const command = lessonInput(s, {
      ...keys.step(dt), boost: +keys.active('ShiftLeft'), brake: +keys.active('Space'),
      roll: +keys.active('KeyE'), loop: keys.active('KeyK'), immelmann: keys.active('KeyU'),
    })
    if (!command) continue
    tickWeather(clock, dt, sky, pinnedSky(s, {}))
    const event = advance(s, command, dt, null, sky)
    const outcome = drillStep(s, event)
    if (outcome === 'finish') {
      assert.equal(seen.size, 4)
      assert.deepEqual(clock, { dayTime: 80, weatherTime: 120 })
      assert.equal(s.crashes, 0)
      return s
    }
    if (outcome) {
      s = outcome
      keys.clear()
    }
  }
  assert.fail(id + ' stuck on ' + lessonCue(s))
}

function follow(s, cue) {
  return {
    right: ['KeyD'], left: ['KeyA'], up: ['KeyW'], down: ['KeyS'],
    roll: ['KeyE'], loop: ['KeyK'], immelmann: ['KeyU'], boost: ['ShiftLeft'],
    break: ['KeyW'], power: ['ShiftLeft'], recover: ['KeyW'],
    glide: ['KeyS'], slow: ['KeyS', 'Space'], flare: ['Space'],
  }[cue] ?? []
}

test('the coaching cues fly every exercise through real physics and all four steps', () => {
  for (const id of ['turns', 'pitch', 'timing', 'show', 'stall', 'final']) {
    const s = practice(id, follow)
    assert.equal(s.lesson.retries, 0, id)
    if (courseFor(s)) {
      assert.equal(s.progress, 4)
      assert.equal(s.lesson.hits.length, 4)
      assert.ok(s.perfect >= 2)
    } else if (id === 'final') {
      assert.ok(s.parked && s.landing.x === 7000 && !s.speed)
    } else if (id === 'show') {
      assert.ok(Math.cos(s.heading) < -0.99 && !s.arc && !s.spin)
    } else assert.ok(s.speed > 50 && s.verticalSpeed > 0 && !s.stalled)
  }
})

test('missing a required action keeps earlier rings and waits on the retry', () => {
  let waited = false
  const s = practice('timing', (s, cue) => {
    if (s.progress === 2 && !s.lesson.retries) return []
    if (s.lesson.retries && cue === 'boost' && !waited) {
      assert.equal(s.lesson.reason, 'Boost required')
      assert.equal(s.lesson.hits.length, 2)
      assert.equal(lessonInput(s, {}), null)
      waited = true
    }
    return follow(s, cue)
  })
  assert.ok(waited)
  assert.equal(s.lesson.retries, 1)
  assert.equal(s.perfect, 4)
  assert.equal(s.lesson.hits.length, 4)
})

test('the solo circuit needs both axes and real actions, with no pauses once underway', () => {
  const s = practice('solo', (s, cue) => {
    if (s.time) assert.ok(lessonInput(s, {}))
    const g = target(s)
    const horizontal = turn(bearing(s, g) - s.heading - 0.1 * s.bank)
    const vertical = g.y - s.y - 12 * Math.sin(s.pitch)
    const next = follow(s, cue)
    if (Math.abs(horizontal) > 0.06) next.push(horizontal > 0 ? 'KeyD' : 'KeyA')
    if (Math.abs(vertical) > 6) next.push(vertical > 0 ? 'KeyW' : 'KeyS')
    return next
  })
  assert.equal(s.lesson.retries, 0)
  assert.equal(s.perfect, 4)
  assert.equal(s.id, -1)
  assert.equal(s.lesson.hits.length, 4)
})

test('all lessons have localized plans, completion marks and a lasting graduate badge', () => {
  const save = { controls: {}, school: {} }
  migrateCourier(save)
  assert.equal(graduateBadge(save, () => ''), '')
  for (const id of syllabus) save.school[id] = 0
  try {
    for (const language of ['en', 'fr', 'es']) {
      setLanguage(language)
      assert.ok(graduateBadge(save, () => '').includes(tr('Flight school graduate')))
      for (const id of syllabus) {
        const html = briefing(save, () => '', true, id)
        assert.equal(html.match(/data-study=/g).length, 8)
        assert.doesNotMatch(html, /undefined|NaN/)
        if (language !== 'en') assert.notEqual(tr(lessons[id]), lessons[id])
      }
    }
    const s = startLesson('show')
    s.lesson.leg = 1
    assert.equal(lessonPrompt(s, 'gamepad', save).key, 'L3')
    assert.equal(lessonPrompt(s, 'touch', save).key, 'Impulso + Tonel')
    assert.equal(lessonPrompt(s, 'mouse', save).key, 'Alt + Rueda ↑')
  } finally {
    setLanguage('en')
  }
})
