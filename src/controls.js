import { clamp } from './world.js'

export const defaults = {
  mouseMode: 'drag',
  mouseRange: 115,
  mouseInvert: false,
  padInvert: false,
  padCurve: 0.45,
  deadZone: 0.15,
  rumble: true,
}

// Remove drift radially, then blend in a quadratic for finer corrections.
// Keep the direction of diagonals and the full throw at the rim.
export function stickOutput(x, y, dead, curve, invert = false) {
  const radius = Math.hypot(x, y)
  if (!Number.isFinite(radius) || radius <= dead) return { x: 0, y: 0 }
  const amount = clamp((radius - dead) / (1 - dead))
  const scale = (amount * (1 - curve + curve * amount)) / radius
  return { x: x * scale, y: (invert ? y : -y) * scale }
}

const trigger = (button) => clamp(((button?.value ?? +!!button?.pressed) - 0.08) / 0.88)
export function readPad(pad, settings) {
  const axes = pad.axes
  const held = pad.buttons.reduce((mask, b, i) => (b.pressed ? mask | (1 << i) : mask), 0)
  const stick = stickOutput(axes[0], axes[1], settings.deadZone, settings.padCurve, settings.padInvert)
  const look = stickOutput(axes[2], axes[3], Math.max(0.16, settings.deadZone), 0.3)
  return {
    held,
    stick,
    look,
    boost: trigger(pad.buttons[7]),
    brake: trigger(pad.buttons[6]),
    roll: Number(!!(held & buttons.rightRoll)) - Number(!!(held & buttons.leftRoll)),
  }
}

// Button indices follow the browser's standard gamepad layout.
export const buttons = {
  fly: 1 << 0,
  back: 1 << 1,
  retry: 1 << 2,
  camera: 1 << 3,
  leftRoll: 1 << 4,
  rightRoll: 1 << 5,
  pause: 1 << 9,
  loop: 1 << 10,
  immelmann: 1 << 11,
  up: 1 << 12,
  down: 1 << 13,
  left: 1 << 14,
  right: 1 << 15,
}
function menuDirection(held, x, y) {
  if (held & buttons.up) return 'up'
  if (held & buttons.down) return 'down'
  if (held & buttons.left) return 'left'
  if (held & buttons.right) return 'right'
  if (Math.max(Math.abs(x), Math.abs(y)) <= 0.46) return ''
  if (Math.abs(x) > Math.abs(y)) return x < 0 ? 'left' : 'right'
  return y > 0 ? 'up' : 'down'
}

// Poll once per rendered frame, including when the simulation is paused.
// A pad becomes active by deliberate input, never just by being plugged in.
export function controllers() {
  const previous = new Map()
  let index = null,
    blocked = false,
    repeatAt = 0,
    direction = ''
  return {
    reset() {
      const state = previous.get(index)
      blocked = !!(state?.held || state?.moving)
      direction = ''
    },
    sample(pads, settings, time) {
      const connected = Array.from(pads).filter((p) => p && p.connected !== false && p.mapping === 'standard')
      const lost = index !== null && !connected.some((p) => p.index === index)
      if (lost) index = null
      for (const key of previous.keys()) if (!connected.some((p) => p.index === key)) previous.delete(key)
      let active
      for (const pad of connected) {
        const state = readPad(pad, settings)
        const before = previous.get(pad.index)
        previous.set(pad.index, state)
        const pressed = state.held & ~(before?.held || 0)
        const moving =
          Math.hypot(state.stick.x, state.stick.y) > 0.19 ||
          Math.hypot(state.look.x, state.look.y) > 0.24 ||
          state.boost > 0.2 ||
          state.brake > 0.2
        const intent = !!pressed || (moving && !before?.moving)
        state.moving = moving
        if (intent && !lost && index !== pad.index) {
          index = pad.index
          blocked = false
          direction = ''
        }
        if (pad.index === index) active = { pad, ...state, pressed, intent }
      }
      if (!active)
        return { lost, connected: !!connected.length, preview: previous.get(connected[0]?.index)?.stick }
      // Wait for release when entering or leaving a menu. Confirming a
      // selection must not accelerate, roll or immediately reopen a panel.
      const held = active.held
      if (blocked) {
        blocked = !!held || active.moving
        if (blocked) return { connected: true, pad: active.pad, preview: active.stick }
      }
      const next = menuDirection(held, active.stick.x, active.stick.y * (settings.padInvert ? -1 : 1))
      const nav = next && (next !== direction || time >= repeatAt) ? next : ''
      if (nav) repeatAt = time + (next === direction ? 125 : 365)
      direction = next
      const dpad = held & (buttons.up | buttons.down | buttons.left | buttons.right)
      return { connected: true, ...active, nav, dpad }
    },
  }
}

export function vibrate(pad, duration, strength) {
  const actuator = pad?.vibrationActuator
  if (!actuator?.playEffect) return
  try {
    actuator
      .playEffect('dual-rumble', { duration, strongMagnitude: strength * 0.6, weakMagnitude: strength })
      ?.catch(() => {})
  } catch {
    // A controller may disconnect or expose a different effect.
  }
}

