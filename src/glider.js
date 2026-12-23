import { airframes, outlines } from './airframes.js'

// A sprung monowheel just ahead of the wing centre, and a small fixed
// wheel under the fin. Dimensions are in the aircraft's local coordinates.
export const mainZ = -0.68, mainRadius = 0.26, axleDrop = 0.62, spring = 0.045
export const tailRadius = 0.115, tailDrop = 0.17
export const gliderDepth = (pitch, bank) =>
  mainRadius + (axleDrop * Math.cos(bank) + 0.04 * Math.abs(Math.sin(bank))) * Math.cos(pitch) + mainZ * Math.sin(pitch)

// Put the skid just beyond the aileron, farther out on downturned gull
// wings so the navigation light clears the ground. Follow the outer panel
// from its elbow (56% span) through the curl (last 11%).
export function gliderLayout(name) {
  const [span, , , sweep, rise, outline, , length] = airframes[name]
  const [bend, arch, , rake, curl] = outlines[outline]
  const t = outline === 'gull' ? 0.97 : outline === 'flare' ? 0.89 : 0.94
  const knee = (1 - t) / 0.44, tip = ((t - 0.89) / 0.11) ** 2
  const x = span * t, y = -0.12 + rise * t + arch * knee + curl * tip - 0.16
  const z = -0.54 + sweep * t + bend * knee + rake * tip
  const tailZ = 3.42 * length
  // Solve for the attitude with both wheels and one skid on the strip.
  const base = tailZ - mainZ, drop = axleDrop - tailDrop
  const pitch = Math.atan2(drop, base) + Math.asin((mainRadius - tailRadius) / Math.hypot(base, drop))
  const height = (gliderDepth(pitch, 0) - z * Math.sin(pitch)) / Math.cos(pitch)
  const bank = Math.atan2(y, x) + Math.asin(height / Math.hypot(x, y))
  return { tailZ, skid: [x, y, z], pitch, bank }
}
