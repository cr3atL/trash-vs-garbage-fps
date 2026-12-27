import { clamp, equipment, heading, TEAM_NAME, v } from './items.ts'
import { HOLD, weather } from './game.ts'
import { recipe } from './surplus.ts'
import type { Effect, Game, Focus } from './game.ts'
import { content, el, show } from './input.ts'
import type { Input } from './input.ts'
import type { View } from './view.ts'
import { BattleHUD } from './battleHUD.ts'
import { drawSkeletons } from './esp.ts'
import { POST_REWARD } from './field.ts'

const keys = (items: string[]) =>
  items
    .map((item) => {
      const [key, act] = item.split(':')
      return '<span><kbd>' + key + '</kbd>' + act + '</span>'
    })
    .join('')
function setHTML(node: HTMLElement, value: string) {
  if (node.dataset.last !== value) {
    node.innerHTML = value
    node.dataset.last = value
  }
}
function addDot(parent: string, cls = '') {
  const dot = document.createElement('i')
  dot.className = cls
  el(parent).appendChild(dot)
  return dot
}
export class HUD {
  private battle = new BattleHUD()
  private until = 0
  private hit = 0
  private hurt = 0
  private bearing = 0
  private incomingUntil = 0
  private salvoTime = -1
  private salvo = new Map<NonNullable<Effect['target']>, { node: HTMLElement; damage: number }>()
  private tips = new Set<string>()
  private tip = ''
  private tipKind = ''
  private tipDriving = false
  private tipUntil = 0
  private dots: HTMLElement[] = []
  private arrows: HTMLElement[] = []
  reset() {
    this.until = this.hit = this.hurt = this.tipUntil = this.incomingUntil = 0
    this.salvo.clear()
    this.tip = ''
    this.tipKind = ''
    this.tips.clear()
    this.battle.reset()
    el('floatText').replaceChildren()
  }

  effect(e: Effect, g: Game, view: View) {
    if (e.text) {
      content(el('notice'), e.text)
      this.until = g.time + (e.type === 'notice' ? 2.5 : 1.46)
    }
    if (e.type === 'hit' && e.at && e.value) {
      this.hit = g.time + 0.13
      if (g.time !== this.salvoTime) {
        this.salvo.clear()
        this.salvoTime = g.time
      }
      const grouped = e.target && this.salvo.get(e.target)
      if (grouped) {
        grouped.damage += e.value
        grouped.node.textContent = '−' + Math.round(grouped.damage)
        return
      }
      const pt = view.project(e.at)
      if (pt.behind) return
      const n = addDot('floatText')
      if (e.target) this.salvo.set(e.target, { node: n, damage: e.value })
      n.textContent = '−' + Math.round(e.value)
      n.style.left = pt.x * 50 + 50 + '%'
      n.style.top = 50 - pt.y * 50 + '%'
      setTimeout(() => n.remove(), 610)
    }
    if (e.type === 'hurt') {
      this.hurt = g.time + 0.24
      if (g.front && e.at) {
        const delta = e.at
          .clone()
          .sub(g.controlled?.position ?? g.player.pos)
          .setY(0)
        if (delta.lengthSq() > 0.04) {
          this.bearing = heading(delta)
          this.incomingUntil = g.time + 0.87
        }
      }
    }
  }

