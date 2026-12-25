import test from 'node:test'
import assert from 'node:assert/strict'
import { tileQueue } from '../src/tileQueue.js'

function setup(steps = 4) {
  let clock = 0
  const log = []
  function* build(i, j, near) {
    for (let k = 0; k < steps; k++) {
      log.push(i)
      clock++
      yield
    }
    return { i, j, near }
  }
  return { log, queue: tileQueue(build, () => clock) }
}

test('tiles ahead are prepared within the frame budget, nearest first', () => {
  const { log, queue } = setup()
  queue.expect([[1, 0, true], [2, 0, false], [1, 0, true]])
  queue.work(3)
  assert.deepEqual(log, [1, 1, 1])
  queue.work(3)
  assert.deepEqual(log, [1, 1, 1, 1, 2, 2])
  assert.deepEqual(queue.take(1, 0, true), { i: 1, j: 0, near: true })
  assert.equal(log.length, 6, 'a finished tile needs no more work')
})

test('an early arrival finishes the tile without starting over', () => {
  const { log, queue } = setup()
  queue.expect([[1, 0, true]])
  queue.work(2)
  assert.deepEqual(queue.take(1, 0, true), { i: 1, j: 0, near: true })
  assert.equal(log.length, 4)
  assert.deepEqual(queue.take(5, 5, false), { i: 5, j: 5, near: false })
})

test('a cut can return an outgoing tile only when its detail level is needed again', () => {
  const { log, queue } = setup()
  const tile = {}
  queue.expect([[1, 0, true]])
  queue.reuse('1/0/false', tile)
  assert.equal(queue.pending, 1)
  queue.reuse('1/0/true', tile)
  assert.equal(queue.pending, 0)
  assert.equal(queue.take(1, 0, true), tile)
  assert.deepEqual(log, [])
  assert.notEqual(queue.take(1, 0, false), tile)
})

test('a turn reorders the queue but keeps the work done, up to a limit', () => {
  const { log, queue } = setup()
  queue.expect([[1, 0, true]])
  queue.work(2)
  queue.expect([[2, 0, true]])
  queue.work(4)
  assert.deepEqual(log, [1, 1, 2, 2, 2, 2])
  queue.expect([[1, 0, true]])
  queue.work(2)
  assert.deepEqual(log.slice(6), [1, 1])
  queue.expect(Array.from({ length: 40 }, (_, i) => [10 + i, 0, true]))
  assert.equal(queue.pending, 40)
  queue.expect([])
  assert.equal(queue.pending, 16)
})