// Spatial navigation works with the same responsive layout and scrollable
// aircraft list as mouse and keyboard. Always focus a visible action first.
export function focusMenu(host, direction) {
  if (!direction && host.contains(document.activeElement)) return document.activeElement
  const buttons = Array.from(host.querySelectorAll('button:enabled, input[type=range]:enabled')).filter(
    (b) => b.getClientRects().length,
  )
  const current = document.activeElement
  let target
  if (!buttons.includes(current)) {
    target =
      host.querySelector('.free #chart [aria-pressed=true], .flightRow[aria-current], .flightSky [aria-pressed=true]') ||
      host.querySelector('[data-choice][aria-current]') ||
      host.querySelector('[data-device][aria-pressed="true"]') ||
      host.querySelector('[data-section][aria-pressed="true"]:not([data-section="flight"])') ||
      host.querySelector('.settings [data-language][aria-pressed=true]') ||
      host.querySelector('.primary') ||
      buttons[0]
  } else if (current.closest('.school') && current.matches('[data-lesson], [data-study]') &&
    (direction === 'up' || direction === 'down' || direction === 'left')) {
    const rows = [...host.querySelectorAll('[data-study]')]
    const i = rows.findIndex(row => row.hasAttribute('aria-current'))
    const next = direction === 'left' ? i : i + (direction === 'up' ? -1 : 1)
    if (next < 0) target = host.querySelector('.backMain')
    else if (next >= rows.length) target = host.querySelector('.secondary') ?? host.querySelector('.primary')
    else {
      if (next !== i) rows[next].click()
      target = host.querySelector('[data-study][aria-current]')
    }
  } else if (current.matches('.hangar .primary') && direction === 'left') {
    target = host.querySelector('#fleet [aria-current]')
  } else if (current.matches('[data-select]') && direction === 'right') {
    target = host.querySelector('.preview button')
  } else if (current.matches('[data-event]') && direction === 'right') {
    target = host.querySelector('[data-race][aria-current]') ?? host.querySelector('[data-race]')
  } else if (current.hasAttribute('data-watch') && (direction === 'left' || direction === 'right')) {
    target = host.querySelector(direction === 'left' ? '[data-chapter][aria-current]' : '.flightDetail button')
  } else if (current.matches('button.flightRow')) {
    const selected = host.querySelector('.regionTabs [aria-pressed=true]')
    if (direction === 'up') target = current.previousElementSibling
    if (direction === 'down') target = current.nextElementSibling
    if (direction === 'left' && current.hasAttribute('data-chapter')) return current
    if (direction === 'left') target = selected?.previousElementSibling ?? host.querySelector('[data-event]')
    if (direction === 'right') target = selected?.nextElementSibling ?? host.querySelector('[data-watch], .flightDetail button')
    if (target && !target.getClientRects().length) target = host.querySelector('[data-chapters]')
    if (!target?.matches('button'))
      target = direction === 'up' ? selected ?? host.querySelector('.backMain') : host.querySelector('.flightDetail button')
    else if (target.matches('.flightRow, [data-race-region]')) {
      target.click()
      target = host.querySelector('.flightRow[aria-current]')
    }
  } else if (current.hasAttribute('data-race-region') && (direction === 'left' || direction === 'right')) {
    target = direction === 'left' ? current.previousElementSibling : current.nextElementSibling
  } else if (current.closest('.free, .flightSky')) {
    const group = current.closest('[role=group]')
    if (direction === 'left' || direction === 'right') {
      if (!group) return current
      const options = [...group.querySelectorAll('button')]
      const step = direction === 'left' ? -1 : 1
      target = options[(options.indexOf(current) + step + options.length) % options.length]
      if (!target.matches('[aria-pressed=true]')) target.click()
    } else {
      const stops = buttons.filter(b => !b.hasAttribute('aria-pressed') || b.matches('[aria-pressed=true]'))
      const index = stops.indexOf(group?.querySelector('[aria-pressed=true]') ?? current)
      target = stops[index + (direction === 'up' ? -1 : 1)]
    }
  } else if (direction === 'right' && current.matches('.retryActions button:not(:last-child)')) {
    target = current.nextElementSibling
  } else if (direction === 'left' && current.matches('.retryActions button:not(:first-child)')) {
    target = current.previousElementSibling
  } else if (current.hasAttribute('data-choice')) {
    if (direction === 'down') target = current.nextElementSibling
    if (direction === 'up') target = current.previousElementSibling
    // Narrow phones have no summary beside the rows.
    if (direction === 'right') target = buttons.find((b) => b.hasAttribute('data-open'))
  } else if (current.hasAttribute('data-open') && direction) {
    target = host.querySelector('[data-choice][aria-current]')
  } else if (direction) {
    const vertical = direction === 'up' || direction === 'down'
    const sign = direction === 'up' || direction === 'left' ? -1 : 1
    const box = current.getBoundingClientRect()
    let best = Infinity
    for (const b of buttons) {
      const rect = b.getBoundingClientRect()
      const x = rect.left - box.left + (rect.width - box.width) * 0.5
      const y = rect.top - box.top + (rect.height - box.height) * 0.5
      const forward = sign * (vertical ? y : x)
      if (forward < 6) continue
      const side = Math.abs(vertical ? x : y)
      const gap = side - (vertical ? rect.width + box.width : rect.height + box.height) / 2
      const score = forward + side * 0.35 + Math.max(0, gap) * 3
      if (score < best) {
        best = score
        target = b
      }
    }
  }
  if (target) {
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  return target || current
}