  private point(g: Game, view: View) {
    const target = g.plate.position
    const at = view.project(target.clone().add(v(0, 2.53, 0)))
    const pin = el('marker'),
      w = innerWidth,
      h = innerHeight
    const edge = at.behind || Math.abs(at.x) > 0.92
    const dx = edge ? (at.left ? 'left' : 'right') : ''
    const x = edge ? (at.left ? 33 : w - 33) : clamp((at.x + 1) * w * 0.5, 30, w - 30)
    let y = edge ? h * 0.42 : clamp((1 - at.y) * h * 0.5 - 32, 77, h - 79)
    if (Math.abs(x - w * 0.5) < 177) {
      if (g.time < this.until + 0.1 && Math.abs(y - h * 0.23 - 11) < 46) y = h * 0.23 + 60
      if (Math.abs(y - h * 0.5) < 45) y = h * 0.5 - 54
    }
    pin.style.transform = 'translate(-50%,-50%) translate(' + x + 'px,' + y + 'px)'
    if (dx) pin.dataset.edge = dx
    else if (pin.dataset.edge) delete pin.dataset.edge
    const d = Math.round(target.distanceTo(g.controlled?.position ?? g.player.pos))
    content(pin.querySelector('span')!, d + ' m')
    show('marker', d > 4 && !g.shop.grip && (g.inMatch || !!g.driving || g.time < 11))
    const focus = g.controlled?.position ?? g.player.pos
    let j = 0
    const one = (x0: number, z0: number, color: string, style = '') => {
      if (j >= this.dots.length) this.dots.push(addDot('dots'))
      const node = this.dots[j++]
      if (node.className !== style) node.className = style
      const offX = x0 - focus.x,
        offZ = z0 - focus.z
      const s = Math.max(1, Math.hypot(offX, offZ) / 37)
      node.style.cssText =
        'background:' +
        color +
        ';left:' +
        (50 + (offX / s) * 1.21) +
        '%;top:' +
        (50 + (offZ / s) * 1.21) +
        '%;transform:translate(-50%,-50%)'
      node.hidden = false
    }
    one(target.x, target.z, '#ffde29', 'zone')
    for (const car of [g.site.blue, g.site.red]) {
      if (car === g.controlled) continue
      const p = car.position
      one(
        p.x,
        p.z,
        car.rig.team === 'red' ? '#ff4926' : car.rig.team === 'blue' ? '#35baff' : '#aeb5be',
        'car'
      )
    }
    for (const a of g.actors.slice(1)) {
      const i = a.index - 1
      if (!this.arrows[i]) this.arrows.push(addDot('actors', a.team === 'red' ? 'enemy' : ''))
      const arrow = this.arrows[i]
      if (!a.alive) {
        arrow.hidden = true
        continue
      }
      const p = a.pos
      one(p.x, p.z, a.team === 'blue' ? '#4ec6ff' : '#ff4a2c')
      const pt = view.project(p.add(v(0, 1.238)))
      arrow.hidden = pt.behind || pt.dist > 35 || Math.abs(pt.x) > 1 || Math.abs(pt.y) > 1
      if (!arrow.hidden) {
        const x = (pt.x + 1) * w * 0.5,
          y = (1 - pt.y) * h * 0.5
        arrow.style.transform = 'translate(-50%,-50%) translate(' + x + 'px,' + y + 'px)'
      }
    }
    for (; j < this.dots.length; j++) this.dots[j].hidden = true
    el('dial').style.transform = 'rotate(' + g.yaw + 'rad)'
  }

