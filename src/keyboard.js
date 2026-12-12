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

// Sample short taps for a minimum amount of simulation time, even if both
// key events arrived between animation frames. Held keys stay continuous.
export function flightKeys() {
  const held = new Set()
  const taps = new Map()
  return {
    press(key) {
      held.add(key)
      taps.set(key, 0.07)
    },
    release(key) {
      held.delete(key)
    },
    active(key) {
      return held.has(key) || taps.has(key)
    },
    step(dt) {
      for (const [key, remaining] of taps) {
        if (remaining <= dt) taps.delete(key)
        else taps.set(key, remaining - dt)
      }
    },
    clear() {
      held.clear()
      taps.clear()
    },
  }
}
