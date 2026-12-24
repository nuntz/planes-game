import * as T from 'three'

// One silhouette per action, shared by the gate, HUD and touch controls.
const paths = {
  parcel: 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5V13',
  ring: 'M21 12a9 9 0 1 0-18 0 9 9 0 1 0 18 0 M14 12a2 2 0 1 0-4 0 2 2 0 1 0 4 0',
  roll: 'M21 12a9 9 0 1 0-3 6.7M21 5v7h-7M6 14l12-4',
  boost: 'M14 2 3 14h8l-2 8 12-13h-9Z',
}
export const ringGlyph = (action) =>
  `<path d="${paths[action]}" stroke-width="2.5" fill="${action === 'boost' ? 'currentColor' : 'none'}"/>`

// Billboards stay legible from either side and leave the flight path open.
export function ringBadges() {
  const materials = {}
  for (const [name, path] of Object.entries(paths)) {
    if (name === 'ring') continue
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const c = canvas.getContext('2d')
    c.translate(64, 64)
    c.beginPath()
    c.arc(0, 0, 59, 0, 2 * Math.PI)
    c.fillStyle = '#092341'
    c.fill()
    c.strokeStyle = c.fillStyle = '#fff'
    c.lineWidth = 5
    c.stroke()
    c.scale(3.8, 3.8)
    c.translate(-12, -12)
    c.lineCap = c.lineJoin = 'round'
    c.lineWidth = 2.5
    const shape = new Path2D(path)
    c.stroke(shape)
    if (name === 'boost') c.fill(shape)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    materials[name] = new T.SpriteMaterial({ map, depthWrite: false })
  }
  return (action) => {
    const badge = new T.Sprite(materials[action])
    badge.position.set(1.23, 0, 0)
    badge.scale.setScalar(0.44)
    return badge
  }
}