  private hint(g: Game, kind: string, message: string) {
    if (!this.tips.has(kind)) {
      this.tips.add(kind)
      this.tipKind = kind
      this.tip = message
      this.tipDriving = kind === 'fly' || kind === 'parry' || kind === 'eject' || kind === 'driving'
      this.tipUntil = g.time + 3.95
    }
  }
  private context(g: Game, touch: boolean, focus: Focus) {
    const h = g.shop.grip
    let name = '',
      verbs: string[] = [],
      bar: string[] = []
    if (g.driving) {
      if (g.flying) this.hint(g, 'fly', touch ? '按住上升或下降，松开悬停' : '空格上升，Shift 下降，松开悬停')
      else if (!g.front)
        this.hint(g, 'driving', touch ? '左摇杆开车，停在 P 上 5 秒' : '开到 P 区，按住空格刹车')
      bar = g.flying
        ? ['WASD:飞行', '空格:上升', 'Shift:下降', 'E:磁吊', '左键:投掷', 'F:下机']
        : ['WASD:驾驶', '空格:刹车', '左键:开炮', 'V:视角', 'R:扶正', 'F:下车']
      if (g.front) {
        const eject = g.stunt.canEject(g)
        bar.splice(2, 0, 'Q:' + g.stunt.label(g))
        if (g.time > this.tipUntil)
          this.hint(
            g,
            eject ? 'eject' : 'parry',
            eject
              ? touch
                ? '点「弹射」离座，空中也能传包'
                : 'Q 弹射离座，空中也能用飞索'
              : touch
                ? '炮弹快到时点「退货」弹回去'
                : '炮弹快到时按 Q，原路退回'
          )
      }
      if (g.hook) {
        const load = g.hoist.load
        const target = g.hoist.target
        if (load || target) {
          name = load ? '吊运 · ' + load.root.name : target!.name
          verbs = load ? ['E:松钩', '左键:扔出去'] : ['E:吊起']
        }
      }
      if (!g.driving.powered) name = '缺少发动机'
      else if (!g.driving.find('tag')) name = '没有阵营牌，无法占领'
      else if (g.contested && g.parking) name = '把对方挤出去'
      else if (g.parking && !g.owner) name = '刹车停稳'
    } else if (h) {
      const q = h.candidate
      name = h.pull ? '拽下 ' + h.pull.name : q ? h.rig.root.name + ' → ' + q.part.name : h.rig.root.name
      if (!h.pull) {
        verbs = [q ? '松 E:装上' : '松 E:放下']
        if (h.rig.root.kind === 'guard') this.hint(g, 'guard', '装在车上，保安就能跟车开火')
        else this.hint(g, 'grab', touch ? '对准物件，亮绿框时点「装上」' : '对准物件，亮绿框时松 E 装上')
      }
      bar = ['滚轮:远近', '右键拖动:旋转', '左键:扔']
      if (q) bar.push('F:单独放下')
      if (h.rig.parts.length > 1) bar.push('R:拆出' + h.selected.name)
      if (h.rig.powered) bar.push('G:动力')
    } else {
      const p = focus.part
      if (focus.guard) {
        name = focus.guard.name
        verbs.push('按住 E:打包')
      }
      if (p) {
        const root = p === p.rig.root
        name = p.name
        if (p.rig.active) name += ' · 动力开启'
        verbs.push(root ? '按住 E:搬走' : '按住 E:拆下')
        if (!touch && g.garage.canCollect(g, p)) verbs.push('Z:回收')
        const tip = equipment[p.kind]
        if (tip && g.time > 6 && !focus.seat && g.time > this.tipUntil) this.hint(g, p.kind, tip)
      }
      if (focus.seat) {
        if (!p) name = focus.seat.name
        verbs.unshift(focus.seat.rig.find('rotor') ? 'F:起飞' : 'F:上车')
        if (touch && !g.front) this.hint(g, 'first', '滑动看方向，靠近物件点「抓取」')
      } else if (p?.rig.powered) verbs.push('G:动力')
      bar = g.front
        ? g.time < 11
          ? ['WASD:移动', 'E:抓取', 'Q:切枪', 'Tab:地图', 'H:操作']
          : []
        : ['WASD:移动', '左键:开火', '按住 E:抓取', 'Q:切枪', 'T:异变', 'H:操作', 'Esc:暂停']
    }
    const rig = focus.part?.rig ?? focus.seat?.rig
    const combo = g.front && rig && !h && recipe(rig)
    if (combo && !g.driving && focus.seat && !focus.part?.rig.active) name = combo
    if (g.front?.dispatch.isMine(g)) {
      verbs = ['E:传包']
      if (!g.driving && focus.seat) verbs.push('F:上车')
      if (!g.driving && !focus.seat) name = ''
      if (g.driving) bar = bar.filter((k) => k !== 'E:磁吊')
    }
    if (g.limited && g.gear.rounds <= g.weapon.ammo && !g.driving)
      this.hint(g, 'rounds', '靠近散落的空桶，回收主武器弹药')
    if (g.front && !h && !g.driving && g.time > 10 && g.time < 18 && !g.grapple.uses)
      this.hint(g, 'reel', touch ? '对准高处点「飞索」，对准散件能勾回来' : 'V 勾墙飞过去，勾散件拉回来')
    const sector = g.front?.inside
    const needsPost = sector && !sector.moving && sector.owner !== 'blue' && !sector.posts.blue &&
      !h && !g.driving && !g.front?.dispatch.isMine(g)
    if (!needsPost && this.tipKind === 'field') this.tipUntil = 0
    if (needsPost && g.time > this.tipUntil)
      this.hint(g, 'field', (touch ? '点「拼装」' : '按 X') + '建工事，协助夺点扣敌 ' + POST_REWARD + ' 兵力')
    if (g.eventLeft > 0 && g.event === 0) this.tipUntil = 0
    content(el('tooltip'), this.tip)
    show(
      'tooltip',
      !!this.tip && this.tipUntil > g.time && g.player.alive && (!g.front || !!g.driving === this.tipDriving)
    )
    show('prompt', !!name && g.player.alive)
    content(el('thing'), name)
    el('thing').classList.toggle('fit', !!h?.candidate)
    setHTML(el('verb'), keys(verbs))
    setHTML(el('keys'), keys(bar))
  }

