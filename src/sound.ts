import type { Effect, Game } from './game.ts'
import { clamp } from './items.ts'

// Short, gesture-unlocked Web Audio effects. No remote clips or autoplay.
export class Sound {
  enabled = true
  private ctx?: AudioContext
  private master?: GainNode
  private noise?: AudioBuffer
  private idle?: { osc: OscillatorNode; gain: GainNode }
  private lastBot = 0

  unlock() {
    if (!this.enabled || !window.AudioContext) return
    try {
      if (!this.ctx) {
        const ctx = (this.ctx = new AudioContext())
        const mix = (this.master = ctx.createGain())
        mix.gain.value = 0.48
        const limiter = ctx.createDynamicsCompressor()
        limiter.threshold.value = -14
        limiter.ratio.value = 12
        mix.connect(limiter).connect(ctx.destination)
        const noise = (this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate))
        const data = noise.getChannelData(0)
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      }
      this.ctx.resume().catch(() => {})
    } catch {
      /* Audio may be unavailable in an embedded browser. */
    }
  }
  on(value: boolean) {
    this.enabled = value
    if (value) this.unlock()
    if (this.master) this.master.gain.value = value ? 0.48 : 0
    if (!value) this.stopMotor()
  }
  private tone(
    freq: number,
    to: number,
    length: number,
    volume: number,
    type: OscillatorType = 'sine',
    delay = 0
  ) {
    const ctx = this.ctx
    if (!ctx || !this.enabled) return
    const at = ctx.currentTime + delay
    const osc = ctx.createOscillator(),
      gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, at)
    osc.frequency.exponentialRampToValueAtTime(to, at + length)
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(volume, at + 0.005)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    osc.connect(gain).connect(this.master!)
    osc.start(at)
    osc.stop(at + length + 0.01)
  }
  private hiss(freq: number, length: number, vol: number, delay = 0) {
    if (!this.ctx || !this.noise || !this.enabled) return
    const ctx = this.ctx
    const at = ctx.currentTime + delay
    const src = ctx.createBufferSource(),
      gain = ctx.createGain(),
      filter = ctx.createBiquadFilter()
    src.buffer = this.noise
    filter.type = 'lowpass'
    filter.frequency.value = freq
    gain.gain.setValueAtTime(vol, at)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    src.connect(filter).connect(gain).connect(this.master!)
    src.start(at)
    src.stop(at + length)
  }
  click() {
    this.tone(580, 311, 0.079, 0.12, 'triangle')
  }
  stopMotor() {
    if (this.idle) {
      this.idle.osc.stop()
      this.idle = undefined
    }
  }
  pause() {
    this.stopMotor()
    if (this.ctx?.state === 'running') this.ctx.suspend().catch(() => {})
  }
  motor(speed: number, air = false) {
    if (!this.enabled || !this.ctx) return
    const ctx = this.ctx
    if (speed < 0) {
      this.stopMotor()
      return
    }
    if (!this.idle) {
      const osc = ctx.createOscillator(),
        gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.value = 42
      gain.gain.value = 0
      osc.connect(gain).connect(this.master!)
      osc.start()
      this.idle = { osc, gain }
    }
    this.idle.osc.frequency.setTargetAtTime(
      air
        ? 74 + speed * 1.45 + 9 * Math.sin(ctx.currentTime * 36)
        : 41 + speed * 3.5 + 1.1 * Math.sin(ctx.currentTime * 28),
      ctx.currentTime,
      0.057
    )
    const gain = air
      ? 0.127 + 0.095 * Math.sin(ctx.currentTime * 36)
      : 0.088 + Math.min(1, speed * 0.09) * 0.125
    this.idle.gain.gain.setTargetAtTime(gain, ctx.currentTime, air ? 0.012 : 0.074)
  }
  play(e: Effect, g: Game) {
    if (!this.ctx || !this.enabled) return
    const scale = e.at ? clamp(1 - e.at.distanceTo(g.eye) / 47, 0.05, 1) : 1
    switch (e.type) {
      case 'fire':
        if (e.value === 0) {
          if (g.time >= this.lastBot && g.time - this.lastBot < 0.08) return
          this.lastBot = g.time
          this.hiss(1200, 0.081, 0.19 * scale)
          this.tone(162, 61, 0.127, 0.124 * scale)
          return
        }
        if (e.value === 4) {
          this.hiss(4900, 0.061, 0.32)
          this.tone(277, 69, 0.118, 0.59, 'triangle')
          this.tone(1215 + g.clips[2] * 5, 792, 0.113, 0.12, 'sine', 0.007)
          this.tone(2342, 2323, 0.102, 0.042, 'sine', 0.018)
          if (g.clips[2] < 5) this.tone(1801, 1928, 0.073, 0.107, 'triangle', 0.034)
        } else if (e.value === 5) {
          this.hiss(1890, 0.298, 0.98)
          this.tone(147, 41, 0.33, 0.83, 'triangle')
          for (let i = 0; i < 5; i++)
            this.tone(1350 + i * 243, 1174 + i * 135, 0.09, 0.094, 'triangle', 0.05 * i + 0.044)
        } else if (e.value === 6) {
          this.tone(179, 433, 0.071, 0.33, 'triangle')
          this.hiss(2270, 0.236, 0.78, 0.039)
          this.tone(197, 48, 0.41, 0.96, 'triangle', 0.031)
          this.tone(645, 360, 0.104, 0.085, 'sawtooth', 0.17)
        } else if (e.value === 7) {
          this.hiss(2330, 0.089, 0.41)
          this.tone(138, 45, 0.143, 0.49, 'triangle')
          this.tone(665 + g.clips[5] * 7, 196, 0.052, 0.117, 'sawtooth')
        } else if (e.value === 9) {
          this.tone(137, 23, 0.331, 0.96, 'triangle')
          this.hiss(713, 0.371, 0.8)
          this.tone(225, 451, 0.18, 0.16, 'sine', 0.083)
        } else if (e.value === 1) {
          this.hiss(1900, 0.103, 0.66)
          this.tone(193, 51, 0.161, 0.72)
          this.tone(483, 105, 0.128, 0.22, 'triangle', 0.01)
        } else {
          this.hiss(1420, 0.25, 0.64)
          this.tone(133, 36, 0.34, 0.86)
          this.tone(360, 822, 0.217, 0.18, 'sine', 0.032)
        }
        break
      case 'ricochet':
        if (!e.value) this.tone(2061, 1220, 0.15, 0.113 * scale, 'sine', 0.011)
        break
      case 'boom':
        this.hiss(960, 0.735, 1.4 * scale)
        this.tone(128, 25, 0.67, 1.43 * scale, 'triangle')
        break
      case 'pull':
        this.tone(167, 573, 0.116, 0.26)
        this.hiss(1900, 0.11, 0.15)
        break
      case 'throw':
        this.tone(328, 66, 0.215, 0.41)
        this.hiss(680, 0.33, 0.42)
        break
      case 'hit':
        this.tone(1070, 961, 0.087, 0.19, 'triangle')
        break
      case 'hurt':
        this.hiss(2600, 0.18, 0.24)
        this.tone(161, 45, 0.187, 0.43, 'sawtooth')
        break
      case 'jump':
        this.hiss(580, 0.19, 0.235)
        break
      case 'join':
        this.hiss(3200, 0.086, 0.6)
        this.tone(306, 115, 0.168, 0.51)
        this.tone(630, 1012, 0.176, 0.31, 'triangle', 0.075)
        break
      case 'kill':
      case 'respawn':
        this.tone(690, 770, 0.139, 0.32, 'triangle')
        this.tone(998, 1110, 0.21, 0.33, 'triangle', 0.086)
        break
      case 'reload':
      case 'swap':
        this.hiss(3100, 0.088, 0.26)
        this.hiss(2200, 0.138, 0.35, e.type === 'reload' ? 0.76 : 0.14)
        if (e.type === 'reload' && g.gun >= 2)
          for (let i = 0; i < 4; i++)
            this.tone(720 + 164 * i, 671 + 138 * i, 0.106, 0.116, 'triangle', 0.09 + i * 0.109)
        break
      case 'engine':
        this.tone(120, 466, 0.353, 0.22, 'triangle')
        break
      case 'horn':
        this.tone(365, 340, 0.32, 0.24, 'sawtooth')
        this.tone(455, 415, 0.35, 0.21, 'sawtooth')
        break
      case 'event':
        this.tone(568, 346, 0.28, 0.23, 'square')
        this.tone(346, 689, 0.34, 0.21, 'square', 0.23)
        break
      case 'finish':
        ;(g.result === 'red' ? [440, 330, 245, 138] : [390, 490, 587, 784]).forEach((f, i) =>
          this.tone(f, f * 0.99, 0.422, 0.39, 'triangle', i * 0.137)
        )
        break
    }
  }
}
