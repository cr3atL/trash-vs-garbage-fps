import { controls } from './game.ts'
import type { Game } from './game.ts'
import { clamp } from './items.ts'

export const el = (id: string) => document.getElementById(id)!
export const button = (id: string) => el(id) as HTMLButtonElement
export const canvas = el('play') as HTMLCanvasElement
export const show = (id: string, on: boolean) => {
  if (el(id).hidden === on) el(id).hidden = !on
}
export function content(node: Element, text: string) {
  if (node.textContent !== text) node.textContent = text
}
export type OverlayAction = 'pause' | 'help' | 'mute' | 'battle' | 'escape' | 'map' | 'loadout'
export class Input {
  game: Game
  control = controls()
  active = false
  touch = matchMedia('(pointer:coarse)').matches
  sensitivity = 1
  action: (key: OverlayAction) => void = () => {}
  private keys = new Set<string>()
  private pointers = new Map<number, { action: string; x: number; y: number }>()
  private mouse = false
  private dragging = false
  private pendingClick?: { x: number; y: number; since: number }
  private dragOnly = false
  private locking = false
  private wasLocked = false
  private lastLock = 0
  private pad = { x: 0, z: 0 }
  private mobileHold = false
  private touchAction = ''
  constructor(game: Game) {
    this.game = game
    document.body.classList.toggle('touch', this.touch)
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'touch' && !this.touch) {
          this.touch = true
          document.body.classList.add('touch')
        }
      },
      true
    )
    canvas.addEventListener('contextmenu', (e) => e.preventDefault())
    document.addEventListener('pointerlockchange', () => {
      if (this.locked) {
        if (!this.active) {
          document.exitPointerLock()
          return
        }
        this.wasLocked = true
        this.dragOnly = false
      } else if (this.wasLocked) {
        this.wasLocked = false
        if (this.active) this.action('pause')
      }
    })
    window.addEventListener('keydown', (e) => this.key(e))
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code)
      if (!this.active) return
      if (e.code === 'KeyE') this.game.drop()
    })
    window.addEventListener('blur', () => this.blur())
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.blur()
    })
    document.addEventListener('mousemove', (e) => {
      if (!this.active || this.touch) return
      if (this.pendingClick) {
        if (Math.hypot(e.clientX - this.pendingClick.x, e.clientY - this.pendingClick.y) < 4) return
        this.pendingClick = undefined
      }
      if (this.locked || this.dragging) this.moveView(e.movementX, e.movementY, this.control.aim)
    })
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.active) return
      e.preventDefault()
      if (e.pointerType !== 'mouse') {
        if (!this.has('look')) this.track(e, 'look')
      } else {
        if (this.touch) {
          this.touch = false
          document.body.classList.remove('touch')
        }
        if (!this.locked && !this.dragOnly) this.requestLock()
        if (e.button === 0) {
          // In embedded pages without pointer lock, a drag turns the camera even while carrying.
          if (this.locked) this.trigger()
          else this.pendingClick = { x: e.clientX, y: e.clientY, since: performance.now() }
        }
        if (e.button === 2) this.control.aim = true
        this.dragging = true
      }
    })
    window.addEventListener('mousedown', (e) => {
      if (!this.active || !this.locked) return
      if (e.button === 0 && e.buttons & 2) this.trigger()
      if (e.button === 2) this.control.aim = true
    })
    window.addEventListener('mouseup', (e) => this.releaseMouse(e))
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        if (!this.active) return
        if (this.game.shop.grip) this.game.shop.reach(-Math.sign(e.deltaY) * 0.37)
        else if (!this.game.driving) this.game.switchGun()
      },
      { passive: false }
    )
    for (const b of document.querySelectorAll<HTMLElement>('#touch button,#pad')) {
      b.addEventListener('contextmenu', (e) => e.preventDefault())
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault()
        if (!this.active || this.has(b.id)) return
        const g = this.game,
          act = b.id
        this.track(e, act)
        if (act === 'pad') {
          this.stick(e)
          return
        }
        if (act === 'primaryTool' || act === 'secondTool' || act === 'toss')
          g.gear.use(g, act === 'primaryTool' ? 0 : act === 'secondTool' ? 1 : 2)
        if (act === 'aim') this.control.aim = !this.control.aim
        if (act === 'fire') {
          if (g.shop.grip) {
            g.drop(false, true)
            this.mobileHold = false
            this.pointers.delete(e.pointerId)
          } else g.fire()
        }
        if (act === 'switch') {
          if (g.driving) g.chase = !g.chase
          else g.switchGun()
        }
        if (act === 'grab') {
          if (g.hook) g.grab()
          else if (g.driving) g.recover()
          else if (this.mobileHold) {
            g.drop()
            this.mobileHold = false
          } else {
            g.grab()
            this.mobileHold = !!g.shop.grip
          }
        }
        if (act === 'jump' && !g.driving) this.control.jump = true
        if (act === 'split') g.reload()
        if (act === 'use') {
          g.interact()
          this.mobileHold = false
        }
        if (act === 'extra' && !g.flying) {
          if (this.motorAvailable()) g.switchMotor()
          else g.disrupt()
        }
        if (act === 'near' || act === 'far') g.shop.reach(act === 'near' ? -0.19 : 0.19)
      })
    }
    el('ammo').addEventListener('pointerdown', (e) => {
      if (this.active && this.touch) {
        e.preventDefault()
        this.game.reload()
      }
    })
    el('objective').addEventListener('pointerdown', (e) => {
      if (this.active && this.touch) {
        e.preventDefault()
        this.action('pause')
      }
    })
    window.addEventListener('pointermove', (e) => {
      const p = this.pointers.get(e.pointerId)
      if (!p || !this.active) return
      if (p.action === 'pad') this.stick(e)
      if (p.action === 'look' || p.action === 'turn') {
        const factor = 2.22 / Math.max(330, Math.min(840, innerHeight))
        const rotating = p.action === 'turn'
        this.game.look(
          (e.clientX - p.x) * factor * this.sensitivity * (rotating ? 1.9 : 1),
          (e.clientY - p.y) * factor * this.sensitivity * (rotating ? 1.9 : 1),
          rotating
        )
      }
      p.x = e.clientX
      p.y = e.clientY
    })
    const release = (e: PointerEvent) => {
      const p = this.pointers.get(e.pointerId)
      if (p?.action === 'pad') this.center()
      this.pointers.delete(e.pointerId)
      if (e.pointerType === 'mouse') {
        if (e.type === 'pointercancel') {
          this.pendingClick = undefined
          this.mouse = this.control.aim = this.dragging = false
        } else this.releaseMouse(e)
      }
    }
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
  }
  get locked() {
    return document.pointerLockElement === canvas
  }
  private trigger() {
    this.pendingClick = undefined
    if (this.game.shop.grip) {
      this.game.drop(false, true)
      return
    }
    this.mouse = true
    this.game.fire()
  }
  private releaseMouse(e: MouseEvent) {
    if (e.button === 0 || !(e.buttons & 1)) {
      if (this.active && this.pendingClick) this.trigger()
      this.mouse = false
    }
    if (e.button === 2 || !(e.buttons & 2)) this.control.aim = false
    if (!e.buttons) this.dragging = false
  }
  private blur() {
    if (this.active) this.action('pause')
  }
  private has(key: string) {
    for (const t of this.pointers.values()) if (t.action === key) return true
    return false
  }
  private track(e: PointerEvent, action: string) {
    const target = e.currentTarget as HTMLElement
    target.setPointerCapture(e.pointerId)
    this.pointers.set(e.pointerId, { action, x: e.clientX, y: e.clientY })
  }
  private stick(e: PointerEvent) {
    const r = el('pad').getBoundingClientRect(),
      radius = r.width * 0.36
    const x = (e.clientX - r.left - r.width * 0.5) / radius,
      y = (e.clientY - r.top - r.height * 0.5) / radius
    const len = Math.max(1, Math.hypot(x, y))
    this.pad.x = x / len
    this.pad.z = -y / len
    el('thumb').style.transform = 'translate(' + (x / len) * radius + 'px,' + (y / len) * radius + 'px)'
  }
  private center() {
    this.pad.x = this.pad.z = 0
    el('thumb').style.transform = ''
  }
  private key(e: KeyboardEvent) {
    const k = e.code
    if (e.ctrlKey || e.metaKey) return
    if (k === 'Escape' && !e.repeat) {
      if (!this.locked) this.action('escape')
      return
    }
    if (!this.active) return
    if (
      [
        'Tab',
        'Space',
        'Backspace',
        'AltLeft',
        'AltRight',
        'ArrowLeft',
        'ArrowDown',
        'ArrowRight',
        'ArrowUp',
      ].includes(k)
    )
      e.preventDefault()
    this.keys.add(k)
    if (e.repeat) return
    const g = this.game
    switch (k) {
      case 'Space':
        this.control.jump = true
        break
      case 'KeyE':
        g.grab(e.altKey)
        break
      case 'KeyF':
        g.interact()
        break
      case 'KeyG':
        g.switchMotor()
        break
      case 'KeyQ':
        g.switchGun()
        break
      case 'Digit1':
        g.switchGun(g.front ? g.gear.active.primary : 0)
        break
      case 'Digit2':
        g.switchGun(g.front ? g.gear.active.backup : 1)
        break
      case 'Digit3':
        if (g.front) g.gear.use(g, 0)
        else g.switchGun(2)
        break
      case 'Digit4':
        g.gear.use(g, 1)
        break
      case 'KeyC':
        g.gear.use(g, 2)
        break
      case 'KeyL':
        if (g.front) {
          e.preventDefault()
          this.action('loadout')
        }
        break
      case 'Tab':
        if (g.front) this.action('map')
        break
      case 'KeyR':
        g.reload()
        break
      case 'KeyT':
        g.disrupt()
        break
      case 'KeyV':
        if (g.driving) g.chase = !g.chase
        break
      case 'KeyP':
        this.action('pause')
        break
      case 'KeyH':
        this.action('help')
        break
      case 'KeyM':
        this.action('mute')
        break
      case 'KeyB':
        this.action('battle')
        break
      case 'Backspace':
        g.recover()
        break
    }
  }
  private moveView(x: number, y: number, aim: boolean) {
    const rotate = aim && !!this.game.shop.grip
    const mult = this.sensitivity * (rotate ? 0.007 : aim ? 0.0013 : 0.00255)
    this.game.look(x * mult, y * mult, rotate)
  }
  poll() {
    if (this.pendingClick && !this.game.shop.grip && performance.now() - this.pendingClick.since > 185)
      this.trigger()
    const c = this.control,
      keys = this.keys
    const key = (k: string) => Number(keys.has(k))
    c.x = clamp(this.pad.x + key('KeyD') - key('KeyA'), -1, 1)
    c.z = clamp(this.pad.z + key('KeyW') - key('KeyS'), -1, 1)
    c.sprint = !!(
      keys.has('ShiftLeft') ||
      keys.has('ShiftRight') ||
      (this.game.flying && this.has('extra')) ||
      (!this.game.driving && this.pad.z > 0.91)
    )
    c.shoot = this.mouse || this.has('fire') || keys.has('Enter')
    c.brake = keys.has('Space') || this.has('jump')
    if (this.mobileHold && !this.game.shop.grip) this.mobileHold = false
    if (this.has('far')) this.game.shop.reach(0.055)
    if (this.has('near')) this.game.shop.reach(-0.055)
    const turn = key('ArrowRight') - key('ArrowLeft'),
      tilt = key('ArrowDown') - key('ArrowUp')
    if (turn || tilt) this.game.look(0.039 * turn, 0.027 * tilt)
    return c
  }
  clear() {
    this.pendingClick = undefined
    this.keys.clear()
    this.pointers.clear()
    this.control = controls()
    this.mouse = this.dragging = this.mobileHold = false
    this.center()
  }
  begin() {
    this.clear()
    this.active = true
    canvas.focus({ preventScroll: true })
    if (!this.touch) this.requestLock()
  }
  private async requestLock() {
    if (!canvas.requestPointerLock) {
      this.dragOnly = true
      this.game.notice('拖动转向，单击开火')
      return
    }
    if (this.locked || this.locking || performance.now() - this.lastLock < 60) return
    this.locking = true
    this.lastLock = performance.now()
    try {
      await canvas.requestPointerLock()
    } catch {
      this.dragOnly = true
      if (this.active) this.game.notice('拖动转向，单击开火')
    } finally {
      this.locking = false
    }
  }
  end() {
    this.active = false
    this.game.drop(false)
    this.clear()
    this.wasLocked = false
    if (this.locked) document.exitPointerLock()
  }
  private motorAvailable() {
    const g = this.game
    return (g.shop.grip?.rig ?? g.driving ?? g.focus().part?.rig)?.powered ?? false
  }
  touchLabels() {
    show('touch', this.active && this.touch)
    if (!this.touch || !this.active) return
    const g = this.game,
      grip = g.shop.grip,
      drive = !!g.driving,
      focus = g.focus()
    const motor = this.motorAvailable()
    const canSplit = !!grip && grip.rig.parts.length > 1
    const mark = [
      !!grip,
      !!grip?.candidate,
      drive,
      !!focus.seat,
      motor,
      !!(g.driving?.find('cannon') || g.driving?.find('turret')),
      g.flying,
      !!g.hook,
      !!g.hoist.load,
      !!g.front,
      g.player.alive,
      !!focus.guard,
      canSplit,
    ].join()
    if (mark === this.touchAction) return
    this.touchAction = mark
    show('toolsTouch', !!g.front && !drive && !grip && g.player.alive)
    show('use', !!grip?.candidate || drive || !!focus.seat)
    show('switch', !grip)
    show('split', canSplit)
    for (const id of ['turn', 'near', 'far']) show(id, !!grip)
    content(el('use'), drive ? '下车' : grip ? '放下' : '上车')
    content(
      el('grab'),
      g.hook
        ? g.hoist.load
          ? '松钩'
          : '吊起'
        : drive
          ? '扶正'
          : grip
            ? grip.candidate
              ? '装上'
              : '放下'
            : focus.guard
              ? '打包'
              : '抓取'
    )
    content(
      el('fire'),
      g.hoist.load
        ? '投掷'
        : drive
          ? g.driving?.find('turret') || g.driving?.find('cannon')
            ? '开炮'
            : '喇叭'
          : grip
            ? '投掷'
            : '开火'
    )
    content(el('extra'), g.flying ? '下降' : motor ? '动力' : '异变')
    content(el('jump'), g.flying ? '上升' : drive ? '刹车' : '跳跃')
    el('switch').setAttribute('aria-label', drive ? '切换视角' : '切换武器')
  }
}
