import * as T from 'three'
import { clamp, mix, random } from './math.js'

// Paint once at startup. Filtering the strokes into mip levels keeps them
// attached to the landscape even in a fast, shallow bank.
const size = 512
function repeat(data, height = size) {
  const map = new T.DataTexture(data, size, height)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

function surfaces() {
  const rng = random(812)
  const pixels = new Uint8Array(size * size * 4)
  const noise = Float32Array.from({ length: 128 ** 2 }, rng)
  const at = (x, y) => noise[(x & 127) + (y & 127) * 128]
  function wash(x, y, cells) {
    const u = (x * cells) / size,
      v = (y * cells) / size
    const i = Math.floor(u),
      j = Math.floor(v),
      mask = cells - 1
    const a = i & mask,
      b = j & mask,
      c = (i + 1) & mask,
      d = (j + 1) & mask
    return mix(mix(at(a, b), at(c, b), u - i), mix(at(a, d), at(c, d), u - i), v - j)
  }
  // R stores a wash used at several scales. In B, chipped edges and
  // occasional pale seams follow the joints between tilted blocks.
  for (let y = 0, k = 0; y < size; y++) {
    for (let x = 0; x < size; x++, k += 4) {
      const base = wash(x, y, 16),
        fine = wash(x, y, 128)
      const grit = 0.6 * wash(x, y, 64) + 0.4 * fine
      pixels[k] = 255 * base
      pixels[k + 1] = 46 + 78 * base + 67 * grit
      pixels[k + 3] = 32 + 104 * base
      const u = x / 64 + 0.13 * grit + 0.2 * base
      const v = y / 32 + 0.17 * grit + 0.36 * base
      let first = Infinity,
        second = Infinity,
        tone
      for (let j = Math.floor(v) - 1; j <= Math.floor(v) + 1; j++) {
        for (let i = Math.floor(u) - 1; i <= Math.floor(u) + 1; i++) {
          const a = (i & 7) * 3,
            b = j & 15
          const dx = i + at(a, b) - u,
            dy = j + at(a + 1, b) - v
          const dist = dx * dx + dy * dy
          if (dist < first) {
            second = first
            first = dist
            tone = at(a + 2, b) * 64 + 26 * dy - 15 * dx
          } else second = Math.min(second, dist)
        }
      }
      const joint = second - first
      const chip = joint < 0.042 ? -82 : joint < 0.12 ? 39 : 0
      pixels[k + 2] = 255 * clamp((40 + tone + chip + 63 * grit + 48 * fine) / 255)
    }
  }

  // Tapered strokes wrap across both edges. Overlap the dark roots with
  // brighter sprays of grass blades or rounded leaflets.
  function stroke(channel, x, y, height, width, lean, value) {
    for (let j = 0; j < height; j++) {
      const t = j / height
      const cx = x + lean * t * t
      const r = width * (channel === 1 ? 1 - t * t : Math.sqrt(4 * t * (1 - t)))
      const row = ((y + j) & (size - 1)) * size
      for (let i = Math.ceil(cx - r); i <= cx + r; i++)
        pixels[4 * (row + (i & (size - 1))) + channel] = Math.min(255, value + 56 * t + (i < cx ? 13 : 0))
    }
  }
  for (let i = 0; i < 4400; i++) {
    const x = rng() * size,
      y = rng() * size
    const tone = rng() * 109 + wash(x, y, 8) * 66
    for (let j = -1; j <= 1; j++)
      stroke(1, x + j * 2, y, 5 + rng() * 11, 1 + rng() * 1.7, j * 5 + 5, tone + rng() * 36)
  }
  for (let i = 0; i < 820; i++) {
    const x = rng() * size,
      y = rng() * size
    const tone = rng() * 85 + wash(x, y, 8) * 82
    stroke(3, x, y, 25, 15, 4, tone * 0.67)
    for (let j = 0; j < 12; j++) {
      const dx = rng() * 32 - 16
      stroke(3, x + dx, y + 4 + rng() * 17, 6 + rng() * 11, 2 + rng() * 4, dx * 0.63, tone + rng() * 55)
    }
  }
  return repeat(pixels)
}

// Unroll a tier of evergreen boughs. Each spray has a shadowed centre,
// overlapping lateral shoots and an irregular fringe of needles. The
// green channel describes its relief, the alpha channel cuts the hem.
function boughs() {
  const rng = random(932)
  const height = 256
  const pixels = new Uint8Array(size * height * 4)
  for (let row = 0; row < 5; row++) {
    const count = 12 - row * 2
    const spacing = size / count
    for (let j = 0; j < count; j++) {
      const x = (j + 0.43 * row + 0.26 * rng()) * spacing
      const foot = 4 + row * 43 + rng() * 19
      const width = spacing * (0.6 + 0.24 * rng())
      const tone = 0.72 + rng() * 0.32
      for (let i = Math.ceil(x - width); i < x + width; i++) {
        const t = (i - x) / width,
          d = Math.abs(t)
        const bottom = foot + 34 * d * d + 7 * Math.sin(d * 19) + 4 * Math.sin(t * 49) + 7 * rng()
        for (let y = Math.floor(bottom); y < height; y++) {
          const h = (y - bottom) / 91
          if (h > 1 && row < 4) break
          const k = 4 * (y * size + (i & (size - 1)))
          const ribs = Math.cos(27 * t + Math.sign(t) * h * 7)
          const needles = Math.max(0, Math.cos(43 * d + (y - foot) * 0.54 + ribs))
          const light =
            (0.44 + 0.46 * Math.min(1, h * 3) - 0.38 * d * d + 0.07 * ribs + 0.11 * needles) * tone
          pixels[k] = 255 * clamp(light)
          pixels[k + 1] = 255 * clamp(0.83 - 0.46 * d * d - 0.38 * h + 0.12 * ribs)
          pixels[k + 2] = 128 + t * 98
          pixels[k + 3] = 255
        }
      }
    }
  }
  return repeat(pixels, height)
}

export const brushMap = { value: surfaces() }
export const firMap = { value: boughs() }
