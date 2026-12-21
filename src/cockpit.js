import * as T from 'three'
import { fleet } from './planes.js'
import { TAU } from './math.js'

// The coaming, canopy bow and instruments share the pilot's seat transform,
// so they stay with the aircraft when the pilot turns to look out a window.
export function cockpit(scene) {
  const cabin = new T.Group()
  scene.add(cabin)
  const dark = new T.MeshPhongMaterial({ color: 0x1b2c40, shininess: 18 })
  const trim = new T.MeshPhongMaterial({ color: 0x648094 })
  const enamel = new T.MeshPhongMaterial()
  const part = (shape, paint, x, y, z) => {
    const mesh = new T.Mesh(shape, paint)
    mesh.position.set(x, y, z)
    cabin.add(mesh)
    return mesh
  }
  const arch = new T.CatmullRomCurve3(
    [
      [-0.68, -0.55, -0.66],
      [-0.59, 0.08, -0.64],
      [-0.43, 0.34, -0.52],
      [0, 0.41, -0.4],
      [0.43, 0.34, -0.52],
      [0.59, 0.08, -0.64],
      [0.68, -0.55, -0.66],
    ].map((p) => new T.Vector3(...p)),
  )
  part(new T.TubeGeometry(arch, 40, 0.023, 8), dark, 0, 0, 0)
  part(new T.TubeGeometry(arch, 40, 0.014, 8), trim, 0, 0, -0.017)
  for (const side of [-1, 1]) {
    part(new T.BoxGeometry(0.12, 0.28, 1.8), dark, side * 0.64, -0.49, 0)
    part(new T.BoxGeometry(0.13, 0.035, 1.8), enamel, side * 0.64, -0.35, 0)
  }
  part(new T.BoxGeometry(1.32, 0.36, 0.26), dark, 0, -0.62, -0.86)
  part(new T.BoxGeometry(1.34, 0.021, 0.26), trim, 0, -0.44, -0.86)
  part(new T.BoxGeometry(1.16, 0.28, 0.18), dark, 0, -0.69, -0.61)
  const hood = new T.Shape()
  hood.moveTo(-0.55, -0.65)
  hood.lineTo(-0.55, -0.49)
  hood.quadraticCurveTo(-0.54, -0.34, -0.36, -0.34)
  hood.lineTo(0.36, -0.34)
  hood.quadraticCurveTo(0.54, -0.34, 0.55, -0.49)
  hood.lineTo(0.55, -0.65)
  part(
    new T.ExtrudeGeometry(hood, { depth: 0.12, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3 }),
    dark,
    0,
    0,
    -0.84,
  )
  const face = document.createElement('canvas')
  face.width = 768
  face.height = 192
  const ctx = face.getContext('2d')
  const map = new T.CanvasTexture(face)
  map.colorSpace = T.SRGBColorSpace
  map.generateMipmaps = false
  map.minFilter = T.LinearFilter
  part(new T.PlaneGeometry(0.8, 0.2), new T.MeshBasicMaterial({ map }), 0, -0.464, -0.703)
  const circle = (r, color) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, TAU)
    ctx.fill()
  }
  const gold = '#ffca40'
  function gauge(value, unit, scale) {
    ctx.save()
    ctx.fillStyle = '#d5f3ff'
    ctx.rotate(-2.3)
    for (let j = 0; j <= 40; j++) {
      ctx.fillRect(-1.5, -74, 3, j % 5 ? 6 : 13)
      ctx.rotate(4.6 / 40)
    }
    ctx.restore()
    ctx.save()
    ctx.rotate(-2.3 + (4.6 * value) / scale)
    ctx.fillStyle = gold
    ctx.fillRect(-3, -71, 6, 42)
    ctx.restore()
    ctx.fillStyle = '#eeffff'
    ctx.font = 'bold 35px sans-serif'
    ctx.fillText(Math.round(value), 0, 12)
    ctx.fillStyle = '#8ceee3'
    ctx.font = 'bold 19px sans-serif'
    ctx.fillText(unit, 0, 43)
  }
  function attitude(plane) {
    ctx.save()
    circle(72, '#3fabe7')
    ctx.clip()
    ctx.rotate(-plane.rotation.z)
    ctx.translate(0, plane.rotation.x * 138)
    ctx.fillStyle = '#ad6745'
    ctx.fillRect(-80, 0, 160, 180)
    ctx.fillStyle = 'white'
    ctx.fillRect(-80, -2, 160, 4)
    for (const i of [-2, -1, 1, 2]) ctx.fillRect(-17, i * 24, 34, 2)
    ctx.restore()
    ctx.fillStyle = gold
    ctx.fillRect(-61, -3, 40, 6)
    ctx.fillRect(21, -3, 40, 6)
    circle(6, gold)
  }
  cabin.update = (visible, camera, plane, s) => {
    cabin.visible = visible
    if (!visible) return
    cabin.position.copy(camera.position)
    cabin.quaternion.copy(plane.quaternion)
    enamel.color.set(fleet[s.plane].paint)
    ctx.fillStyle = '#1b2c40'
    ctx.fillRect(0, 0, 768, 192)
    ctx.textAlign = 'center'
    for (let i = 0; i < 4; i++) {
      ctx.save()
      ctx.translate(96 + i * 192, 96)
      circle(92, '#0b1623')
      circle(86, '#7293a5')
      circle(81, '#0b1b2c')
      if (i === 0) gauge(s.speed * 3.6, 'km/h', 450)
      if (i === 1) attitude(plane)
      if (i === 2) gauge(plane.position.y, 'm', 3000)
      if (i === 3) gauge((Math.round((-plane.rotation.y * 360) / TAU) + 360) % 360, '°', 360)
      ctx.restore()
    }
    map.needsUpdate = true
  }
  return cabin
}
