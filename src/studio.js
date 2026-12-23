import { shutterSpeeds } from './motionBlur.js'
import { PhotoCamera } from './camera.js'
import { buttons, focusMenu } from './controls.js'
import { $, icon } from './hud.js'
import { tr, decimal } from './i18n.js'
import { clamp } from './math.js'
import { raceTime } from './racing.js'
import { times, daylight, dayLength } from './weather.js'

const action = (key, glyph, title, text = false) =>
  `<button data-action="${key}" title="${tr(title)}" aria-label="${tr(title)}">${icon(glyph)}${text ? '<span>' + tr(title) + '</span>' : ''}</button>`

const scales = [
  ['fov', 'Field of view', 18, 96, 1],
  ['roll', 'Tilt', -180, 180, 1],
  ['exposure', 'Exposure', -2, 2, 0.1],
  ['shutter', 'Shutter', 0, shutterSpeeds.length - 1, 1],
]
const photoScales = [
  ...scales,
  ['aperture', 'Depth of field', 0, 100, 1],
  ['miniature', 'Tilt-shift', 0, 100, 1],
]
const rates = [0.25, 0.5, 1, 2, 4]
function timeline(duration) {
  return `<div class="timeline">
    ${action('play', 'play', 'Play')}
    <time></time>
    <input type="range" aria-label="${tr('Replay position')}" min="0" max="${duration}" step="any" value="0">
    <time>${raceTime(duration)}</time>
    ${action('previous', 'previous', 'Previous frame')}
    ${action('next', 'next', 'Next frame')}
    <button data-action="rate" title="${tr('Playback speed')}">1×</button>
    ${action('loop', 'loop', 'Loop')}
  </div>`
}

function layout(clip, title, modes) {
  return `<div class="thirds" hidden></div>
    <div class="studioTitle glass">${icon(clip ? 'film' : 'camera')}<div>
      <strong>${tr(clip ? 'Replay' : 'Photo mode')}</strong>
      <small>${title}</small></div></div>
    <div class="studioTools glass">
      ${action('reset', 'reset', 'Reset camera')}
      ${action('grid', 'grid', 'Grid')}
      ${action('hide', 'eye', 'Hide controls (H)')}
      ${action('exit', 'close', 'Close')}
    </div>
    <div class="lensPanel glass" hidden>
      ${(clip ? scales : photoScales)
        .map(
          ([key, name, min, max, step]) =>
            `<label>${tr(name)}<output></output><input data-scale="${key}" type="range" min="${min}" max="${max}" step="${step}"></label>`,
        )
        .join('')}
      <div class="hours">
        ${Object.entries(times)
          .map(([name, hour]) => `<button data-sun="${hour}">${tr(name)}</button>`)
          .join('')}
      </div>
      <div class="subjects">
        ${clip?.rings ? action('rings', 'flag', 'Show rings', true) : ''}
        <button data-action="plane">${icon('plane')}${tr('Show aircraft')}</button>
      </div>
    </div>
    <div class="studioDock">
      <div class="studioHint" role="status"></div>
      <div class="glass">
        ${clip ? timeline(clip.duration) : ''}
        <div class="cameraBar">
          <div class="views">${modes.map((name) => `<button data-view="${name}">${tr(name)}</button>`).join('')}</div>
          ${action('lens', 'settings', 'Lens', true)}
          ${action('capture', 'camera', 'Save PNG', true)}
        </div>
      </div>
    </div>
    <div class="movePad" hidden>
      <div class="panStick glass"><i></i></div>
      <div class="elevator glass"><button data-lift="1" aria-label="${tr('Move up')}">＋</button><button data-lift="-1" aria-label="${tr('Move down')}">−</button></div>
    </div>`
}

