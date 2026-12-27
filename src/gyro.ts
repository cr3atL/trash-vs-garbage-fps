export type GyroMode = 'off' | 'ads' | 'always'

// DeviceMotion uses the device's natural axes even when the page rotates.
// Ignore twist around the screen normal and small, stationary sensor noise.
export function gyroDelta(beta: number, gamma: number, angle: number, seconds: number) {
  if (![beta, gamma, angle, seconds].every(Number.isFinite) || seconds <= 0 || seconds > 0.1) return
  const speed = Math.hypot(beta, gamma)
  if (speed <= 0.35 || speed > 1080) return
  const a = angle * Math.PI / 180
  const c = Math.cos(a), s = Math.sin(a)
  const scale = -Math.PI / 180 * seconds * (1 - 0.35 / speed)
  return { dx: (gamma * c + beta * s) * scale, dy: (beta * c - gamma * s) * scale }
}

export class Gyro {
  mode: GyroMode = 'off'
  sensitivity = 1
  private last?: number
  private angle?: number
  private timer = 0
  private request = 0

  private steer: (x: number, y: number) => void
  private update: (mode: GyroMode, error?: string) => void

  constructor(steer: Gyro['steer'], update: Gyro['update']) {
    this.steer = steer
    this.update = update
  }

  reset() {
    this.last = undefined
  }

  private motion = (e: DeviceMotionEvent) => {
    const { beta, gamma } = e.rotationRate ?? {}
    if (beta == null || gamma == null || !Number.isFinite(beta) || !Number.isFinite(gamma)) return
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = 0
    }
    const angle = screen.orientation?.angle ?? window.orientation ?? 0
    const last = this.last
    this.last = e.timeStamp
    if (this.angle !== angle || last === undefined) {
      this.angle = angle
      return
    }
    const delta = gyroDelta(beta, gamma, angle, (e.timeStamp - last) / 1000)
    if (delta) this.steer(delta.dx * this.sensitivity, delta.dy * this.sensitivity)
  }

  private stop(message?: string) {
    window.removeEventListener('devicemotion', this.motion)
    clearTimeout(this.timer)
    this.reset()
    this.mode = 'off'
    this.update('off', message)
  }

  async select(mode: GyroMode) {
    const id = ++this.request
    if (mode === 'off') return this.stop()
    if (!window.isSecureContext) return this.stop('请用 HTTPS 打开游戏后再开启陀螺仪')
    const motion = window.DeviceMotionEvent as typeof DeviceMotionEvent & {
      requestPermission?: () => Promise<string>
    }
    if (!motion) return this.stop('此浏览器不支持陀螺仪')
    if (this.mode === 'off') {
      try {
        const allowed = !motion.requestPermission || await motion.requestPermission() === 'granted'
        if (id !== this.request) return
        if (!allowed) return this.stop('请允许浏览器访问运动传感器')
      } catch {
        if (id === this.request) this.stop('未能获得运动传感器权限')
        return
      }
      window.addEventListener('devicemotion', this.motion)
      this.timer = window.setTimeout(() => this.stop('未收到陀螺仪数据，请检查设备与运动权限'), 3000)
    }
    this.reset()
    this.mode = mode
    this.update(mode)
  }
}
