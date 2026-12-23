import assert from 'node:assert/strict'
import test from 'node:test'
import { lessonCue, lessonInput, startLesson, crossing } from '../src/school.js'
import { briefing, graduation, lessonPrompt } from '../src/schoolUI.js'
import { deliver, migrateCourier } from '../src/deliveries.js'
import { advance } from '../src/flight.js'
import { conditions, tickWeather } from '../src/weather.js'
import { setLanguage } from '../src/i18n.js'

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
