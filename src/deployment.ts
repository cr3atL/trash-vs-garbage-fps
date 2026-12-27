import { createElement, ChevronsUp, Wrench, HeartPulse, ScanEye } from 'lucide'
import type { Game } from './game.ts'
import { button, content, el, show } from './input.ts'
import {
  backups,
  crews,
  fitted,
  gunFor,
  mods,
  primaries,
  sameKit,
  slots,
  throws,
  tools,
  weapons,
} from './arsenal.ts'
import type { Choices, Tool } from './arsenal.ts'
import { drawRadar, percent } from './radar.ts'
import { colors } from './front.ts'
import { Bench } from './bench.ts'
import type { Plan } from './surplus.ts'

function control(text: string, on: boolean, click: () => void) {
  const btn = document.createElement('button')
  btn.textContent = text
  btn.setAttribute('aria-pressed', String(on))
  btn.onclick = click
  return btn
}
const icons = [ChevronsUp, Wrench, HeartPulse, ScanEye]
const slotsNames = ['主武器', '副武器', '专属', '工具', '投掷物']
const shortcuts = ['1', '2', '3', '4', 'C']

export class Deployment {
  game!: Game
  choices!: Choices
  first = false
  activeSlot = 0
  armory = false
  private bench?: Bench
  preview(target: HTMLCanvasElement, plan: Plan) {
    const bench = (this.bench ??= new Bench())
    bench.preview(target, plan)
  }
  private order = -1
  private spawn = -1
  private userOrder = false
  private get kit() {
    return this.choices.sets[this.choices.role]
  }
  constructor() {
    button('mapTab').onclick = () => this.change(false)
    button('kitTab').onclick = () => this.change(true)
    button('fitMod').onclick = () => {
      const kit = this.kit
      if (!this.armory || this.activeSlot !== 0 || !mods[kit.primary]) return
      kit.mods = fitted(kit) ? kit.mods.filter((id) => id !== kit.primary) : [...kit.mods, kit.primary]
      this.refresh()
    }
    button('autoOrder').onclick = () => {
      this.order = -1
      this.userOrder = true
      this.refresh()
    }
  }
  open(g: Game, choices: Choices, first: boolean, gear: boolean) {
    this.game = g
    this.choices = structuredClone(choices)
    this.first = first
    const mission = el('fieldOrders').querySelector('p')!
    const bag = g.front!.dispatch
    mission.hidden = !first && !bag.mode
    mission.classList.toggle('delivery', !!bag.mode)
    content(
      mission,
      bag.contract
        ? bag.contract.name + ' · ' + bag.remaining(g) + 's　' + bag.contract.goal
        : '一船垃圾，两岸拒收。占住三座签收台，耗尽对方兵力。'
    )
    this.activeSlot = 0
    this.spawn = g.front!.deploymentPoint(g, g.front!.spawn) ? g.front!.spawn : -1
    this.order = g.front!.focus?.id ?? -1
    this.userOrder = false
    this.change(gear)
  }
  change(armory: boolean) {
    this.armory = armory
    show('armory', armory)
    show('loadSlots', armory)
    show('fieldOrders', !armory)
    show('chart', !armory)
    el('tactics').classList.toggle('equip', armory)
    button('kitTab').setAttribute('aria-pressed', String(armory))
    button('mapTab').setAttribute('aria-pressed', String(!armory))
    this.refresh()
  }
  private refresh() {
    const g = this.game,
      f = g.front!
    const active = this.kit
    const role = crews[active.role]
    el('crewList').replaceChildren(
      ...crews.map((r, i) => {
        const btn = control(r.title, i === this.choices.role, () => {
          this.choices.role = i
          this.activeSlot = 0
          this.refresh()
        })
        btn.prepend(createElement(icons[i]))
        btn.title = r.nick + ' · ' + r.duty
        return btn
      })
    )
    content(el('crewTrait'), role.nick + '　' + role.trait)
    const pending = !sameKit(active, g.gear.active)
    content(
      el('mapResume'),
      this.first ? '部署出发' : pending ? (g.gear.atSupply(g) ? '换装参战' : '下次部署换装') : '返回战场'
    )
    if (this.armory) {
      this.workshop()
      return
    }
    this.map()
    content(el('mapLabel'), '退货港')
    const current = f.sectors[this.order]
    const title = current
      ? (current.owner === 'blue' ? '防守 ' : '进攻 ') + current.title +
        (current.posts.blue && !current.moving ? current.boost > 0 ? ' · 工事 +1.5' : ' · 工事待援' : '')
      : '点击地图上的据点下令'
    content(el('selectedOrder'), title)
    button('autoOrder').hidden = !current
    content(el('fieldOrders').querySelector('.spawnGroup h3')!, this.first ? '部署位置' : '下次部署')
    const options = [-2, -1, 0, 1, 2, 3, 4]
    if (f.deploymentPoint(g, -3)) options.push(-3)
    if (f.deploymentPoint(g, -4)) options.push(-4)
    if (g.surplus.radio(g)) options.push(-5)
    el('spawnList').replaceChildren(
      ...options.map((i) => {
        const pos = f.deploymentPoint(g, i)
        const btn = control(
          i === -5
            ? '营业厅'
            : i === -4
              ? '打卡机'
              : i === -3
                ? '侧翼'
                : i === -2
                  ? '基地'
                  : i === -1
                    ? '自动'
                    : f.sectors[i].key,
          this.spawn === i,
          () => {
            this.spawn = i
            this.refresh()
          }
        )
        btn.disabled = i !== -1 && !pos
        if (i === -5 && btn.disabled) btn.title = '被敌人压制或正在搬运'
        if (i >= 0) btn.title = f.sectors[i].title + (btn.disabled ? ' · 暂不可用' : '')
        return btn
      })
    )
  }
  private workshop() {
    const kit = this.kit
    const values = [kit.primary, kit.backup, ...slots(kit)]
    const groups: (readonly (number | Tool)[])[] = [
      primaries,
      backups,
      [crews[kit.role].special],
      crews[kit.role].extras,
      throws,
    ]
    const label = (i: number | Tool) => (typeof i === 'number' ? weapons[i].name : tools[i].name)
    content(el('mapLabel'), '配装')
    el('loadSlots').replaceChildren(
      ...values.map((value, i) => {
        const slot = control('', this.activeSlot === i, () => {
          this.activeSlot = i
          this.refresh()
        })
        slot.innerHTML =
          '<kbd>' + shortcuts[i] + '</kbd><span>' + slotsNames[i] + '</span><b>' + label(value) + '</b>'
        if (i === 0 && fitted(kit)) {
          slot.classList.add('modified')
          slot.title = '已装 ' + mods[kit.primary]!.name
        }
        return slot
      })
    )
    const id = values[this.activeSlot]
    const current = groups[this.activeSlot]
    const options = el('gearOptions')
    options.hidden = current.length === 1
    options.replaceChildren(
      ...current.map((i) => {
        const b = control(label(i), i === id, () => {
          if (this.activeSlot === 0) kit.primary = Number(i)
          if (this.activeSlot === 1) kit.backup = Number(i)
          if (this.activeSlot === 3) kit.extra = i as Tool
          if (this.activeSlot === 4) kit.grenade = i as Tool
          this.refresh()
        })
        if (typeof i === 'number') {
          const purpose = document.createElement('span')
          purpose.textContent = weapons[i].purpose
          b.appendChild(purpose)
        }
        return b
      })
    )
    const mod = this.activeSlot === 0 ? mods[kit.primary] : undefined
    const installed = !!mod && fitted(kit)
    const toggle = button('fitMod')
    toggle.hidden = !mod
    if (mod) {
      toggle.setAttribute('aria-pressed', String(installed))
      content(toggle.querySelector('.modName')!, mod.name)
      content(toggle.querySelector('.modEffect')!, mod.effect)
      content(toggle.querySelector('.modAction')!, installed ? '拆下' : '装上')
    }
    const weapon = typeof id === 'number' ? gunFor(kit, id) : undefined
    const note = weapon ? weapon.note : tools[id as Tool].note
    const data = weapon
      ? '弹匣 ' + weapon.ammo + '　换弹 ' + weapon.reload + 's　射程 ' + weapon.range + ' m'
      : '冷却 ' + tools[id as Tool].cool + 's'
    el('gearReadout').innerHTML = '<span>' + note + '</span><b>' + data + '</b>'
    content(el('benchName'), label(id))
    const bench = (this.bench ??= new Bench())
    bench.show(id, installed)
  }
  private map() {
    const g = this.game,
      f = g.front!
    drawRadar(el('fieldMap') as HTMLCanvasElement, g, true, undefined, {
      order: this.order,
      spawn: this.spawn,
    })
    const assigned: { x: number; y: number }[] = []
    el('pins').replaceChildren(
      ...f.sectors.map((s) => {
        const pos = s.point
        const p = control('', s.id === this.order, () => {
          this.order = s.id
          this.userOrder = true
          this.refresh()
        })
        let x = Math.max(-108, Math.min(108, pos.x)),
          z = Math.max(-111, Math.min(111, pos.z))
        for (const assignedPos of assigned)
          if (Math.abs(x - assignedPos.x) < 34 && Math.abs(z - assignedPos.y) < 22)
            z = assignedPos.y + (assignedPos.y > 71 ? -23 : 23)
        assigned.push({ x, y: z })
        p.style.left = percent(x)
        p.style.top = percent(z)
        p.style.setProperty('--tint', colors[s.owner ?? 'neutral'])
        p.innerHTML = '<b>' + s.key + '</b><span>' + s.name + '</span>'
        p.setAttribute('aria-label', (s.owner === 'blue' ? '防守' : '进攻') + s.title)
        return p
      })
    )
  }
  apply() {
    const g = this.game,
      f = g.front!
    f.spawn = this.spawn
    if (this.userOrder) {
      if (this.order !== -1) f.setOrder(g, this.order)
      else f.focus = undefined
    }
    if (this.first) {
      g.gear.issue(g, this.kit)
      if (this.spawn >= 0 && f.deploymentPoint(g, this.spawn)) {
        const at = f.spawnPlace(g, g.player)
        g.player.body.setTranslation(at, true)
        g.yaw = 0
        g.pitch = -0.04
      }
    } else g.gear.choose(g, this.kit)
    return this.choices
  }
  render(dt: number) {
    if (this.armory) this.bench?.render(dt)
  }
}
