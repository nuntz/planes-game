import * as T from 'three'
import { clamp, mix, random } from './world.js'

// Eight signed fields, packed 2 × 2 × 2. One voxel spans about 15 m.
// Positive distances are inside. The empty border keeps trilinear taps
// out of neighbouring banks, even when a light ray leaves a cloud.
export const extent = new T.Vector3(96, 64, 64)
const { x: w, y: h, z: d } = extent
const row = 2 * w,
  slice = row * 2 * h
export function origin(id) {
  return new T.Vector3((id & 1) * w, ((id >> 1) & 1) * h, (id >> 2) * d)
}

function sculpt(data, id) {
  const rng = random(28972 + id * 779)
  const offset = origin(id)
  const base = offset.x + offset.y * row + offset.z * slice
  const floor = new Float32Array(w * d)
  for (let k = 0; k < d; k++)
    for (let i = 0; i < w; i++) {
      floor[k * w + i] = 5.9 + 1.45 * Math.sin(0.24 * i + 0.21 * k + id) + 0.8 * Math.cos(0.37 * k - 0.64 * i)
    }
  // Deposit a smooth union only in the neighbourhood of each updraft.
  function lobe(x, y, z, a, b, c, blend) {
    const unit = Math.min(a, b, c)
    const edge = 1 + (unit < 3 ? 4 : 7) / unit
    const left = Math.max(1, Math.floor(x - a * edge))
    const right = Math.min(w - 1, x + a * edge)
    for (let k = Math.max(1, Math.floor(z - c * edge)); k < Math.min(d - 1, z + c * edge); k++) {
      const dz = ((k + 0.5 - z) / c) ** 2
      for (let j = Math.max(1, Math.floor(y - b * edge)); j < Math.min(h - 1, y + b * edge); j++) {
        const yz = dz + ((j + 0.5 - y) / b) ** 2
        if (yz > edge * edge) continue
        let index = base + k * slice + j * row + left
        for (let i = left; i < right; i++, index++) {
          const dist = unit * (1 - Math.sqrt(yz + ((i + 0.5 - x) / a) ** 2))
          const previous = data[index] / 16 - 8
          if (dist <= previous - blend) continue
          const join = Math.max(0, blend - Math.abs(dist - previous))
          const combined = Math.max(previous, dist) + (join * join) / (4 * blend)
          // Condensation starts along a shared base. Only the tops boil up.
          const bounds = Math.min(i, w - 1 - i, k, d - 1 - k, h - 1 - j) - 3
          data[index] = Math.round(clamp(8 + Math.min(combined, j - floor[k * w + i], bounds), 0, 15.94) * 16)
        }
      }
    }
  }
  function billow(x, y, z, radius, rise) {
    lobe(x, y, z, radius, radius * rise, radius * 0.97, 3)
    // Uneven curls along the shoulders break up the silhouette at two scales.
    for (let i = 0; i < 10; i++) {
      const angle = i * 2.4 + rng()
      const lift = rng() * 1.3 - 0.38
      const reach = radius * (0.82 + rng() * 0.23) * Math.sqrt(1 - lift * lift)
      const u = x + reach * Math.cos(angle),
        v = y + lift * radius * rise,
        q = z + reach * Math.sin(angle)
      const r = radius * (0.26 + 0.36 * rng())
      lobe(u, v, q, r, r * 0.95, r, 1.65)
      if (r > 3)
        for (let j = 0; j < 3; j++) {
          const a = angle + (j - 1) * 0.98
          const s = r * (0.32 + 0.24 * rng())
          lobe(u + 0.81 * r * Math.cos(a), v + r * (rng() - 0.32), q + 0.81 * r * Math.sin(a), s, s, s, 0.9)
        }
    }
  }
  const tower = [0, 7, 13, 19, 24, 29, 35, 38][id]
  const peak = 29 + rng() * 36
  for (let i = 0; i < 6; i++) {
    const x = 18 + i * 12
    const foot = 6 + 5 * rng() + 5 * Math.sin(i * 0.63)
    billow(x, 7 + 0.34 * foot, 23 + 18 * rng(), foot, 0.62 + rng() * 0.36)
  }
  // Some banks spread laterally, others have a tall cauliflower crown
  // with a lower shoulder and a slight shear at the summit.
  billow(48, 13, 32, 15, id === 0 ? 0.58 : 0.92)
  if (id === 2) {
    billow(30, 21, 27, 10, 1)
    billow(66, 21, 34, 13, 0.91)
  } else if (id === 7) {
    // An updraft spreading at the inversion, with a longer downwind shelf.
    billow(39, 27, 31, 14, 1.23)
    billow(42, 41, 33, 13, 0.94)
    for (let i = 0; i < 4; i++) billow(26 + i * 16, 44 + i, 28 + 8 * rng(), 12 - i, 0.64)
  } else if (tower > 0) {
    billow(peak, 13 + tower * 0.37, 28, 14.5, 1.02)
    billow(peak + (peak < 48 ? 16 : -16), 14 + tower * 0.32, 36, 11.8, 1)
    billow(peak - 3, 13 + tower * 0.77, 33, 10 + rng() * 3, 1.04)
  }
}

