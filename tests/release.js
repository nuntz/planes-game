import assert from 'node:assert/strict'
import test from 'node:test'
import { checkRelease } from '../release.js'

const old = { en: ['A', 'B'], fr: ['C', 'D'], es: ['E', 'F'] }
const fresh = { en: ['G'], fr: ['H'], es: ['I'] }
const worker = (version, notes) =>
  `const version = '${version}', assets = []\nconst notes = ${JSON.stringify(notes)}\n`
const live = worker('a', old)

test('a changed worker needs a new note in every language before deployment', () => {
  assert.throws(() => checkRelease(live, worker('b', old)), /Update src\/release-notes\.json/)
  for (const language of Object.keys(old)) {
    const stale = { ...fresh, [language]: old[language].map((line) => ' ' + line.toLowerCase()).reverse() }
    assert.throws(() => checkRelease(live, worker('b', stale)), new RegExp(`for ${language} before deploying`))
  }
  assert.throws(() => checkRelease(live, worker('b', { ...fresh, fr: ['D'] })), /fr/)
  checkRelease(live, worker('b', fresh))
})

test('the identical worker can be redeployed, but an unreadable release cannot be compared', () => {
  checkRelease(live, live)
  assert.throws(() => checkRelease('<html>Site unavailable</html>', worker('b', fresh)), /release notes/)
  assert.throws(() => checkRelease(worker('a', { en: ['A'] }), worker('b', fresh)), /release notes/)
  assert.throws(() => checkRelease(live, worker('b', { ...fresh, es: [' '] })), /Missing release notes for es/)
})
