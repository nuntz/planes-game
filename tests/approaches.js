import { pose } from '../src/explore.js'
import { sailingRoutes } from '../src/marine.js'

// A tall pine on the slope east of Azure Bay.
export const treeApproach = { x: 639, y: 140, z: 299, heading: 0 }

// Approach across the beam of the middle cutter.
export function sailApproach(time = 5, offset = 2) {
  const route = sailingRoutes()[0],
    b = pose(route.courses[1], time)
  return {
    time,
    heading: -b.yaw,
    y: 20,
    x: route.x + b.x + offset * Math.cos(b.yaw) + 28 * Math.sin(b.yaw),
    z: route.z + b.z - offset * Math.sin(b.yaw) + 28 * Math.cos(b.yaw),
  }
}