export function studioControls(clip, title, close) {
  const lens = new PhotoCamera(clip)
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const modes = clip ? ['Chase', 'Orbit', 'Fly-by', 'Cockpit', 'Free'] : ['Orbit', 'Cockpit', 'Free']
  const host = document.createElement('div')
  host.id = 'studio'
  host.tabIndex = -1
  host.innerHTML = layout(clip, title, modes)
  document.body.append(host)
  host.focus()
  const find = (selector) => host.querySelector(selector)
  const button = (key) => find(`[data-action="${key}"]`)
  const pressed = (node, on) => node.setAttribute('aria-pressed', String(on))
  const hint = find('.studioHint'),
    grid = find('.thirds'),
    panel = find('.lensPanel')
  const scrub = find('.timeline input'),
    stick = find('.panStick')
  const keys = new Set(),
    fingers = new Map()
  let time = 0,
    rate = 1,
    playing = false,
    loop = false
  let lift = 0,
    right = 0,
    forward = 0,
    dirty = true,
    capture = false
  let messageTimer
  function showHint() {
    const free = lens.mode === 'Free'
    host.classList.toggle('cockpit', lens.mode === 'Cockpit')
    hint.textContent = matchMedia('(pointer: coarse)').matches
      ? tr(free ? 'Drag to look · Stick to move · Pinch to zoom' : 'Drag to look · Pinch to zoom')
      : tr(
          free
            ? 'Drag to look · WASD to move · Q / E down and up · Shift for speed'
            : 'Drag to look · Scroll to zoom · H to hide controls',
        )
    if (lens.mode === 'Fly-by') hint.textContent = tr('Automatic tracking')
  }
  function notice(message) {
    hint.textContent = tr(message)
    clearTimeout(messageTimer)
    messageTimer = setTimeout(showHint, 2400)
  }
  function updateScales() {
    for (const input of host.querySelectorAll('[data-scale]')) {
      const key = input.dataset.scale
      input.value = lens[key]
      const output = input.previousElementSibling
      if (key === 'shutter') {
        input.disabled = reducedMotion.matches
        output.value = input.disabled
          ? tr('Reduced motion')
          : lens.shutter
            ? '1/' + shutterSpeeds[lens.shutter] + ' s'
            : tr('Off')
        input.setAttribute('aria-valuetext', output.value)
      } else if (key === 'aperture' || key === 'miniature') {
        output.value = lens[key] ? lens[key] + '%' : tr('Off')
        input.setAttribute('aria-valuetext', output.value)
      } else output.value = key === 'exposure' ? decimal(lens[key], 1) + ' EV' : Math.round(lens[key]) + '°'
    }
    dirty = true
  }
  function refresh() {
    updateScales()
    for (const b of host.querySelectorAll('[data-view]')) pressed(b, b.dataset.view === lens.mode)
    for (const b of host.querySelectorAll('[data-sun]')) pressed(b, +b.dataset.sun === lens.hour)
    if (clip?.rings) pressed(button('rings'), lens.rings)
    pressed(button('plane'), !lens.hidePlane)
    pressed(button('grid'), !grid.hidden)
    pressed(button('lens'), !panel.hidden)
    find('.movePad').hidden = lens.mode !== 'Free' || !panel.hidden
    showHint()
  }
  function select(mode) {
    lens.select(mode)
    if (mode === 'Cockpit') lens.hidePlane = false
    release()
    refresh()
  }
  function play(on) {
    if (!clip) return
    if (on && time >= clip.duration) seek(0)
    playing = on
    const b = button('play')
    b.innerHTML = icon(on ? 'pause' : 'play')
    b.title = tr(on ? 'Pause' : 'Play')
    b.setAttribute('aria-label', b.title)
  }
  function seek(value) {
    time = clamp(value, 0, clip.duration)
    scrub.value = time
    find('time').textContent = raceTime(time)
    scrub.setAttribute('aria-valuetext', raceTime(time))
    dirty = true
  }
  if (clip) {
    seek(0)
    play(true)
    pressed(button('loop'), false)
    scrub.onpointerdown = () => play(false)
    scrub.oninput = () => {
      play(false)
      seek(+scrub.value)
    }
  }
  refresh()
  function release() {
    keys.clear()
    fingers.clear()
    lift = right = forward = 0
    stick.firstChild.style.transform = ''
  }
  const redraw = () => {
    dirty = true
  }
  addEventListener('resize', redraw)
  reducedMotion.addEventListener('change', updateScales)
  function act(key) {
    if (key === 'exit') {
      removeEventListener('resize', redraw)
      reducedMotion.removeEventListener('change', updateScales)
      clearTimeout(messageTimer)
      host.remove()
      close()
      return
    }
    if (key === 'hide') {
      host.classList.toggle('clean')
      host.focus()
    }
    if (key === 'cycle') select(modes[(modes.indexOf(lens.mode) + 1) % modes.length])
    if (key === 'grid') grid.hidden = !grid.hidden
    if (key === 'lens') panel.hidden = !panel.hidden
    if (key === 'rings') lens.rings = !lens.rings
    if (key === 'plane') lens.hidePlane = !lens.hidePlane
    if (key === 'reset') {
      release()
      lens.reset()
      grid.hidden = true
    }
    if (key === 'play') play(!playing)
    if (key === 'loop') {
      loop = !loop
      pressed(button('loop'), loop)
    }
    if (key === 'rate') {
      rate = rates[(rates.indexOf(rate) + 1) % rates.length]
      button('rate').textContent = decimal(rate, rate === 0.25 ? 2 : rate === 0.5 ? 1 : 0) + '×'
    }
    if (key === 'previous' || key === 'next') {
      play(false)
      seek(time + (key === 'previous' ? -1 : 1) / 30)
    }
    if (key === 'capture') {
      play(false)
      capture = true
    }
    refresh()
  }
  host.onclick = (e) => {
    e.stopPropagation()
    const b = e.target.closest('button')
    if (!b) return
    if (e.detail) host.focus()
    if (b.dataset.action) act(b.dataset.action)
    if (b.dataset.view) select(b.dataset.view)
    if ('sun' in b.dataset) {
      const hour = +b.dataset.sun
      lens.hour = lens.hour === hour ? null : hour
      refresh()
    }
  }
  host.oninput = ({ target }) => {
    if (!target.dataset.scale) return
    lens[target.dataset.scale] = +target.value
    updateScales()
  }
  function zoom(ratio) {
    if (lens.mode === 'Orbit') lens.distance = clamp(lens.distance * ratio, 0.38, 12)
    else lens.fov = clamp(lens.fov * ratio, 18, 96)
    updateScales()
  }
  host.onwheel = (e) => {
    if (e.target.closest('.lensPanel') || e.metaKey) return
    e.preventDefault()
    zoom(Math.exp(clamp(e.deltaY * 0.0015, -0.6, 0.6)))
  }
  function pan(e) {
    const box = stick.getBoundingClientRect()
    const x = e.clientX - box.left - box.width / 2,
      y = e.clientY - box.top - box.height / 2
    const radius = Math.max(30, Math.hypot(x, y))
    right = x / radius
    forward = -y / radius
    stick.firstChild.style.transform = 'translate(' + right * 27 + 'px,' + -forward * 27 + 'px)'
  }
  host.onpointerdown = (e) => {
    const target = e.target.closest('[data-lift],.panStick') || e.target
    if (target === host) {
      host.focus()
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, moved: false })
    } else if (target === stick) pan(e)
    else if (target.dataset.lift) lift = +target.dataset.lift
    else return
    target.setPointerCapture(e.pointerId)
  }
  host.onpointermove = (e) => {
    if (stick.hasPointerCapture(e.pointerId)) return pan(e)
    const point = fingers.get(e.pointerId)
    if (!point) return
    const dx = e.clientX - point.x,
      dy = e.clientY - point.y
    if (Math.abs(dx) + Math.abs(dy) > 1) point.moved = true
    const other = Array.from(fingers.values()).find((p) => p !== point)
    if (other) {
      other.moved = point.moved = true
      const d = (x, y) => Math.max(8, Math.hypot(x - other.x, y - other.y))
      zoom(d(point.x, point.y) / d(e.clientX, e.clientY))
    } else {
      const scale = (lens.fov * Math.PI) / (180 * innerHeight)
      lens.look(dx * scale, -dy * scale)
      dirty = true
    }
    point.x = e.clientX
    point.y = e.clientY
  }
  host.onlostpointercapture = (e) => {
    if (e.target === stick) {
      right = forward = 0
      stick.firstChild.style.transform = ''
    }
    if (e.target.dataset.lift) lift = 0
    const point = fingers.get(e.pointerId)
    if (point && !point.moved && host.classList.contains('clean')) act('hide')
    fingers.delete(e.pointerId)
  }
  function keydown(e, key) {
    if (
      key === 'Tab' ||
      (e.target.tagName === 'INPUT' && key.startsWith('Arrow')) ||
      (e.target.tagName === 'BUTTON' && (key === 'Enter' || key === 'Space'))
    )
      return
    e.preventDefault()
    keys.add(key)
    if (e.repeat) return
    if (key === 'Escape' || key === 'KeyV' || (key === 'KeyI' && clip)) return act('exit')
    const shortcut = {
      KeyC: 'cycle',
      KeyH: 'hide',
      KeyG: 'grid',
      KeyR: 'reset',
      Enter: 'capture',
      Space: 'play',
    }
    if (shortcut[key]) act(shortcut[key])
    if (clip && ['Comma', 'Period'].includes(key)) act(key === 'Comma' ? 'previous' : 'next')
  }
  function controller(pad) {
    const { pressed, dpad, nav } = pad
    if (pressed & (buttons.back | buttons.pause)) return act('exit')
    if (pressed & buttons.camera) act('cycle')
    if (pressed & buttons.retry) act('hide')
    if (host.classList.contains('clean')) {
      if (pressed & buttons.fly) act(clip ? 'play' : 'capture')
    } else {
      if (document.activeElement === host) button(clip ? 'play' : 'capture').focus()
      const current = document.activeElement
      if (dpad && current.type === 'range' && (nav === 'left' || nav === 'right')) {
        const direction = nav === 'left' ? -1 : 1
        if (current === scrub) {
          play(false)
          seek(time + direction)
        } else {
          current.stepUp(direction)
          current.dispatchEvent(new Event('input', { bubbles: true }))
        }
        return
      }
      const b = focusMenu(host, dpad ? nav : '')
      if (pressed & buttons.fly) {
        if (b === scrub) act('play')
        else b?.click()
      }
    }
  }
  function update(dt, pad) {
    let step = 0
    if (playing) {
      step = dt * rate
      const next = time + step
      seek(loop ? next % clip.duration : next)
      if (time >= clip.duration) play(false)
    }
    const axis = (pos, neg) => +keys.has(pos) - keys.has(neg)
    const dx = axis('ArrowRight', 'ArrowLeft') + (pad?.look?.x || 0)
    const dy = axis('ArrowUp', 'ArrowDown') + (pad?.look?.y || 0)
    if (dx || dy) {
      lens.look(dx * dt * 1.6, dy * dt * 1.6)
      dirty = true
    }
    const x = right + axis('KeyD', 'KeyA') + (pad?.stick?.x || 0)
    const y = lift + axis('KeyE', 'KeyQ') + (pad?.roll || 0)
    const z = forward + axis('KeyW', 'KeyS') + (pad?.stick?.y || 0)
    if (lens.mode === 'Free' && (x || y || z)) {
      const speed = dt * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 245 : 21)
      lens.move(x * speed, y * speed, z * speed)
      dirty = true
    }
    const wheel = axis('Minus', 'Equal') + (pad?.brake || 0) - (pad?.boost || 0)
    const zoomAxis = lens.mode === 'Free' ? wheel : wheel - z
    if (zoomAxis) zoom(Math.exp(dt * zoomAxis * 1.6))
    if (!dirty) return
    dirty = false
    const save = capture
    capture = false
    return { clip, lens, time, step, save, pose: clip?.sample(time) }
  }
  return {
    close: () => act('exit'),
    keydown,
    keyup: (key) => keys.delete(key),
    controller,
    update,
    blur() {
      release()
      play(false)
    },
    downloaded(ok) {
      if (host.isConnected) notice(ok ? 'PNG ready' : 'Could not save photo')
    },
  }
}

export function studioSky(sky, hour) {
  return hour === null ? sky : daylight((hour * dayLength) / 24, { ...sky })
}

export function savePhoto(done) {
  // Read in the render callback, before WebGL discards its drawing buffer.
  $('world').toBlob((blob) => {
    if (!blob) return done(false)
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'AzureAirClub-' + new Date().toISOString().replace(/[:.]/g, '-') + '.png'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    done(true)
  }, 'image/png')
}
