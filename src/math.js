export const TAU = Math.PI * 2
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const mix = (a, b, t) => a + (b - a) * t
export const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z, a.y - b.y)
export const bearing = (a, b) => Math.atan2(b.x - a.x, a.z - b.z)
export function random(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
