import { clamp, random, TAU } from './math.js'

// A small 1980s studio: analogue and FM voices, a drum machine, chorus,
// tape delay and reverb. Cymbals need more than the cockpit's sample rate.
const rate = 44100
const tail = 4
const { cos, exp, floor, max, min, PI, round, sin, tanh } = Math
// What's left of a sound that has been dying away for a while.
const die = (t, seconds) => exp(-t / seconds)
const hertz = (key) => 440 * 2 ** ((key - 69) / 12)
const fall = (seconds) => exp(-1 / (seconds * rate))
const lowpass = (hz) => {
  const k = 1 - exp(-TAU * hz / rate)
  let y = 0
  return (x) => (y += k * (x - y))
}
const highpass = (hz) => {
  const low = lowpass(hz)
  return (x) => x - low(x)
}
// Round off the corners of a wave so high notes don't alias.
const corner = (t, d) => t < d ? (t /= d, t + t - t * t - 1) : t > 1 - d ? (t = (t - 1) / d, t * t + t + t + 1) : 0
const bus = (size) => [new Float32Array(size), new Float32Array(size)]
const sides = (pan) => [cos((pan + 1) * PI / 4) * Math.SQRT2, sin((pan + 1) * PI / 4) * Math.SQRT2]

// Render the beats from one bar up to another. Songs describe themselves
// whole, and the desk ignores any note that starts outside this window.
export function desk({ bpm, tracks, room, echo, level }, firstBar, lastBar) {
  const beat = 60 / bpm, first = firstBar * 4, last = lastBar * 4
  const length = (last - first) * beat
  const size = Math.ceil((length + tail) * rate)
  const rng = random(1984 + firstBar)
  const noise = () => 2 * rng() - 1
  const buses = {}, kicks = []
  const track = (name) => (buses[name] ??= bus(size))
  const outside = (at) => at < first - 1e-6 || at > last - 1e-6
  const startOf = (at) => max(0, round((at - first) * beat * rate))

  // Oscillators as shape, cents, level, pan and pulse width, through a
  // resonant low-pass filter with its own envelope.
  function analogue(name, p, { key, at, beats, level = 1, pan = 0, from }) {
    if (outside(at)) return
    const [left, right] = track(name), start = startOf(at), off = beats * beat * rate
    const { attack = 0.003, decay = 0.3, sustain = 0.7, release = 0.08, cut, sweep, open = 0.002, close = 0.2, hold = 0.3, res = 0.2, drive, follow = 0, vibrato } = p
    const n = min(size - start, round(off + release * 5 * rate))
    const base = hertz(key), slide = from ? hertz(from) / base : 1
    const osc = p.osc.map(([shape, cents, lv, side = 0, width = 0.5]) => {
      const [l, r] = sides(side)
      return { saw: shape === 'saw', tune: 2 ** (cents / 1200) / rate, l: lv * l, r: lv * r, width, at: rng() }
    })
    const stereo = osc.some((o) => Math.abs(o.l - o.r) > 1e-6)
    const [gl, gr] = sides(pan).map((g) => g * level)
    const body = fall(decay), damp = fall(release), rise = attack * rate
    const punch = sweep * (0.6 + 0.4 * min(1.2, level)), centre = cut * (base / 261) ** follow
    const lz = [0, 0, 0, 0], rz = [0, 0, 0, 0]
    let f = base, g = 0, a1 = 0, b1 = 0, ring = 1, fade = 1
    function filter(z, x) {
      if (drive) x = tanh(x * drive) / Math.sqrt(drive)
      let v = a1 * (z[0] + g * (x - z[1])), y = z[1] + g * v
      z[0] = 2 * v - z[0]
      z[1] = 2 * y - z[1]
      v = b1 * (z[2] + g * (y - z[3]))
      y = z[3] + g * v
      z[2] = 2 * v - z[2]
      z[3] = 2 * y - z[3]
      return y
    }
    for (let i = 0; i < n && fade > 2e-4; i++) {
      if (!(i & 15)) {
        const t = i / rate
        const bend = vibrato ? vibrato[1] * clamp((t - vibrato[2]) / 0.25) * sin(TAU * vibrato[0] * t) : 0
        f = base * 2 ** (bend / 1200) * (from ? slide ** die(t, 0.022) : 1)
        const e = (t < open ? t / open : hold + (1 - hold) * die(t - open, close)) * fade
        g = Math.tan(PI * min(17000, centre * 2 ** (punch * e)) / rate)
        a1 = 1 / (1 + g * (g + 2 - 1.9 * res))
        b1 = 1 / (1 + g * (g + 1.6))
      }
      let l = 0, r = 0
      for (const o of osc) {
        const d = f * o.tune
        o.at += d
        if (o.at >= 1) o.at--
        let s
        if (o.saw) s = 2 * o.at - 1 - corner(o.at, d)
        else {
          const back = o.at < o.width ? o.at - o.width + 1 : o.at - o.width
          s = (o.at < o.width ? 2 : 0) - 2 * o.width + corner(o.at, d) - corner(back, d)
        }
        l += s * o.l
        r += s * o.r
      }
      let amp = i / rise
      if (i >= rise) {
        amp = sustain + (1 - sustain) * ring
        ring *= body
      }
      if (i > off) fade *= damp
      amp *= fade
      l = filter(lz, l)
      left[start + i] += l * amp * gl
      right[start + i] += (stereo ? filter(rz, r) : l) * amp * gr
    }
  }

  // Sine carriers, each bent by its own modulators:
  // { ratio, level, attack, decay, sustain, detune, mods }.
  function fm(name, p, { key, at, beats, level = 1, pan = 0 }) {
    if (outside(at)) return
    const [left, right] = track(name), start = startOf(at), off = beats * beat * rate
    const n = min(size - start, round(off + p.release * 5 * rate))
    const base = hertz(key), [gl, gr] = sides(pan).map((g) => g * level), damp = fall(p.release)
    const bright = (0.45 + 0.55 * level) * min(1, 1.6 * (261 / base) ** 0.35)
    const operator = ({ ratio = 1, level, attack = 0.002, decay, sustain = 0, detune = 0, feedback = 0, mods = [] }) => ({
      ratio: ratio / rate, level, rise: attack * rate, body: fall(decay), sustain, detune: detune / rate, feedback, mods: mods.map(operator), at: 0, ring: 1, last: 0,
    })
    const carriers = p.ops.map(operator)
    const swell = (o, i) => i < o.rise ? i / o.rise : o.sustain + (1 - o.sustain) * (o.ring *= o.body)
    let hz = base, fade = 1
    for (let i = 0; i < n && fade > 2e-4; i++) {
      if (p.vibrato && !(i & 15)) {
        const t = i / rate, [speed, cents, wait] = p.vibrato
        hz = base * (1 + cents / 1731 * clamp((t - wait) / 0.25) * sin(TAU * speed * t))
      }
      if (i > off) fade *= damp
      let x = 0
      for (const o of carriers) {
        let bend = 0
        for (const m of o.mods) {
          m.at += hz * m.ratio
          m.last = sin(TAU * m.at + m.feedback * m.last)
          bend += m.last * m.level * bright * swell(m, i)
        }
        o.at += hz * o.ratio + o.detune
        x += sin(TAU * o.at + bend) * o.level * swell(o, i)
      }
      x *= fade * min(1, i / 60)
      left[start + i] += x * gl
      right[start + i] += x * gr
    }
  }

  function hit(name, at, seconds, pan, play) {
    const out = track(name), start = startOf(at), n = min(size - start, seconds * rate)
    const l = min(1, 1 - pan), r = min(1, 1 + pan)
    for (let i = 0; i < n; i++) {
      const x = play(i / rate, i) * min(1, i / 20)
      out[0][start + i] += x * l
      out[1][start + i] += x * r
    }
  }
  const square = (hz, i) => (hz * i / rate) % 1 < 0.5 ? 1 : -1
  const drums = {
    kick(at, v) {
      const click = highpass(1500)
      let turn = 0
      kicks.push(startOf(at))
      hit('kick', at, 0.6, 0, (t, i) => {
        turn += (47 + 118 * die(t, 0.022)) / rate
        return v * (tanh(1.7 * sin(TAU * turn)) * exp(-0.7 * (t / 0.17) ** 1.4) + 0.35 * click(noise()) * die(t, 0.004))
      })
    },
    // A burst of room cut dead by a noise gate.
    snare(at, v) {
      const low = lowpass(8500), high = highpass(900)
      let turn = 0
      hit('snare', at, 0.35, 0, (t, i) => {
        turn += 188 * (1 + 0.6 * die(t, 0.012)) / rate
        return v * (0.6 * sin(TAU * turn) * die(t, 0.06) + 0.75 * low(high(noise())) * die(t, 0.075))
      })
      for (const pan of [-1, 1]) {
        const top = lowpass(4200), bottom = highpass(350)
        hit('snare', at + 0.012 / beat, 0.23, pan, (t, i) =>
          v * 0.33 * top(bottom(noise())) * (t < 0.17 ? 0.75 + 0.25 * die(t, 0.05) : die(t - 0.17, 0.012)))
      }
    },
    clap(at, v) {
      const low = lowpass(3200), high = highpass(900)
      hit('snare', at, 0.3, 0.1, (t) => v * 0.88 * low(high(noise())) * (t < 0.03 ? die(t % 0.0105, 0.004) : die(t - 0.03, 0.07)))
    },
    hat(at, v) {
      const a = highpass(7500), b = highpass(6000)
      hit('hat', at, 0.2, 0.25, (t, i) => {
        let metal = 0
        for (const hz of [3170, 4210, 5380, 6275, 7130, 8090]) metal += square(hz, i)
        return v * 0.5 * b(a(noise() * 0.8 + metal * 0.16)) * die(t, 0.028)
      })
    },
    tom(at, v, hz = 110, pan = 0) {
      const low = lowpass(1800)
      let turn = 0
      hit('tom', at, 0.7, pan, (t, i) => {
        turn += hz * (1 + 0.9 * die(t, 0.045)) / rate
        return v * (sin(TAU * turn) * die(t, 0.17) + 0.3 * low(noise()) * die(t, 0.05))
      })
    },
    crash(at, v) {
      for (const pan of [-0.7, 0.7]) {
        const high = highpass(4200)
        hit('cymbal', at, 2.6, pan, (t) => v * 0.4 * high(noise()) * (die(t, 0.55) + 0.5 * die(t, 0.05)))
      }
    },
    // Noise sweeping up into the next section.
    rise(at, v, beats) {
      const seconds = beats * beat
      for (const pan of [-0.6, 0.6]) {
        let a = 0, b = 0
        hit('cymbal', at, seconds, pan, (t) => {
          const u = t / seconds, g = min(0.9, TAU * 300 * 28 ** u / rate)
          b += g * a
          a += g * (noise() - b - 0.5 * a)
          return v * 0.3 * a * u * u
        })
      }
    },
    bell(at, v) {
      const low = lowpass(3500), high = highpass(500)
      hit('percussion', at, 0.35, -0.3, (t, i) => v * 0.35 * low(high(square(540, i) + square(800, i))) * (0.6 * die(t, 0.018) + 0.4 * die(t, 0.075)))
    },
    conga(at, v) {
      const hz = v > 0.7 ? 196 : 262
      let turn = 0
      hit('percussion', at, 0.35, 0.4, (t, i) => {
        turn += hz * (1 + 0.12 * die(t, 0.015)) / rate
        return v * (sin(TAU * turn) * die(t, 0.075) + 0.2 * noise() * die(t, 0.004))
      })
    },
  }
  const drum = (name, at, level, ...rest) => outside(at) || drums[name](at, level, ...rest)

  function chorus(channels, depth) {
    channels.forEach((data, side) => {
      const line = new Float32Array(2048)
      for (let i = 0; i < size; i++) {
        line[i & 2047] = data[i]
        const back = i + 2048 - (0.0052 + 0.0021 * sin(TAU * (0.6 * i / rate + side / 2))) * rate
        const whole = floor(back), part = back - whole
        data[i] = data[i] * (1 - depth * 0.4) + depth * (line[whole & 2047] * (1 - part) + line[(whole + 1) & 2047] * part)
      }
    })
  }

  // Dip under every kick, the pumping sound of the style.
  function pump(channels, depth, seconds) {
    const gain = new Float32Array(size).fill(1)
    for (const start of kicks) {
      for (let i = -80; i < seconds * 5 * rate && start + i < size; i++) {
        const dip = i < 0 ? depth * (i + 80) / 80 : depth * exp(-((i / rate / seconds) ** 1.6))
        if (start + i >= 0 && 1 - dip < gain[start + i]) gain[start + i] = 1 - dip
      }
    }
    for (const data of channels) for (let i = 0; i < size; i++) data[i] *= gain[i]
  }

  // Echoes a dotted eighth apart, bouncing from left to right.
  function bounce(send, wet) {
    const n = round(0.75 * beat * rate), a = new Float32Array(n), b = new Float32Array(n)
    const soften = [0, 1].map(() => [lowpass(3200), highpass(250)])
    for (let i = 0, at = 0; i < size; i++, at = (at + 1) % n) {
      const l = a[at], r = b[at]
      wet[0][i] = l
      wet[1][i] = r
      a[at] = soften[0][1](soften[0][0]((send[0][i] + send[1][i]) / 2 + r * echo))
      b[at] = soften[1][1](soften[1][0](l * 0.92))
    }
  }

  // Two allpasses a side smear the input, then eight damped delay lines
  // feed each other. Slow drift keeps the tail from ringing.
  function reverb(send, out) {
    const [seconds, wetness] = room
    const lines = [1863, 2081, 2427, 2669, 2926, 3119, 3402, 3636].map((n) => ({
      data: new Float32Array(n + 64), n, at: 0, y: 0, gain: 10 ** (-3 * n / rate / seconds), whole: 0, part: 0,
    }))
    const smear = [[225, 556], [341, 441]].map((set) => set.map((n) => ({ data: new Float32Array(n), at: 0 })))
    const clean = [highpass(180), highpass(180)], damp = 1 - exp(-TAU * 5200 / rate), wait = round(0.018 * rate)
    const input = [0, 0]
    for (let i = 0; i < size; i++) {
      for (let side = 0; side < 2; side++) {
        let x = i < wait ? 0 : clean[side](send[side][i - wait])
        for (const pass of smear[side]) {
          const old = pass.data[pass.at], next = x - 0.6 * old
          pass.data[pass.at] = next
          pass.at = (pass.at + 1) % pass.data.length
          x = old + 0.6 * next
        }
        input[side] = x * 0.35
      }
      let sum = 0
      for (let k = 0; k < 8; k++) {
        const line = lines[k], total = line.data.length
        if (!(i & 15)) {
          const back = 64 - 9 * sin(TAU * (0.31 + 0.07 * k) * i / rate + k)
          line.whole = floor(back)
          line.part = back - line.whole
        }
        let at = line.at + line.whole
        if (at >= total) at -= total
        const a = line.data[at], b = line.data[at + 1 === total ? 0 : at + 1]
        line.y += damp * ((a + (b - a) * line.part) * line.gain - line.y)
        sum += line.y
      }
      for (let k = 0; k < 8; k++) {
        const line = lines[k]
        line.data[line.at] = line.y - sum / 4 + input[k & 1]
        if (++line.at === line.data.length) line.at = 0
        out[k & 1][i] += (k & 2 ? -1 : 1) * line.y * 0.6 * wetness
      }
    }
  }

  function mix() {
    const out = bus(size), hall = bus(size), taps = bus(size), wet = bus(size)
    for (const [name, channels] of Object.entries(buses)) {
      const { gain, space = 0, repeat = 0, wide, duck, recover = 0.13 } = tracks[name]
      if (wide) chorus(channels, wide)
      if (duck) pump(channels, duck, recover)
      channels.forEach((data, side) => {
        for (let i = 0; i < size; i++) {
          const x = gain * data[i]
          out[side][i] += x
          hall[side][i] += x * space
          taps[side][i] += x * repeat
        }
      })
    }
    bounce(taps, wet)
    wet.forEach((data, side) => data.forEach((x, i) => {
      out[side][i] += x
      hall[side][i] += x * 0.25
    }))
    reverb(hall, out)
    for (const data of out) {
      // Clear the rumble, lift the top and round the loudest peaks.
      const rumble = highpass(32), air = highpass(5000), fade = rate / 2
      for (let i = 0; i < size; i++) {
        const x = rumble(data[i])
        data[i] = level * tanh(0.7 * (x + 0.33 * air(x))) / 0.7 * min(1, (size - 1 - i) / fade)
      }
    }
    return { samples: out, sampleRate: rate, length, bars: Array.from({ length: lastBar - firstBar }, (_, i) => i * 4 * beat) }
  }
  return { analogue, fm, drum, mix }
}
