// Building a landscape tile takes long enough to drop several frames. Prepare
// the ones ahead of the camera a few rows at a time, and hand each over only
// when the landscape asks for it, so nothing appears earlier or later.
const reserve = 16

export function tileQueue(build, now = () => performance.now()) {
  // Each job is a paused build. Insertion order is the order of need.
  const jobs = new Map()
  const keyOf = (i, j, near) => i + '/' + j + '/' + near

  function advance(job) {
    const { done, value } = job.steps.next()
    if (done) job.tile = value
    return done
  }

  return {
    get pending() {
      return [...jobs.values()].filter((job) => !job.tile).length
    },
    // Queue the coming tiles, nearest first. Keep earlier work that a turn
    // has made less urgent, up to a limit, in case the camera turns back.
    expect(wanted) {
      const old = new Map(jobs)
      jobs.clear()
      for (const [i, j, near] of wanted) {
        const key = keyOf(i, j, near)
        if (jobs.has(key)) continue
        jobs.set(key, old.get(key) ?? { steps: build(i, j, near) })
        old.delete(key)
      }
      for (const [key, job] of old) {
        if (jobs.size >= reserve) break
        jobs.set(key, job)
      }
    },
    work(budget) {
      const end = now() + budget
      for (const job of jobs.values()) {
        while (!job.tile) {
          advance(job)
          if (now() >= end) return
        }
      }
    },
    // A cut can leave a tile that is already queued for the return trip.
    reuse(key, tile) {
      if (jobs.has(key)) jobs.set(key, { tile })
    },
    // Finish at once if the camera arrives early, after a respawn for instance.
    take(i, j, near) {
      const key = keyOf(i, j, near)
      const job = jobs.get(key) ?? { steps: build(i, j, near) }
      jobs.delete(key)
      while (!job.tile) advance(job)
      return job.tile
    },
  }
}
