import { Assembly, decode, encode, faces, fitting, LIBRARY, SLOTS, stacks, value } from './fabrication.ts'
import type { Blueprint, Piece } from './fabrication.ts'
import type { Game } from './game.ts'
import type { Part, Rig } from './workshop.ts'
import { button, content, el, show } from './input.ts'
import { equipment, quat, specs, v } from './items.ts'
import type { Kind } from './items.ts'
import { GarageView } from './garageView.ts'
import { kits, moduleKind } from './field.ts'
import type { Kit } from './field.ts'

const key = 'tvg-yard/blueprints-v1'
type Tab = 'field' | 'stock' | 'near' | 'prints'
const tabs: Tab[] = ['field', 'stock', 'near', 'prints']
function action(text: string, click: () => void, label?: string) {
  const b = document.createElement('button')
  b.textContent = text
  b.onclick = click
  if (label) b.setAttribute('aria-label', label)
  return b
}
const target = el('baseRig') as HTMLSelectElement
const fitted = el('fittedPart') as HTMLSelectElement
const title = el('planName') as HTMLInputElement
const note = (s: string, error = false) => {
  el('garageNote').classList.toggle('bad', error)
  content(el('garageNote'), s)
}

export class GaragePanel {
  private desk!: Assembly
  private view = new GarageView()
  private book: Blueprint[] = []
  private tab: Tab = 'stock'
  private index = 0
  private remove?: Blueprint
  private resume: () => void
  private since = 0
  private drag?: { x: number; y: number; source: Kind | Part; moved: boolean; face?: number }
  constructor(resume: () => void) {
    this.resume = resume
    try { this.book = decode(localStorage.getItem(key)) } catch { /* Session only. */ }
    this.view.pick = (i) => {
      this.index = i
      this.model()
    }
    button('garageCancel').onclick = () => this.close(false)
    button('buildNow').onclick = () => this.close(true)
    button('undoPart').onclick = () => {
      this.desk.undo()
      this.refresh('已撤销')
    }
    button('newRig').onclick = () => this.choose()
    target.onchange = () => this.choose(this.desk.targets[Number(target.value)])
    fitted.onchange = () => {
      this.index = Number(fitted.value)
      this.model()
    }
    for (const tab of tabs) button(tab + 'Tab').onclick = () => {
      this.tab = tab
      this.remove = undefined
      this.refresh()
    }
    button('packPart').onclick = () => this.run(this.desk.unfit(this.index), '已放进背包')
    button('turnPart').onclick = () => this.adjust(true)
    button('cycleFace').onclick = () => this.adjust(false)
    button('savePlan').onclick = () => {
      if (this.book.length >= LIBRARY) return note('蓝图已满，最多 12 张', true)
      const plan = this.desk.blueprint('')
      if (!plan) return note('只可保存 1 至 24 件普通零件组成的作品', true)
      title.value = plan.name + ' ' + (this.book.length + 1)
      this.naming(true)
    }
    button('skipPlan').onclick = () => this.naming(false)
    el('namePlan').onsubmit = (e) => {
      e.preventDefault()
      const plan = this.desk.blueprint(title.value)
      if (!plan || this.book.length >= LIBRARY) return
      this.book.unshift(plan)
      this.naming(false)
      this.tab = 'prints'
      this.persist('蓝图已保存')
    }
  }
  private naming(on: boolean) {
    show('namePlan', on)
    for (const child of el('garagePanel').children)
      if (child instanceof HTMLElement && child.id !== 'namePlan') child.inert = on
    if (on) {
      title.focus()
      title.select()
    } else button('savePlan').focus()
  }
  private persist(text: string) {
    try {
      localStorage.setItem(key, encode(this.book))
      this.refresh(text)
    } catch {
      this.refresh()
      note('浏览器存储不可用，改动仅本次打开有效', true)
    }
  }
  open(g: Game, preferred?: Rig) {
    this.desk = new Assembly(g, preferred)
    g.garage.frozen = true
    this.view.reset()
    this.index = 0
    show('fieldTab', !!g.front)
    this.tab = g.front ? 'field' : 'stock'
    this.drag = this.remove = undefined
    this.refresh()
    this.since = performance.now()
    this.tick()
    button('buildNow').focus({ preventScroll: true })
  }
  private close(accept: boolean) {
    if (accept) {
      const error = this.desk.commit()
      if (error) return note(error, true)
    }
    this.desk.g.garage.frozen = false
    this.resume()
  }
  escape() {
    if (!el('namePlan').hidden) this.naming(false)
    else this.close(false)
  }
  key(e: KeyboardEvent) {
    if (!el('namePlan').hidden || e.repeat) return
    if (e.code === 'KeyX' && !e.ctrlKey && !e.metaKey) this.close(true)
    if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      button('undoPart').click()
    }
  }
  tick() {
    const now = performance.now()
    const d = this.desk, locked = d.locked
    if (!document.hidden) d.spend((now - this.since) / 1000)
    this.since = now
    const remaining = d.g.garage.charge
    const clock = el('freezeTime')
    content(clock, d.safe ? '已时停 · 不限时' : d.locked ? '等待确认' : '时停 ' + remaining.toFixed(1) + ' s')
    clock.classList.toggle('urgent', !d.safe && remaining <= 3)
    if (!locked && d.locked) {
      this.refresh()
      note('时间到，确认或取消后恢复战斗')
    }
  }
  private run(error: string, text?: string) {
    if (error) {
      this.model()
      return note(error, true)
    }
    this.index = this.desk.state.pieces.length - 1
    this.refresh(text)
  }
  private choose(rig?: Rig) {
    this.view.reset()
    this.run(this.desk.switchTo(rig))
  }
  private adjust(turn: boolean) {
    const p = this.desk.state.pieces[this.index]
    const face = ((p.face ?? 0) + Number(!turn)) % 6
    const step = ((p.turn ?? 0) + Number(turn)) % 4
    const error = this.desk.adjust(this.index, face, step)
    this.model()
    note(error || (faces[face] + ' · ' + step * 90 + '°'), !!error)
  }
  private model(ghost?: Piece) {
    const { pieces } = this.desk.state
    const p = pieces[this.index]
    fitted.value = String(this.index)
    const lock = this.desk.locked
    button('turnPart').disabled = button('cycleFace').disabled = lock || !p || !this.index || !!p.original
    button('packPart').disabled = lock || !p || (!this.index && (pieces.length > 1 ||
      (!!p.original && !this.desk.g.garage.canCollect(this.desk.g, p.original))))
    show('emptyDraft', !pieces.length && !ghost)
    show('orbitHint', !!pieces.length)
    this.view.show(pieces, this.index, !!this.desk.g.front, ghost)
  }
  private add(source: Kind | Part, face?: number) {
    const kind = typeof source === 'string' ? source : source.kind
    this.run(this.desk.add(source, face), equipment[kind] || '已装上' + specs[kind].name)
  }
  private dragSource(b: HTMLButtonElement, source: Kind | Part) {
    const data = typeof source === 'string' ? { kind: source } : source
    const preview = (face?: number) => {
      if (!this.desk.locked) this.model(fitting(this.desk.state.pieces, data, face).piece)
    }
    b.onpointerenter = (e) => { if (e.pointerType === 'mouse' && !b.disabled) preview() }
    b.onpointerleave = () => { if (!this.drag && b.isConnected) this.model() }
    b.onpointerdown = (e) => {
      if (b.disabled || e.button || this.drag) return
      b.setPointerCapture(e.pointerId)
      this.drag = { x: e.clientX, y: e.clientY, source, moved: false }
    }
    b.onpointermove = (e) => {
      const d = this.drag
      if (!d || d.source !== source || Math.hypot(d.x - e.clientX, d.y - e.clientY) < 6) return
      d.moved = true
      const face = this.view.face(e.clientX, e.clientY)
      if (face !== d.face) {
        d.face = face
        preview(face)
      }
    }
    b.onpointercancel = () => { this.drag = undefined; this.model() }
    b.onpointerup = (e) => {
      const d = this.drag
      this.drag = undefined
      if (!d?.moved) return
      const r = this.view.canvas.getBoundingClientRect()
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)
        this.add(source, d.face)
      else this.refresh()
    }
    b.onclick = () => { if (b.isConnected) this.add(source) }
  }
  private row(source: Kind | Part) {
    const d = this.desk
    const loose = typeof source !== 'string'
    const kind = loose ? source.kind : source
    const name = specs[kind].name
    const article = document.createElement('article')
    const add = action('', () => {}, '安装' + name)
    add.dataset.kind = kind
    add.disabled = d.locked
    this.dragSource(add, source)
    const count = document.createElement('small')
    count.textContent = loose ? Math.ceil(source.position.distanceTo(d.g.eye)) + ' m'
      : '×' + d.state.bag.filter((a) => a.kind === kind).length
    const picture = this.view.thumbnail([{
      kind, at: v(), rot: quat(), team: kind === 'tag' ? 'blue' : undefined,
    }], kind)
    add.append(picture, name, count)
    const extra = loose
      ? action('收入背包', () => this.run(d.take(source), '已放进背包'), '回收' + name)
      : action('回炉 +' + value(kind), () => this.run(d.melt(kind), '废铁 +' + value(kind)), '回炉' + name)
    extra.disabled = d.locked
    article.append(add, extra)
    return article
  }
  private kitRow(kit: Kit) {
    const d = this.desk
    const { pieces, cost, error } = d.previewKit(kit)
    const b = action('', () => this.run(d.retrofit(kit), kit.name + '已装配 · 停进圈，步兵占点 +1.5'),
      '装配' + kit.name + ' · ' + kit.effect)
    b.disabled = d.locked || !!error
    const name = document.createElement('b')
    const price = document.createElement('span')
    const what = document.createElement('small')
    name.textContent = kit.name
    what.textContent = kit.effect
    price.textContent = error || (cost ? cost + ' 废铁' : '使用背包')
    b.dataset.kit = kit.parts[0]
    b.title = pieces.slice(d.state.pieces.length).map(p => specs[p.kind].name).join(' + ')
    b.append(this.view.thumbnail(pieces), name, what, price)
    return b
  }
  private blueprintRow(plan: Blueprint) {
    const article = document.createElement('article')
    const d = this.desk, { cost, bag } = d.quote(plan)
    const use = action('', () => {
      this.view.reset()
      this.run(d.print(plan), '已装配蓝图，确认后落地')
    }, '制造' + plan.name)
    use.disabled = d.locked || !!d.state.edited || cost > d.state.scrap
    const line = document.createElement('b'), price = document.createElement('span')
    line.textContent = plan.name
    price.textContent = '用 ' + (d.state.bag.length - bag.length) + ' 件 · ' + cost + ' 废铁'
    if (cost > d.state.scrap) price.textContent += '（缺 ' + (cost - d.state.scrap) + '）'
    const items = stacks(plan.pieces).map((kind) => specs[kind].name + '×' + plan.pieces.filter((p) => p.kind === kind).length)
    use.title = items.join('、')
    const label = document.createElement('span')
    label.textContent = '制造'
    use.append(this.view.thumbnail(plan.pieces), line, price, label)
    const del = action(this.remove === plan ? '确认删除' : '删除', () => {
      if (this.remove === plan) {
        this.book = this.book.filter((b) => b !== plan)
        this.remove = undefined
        this.persist('已删除蓝图')
      } else {
        this.remove = plan
        this.refresh('再次点击确认删除「' + plan.name + '」')
      }
    })
    article.append(use, del)
    return article
  }
  private refresh(message?: string) {
    const d = this.desk, { pieces, base, bag, scrap, taken, edited } = d.state
    this.drag = undefined
    this.index = Math.max(0, Math.min(this.index, pieces.length - 1))
    const options = [new Option('新作品', '-1')]
    d.targets.forEach((r, i) => {
      if (taken.includes(r.root)) return
      const dist = Math.ceil(r.position.distanceTo(d.g.eye))
      options.push(new Option((r.seat ?? r.root).name + ' · ' + dist + ' m', String(i)))
    })
    target.replaceChildren(...options)
    target.value = base ? String(d.targets.indexOf(base)) : '-1'
    target.disabled = d.locked || !!edited
    button('newRig').disabled = target.disabled || !base
    button('undoPart').disabled = d.locked || !d.undoStack.length
    button('savePlan').disabled = !pieces.length
    fitted.replaceChildren(...pieces.map((p, i) => new Option(
      (i === 0 ? '主体 · ' : i + 1 + ' · ') + (p.original?.name ?? specs[p.kind].name), String(i))))
    fitted.disabled = !pieces.length
    content(el('metal'), '废铁 ' + scrap)
    content(el('rigCount'), pieces.length ? pieces.length + ' 件 · ' +
      pieces.reduce((n, p) => n + specs[p.kind].mass, 0) + ' kg' : '')
    content(el('stockTab'), '背包 ' + stacks(bag).length + '/' + SLOTS)
    content(el('nearTab'), '附近 ' + d.nearby.length)
    content(el('printsTab'), '蓝图 ' + this.book.length)
    for (const tab of tabs) button(tab + 'Tab').setAttribute('aria-pressed', String(tab === this.tab))
    const list = el('materialList')
    const top = list.dataset.tab === this.tab ? list.scrollTop : 0
    list.dataset.tab = this.tab
    if (this.tab === 'field') list.replaceChildren(...kits.map((kit) => this.kitRow(kit)))
    else if (this.tab === 'prints') list.replaceChildren(...this.book.map((b) => this.blueprintRow(b)))
    else list.replaceChildren(...(this.tab === 'stock' ? stacks(bag) : d.nearby).map((i) => this.row(i)))
    if (!list.childElementCount) {
      const msg = document.createElement('p')
      msg.textContent = this.tab === 'stock' ? '按 Z 回收散件' : this.tab === 'near' ? '9 米内没有可用散件' : '在左侧选好作品，存为蓝图'
      list.append(msg)
    }
    list.scrollTop = top
    this.model()
    note(message || (this.tab === 'field'
      ? moduleKind(pieces) ? '工事就绪 · 停进圈，步兵占点 +1.5'
        : pieces.length ? '改装当前物件 · 缺件用废铁补齐' : '新建路障工事 · 进圈协助步兵占点'
      : this.tab === 'prints'
      ? edited ? '完成本次拼装后可制造蓝图' : '优先用背包材料，缺件用废铁补齐'
      : '点零件自动安装，拖到模型上选面'))
  }
}
