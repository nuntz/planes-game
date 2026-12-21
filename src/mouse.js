import { stickOutput } from './controls.js'

// Anchor a virtual stick at the press, anywhere on the sky. Pointer capture
// keeps a turn going across the map, HUD buttons and the canvas edges.
export function flightMouse(world, dial, settings, engage, tap) {
  let center,
    pointer,
    wheelAt = -Infinity
  const output = { x: 0, y: 0, boost: false, brake: false }
  function centerStick() {
    center = null
    output.x = output.y = 0
    dial.hidden = true
  }
  function clear() {
    centerStick()
    output.boost = output.brake = false
    if (pointer != null && world.hasPointerCapture(pointer)) world.releasePointerCapture(pointer)
    pointer = null
  }
  function move(e) {
    if (e.pointerId === pointer) {
      const boost = !!(e.buttons & 2),
        brake = !!(e.buttons & 4)
      if (boost && !output.boost) tap('ShiftLeft')
      if (brake && !output.brake) tap('Space')
      output.boost = boost
      output.brake = brake
      if (!(e.buttons & 1) && settings.mouseMode === 'drag') centerStick()
      if (e.buttons & 1 && !center && settings.mouseMode === 'drag') anchor(e)
    }
    if (!center) return
    const dx = e.clientX - center.x,
      dy = e.clientY - center.y
    const range = Math.min(settings.mouseRange, innerWidth * 0.28, innerHeight * 0.28)
    const factor = Math.min(1, range / (Math.hypot(dx, dy) || 1))
    const stick = stickOutput(dx / range, dy / range, 4 / range, 0.45, settings.mouseInvert)
    output.x = stick.x
    output.y = stick.y
    dial.style.setProperty('--length', Math.min(range, Math.hypot(dx, dy)) + 'px')
    dial.style.setProperty('--angle', Math.atan2(dy, dx) + 'rad')
    dial.firstChild.style.transform = 'translate(' + dx * factor + 'px,' + dy * factor + 'px)'
  }
  function anchor(e) {
    center = { x: e.clientX, y: e.clientY }
    dial.style.left = center.x + 'px'
    dial.style.top = center.y + 'px'
    dial.style.width = 2 * Math.min(settings.mouseRange, innerWidth * 0.28, innerHeight * 0.28) + 'px'
    dial.hidden = false
  }
  function down(e) {
    if (e.altKey) clear()
    if (e.button > 2 || settings.mouseMode === 'look' || e.altKey) return false
    e.preventDefault()
    engage()
    pointer = e.pointerId
    world.setPointerCapture(pointer)
    if (e.button === 0 && settings.mouseMode === 'toggle') {
      if (center) centerStick()
      else anchor(e)
    }
    move(e)
    return true
  }
  function up(e) {
    if (e.pointerId !== pointer) return
    pointer = null
    output.boost = output.brake = false
    if (settings.mouseMode !== 'toggle') centerStick()
  }
  world.addEventListener('contextmenu', (e) => {
    if (settings.mouseMode !== 'look') e.preventDefault()
  })
  world.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey || settings.mouseMode === 'look' || !e.deltaY) return
      e.preventDefault()
      if (e.timeStamp - wheelAt > 240 && engage()) {
        if (e.altKey) tap(e.deltaY < 0 ? 'KeyK' : 'KeyU')
        else tap(e.deltaY < 0 ? 'KeyQ' : 'KeyE')
      }
      wheelAt = e.timeStamp
    },
    { passive: false },
  )
  world.addEventListener('lostpointercapture', up)
  world.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse' && pointer == null) centerStick()
  })
  window.addEventListener('resize', clear)
  return { down, move, up, clear, output }
}
