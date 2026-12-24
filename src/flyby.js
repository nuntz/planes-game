export const inboundSpeed = 49
export const maxMultiplier = 5
export const lanes = [
  [18, 0],
  [0, 0],
  [-14, 8],
  [21, -19],
  [-7, 0],
  [11, 7],
  [0, 0],
  [-20, -16],
  [16, 17],
]

// Resolve each inbound plane once, in order. Leave enough room for the tail
// to clear before marking a miss. Scheduled traffic never earns course points.
export const cleared = (s, plane) => plane.position.z > s.z + 70

export function resolveFlyby(s, course, pass, hit) {
  const results = (s.flybys ??= [])
  while (results.length < course.length) {
    const plane = course[results.length]
    if (pass?.plane === plane) {
      results.push({ gap: pass.gap, boost: pass.boost })
      break
    }
    if (plane !== hit && !cleared(s, plane)) break
    results.push(null)
  }
}

// The nine measurements are the save format. Derive the score, latest
// award and streak from them so a reload can't count a pass twice.
export function flybyScore(results = []) {
  let points = 0,
    award = 0,
    streak = 0,
    longest = 0,
    count = 0,
    closest = Infinity
  for (const pass of results) {
    if (!pass) {
      streak = award = 0
      continue
    }
    count++
    streak++
    longest = Math.max(longest, streak)
    closest = Math.min(closest, pass.gap)
    const base = 200 - Math.round(10 * pass.gap) + (pass.boost ? 50 : 0)
    award = base * Math.min(streak, maxMultiplier)
    points += award
  }
  return { points, award, streak, longest, count, closest }
}

// The Tour uses the same lanes above the dunes. The aircraft are already
// aligned by the time they reach the player.
export function inbound(m, time, i) {
  const [x, y] = lanes[i]
  return { x: m.start.x + x, y: m.start.y + y, z: m.start.z - 500 - i * 740 + time * inboundSpeed }
}
