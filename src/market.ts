import { weather } from './game.ts'
import type { Game } from './game.ts'
import type { Deployment } from './deployment.ts'
import { plans } from './surplus.ts'
import { button, content, el } from './input.ts'

export class Market {
  private offers: HTMLButtonElement[] = []
  private game?: Game
  private resume: () => void
  private station: Deployment
  constructor(station: Deployment, resume: () => void) {
    this.station = station
    this.resume = resume
    for (let i = 0; i < 3; i++) {
      const card = document.createElement('button')
      card.type = 'button'
      card.innerHTML =
        '<span class="orderPicture"><canvas aria-hidden="true"></canvas><kbd class="desktop">' +
        (i + 1) +
        '</kbd></span><span class="orderName"><b></b><em></em></span><span class="orderNote"></span>'
      card.onclick = () => this.choose(i)
      el('offers').appendChild(card)
      this.offers.push(card)
    }
    button('marketClose').onclick = resume
    button('marketWeather').onclick = () => {
      const g = this.game!
      this.resume()
      g.manualEvent()
    }
    el('market').onclick = (e) => {
      if (e.target === el('market')) this.resume()
    }
  }
  open(g: Game) {
    this.game = g
    const left = g.surplus.remaining(g)
    for (const [i, id] of g.surplus.offer.entries()) {
      const card = this.offers[i],
        plan = plans[id]
      card.disabled = !!left
      if (card.dataset.plan === String(id)) continue
      card.dataset.plan = String(id)
      content(card.querySelector('b')!, plan.name)
      content(card.querySelector('em')!, plan.task)
      content(card.querySelector('.orderNote')!, plan.note)
      this.station.preview(card.querySelector('canvas')!, plan)
    }
    content(
      el('marketInfo'),
      left ? '回战场再等 ' + left + ' 秒 · 占点可加速' : '借用 90 秒 · 人在车上不回收'
    )
    const cd = Math.ceil(g.nextManual - g.time)
    button('marketWeather').disabled = cd > 0
    content(
      el('marketWeather').querySelector('span')!,
      cd > 0 ? '异变 ' + cd + 's' : '触发' + weather[(g.event + 1) % weather.length]
    )
    const focus = left ? button('marketClose') : this.offers[0]
    focus.focus({ preventScroll: true })
  }
  private choose(i: number) {
    const g = this.game!
    const error = g.surplus.call(g, i)
    if (error) {
      content(el('marketInfo'), error)
      return
    }
    this.resume()
  }
  key(e: KeyboardEvent) {
    if (e.code === 'KeyB') this.resume()
    else if (e.code === 'KeyT') button('marketWeather').click()
    else if (/^Digit[1-3]$/.test(e.code)) this.offers[Number(e.code.slice(-1)) - 1].click()
    else return
    e.preventDefault()
  }
}