let shared
export function cloudShapes() {
  if (shared) return shared
  const data = new Uint8Array(slice * 2 * d)
  for (let i = 0; i < 8; i++) sculpt(data, i)
  const texture = new T.Data3DTexture(data, 2 * w, 2 * h, 2 * d)
  texture.format = T.RedFormat
  texture.minFilter = texture.magFilter = T.LinearFilter
  texture.needsUpdate = true

  // Match the GPU's trilinear interpolation for cockpit visibility.
  function sample(offset, x, y, z) {
    if (x < 0.5 || x >= w - 0.5 || y < 0.5 || y >= h - 0.5 || z < 0.5 || z >= d - 0.5) return -8
    x -= 0.5
    y -= 0.5
    z -= 0.5
    const i = offset.x + Math.floor(x) + (offset.y + Math.floor(y)) * row + (offset.z + Math.floor(z)) * slice
    const u = x % 1,
      v = y % 1
    const plane = (k) => mix(mix(data[k], data[k + 1], u), mix(data[k + row], data[k + row + 1], u), v)
    return mix(plane(i), plane(i + slice), z % 1) / 16 - 8
  }
  shared = { texture, sample }
  return shared
}

// A tileable, band-limited vapour texture. Two drifting octaves in the
// shader erode the baked outlines without changing the large-scale shape.
export function turbulence() {
  const rng = random(715)
  const size = 48
  const data = new Uint8Array(size ** 3)
  // Rasterise periodic Worley cells once. The rounded centres and sharp
  // joins read as rolled-up curls rather than speckles on the silhouette.
  const nearest = new Float32Array(data.length)
  for (const spacing of [8, 4, 2]) {
    nearest.fill(spacing ** 2)
    for (let z = 0; z < size; z += spacing)
      for (let y = 0; y < size; y += spacing)
        for (let x = 0; x < size; x += spacing) {
          const cx = x + rng() * spacing,
            cy = y + rng() * spacing,
            cz = z + rng() * spacing
          for (let k = Math.floor(cz - spacing); k < cz + spacing; k++)
            for (let j = Math.floor(cy - spacing); j < cy + spacing; j++) {
              const yz = (k - cz) ** 2 + (j - cy) ** 2
              if (yz > spacing ** 2) continue
              const start = (((k + size) % size) * size + ((j + size) % size)) * size
              for (let i = Math.floor(cx - spacing); i < cx + spacing; i++) {
                const index = start + ((i + size) % size)
                nearest[index] = Math.min(nearest[index], yz + (i - cx) ** 2)
              }
            }
        }
    for (let i = 0; i < data.length; i++) data[i] += (spacing - Math.sqrt(nearest[i])) * 18
  }
  const noise = new T.Data3DTexture(data, size, size, size)
  noise.wrapS = noise.wrapT = noise.wrapR = T.RepeatWrapping
  noise.format = T.RedFormat
  noise.minFilter = noise.magFilter = T.LinearFilter
  noise.needsUpdate = true
  return noise
}
