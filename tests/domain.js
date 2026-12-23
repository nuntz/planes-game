import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../worker.js'

const assets = { ASSETS: { fetch: (request) => new Response(request.url) } }

test('the old host redirects to HTTPS on the new host and preserves the request path and query', async () => {
  for (const path of ['/', '/?source=home', '/assets/game.js?v=1', '//example.org/path', '/sw.js']) {
    const response = await worker.fetch(new Request('http://planes-game.ca' + path), assets)
    assert.equal(response.status, 308)
    assert.equal(response.headers.get('Location'), 'https://azureair.club' + path)
  }
  const legacy = await worker.fetch(new Request('https://planes-game.ca/Planes.html'), assets)
  assert.equal(legacy.headers.get('Location'), 'https://azureair.club/AzureAirClub')
})

test('only the old service worker update stays on its origin to retire the cache', async () => {
  const url = 'https://planes-game.ca/sw.js'
  const headers = { 'Service-Worker': 'script' }
  const update = await worker.fetch(new Request(url, { headers }), assets)
  assert.equal(await update.text(), url)
  assert.equal((await worker.fetch(new Request(url), assets)).status, 308)
  for (const path of ['/', '/manifest.webmanifest', '/sw.js', '/assets/game.js']) {
    const request = new Request('https://azureair.club' + path)
    assert.equal(await (await worker.fetch(request, assets)).text(), request.url)
  }
})
