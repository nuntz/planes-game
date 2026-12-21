import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fields } from './world.js'
import { TAU, clamp } from './math.js'
import { language } from './i18n.js'

const white = '#f4fcff',
  black = '#071324',
  gold = '#ffcc37'
const degrees = (v) => ((Math.round(v) % 360) + 360) % 360
const heading = (v) => String(degrees(v)).padStart(3, '0') + '°'
const cardinal = (v) => ['N', 'E', 'S', language === 'fr' ? 'O' : 'W'][degrees(v) / 90]

// Pack only moving faces into one texture. The housings, lettering and
// dashboard stay resident when a needle moves or the compass turns.
export function instruments(cabin, design, scale, offset) {
  const { gauges, light, ivory } = design
  const canvas = document.createElement('canvas')
  const width = gauges.reduce((sum, g) => sum + g.w + 6, 0)
  const height = Math.max(...gauges.map((g) => g.h)) + 6
  const density = scale < 0.7 ? 1 : 2
  canvas.width = density * width
  canvas.height = density * height
  const c = canvas.getContext('2d')
  c.scale(density, density)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  let left = 3
  const faces = gauges.map((g) => {
    g.u = left + g.w / 2
    left += g.w + 6
    const face = g.round ? new T.CircleGeometry(g.w / 2, 64) : new T.PlaneGeometry(g.w, g.h)
    const uv = face.attributes.uv
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (g.u + (uv.getX(i) - 0.5) * g.w) / width, 0.5 + ((uv.getY(i) - 0.5) * g.h) / height)
    face.translate(g.x, -g.y, -721)
    return face
  })
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.generateMipmaps = false
  map.minFilter = T.LinearFilter
  const display = new T.Mesh(mergeGeometries(faces), new T.MeshBasicMaterial({ map }))
  display.scale.set(scale, scale, 1)
  display.position.y = offset
  cabin.add(display)

  function rect(x, y, w, h, color) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function text(value, x, y, size, color = white, maxWidth = 400) {
    c.font = 'bold ' + size + 'px Arial, sans-serif'
    c.fillStyle = color
    c.fillText(value, x, y, maxWidth)
  }
  function arc(r, start, end, color, weight) {
    c.strokeStyle = color
    c.lineWidth = weight
    c.beginPath()
    c.arc(0, 0, r, start - Math.PI / 2, end - Math.PI / 2)
    c.stroke()
  }
  function pointer(y, w, h, color) {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(0, y)
    c.lineTo(-w / 2, y + h)
    c.lineTo(w / 2, y + h)
    c.fill()
  }
  function gradient(top, bottom, ...colors) {
    const g = c.createLinearGradient(0, top, 0, bottom)
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
    return g
  }

  // All round faces use a radius of 100 in dial coordinates.
  function needle(speed, value) {
    const color = ivory ? '#192538' : white
    const scale = speed ? 450 : 2500
    const steps = speed ? 45 : 50
    const angle = 2.43
    const mark = (i) => angle * ((2 * i) / steps - 1)
    rect(
      -100,
      -100,
      200,
      200,
      ivory ? gradient(-96, 100, '#d4be93', '#fff6d9') : gradient(-96, 100, '#050a11', '#142739'),
    )
    arc(87, -angle, angle, ivory ? '#9a865e' : '#46596c', 6)
    if (speed) {
      arc(87, mark(11), mark(32), '#37d5a4', 6)
      arc(87, mark(32), mark(38), gold, 6)
      arc(87, mark(38), angle, '#ff593d', 6)
    } else arc(87, -angle, mark((steps * value) / scale), light, 6)
    for (let i = 0; i <= steps; i++) {
      c.save()
      c.rotate(mark(i))
      const major = i % 5 === 0
      rect(major ? -1.8 : -1, -83, major ? 3.6 : 2, major ? 13 : 7, color)
      if (i % 10 === 0) {
        c.translate(0, -56)
        c.rotate(-mark(i))
        text((i * scale) / steps, 0, 0, 13, color)
      }
      c.restore()
    }
    c.save()
    c.rotate(angle * (2 * clamp(value / scale) - 1))
    pointer(-96, 17, 33, '#09102399')
    pointer(-96, 12, 33, light)
    c.restore()
    text(Math.round(value), 0, 4, 42, color, 99)
    text(speed ? 'km/h' : 'm', 0, 32, 16, color)
    for (let i = 0; i < 5; i++) rect(-20 + i * 9, 61, 5, 8, i < (5 * value) / scale ? light : '#78839266')
  }

  function variometer(rate) {
    arc(85, -2.45, 0, '#ee745a', 7)
    arc(85, 0, 2.45, '#41d6ba', 7)
    for (let i = -10; i <= 10; i++) {
      c.save()
      c.rotate(i * 0.245)
      rect(-1.5, -81, 3, i % 5 ? 8 : 16, white)
      c.restore()
    }
    c.save()
    c.rotate(2.45 * clamp(rate / 100, -1, 1))
    pointer(-94, 17, 47, light)
    c.restore()
    text((rate > 0 ? '+' : '') + rate, 0, 0, 40, white, 113)
    text('m/s', 0, 37, 20, light)
    text('−', -60, 61, 23)
    text('+', 60, 61, 23)
  }
  function compass(hdg) {
    for (let i = 0; i < 72; i++) {
      c.save()
      c.rotate(((i * 5 - hdg) * TAU) / 360)
      rect(-1, -92, 2, i % 3 ? 6 : 12, white)
      if (i % 6 === 0) text(cardinal(i * 5) ?? i / 2, 0, -65, i % 18 ? 14 : 21, i ? white : '#ff715a')
      c.restore()
    }
    pointer(-79, 16, -18, gold)
    text(heading(hdg), 0, 0, 33, light)
    rect(-18, 24, 36, 3, gold)
  }

  function attitude(h, pitch, bank) {
    c.save()
    c.scale(h / 200, h / 200)
    // Canvas Y points down. The horizon rolls opposite the airframe.
    c.save()
    c.rotate(bank)
    c.translate(0, pitch * 165)
    rect(-500, -600, 1000, 600, gradient(-115, 0, '#084eb4', '#46c5ff'))
    rect(-500, 0, 1000, 600, gradient(0, 120, '#ce7d40', '#652f20'))
    rect(-500, -1.5, 1000, 3, white)
    for (let i = -8; i <= 8; i++) {
      if (!i) continue
      const y = (i * TAU * 165) / 72
      const length = i % 2 ? 20 : 46
      rect(-length / 2, y - 1, length, 2, white)
      if (!(i % 2)) for (const s of [-1, 1]) text(Math.abs(i) * 5, 36 * s, y, 12)
    }
    c.restore()
    for (const deg of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
      c.save()
      c.rotate(bank + (deg * TAU) / 360)
      if (!deg) pointer(-77, 14, -13, white)
      else rect(-1.4, -90, 2.8, deg % 30 ? 7 : 13, white)
      c.restore()
    }
    pointer(-75, 15, 13, gold)
    for (const s of [-1, 1]) {
      c.save()
      c.scale(s, 1)
      for (const [pad, color] of [
        [2, black],
        [0, gold],
      ]) {
        rect(21 - pad, -3 - pad, 50 + pad * 2, 6 + pad * 2, color)
        rect(21 - pad, -pad, 6 + pad * 2, 14 + pad * 2, color)
        rect(-4 - pad, -4 - pad, 8 + pad * 2, 8 + pad * 2, color)
      }
      c.restore()
    }
    c.restore()
  }
  function ribbon(w, hdg) {
    rect(-w / 2, -22, w, 44, black)
    for (let i = Math.floor(hdg / 5) - 14; i <= Math.floor(hdg / 5) + 14; i++) {
      const x = (i * 5 - hdg) * 2.3
      rect(x - 1, -19, 2, i % 3 ? 5 : 9, white)
      if (!(i % 3) && Math.abs(x) > 46) text(cardinal(i * 5) ?? degrees(i * 5), x, 4, 13)
    }
    rect(-36, -17, 72, 34, light)
    rect(-34, -15, 68, 30, black)
    text(heading(hdg), 0, 1, 23)
  }
  function readout(speed, value, w, h) {
    rect(-w / 2, -h / 2, w, h, '#061525dc')
    for (let i = -10; i <= 10; i++) {
      const step = speed ? 10 : 50
      const v = (i + Math.floor(value / step)) * step
      const y = ((value - v) / step) * 21
      if (v < 0 || Math.abs(y) > h / 2 - 5) continue
      rect(speed ? w / 2 - 8 : -w / 2, y, 8, 2, white)
      if (v % (2 * step) === 0 && Math.abs(y) > 36) text(v, 0, y, 13, '#a1c5df')
    }
    rect(-w / 2, -29, w, 58, black)
    rect(-w / 2, -28, w, 2, light)
    rect(-w / 2, 26, w, 2, light)
    text(Math.round(value), 0, -7, Math.min(37, w * 0.38), white, w - 6)
    text(speed ? 'km/h' : 'm', 0, 15, 14, light)
  }
  function navigation(g, s, hdg) {
    c.save()
    c.scale(g.h / 200, g.h / 200)
    // Heading-up display. Each range ring spans another two kilometres.
    c.rotate((-hdg * TAU) / 360)
    for (let i = 1; i <= 3; i++) arc(32 * i, 0, TAU, '#527389', 1.5)
    for (let i = 0; i < 12; i++) {
      rect(-1, -95, 2, 7, light)
      if (!(i % 3)) text(cardinal(30 * i), 0, -78, 14)
      c.rotate(TAU / 12)
    }
    for (const field of fields) {
      const x = (field.x - s.x) * 0.016,
        y = (field.z - s.z) * 0.016
      rect(x - 3, y - 7, 6, 14, light)
      rect(x - 1, y - 5, 2, 10, black)
    }
    c.restore()
    rect(-1, -g.h / 2, 2, g.h / 2, '#ff70bb')
    pointer(-13, 20, 25, gold)
    if (g.w > 210) text('2 km', g.w / 2 - 26, g.h / 2 - 14, 13, light)
  }
  const movingMap = gauges.some((g) => g.kind === 'map')
  let last
  return (plane, s) => {
    let { x: pitch, y: yaw, z: bank } = plane.rotation
    if (Math.cos(pitch) < 0) {
      bank += Math.PI
      yaw += Math.PI
    }
    pitch = Math.asin(Math.sin(pitch))
    const hdg = degrees((-yaw * 360) / TAU)
    const speed = Math.round(s.speed * 3.6),
      altitude = Math.round(plane.position.y)
    const rate = s.parked ? 0 : Math.round(s.verticalSpeed ?? s.speed * Math.sin(s.pitch ?? pitch))
    const state = [speed, altitude, hdg, pitch, bank, movingMap && s.x, movingMap && s.z, language, rate]
    if (last && state.every((v, i) => v === last[i])) return
    last = state
    for (const g of gauges) {
      const { kind, w, h, round } = g
      c.save()
      c.translate(g.u, height / 2)
      c.beginPath()
      c.rect(-w / 2 - 1, -h / 2 - 1, w + 2, h + 2)
      c.clip()
      rect(-w / 2 - 1, -h / 2 - 1, w + 2, h + 2, black)
      c.save()
      if (round) c.scale(w / 200, h / 200)
      switch (kind) {
        case 'speed':
        case 'altitude': {
          const fast = kind === 'speed'
          if (round) needle(fast, fast ? speed : altitude)
          else readout(fast, fast ? speed : altitude, w, h)
          break
        }
        case 'attitude':
          attitude(round ? 200 : h, pitch, bank)
          break
        case 'compass':
          compass(hdg)
          break
        case 'climb':
          variometer(rate)
          break
        case 'heading':
          ribbon(w, hdg)
          break
        case 'map':
          navigation(g, s, hdg)
          break
        case 'flight': {
          const side = Math.round(w * 0.235)
          c.translate(0, -19)
          attitude(h - 38, pitch, bank)
          for (const sign of [-1, 1]) {
            c.save()
            c.translate((sign * (w - side)) / 2, 0)
            readout(sign < 0, sign < 0 ? speed : altitude, side, h - 38)
            c.restore()
          }
          c.translate(0, h / 2)
          ribbon(w, hdg)
        }
      }
      c.restore()
      // Recessed glass with a soft crescent of reflected sky.
      if (round) {
        const shade = c.createRadialGradient(0, 0, w * 0.33, 0, 0, w / 2)
        shade.addColorStop(0, '#0000')
        shade.addColorStop(1, '#02081795')
        rect(-w / 2, -h / 2, w, h, shade)
      }
      c.fillStyle = gradient(-h * 0.5, 0, '#e1f5ff4f', '#aeecff09')
      c.beginPath()
      c.ellipse(-w * 0.11, -h * 0.42, w * 0.8, h * 0.32, -0.18, 0, TAU)
      c.fill()
      c.restore()
    }
    map.needsUpdate = true
  }
}
