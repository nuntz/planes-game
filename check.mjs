import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const errors = []
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
  p.on('pageerror', (e) => {
    errors.push(e)
    console.log(e)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text())
      console.log(m.text().slice(0, 700))
    }
  })
  const local = process.argv.includes('dev')
  if (!local) await p.context().setOffline(true)
  const r = await p.goto(local ? 'http://localhost:5173' : new URL('dist/Planes.html', import.meta.url).href)
  assert.ok(r.ok())
  await p.waitForSelector('#count:text("0 / 8")')
  const shot = async (name) => {
    await p.waitForTimeout(450)
    await p.screenshot({ path: '/tmp/' + name + '.jpg', quality: 91 })
  }
  await shot('game')
  if (process.argv.includes('all')) await (await import('./tests/browser.js')).default(p, shot)
  if (process.argv.includes('reward')) await (await import('./tests/reward.js')).default(p, shot)
  assert.deepEqual(errors, [])
  console.log('Browser checks passed')
} finally {
  await b.close()
}