  update(g: Game, view: View, input: Input, focus: Focus) {
    if (g.dev.esp) drawSkeletons(el('esp') as HTMLCanvasElement, g, view)
    show('aimCircle', g.dev.circle && g.moving && !g.driving && !g.shop.grip)
    const compact = innerWidth < 510
    const objective = g.contested
      ? '车位争夺中'
      : g.owner
        ? TEAM_NAME[g.owner] + '停车 ' + Math.max(0, HOLD - g.capture).toFixed(1) + 's'
        : g.inMatch
          ? compact
            ? '停车 5 秒'
            : '抢占车位 · 停稳 5 秒'
          : '自由试验'
    content(el('mission'), objective)
    content(el('clock'), g.inMatch ? Math.floor(g.matchTime) + 's' : compact || input.touch ? '' : 'B 抢车位')
    const progress = el('progress').firstElementChild as HTMLElement
    progress.style.width = (g.capture / HOLD) * 100 + '%'
    progress.style.background = g.owner === 'red' ? '#ff4721' : '#16b3ff'
    const event = el('event')
    event.hidden = g.eventLeft <= 0
    if (!event.hidden) content(event, weather[g.event] + '  ' + Math.ceil(g.eventLeft) + 's')
    el('notice').style.opacity = g.time < this.until ? '1' : '0'
    el('hit').style.opacity = g.time < this.hit ? '1' : '0'
    el('ouch').style.opacity = g.time < this.hurt ? '1' : '0'
    const arc = el('incoming')
    arc.hidden = !g.player.alive || g.time >= this.incomingUntil
    if (!arc.hidden) {
      arc.style.transform = 'translate(-50%,-50%) rotate(' + (g.yaw - this.bearing) + 'rad)'
      arc.style.opacity = String(Math.min(1, 3 * (this.incomingUntil - g.time)))
    }
    const rider = g.driving
    const ammo = rider ? String(Math.round(rider.speed * 3.6)) : g.dev.ammo ? '∞' : String(g.clips[g.gun]).padStart(2, '0')
    content(el('count'), ammo)
    content(
      el('total'),
      rider ? 'km/h' : g.dev.ammo ? '' : '/ ' + (g.front ? (g.limited ? g.gear.rounds : '∞') : g.weapon.ammo)
    )
    content(
      el('weapon'),
      rider
        ? (g.front && recipe(g.driving!)) || g.controlled!.name
        : g.reloading > 0
          ? '装填 ' + g.reloading.toFixed(1) + 's'
          : g.weapon.name
    )
    const vehicle = g.front?.vehicle(rider)
    const hp = vehicle ? (vehicle.hp / vehicle.max) * 100 : g.player.hp
    content(el('hp').querySelector('b')!, g.inMatch ? String(Math.ceil(hp)) + (vehicle ? '%' : '') : '∞')
    const health = el('vitals').querySelector<HTMLElement>('.bar i')!
    health.style.width = (g.inMatch ? hp : 100) + '%'
    health.style.background = hp < 31 && g.inMatch ? '#ff431f' : '#ffdc27'
    show('down', !g.player.alive)
    if (!g.player.alive)
      content(
        el('down'),
        g.front?.aid.helping(g.player)
          ? '队友正在搭电…'
          : (g.front ? '重新部署　' : '正在返厂　') + Math.ceil(g.player.respawn)
      )
    const cross = el('cross')
    cross.style.setProperty('--r', (input.control.aim ? 6 : 9) + Math.min(8, g.cooldown * 26) + 'px')
    for (const id of ['objective', 'radar', 'actors']) show(id, !g.front)
    show('battleUI', !!g.front)
    if (g.front) {
      show('marker', false)
      this.battle.update(g, view, input, focus)
    } else this.point(g, view)
    this.context(g, input.touch, focus)
    const aiming = input.control.aim && !g.shop.grip && !g.driving
    show('garageBtn', g.moving && !g.driving && !aiming && !g.front?.dispatch.isMine(g))
    if (aiming) show('prompt', false)
    show('keys', g.player.alive && !(aiming && g.front))
    input.touchLabels()
  }
}
