const legacy = {
  13: 'Enter',
  16: 'ShiftLeft',
  27: 'Escape',
  32: 'Space',
  37: 'ArrowLeft',
  38: 'ArrowUp',
  39: 'ArrowRight',
  40: 'ArrowDown',
}
const aliases = new Map(
  Object.entries({
    Shift: 'ShiftLeft',
    ' ': 'Space',
    Spacebar: 'Space',
    Esc: 'Escape',
    Return: 'Enter',
    NumpadEnter: 'Enter',
    Left: 'ArrowLeft',
    Right: 'ArrowRight',
    Up: 'ArrowUp',
    Down: 'ArrowDown',
  }),
)

// Prefer physical positions for WASD. Some keyboards report only the key value.
export function keyName(event) {
  const { code, key, keyCode } = event
  if (code && code !== 'Unidentified') return aliases.get(code) || code
  if (key && key !== 'Unidentified') {
    if (/^[a-z]$/i.test(key)) return 'Key' + key.toUpperCase()
    return aliases.get(key) || key.replace(/^UIKeyInput(Left|Right|Up|Down)Arrow$/, 'Arrow$1')
  }
  return legacy[keyCode] || (keyCode >= 65 && keyCode <= 90 ? 'Key' + String.fromCharCode(keyCode) : '')
}

// Move the virtual stick out over the hold, sampling halfway through each
// physics step. The aircraft already eases back to level, so let go promptly
// and start countersteering from the center without a second layer of lag.
function axis(seconds) {
  let position = 0
  return (duration, dt) => {
    if (duration * position <= 0) position = 0
    if (!duration) return 0
    const start = position
    position = Math.max(-1, Math.min(1, start + duration / seconds))
    // A buffered tap can end partway through this step. Count only its share.
    return ((start + position) / 2) * (Math.abs(duration) / dt)
  }
}

// Keep brief taps that begin and end between frames. Sample WASD and the
// arrows as a single stick so aliases never double the response.
export function flightKeys() {
  const held = new Set()
  const taps = new Map()
  const horizontal = axis(0.38)
  const vertical = axis(0.48)
  const remaining = (key) => (held.has(key) ? Infinity : taps.get(key) || 0)
  const duration = (key, arrow, dt) => Math.min(dt, Math.max(remaining(key), remaining(arrow)))
  return {
    press(key) {
      if (held.has(key)) return
      held.add(key)
      taps.set(key, 0.07)
    },
    release(key) {
      held.delete(key)
    },
    active(key) {
      return remaining(key) > 0
    },
    step(dt, climbKey = 'W') {
      const x = duration('KeyD', 'ArrowRight', dt) - duration('KeyA', 'ArrowLeft', dt)
      const up = climbKey === 'S' ? 'KeyS' : 'KeyW'
      const down = climbKey === 'S' ? 'KeyW' : 'KeyS'
      const y = duration(up, 'ArrowUp', dt) - duration(down, 'ArrowDown', dt)
      for (const [key, time] of taps) {
        if (time <= dt) taps.delete(key)
        else taps.set(key, time - dt)
      }
      return { steer: horizontal(x, dt), lift: vertical(y, dt) }
    },
    clear() {
      held.clear()
      taps.clear()
      horizontal(0, 0)
      vertical(0, 0)
    },
  }
}
