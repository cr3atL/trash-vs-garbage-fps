import { pbkdf2Async } from '@noble/hashes/pbkdf2.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import type { Game } from './game.ts'
import { button, el, show } from './input.ts'

// Local single-player preference gate. Keep the entered password and the switches out of saved games.
async function verify(value: string) {
  const digest = await pbkdf2Async(sha256, value, 'b81a9bfdf6a65f5f6b7cae3979c6df50', { c: 60000, dkLen: 32 })
  return bytesToHex(digest) === 'a3803c7f48fd59860cbb80054ee0c208eba4062f3c8d760f83f5d5605c7d1c54'
}

type Flags = Game['dev']

export class DeveloperPanel {
  private flags: Flags
  private password = el('devPassword') as HTMLInputElement
  private pending = 0
  private unlocked = false
  private rows: { key: keyof Flags; box: HTMLInputElement; label: string; width: number }[]

  constructor(flags: Flags, tuning: Game['aim']['settings']) {
    this.flags = flags
    const metrics = document.createElement('canvas').getContext('2d')!
    metrics.font = 'bold 15px Arial'
    this.rows = (Object.keys(flags) as (keyof Flags)[]).map((key) => {
      const box = el('dev-' + key) as HTMLInputElement
      const label = box.parentElement!.querySelector('b')!.textContent!
      box.onchange = () => {
        flags[key] = this.unlocked && box.checked
        this.list()
      }
      return { key, box, label, width: metrics.measureText(label).width }
    }).sort((a, b) => b.width - a.width)

    const speed = el('aimSpeed') as HTMLInputElement
    const range = el('aimRange') as HTMLInputElement
    const sync = () => {
      tuning.speed = speed.valueAsNumber
      tuning.range = range.valueAsNumber
      el('speedValue').textContent = speed.value + '%'
      el('rangeValue').textContent = range.value + '%'
      el('aimCircle').style.width = range.value + 'vmin'
    }
    speed.oninput = range.oninput = sync
    speed.value = String(tuning.speed)
    range.value = String(tuning.range)
    sync()
    button('tuneAim').onclick = () => {
      show('devOptions', false)
      show('devAim', true)
      el('devTitle').textContent = '智能跟瞄'
      speed.focus()
    }
    button('aimDefaults').onclick = () => {
      speed.value = speed.defaultValue
      range.value = range.defaultValue
      if (flags.circle) (el('dev-circle') as HTMLInputElement).click()
      sync()
    }
    button('aimBack').onclick = () => {
      this.open()
      button('tuneAim').focus()
    }
    this.password.oninput = () => show('devError', false)
    el('devGate').onsubmit = async (e) => {
      e.preventDefault()
      if (button('devUnlock').disabled) return
      const attempt = ++this.pending
      button('devUnlock').disabled = true
      const check = verify(this.password.value)
      this.password.value = ''
      const ok = await check
      if (attempt !== this.pending) return
      this.unlocked = ok
      this.open()
      show('devError', !ok)
    }
    button('devLock').onclick = () => {
      this.unlocked = false
      for (const { key } of this.rows) flags[key] = false
      this.list()
      this.open()
    }
  }

  close() {
    this.pending++
    this.password.value = ''
    button('devUnlock').disabled = false
    show('devError', false)
  }

  open() {
    this.close()
    el('devTitle').textContent = '开发者模式'
    show('devAim', false)
    show('devGate', !this.unlocked)
    show('devOptions', this.unlocked)
    button('openDeveloper').classList.toggle('unlocked', this.unlocked)
    for (const { box, key } of this.rows) box.checked = this.flags[key]
    if (this.unlocked) el('dev-aimbot').focus()
    else this.password.focus()
  }

  private list() {
    const list = el('arrayList')
    const active = this.rows.filter(({ key }) => this.flags[key])
    list.replaceChildren(...active.map(({ label }, i) => {
      const row = document.createElement('li')
      row.textContent = label
      row.style.setProperty('--i', String(i))
      return row
    }))
    el('hud').style.setProperty('--dev-rows', String(active.length))
    list.hidden = !active.length
    show('esp', this.flags.esp)
    if (!this.flags.circle) show('aimCircle', false)
  }
}
