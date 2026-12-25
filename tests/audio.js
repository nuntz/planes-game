import { reloadFlight } from './launch-browser.js'
import assert from 'node:assert/strict'
import { advance, freeFlight, launch } from '../src/flight.js'
import { fields, missions } from '../src/world.js'
import { fishingGrounds } from '../src/shipping.js'
import { plungePools } from '../src/watersheds.js'
import { landmarks } from '../src/explore.js'
import { control } from './pilot.js'

export default async function audio(page) {
  await page.setViewportSize({ width: 800, height: 500 })
  // A high free flight keeps terrain and checkpoint chimes out of the sample.
  const flight = { ...freeFlight(launch(0)), y: 1800 }
  await page.addInitScript((flight) => {
    const record = { time: 60, stars: 2 }
    const save =
      sessionStorage.getItem('audioTest') || JSON.stringify({ flight, records: { 0: record, 1: record } })
    localStorage.setItem('planes.airclub.v1', save)
    // Monitor the rendered audio going to the speakers, without changing the game mix.
    const calls = new Set()
    window.radioStarts = 0
    // Only the music is in stereo. Rain and engines loop in mono.
    window.music = new Set()
    window.musicStops = []
    const stop = AudioBufferSourceNode.prototype.stop
    AudioBufferSourceNode.prototype.stop = function (when) {
      if (window.music.has(this)) window.musicStops.push(when - this.context.currentTime)
      return stop.apply(this, arguments)
    }
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.loop && this.buffer?.sampleRate === 22050) window.ambient = true
      if (this.buffer?.numberOfChannels === 2) {
        window.music.add(this)
        this.addEventListener('ended', () => window.music.delete(this))
      }
      const radio = calls.has(this.buffer)
      const horn =
        !this.loop && this.buffer?.sampleRate === 22050 && Math.abs(this.buffer.duration - 1.7) < 0.01
      if (radio) window.radioStarts++
      if (horn || radio) {
        // Check the whole one-shot. Software WebGL can take longer than a
        // horn blast to return control to the browser test.
        const signal = this.buffer.getChannelData(0)
        window.cue = {
          radio,
          caption: document.getElementById('toast').textContent,
          storyCaption: document.getElementById('toast').classList.contains('storyCaption'),
          rms: Math.sqrt(signal.reduce((sum, x) => sum + x * x, 0) / signal.length),
        }
      }
      return start.apply(this, args)
    }
    const decode = AudioContext.prototype.decodeAudioData
    AudioContext.prototype.decodeAudioData = async function (...args) {
      const clip = await decode.apply(this, args)
      calls.add(clip)
      return clip
    }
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
  await reloadFlight(page)
  await page.waitForSelector('#title:text("Free flight")')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => window.meter?.context.state === 'running', null, { timeout: 15000 })

  async function sample(label, frames = 8192) {
    await page.evaluate(n => { window.meter.fftSize = n }, frames)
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

  // The title tune fades out on the way to the cockpit and stays out.
  await page.waitForFunction(() => window.ambient || document.getElementById('speed').textContent)
  await page.waitForTimeout(1500)
  assert.equal(await page.evaluate(() => window.music.size), 0)

  const prop = await sample('Racer')
  await page.keyboard.press('h')
  const menu = await sample('Hangar theme')
  assert.ok(menu.rms > 0.005)
  await page.keyboard.press('f')
  assert.ok((await sample('Muted mid-theme')).rms < 0.0001)
  await page.keyboard.press('h')
  await page.keyboard.press('Escape')
  await page.click('[data-section="settings"]')
  await page.click('[data-music="off"]')
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('planes.airclub.v1')).music), false)
  await page.keyboard.press('f')
  await page.keyboard.press('h')
  assert.ok((await sample('Hangar without music')).rms < 0.0001)
  await page.keyboard.press('h')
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

  async function resume(state) {
    await page.evaluate((flight) => sessionStorage.setItem('audioTest', JSON.stringify({ flight })), state)
    // reloadFlight already starts the plane. An extra Enter here can
    // activate the focused result button on a one-frame finish.
    await reloadFlight(page)
  }
  const { x, y, z } = plungePools[0]
  await resume({ ...freeFlight(launch(-1, 4)), x, y: y + 95, z, heading: Math.PI / 2 })
  await page.waitForFunction(() => window.ambient)
  assert.ok((await sample('Glider over falls')).rms > wind.rms * 1.5)
  await page.keyboard.press('Escape')
  assert.ok((await sample('Paused')).rms < 0.0001)

  // A new postcard is one of the few things worth a phrase in the air.
  const pier = landmarks[0]
  await resume({ ...freeFlight(launch(-1, 4)), x: pier.x, y: pier.y, z: pier.z })
  await page.waitForFunction(() => /New postcard/.test(document.getElementById('toast').textContent))
  assert.equal(await page.locator('#toast.storyCaption').count(), 0)
  await page.waitForFunction(() => window.music.size === 1)
  assert.ok((await sample('New postcard')).rms > 0.005)
  await page.keyboard.press('Escape')
  assert.ok((await sample('Paused phrase')).rms < 0.0001)

  const [east, south] = fishingGrounds[0]
  await resume({ ...launch(-1, 4), x: east, z: south + 320, y: 42, heading: 0 })
  await page.waitForFunction(() => window.cue && !window.cue.radio)
  assert.ok(await page.evaluate(() => window.cue.rms > 0.02))

  await resume({ ...launch(-1, 4), ...fields[0], z: fields[0].z + 1000, y: 123, heading: 0 })
  await page.waitForFunction(() => window.radioStarts === 1)
  const call = await page.evaluate(() => window.cue)
  assert.match(call.caption, /Azure Bay Tower · Runway 36/)
  assert.ok(call.storyCaption)
  assert.ok(call.rms > 0.02)
  await page.keyboard.press('Escape')
  assert.ok((await sample('Paused radio')).rms < 0.0001)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  assert.equal(await page.evaluate(() => window.radioStarts), 1)

  const race = launch(0)
  let finalGate
  while (!race.done && race.time < 150) {
    finalGate = { ...race }
    advance(race, control(race), 1 / 60)
  }
  assert.ok(race.done)
  await resume(finalGate)
  await page.waitForSelector('.complete')
  await page.waitForFunction(() => window.music.size === 1)
  assert.ok((await sample('Finish theme')).rms > 0.005)

  // The menu tune carries on through every screen opened from the main menu.
  await page.reload()
  await page.waitForSelector('.title [data-continue]')
  await page.keyboard.press('Escape')
  for (const choice of ['settings', 'logbook']) {
    await page.click(`[data-choice="${choice}"]`)
    await page.waitForFunction(() => window.music.size > 0)
    // Measure across several notes. A single short window can fall in
    // the quiet tail of a note even when playback never stopped.
    assert.ok((await sample('Main menu, ' + choice, 32768)).rms > 0.002)
    if (choice === 'settings') {
      await page.click('[data-music="off"]')
      assert.ok((await sample('Music switched off')).rms < 0.0001)
      await page.click('[data-music="on"]')
      await page.waitForFunction(() => window.music.size > 0)
    }
    await page.click('.backMain')
  }

  // The cutscene and the welcome share one uninterrupted track. Only the
  // separate input to fly should start the longer fade into engine sound.
  for (let id = 0; id < missions.length; id += 6) {
    const records = Object.fromEntries(Array.from({ length: id }, (_, i) => [i, { stars: 1 }]))
    await page.evaluate(records => sessionStorage.setItem('audioTest', JSON.stringify({ records, quality: 'low' })), records)
    await page.reload()
    await page.waitForSelector('.title [data-continue]')
    await page.waitForSelector('#loading', { state: 'detached' })
    await page.keyboard.press('Enter')
    await page.waitForSelector('#chapterTitle')
    assert.deepEqual(await page.evaluate(() => window.musicStops), [])
    await page.waitForSelector('#welcome')
    await page.waitForFunction(() => window.music.size > 0)
    await page.waitForTimeout(1200)
    assert.deepEqual(await page.evaluate(() => window.musicStops), [])
    assert.ok((await sample('Waiting for chapter ' + (id / 6 + 1))).rms > 0.002)
    await page.keyboard.press('Enter')
    await page.waitForSelector('#clock')
    // Canopy Run hits the riverbank in four seconds without input.
    // Climb clear there and start the engine on runway departures.
    if (id === 12 || missions[id].runway) await page.keyboard.down('w')
    const stops = await page.evaluate(() => window.musicStops)
    assert.ok(stops.length && stops.every(delay => delay > 4))
    await page.waitForFunction(() => window.music.size === 0)
    assert.ok((await sample('Flying after the opening')).rms > 0.002)
    if (id === 12 || missions[id].runway) await page.keyboard.up('w')
  }
}
