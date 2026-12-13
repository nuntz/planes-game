import assert from 'node:assert/strict'
import { freeFlight, launch } from '../src/flight.js'

export default async function audio(page) {
  // A high free flight keeps terrain and checkpoint chimes out of the sample.
  const flight = { ...freeFlight(launch(0)), y: 1800 }
  await page.addInitScript((flight) => {
    const record = { time: 60, stars: 2 }
    localStorage.setItem('planes.airclub.v1', JSON.stringify({ flight, records: { 0: record, 1: record } }))
    // Monitor the rendered audio going to the speakers, without changing the game mix.
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (output, ...args) {
      if (output === this.context.destination) {
        if (!window.meter) {
          window.meter = this.context.createAnalyser()
          window.meter.fftSize = 8192
          window.meter.smoothingTimeConstant = 0
        }
        connect.call(this, window.meter)
      }
      return connect.call(this, output, ...args)
    }
  }, flight)
  await page.reload()
  await page.waitForSelector('#title:text("Free flight")')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => window.meter?.context.state === 'running', null, { timeout: 5000 })

  async function sample(label) {
    await page.waitForTimeout(1100)
    const stats = await page.evaluate(() => {
      const meter = window.meter
      const signal = new Float32Array(meter.fftSize)
      const bins = new Float32Array(meter.frequencyBinCount)
      meter.getFloatTimeDomainData(signal)
      meter.getFloatFrequencyData(bins)
      let low = 0,
        high = 0,
        total = 0
      bins.forEach((db, i) => {
        const hz = (i * meter.context.sampleRate) / meter.fftSize
        const power = 10 ** (db / 10)
        total += power
        if (hz < 200) low += power
        if (hz > 1100) high += power
      })
      const rms = Math.sqrt(signal.reduce((n, x) => n + x * x, 0) / signal.length)
      return { rms, low: total ? low / total : 0, high: total ? high / total : 0 }
    })
    console.log(label, stats)
    return stats
  }
  async function change(id) {
    await page.keyboard.press('h')
    await page.click('[data-select="' + id + '"]')
    await page.click('[data-plane="' + id + '"]')
  }

  const prop = await sample('Racer')
  await change(3)
  const jet = await sample('Delta')
  await page.keyboard.down('Shift')
  await page.waitForFunction(() => Number(document.getElementById('speed').textContent) > 370)
  const boost = await sample('Delta with boost')
  await page.keyboard.up('Shift')
  await change(4)
  const wind = await sample('Glider')
  await page.keyboard.press('f')
  const muted = await sample('Muted')
  assert.ok(prop.rms > 0.005 && jet.rms > 0.005)
  assert.ok(prop.low > 0.5 && jet.high > 0.2 && jet.high > 3 * prop.high)
  assert.ok(boost.high > jet.high || boost.rms > jet.rms)
  assert.ok(wind.rms > 0 && wind.rms < prop.rms / 2 && wind.rms < jet.rms / 2)
  assert.ok(muted.rms < 0.0001)
}
