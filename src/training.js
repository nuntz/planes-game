// Four northbound gates per exercise. Keeping the planes parallel lets
// the instructor measure a miss and reset just that approach.
export function trainingCourses(regions) {
  function course(name, region, x, y, z, gates, radius = 48) {
    return {
      name, description: name, type: 'Flight school', unit: 'Rings',
      start: { x, y, z }, hd: 0, region: regions[region], radius, goal: gates.length,
      route: gates.map(([dx, dy, action], i) => ({
        x: x + dx, y: y + dy, z: z - 315 * (i + 1), heading: 0, action,
      })),
    }
  }
  return {
    turns: course('Bank & turn', 0, 0, 240, 900, [[100, 0], [-60, 0], [85, 0], [-45, 0]]),
    pitch: course('Climb & dive', 3, 0, 185, 6900, [[0, 90], [0, -10], [0, 105], [0, 5]]),
    timing: course('Boost & roll', 6, -6500, 220, -5100, [
      [0, 0, 'boost'], [0, 0, 'roll'], [0, 0, 'boost'], [0, 0, 'roll'],
    ]),
    solo: course('Solo circuit', 8, 5500, 260, -5100, [
      [85, 45], [105, 45, 'boost'], [-35, -25], [-65, -25, 'roll'],
    ], 44),
  }
}
