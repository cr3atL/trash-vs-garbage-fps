import type { Game, Focus } from './game.ts'
import type { View } from './view.ts'
import type { Input } from './input.ts'
import { colors, RESERVES, TIME_LIMIT, timeText } from './front.ts'
import { POST_OVERLOAD, POST_WEAR } from './field.ts'
import type { Machine } from './front.ts'
import { button, content, el, show } from './input.ts'
import { tools, crews } from './arsenal.ts'
import { drawRadar } from './radar.ts'
import { clamp, v } from './items.ts'

function element(parent: HTMLElement, cls: string, html = '') {
  const node = document.createElement('div')
  node.className = cls
  node.innerHTML = html
  parent.appendChild(node)
  return node
}
const cacheHTML = (node: HTMLElement, text: string) => {
  if (node.dataset.html === text) return
  node.dataset.html = text
  node.innerHTML = text
}
export class BattleHUD {
  private badges: HTMLElement[] = []
  private markers: HTMLElement[] = []
  private actors: HTMLElement[] = []
  private hulls: HTMLElement[] = []
  private targetCar?: Machine
  private seen = new Set<number>()
  private nextScan = 0
  private nextMap = 0
  private tactical = el('localMap') as HTMLCanvasElement
  private tickets = el('tickets').querySelectorAll<HTMLElement>('.reserve')
  reset() {
    this.seen.clear()
    this.nextScan = this.nextMap = 0
    this.targetCar = undefined
    for (const actor of [...this.actors, ...this.hulls]) actor.hidden = true
  }
  private scores(g: Game) {
    const f = g.front!
    for (const [i, t] of (['blue', 'red'] as const).entries()) {
      const node = this.tickets[i]
      content(el(t + 'Score'), String(Math.ceil(f.reserves[t])))
      node.style.setProperty('--ratio', String(f.reserves[t] / RESERVES))
      node.classList.toggle('losing', f.held[t === 'blue' ? 'red' : 'blue'] > 2)
    }
    content(el('timer'), timeText(Math.ceil(TIME_LIMIT - g.matchTime)))
    for (const s of f.sectors) {
      const b = (this.badges[s.id] ??= element(el('sectors'), 'battleSector', '<b>' + s.key + '</b>'))
      b.style.setProperty('--tint', colors[s.owner ?? 'neutral'])
      b.classList.toggle('pressure', s.pressured || s.contested)
      b.classList.toggle('carried', s.moving)
      b.classList.toggle('ordered', s.id === f.order)
      b.classList.toggle('outpost', !!s.posts.blue && !s.moving)
    }
    const inRange = f.inside
    const task = el('task')
    const s = inRange ?? f.sectors[f.order]
    const side = s.owner === 'blue' ? '防守' : '进攻'
    const command = s.moving
      ? '搬运中'
      : inRange
        ? s.contested
          ? '争夺'
          : s.owner === 'blue'
            ? s.red
              ? '失守中'
              : '已控制'
            : s.owner === 'red'
              ? '夺回'
              : '占领'
        : side
    const active = !!inRange && !s.moving
    const progress = active && Math.abs(s.control) < 0.999
    const balance = progress ? '  ' + Math.floor(Math.abs(s.control) * 100) + '%' : ''
    task.hidden = !g.player.alive || (active && command === '已控制' && !f.focus && !s.boost)
    task.classList.toggle('capturing', !!progress)
    task.style.setProperty('--amount', Math.abs(s.control) * 100 + '%')
    task.style.setProperty('--tint', s.control < 0 ? colors.red : colors.blue)
    const life = s.posts.blue?.health
    const remaining = s.contested && life ? ' ' + Math.ceil(life / POST_WEAR) + 's' : ''
    const boost = s.holding ? '  过载 ' + Math.ceil((s.posts[s.holding]?.health ?? 0) / POST_OVERLOAD) + 's'
      : s.boost > 0 ? '  工事 +' + s.boost + remaining : s.boost < 0 ? '  敌方工事 +' + -s.boost : ''
    const lead = s.blue - s.red
    const contest = lead > 0 ? '我方推进' : lead < 0 ? '敌方推进' : '僵持'
    const label = active && s.contested ? contest + ' ' + s.key : command + ' ' + s.key + ' · ' + s.name
    content(task.querySelector('span')!, label + balance + boost)
    cacheHTML(
      el('reports'),
      f.reports
        .slice(0, 2)
        .map((r) => '<div style="--tint:' + colors[r.tint] + '">' + r.text + '</div>')
        .join('')
    )
  }
  private special(g: Game, input: Input) {
    const bag = g.front!.dispatch,
      active = !!bag.mode
    const mine = bag.isMine(g)
    const tag = el('dispatch')
    show('dispatch', active && g.player.alive)
    if (active) {
      const left = bag.remaining(g)
      tag.classList.toggle('urgent', left <= 6)
      tag.classList.toggle('mine', mine)
      content(tag.querySelector('b')!, bag.contract!.name)
      content(
        tag.querySelector('span')!,
        bag.callout(g) + (mine ? (input.touch ? ' · 传包' : ' · E 传包') : '')
      )
      content(tag.querySelector('time')!, left + 's')
      if (mine && !el('task').classList.contains('capturing')) show('task', false)
    }
    const available = g.moving && !g.driving && !g.shop.grip && !input.control.aim
    show('marketBtn', available)
    if (available) {
      const cd = g.surplus.remaining(g)
      el('marketBtn').classList.toggle('restock', cd > 0)
      content(el('marketBtn').querySelector('span')!, cd ? cd + 's' : '拼单')
    }
  }
  private targets(g: Game, view: View, input: Input) {
    const f = g.front!
    const w = innerWidth,
      h = innerHeight,
      small = h < 550 || w < 660
    const pos = g.controlled?.position ?? g.player.pos
    const projections = f.sectors
      .map((s) => ({ s, p: view.project(s.point.add(v(0, 4.9))) }))
      .sort((a, b) => (a.s.id === f.order ? -1 : b.s.id === f.order ? 1 : a.p.dist - b.p.dist))
    const used: number[] = []
    const notice = el('notice')
    const box = notice.style.opacity === '1' ? notice.getBoundingClientRect() : undefined
    const bag = f.dispatch
    const pin = el('parcelPin')
    const delivery = bag.mode === 'express' && bag.isMine(g)
    pin.hidden =
      !bag.mode || !g.player.alive || (!delivery && bag.isMine(g)) || !!g.shop.grip || input.control.aim
    if (!pin.hidden) {
      const target = delivery ? f.sectors[4].point : bag.position.clone()
      const distance = pos.distanceTo(target)
      const p = view.project(target.add(v(0, delivery ? 5.4 : bag.carrier ? 2.85 : 1.77)))
      const edge = p.behind || Math.abs(p.x) > 0.91
      let x = edge ? (p.left ? 25 : w - 25) : clamp((p.x + 1) * 0.5 * w, 29, w - 29)
      let y = edge
        ? h * 0.56
        : clamp((1 - p.y) * h * 0.5 - (small ? 13 : 19), Math.min(h * 0.38, small ? 107 : 169), h * 0.72)
      const collision = projections.find((u) => u.s.id === f.order && (!delivery || u.s.id !== 4))
      if (
        !edge &&
        collision &&
        !collision.p.behind &&
        Math.abs((collision.p.x + 1) * 0.5 * w - x) < (small ? 45 : 62)
      )
        x = clamp(x + (x > w * 0.5 ? -1 : 1) * (small ? 49 : 67), 27, w - 27)
      if (Math.abs(x - w * 0.5) < 58 && Math.abs(y - h * 0.5) < 58) y = h * 0.5 - (small ? 42 : 64)
      if (Math.abs(x - w * 0.5) < 48 && Math.abs(y - h * 0.5) < 110 && !el('incoming').hidden) x += 57
      if (box && x > box.left - 23 && x < box.right + 23 && y > box.top - 25 && y < box.bottom + 25)
        y = box.bottom + (small ? 24 : 33)
      if (
        small &&
        h <= 430 &&
        w > h &&
        y < 134 &&
        Math.abs(x - w * 0.5) < 128 &&
        el('task').classList.contains('capturing')
      ) {
        y = Math.max(135, y)
        if (Math.abs(x - w * 0.5) < 63) x = w * 0.5 + (p.left ? -66 : 66)
      }
      pin.hidden = distance < 2.15 || (Math.abs(x - w * 0.5) < 34 && Math.abs(y - h * 0.5) < 36)
      if (!pin.hidden) {
        pin.dataset.side = edge ? (p.left ? 'l' : 'r') : ''
        pin.style.transform =
          'translate(-50%,-50%) translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)'
        content(pin.querySelector('b')!, delivery ? 'E' : '袋')
        content(pin.querySelector('span')!, Math.round(distance) + ' m')
        used.push(x)
      }
    }
    for (const { s, p } of projections) {
      const marker = (this.markers[s.id] ??= element(
        el('waypoints'),
        'goal',
        '<b>' + s.key + '</b><span></span>'
      ))
      const selected = s.id === f.order
      const edge = p.behind || Math.abs(p.x) > 0.915
      marker.hidden =
        !g.player.alive ||
        s === f.inside ||
        (delivery && s.id === 4) ||
        !!g.shop.grip ||
        p.dist < 5 ||
        (!selected && (edge || used.length >= 3 || p.dist > 118 || input.control.aim))
      if (marker.hidden) continue
      const x = edge ? (p.left ? 24 : w - 24) : clamp((p.x + 1) * 0.5 * w, 28, w - 28)
      let y = edge ? h * 0.42 : clamp((1 - p.y) * h * 0.5 - (small ? 21 : 32), small ? 88 : 138, h - 90)
      if (!selected && used.some((t) => Math.abs(t - x) < (small ? 50 : 77))) {
        marker.hidden = true
        continue
      }
      if (input.touch && small && x < 102 && y < 142) {
        if (!selected) {
          marker.hidden = true
          continue
        }
        y = 156
      }
      if (Math.abs(x - w / 2) < 121 && Math.abs(y - h / 2) < 60) y = h / 2 - (small ? 39 : 69)
      if (box && x > box.left - 25 && x < box.right + 25 && y > box.top - 29 && y < box.bottom + 29) {
        const below = box.bottom + (small ? 24 : 33)
        if (Math.abs(x - w / 2) < 64 && Math.abs(below - h / 2) < 43) {
          marker.hidden = true
          continue
        }
        y = below
      }
      marker.classList.toggle('selected', selected)
      marker.classList.toggle('contact', s.pressured)
      marker.dataset.side = edge ? (p.left ? 'l' : 'r') : ''
      marker.style.setProperty('--tint', colors[s.owner ?? 'neutral'])
      marker.style.transform =
        'translate(-50%,-50%) translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)'
      content(marker.querySelector('span')!, Math.round(pos.distanceTo(s.point)) + ' m')
      used.push(x)
    }
    const scan = this.nextScan <= g.time
    if (scan) {
      this.nextScan = g.time + 0.147
      this.seen.clear()
    }
    for (const a of g.actors) {
      if (!a.index) continue
      const e = (this.actors[a.index - 1] ??= element(el('waypoints'), 'actorPin'))
      const down = a.team === 'blue' && a.respawn > 0 && g.gear.active.role === 2
      const tagged = g.gear.spotted.has(a)
      const enemy = a.team === 'red'
      const squad = !enemy && a.index % 4 === 3
      const p = a.pos
      const distance = p.distanceToSquared(pos)
      e.hidden = (!a.alive && !down) || distance > (tagged ? 137 : enemy ? 51 : squad ? 65 : 39) ** 2
      if (e.hidden) continue
      if (enemy && scan && !tagged && !g.gear.obscured(g.eye, a.eye)) {
        const dir = a.pos.sub(g.eye)
        const hit = g.shop.ray(
          g.eye,
          dir.clone().normalize(),
          dir.length() + 0.13,
          g.driving?.body ?? g.player.body
        )
        if (hit?.handle === a.collider.handle) this.seen.add(a.index)
      }
      if (enemy && !tagged && !this.seen.has(a.index)) {
        e.hidden = true
        continue
      }
      const wp = view.project(p.add(v(0, down ? 0.4 : 1.33)))
      e.hidden =
        wp.behind || Math.abs(wp.x) > 0.99 || Math.abs(wp.y) > 0.92 || (input.control.aim && !enemy && !down)
      if (e.hidden) continue
      e.dataset.kind = down ? 'down' : tagged ? 'tag' : enemy ? 'red' : squad ? 'unit' : 'blue'
      e.style.transform =
        'translate(-50%,-50%) translate(' +
        Math.round((wp.x + 1) * 0.5 * w) +
        'px,' +
        Math.round((1 - wp.y) * 0.5 * h) +
        'px)'
    }
    if (scan) {
      const { at, dir } = g.sightline()
      const hit = g.shop.ray(at, dir, 142, g.driving?.body ?? g.player.body)
      this.targetCar = f.vehicle(hit?.part?.rig)
    }
    for (const [index, m] of f.machines.entries()) {
      const e = (this.hulls[index] ??= element(el('waypoints'), 'hullPin', '<span></span><i></i>'))
      const rig = m.seat.rig
      const marked = g.gear.tracked.has(m)
      const repair =
        rig.team === 'blue' &&
        g.gear.active.role === 1 &&
        !g.driving &&
        (m.hp < m.max || m.jammedUntil > g.time)
      e.hidden =
        !g.player.alive ||
        !!g.shop.grip ||
        !rig.team ||
        rig === g.driving ||
        !(marked || (this.targetCar === m && (rig.team === 'red' || repair)))
      if (e.hidden) continue
      const at = m.seat.position
      const wp = view.project(at.clone().add(v(0, m.seat.kind === 'bath' ? 2.2 : 2.62)))
      e.hidden =
        wp.behind || Math.abs(wp.x) > 0.93 || Math.abs(wp.y) > 0.77 || (!marked && g.gear.obscured(g.eye, at))
      if (e.hidden) continue
      const x = (wp.x + 1) * 0.5 * w
      let y = (1 - wp.y) * 0.5 * h
      if (Math.abs(x - w / 2) < 58 && Math.abs(y - h / 2) < 35) y = h * 0.5 - 39
      e.style.transform = 'translate(-50%,-50%) translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)'
      e.style.setProperty('--tint', colors[rig.team!])
      e.style.setProperty('--hp', Math.ceil((m.hp / m.max) * 100) + '%')
      const jam = m.jammedUntil - g.time
      const label =
        repair && at.distanceTo(pos) < 12
          ? input.touch
            ? '维修'
            : '3 维修'
          : m.disabled
            ? '瘫痪'
            : jam > 0
              ? '断电 ' + Math.ceil(jam) + 's'
              : marked
                ? '◆'
                : ''
      content(e.firstElementChild as HTMLElement, label)
    }
    for (let i = f.machines.length; i < this.hulls.length; i++) this.hulls[i].hidden = true
    if (g.time >= this.nextMap) {
      drawRadar(this.tactical, g, false, this.seen)
      this.nextMap = g.time + 0.064
    }
  }
  private equipment(g: Game, input: Input, focus: Focus) {
    const gear = g.gear
    const slots = gear.activeSlots
    const onFoot = !g.driving && !g.shop.grip && g.player.alive
    show('kitBar', onFoot && !input.control.aim)
    if (onFoot) {
      const parts = slots.map((id, i) => {
        const data = tools[id]
        const left = Math.ceil(gear.remaining(g, id))
        const value = left ? left + 's' : data.short
        if (input.touch) {
          const node = button(['primaryTool', 'secondTool', 'toss'][i])
          content(node, value)
          node.classList.toggle('charging', left > 0)
        }
        return (
          '<span class="' +
          (left ? 'charging' : '') +
          '"><kbd>' +
          ['3', '4', 'C'][i] +
          '</kbd>' +
          value +
          '</span>'
        )
      })
      const left = Math.max(0, Math.ceil(g.grapple.readyAt - g.time))
      const label = g.grapple.line ? '断开' : left ? left + 's' : '飞索'
      parts.push(
        '<span class="' + (left && !g.grapple.line ? 'charging' : '') + '"><kbd>V</kbd>' + label + '</span>'
      )
      if (!input.touch)
        cacheHTML(
          el('kitBar'),
          '<b>' + crews[gear.active.role].title + '</b>' + parts.join('') + '<span><kbd>L</kbd>配装</span>'
        )
    }
    const f = g.front!
    const machine = f.vehicle(g.driving ?? focus.seat?.rig)
    const jam = machine && machine.jammedUntil > g.time
    const service = onFoot && gear.active.role === 1 ? gear.servicePart(g.eyeRay(12)?.part) : undefined
    let warning = ''
    if (jam) warning = '载具断电 ' + Math.ceil(machine!.jammedUntil - g.time) + 's'
    else if (machine?.disabled) warning = '维修中 ' + Math.ceil(machine.disabled) + 's'
    else if (service && (!machine || machine.hp === machine.max))
      warning =
        service.name +
        ' ' +
        Math.ceil((service.health / service.serviceLimit) * 100) +
        '%' +
        (gear.remaining(g, 'tape') ? '' : input.touch ? ' · 可修' : ' · 3 抢修')
    else if (onFoot && gear.rushing > g.time) warning = '咖啡劲头 ' + Math.ceil(gear.rushing - g.time) + 's'
    else if (
      onFoot &&
      gear.active.role === 2 &&
      gear.active.extra === 'revive' &&
      !gear.remaining(g, 'revive') &&
      gear.closestAlly(g)
    )
      warning = input.touch ? '可搭电救援' : '按 4 搭电救援'
    show('warning', !!warning)
    content(el('warning'), warning)
    show('scope', onFoot && g.gun === 4 && input.control.aim)
  }
  update(g: Game, view: View, input: Input, focus: Focus) {
    this.scores(g)
    this.special(g, input)
    this.targets(g, view, input)
    this.equipment(g, input, focus)
  }
}
