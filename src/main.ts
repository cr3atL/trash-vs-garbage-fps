import R from '@dimforge/rapier3d-compat'
import {
  createElement,
  BookOpen,
  Package,
  PackageOpen,
  Flag,
  TrafficCone,
  Crosshair,
  Pause,
  Maximize,
  Minimize,
  Gamepad2,
  ChevronsRight,
  ChevronsUp,
  Target,
  RotateCw,
  Wrench,
  Volume2,
  VolumeX,
  Repeat2,
  Plus,
  Minus,
  Heart,
  Play,
  X,
  Save,
  Undo2,
  Rotate3D,
} from 'lucide'
import { GaragePanel } from './garage.ts'
import { DeveloperPanel } from './developer.ts'
import { Game } from './game.ts'
import { Deployment } from './deployment.ts'
import { Market } from './market.ts'
import { restoreChoices } from './arsenal.ts'
import { timeText } from './front.ts'
import { View } from './view.ts'
import { Sound } from './sound.ts'
import { HUD } from './hud.ts'
import { button, canvas, content, el, Input, show } from './input.ts'
import { STEP } from './items.ts'
import fontLicense from '../assets/Smiley-LICENSE.txt?raw'
import threeLicense from '../node_modules/three/LICENSE?raw'
import rapierLicense from '../node_modules/@dimforge/rapier3d-compat/LICENSE?raw'
import iconsLicense from '../node_modules/lucide/LICENSE?raw'
import hashesLicense from '../node_modules/@noble/hashes/LICENSE?raw'

const icons = {
  book: BookOpen,
  package: Package,
  box: PackageOpen,
  flag: Flag,
  cone: TrafficCone,
  crosshair: Crosshair,
  pause: Pause,
  full: Maximize,
  gamepad: Gamepad2,
  next: ChevronsRight,
  sprint: ChevronsUp,
  fire: Target,
  reload: RotateCw,
  tools: Wrench,
  volume: Volume2,
  swap: Repeat2,
  plus: Plus,
  minus: Minus,
  heart: Heart,
  play: Play,
  close: X,
  save: Save,
  undo: Undo2,
  rotate: Rotate3D,
}
function icon(name: keyof typeof icons) {
  const svg = createElement(icons[name])
  svg.setAttribute('aria-hidden', 'true')
  return svg
}
for (const item of document.querySelectorAll<HTMLElement>('[data-icon]'))
  item.replaceWith(icon(item.dataset.icon as keyof typeof icons))
const credits = el('licenses')
credits.innerHTML =
  '<h3>现场取材 · Poly Haven</h3>' +
  '<p>实拍天空 Kloofendal 48d Partly Cloudy (Pure Sky) · Greg Zaal、Jarod Guest<br>地面 Asphalt Floor · eye-candy.xyz<br>墙面 Concrete Wall 004 · Charlotte Baglioni、Dario Barresi<br>金属 Rusty Metal 02 · Rob Tuytel</p>' +
  '<p>均为 CC0，等比缩放、调整亮度与饱和度并转成 WebP。</p>' +
  '<h3>广告照片 · Wikimedia Commons</h3><p>「河马口腔」取自 Rudolph.A.Furtado 2013 年拍摄的 “JAWS” of the Hippo。CC0，裁剪、缩放后转成 WebP。</p>' +
  '<p>模型由三维几何构件拼装，音效用 Web Audio 合成。</p><h3>字体、图标与软件</h3>'
for (const [title, license] of Object.entries({
  '得意黑 · atelierAnchor': fontLicense,
  Lucide: iconsLicense,
  'Three.js': threeLicense,
  'Rapier 3D': rapierLicense,
  '@noble/hashes': hashesLicense,
})) {
  const section = document.createElement('details'),
    summary = document.createElement('summary'),
    text = document.createElement('pre')
  summary.textContent = title
  text.textContent = license
  section.append(summary, text)
  credits.appendChild(section)
}
function read(key: string) {
  try {
    return localStorage.getItem('tvg-yard/' + key)
  } catch {
    return null
  }
}
function save(key: string, val: string) {
  try {
    localStorage.setItem('tvg-yard/' + key, val)
  } catch {
    /* In-memory preferences still work. */
  }
}

// One stamp on the receipt celebrates what the player actually did, even on the losing side.
function stamp(game: Game) {
  const f = game.front!
  if (f.works.reversals > 0) return '桥头堡垒'
  if (game.stunt.returns >= 2) return '拒收专业户'
  if (f.dispatch.passes >= 2) return '金牌二传手'
  if (game.grapple.interceptions) return '半路截胡'
  if (f.dispatch.deliveries) return '使命必达'
  if (game.stunt.launches) return '本人已发货'
  if (game.gear.revives >= 3) return '救人要紧'
  if (game.gear.repairs >= 3) return '胶带管够'
  if (game.surplus.stopped >= 3) return '本港禁炮'
  if (game.assembled >= 4) return '散装工程师'
  if (f.secured >= 4) return '占地为王'
  if (game.detached >= 5) return '拆迁队长'
  if (game.grapple.uses >= 5) return '上班靠飞'
  if (f.disabled >= 3) return '专治堵车'
  if (game.knockouts >= 20) return '清运标兵'
  if (game.surplus.count >= 3) return '拼单达人'
  return game.result === 'blue' ? '准时下班' : '明天再来'
}
async function start() {
  const view = new View(canvas)
  await Promise.all([view.load(), R.init()])
  let game = new Game('port')
  const flags = game.dev
  const tuning = game.aim.settings
  const developer = new DeveloperPanel(flags, tuning)
  let choices = restoreChoices(read('kits'))
  const station = new Deployment()
  const input = new Input(game),
    sound = new Sound(),
    hud = new HUD()
  const sensitivity = el('sensitivity') as HTMLInputElement,
    quality = el('low') as HTMLInputElement
  const updateSettings = () => {
    input.sensitivity = Number(sensitivity.value) / 100
    view.quality(quality.checked)
  }
  sound.enabled = read('muted') !== 'yes'
  sensitivity.value = read('speed') ?? '100'
  const assist = el('assist') as HTMLInputElement
  assist.value = read('assist') ?? '50'
  function setAssist() {
    input.assist = assist.valueAsNumber / 100
    const value = input.assist ? assist.value + '%' : '关'
    content(el('assistValue'), value)
    assist.setAttribute('aria-valuetext', value)
  }
  setAssist()
  const gyroSpeed = el('gyroSpeed') as HTMLInputElement
  gyroSpeed.value = read('gyroSpeed') ?? '100'
  function setGyroSpeed() {
    input.gyro.sensitivity = gyroSpeed.valueAsNumber / 100
    content(el('gyroValue'), gyroSpeed.value + '%')
    gyroSpeed.setAttribute('aria-valuetext', gyroSpeed.value + '%')
  }
  setGyroSpeed()
  gyroSpeed.oninput = () => {
    setGyroSpeed()
    save('gyroSpeed', gyroSpeed.value)
  }
  assist.oninput = () => {
    setAssist()
    save('assist', assist.value)
  }
  quality.checked = read('low') === 'yes'
  updateSettings()
  sensitivity.oninput = () => {
    input.sensitivity = Number(sensitivity.value) / 100
    save('speed', sensitivity.value)
  }
  quality.onchange = () => {
    updateSettings()
    save('low', quality.checked ? 'yes' : 'no')
    redraw()
  }
  const pauseSound = el('pauseSound') as HTMLInputElement
  function soundIcon() {
    pauseSound.checked = sound.enabled
    const b = button('sound')
    b.replaceChildren(createElement(sound.enabled ? Volume2 : VolumeX))
    b.setAttribute('aria-label', sound.enabled ? '关闭声音' : '开启声音')
    b.setAttribute('aria-pressed', String(!sound.enabled))
  }
  function mute() {
    sound.on(!sound.enabled)
    soundIcon()
    sound.click()
    save('muted', sound.enabled ? 'no' : 'yes')
  }
  pauseSound.onchange = mute
  soundIcon()
  let state: 'lobby' | 'play' | 'paused' | 'result' | 'tactics' | 'market' | 'garage' = 'lobby'
  let garage: GaragePanel | undefined
  let beforeMap: 'lobby' | 'play' | 'paused' = 'lobby'
  type Overlay = 'manual' | 'credits' | 'developer'
  let overlay: Overlay | undefined
  let guideReturn = false
  let time = performance.now(),
    carry = 0
  const hook = () => {
    game.emit = (e) => {
      sound.play(e, game)
      view.effect(e, game)
      hud.effect(e, game, view)
    }
    hud.reset()
    document.body.classList.toggle('front', !!game.front)
  }
  hook()
  function redraw() {
    view.render(game, 0, input.control, state === 'lobby', game.focus().part)
  }
  function display(next: typeof state) {
    state = next
    document.body.dataset.mode = next
    const play = state === 'play'
    show('lobby', state === 'lobby')
    show('hud', play)
    show('paused', state === 'paused')
    show('tools', state === 'lobby' || play)
    show('result', state === 'result')
    show('tactics', state === 'tactics')
    show('market', state === 'market')
    show('garage', state === 'garage')
    show('touch', play && input.touch)
    if (play) {
      sound.unlock()
      input.begin()
      input.touchLabels()
    } else {
      input.end()
      sound.stopMotor()
      if (state === 'paused') {
        sound.pause()
        content(
          el('stats'),
          '击退 ' + game.knockouts + '　拆下 ' + game.detached + '　拼装 ' + game.assembled
        )
        content(el('toggleMatch'), game.front ? '地图与配装' : game.inMatch ? '回到自由试验' : '开启抢车位')
        content(el('continue'), game.front ? '返回战场' : game.inMatch ? '继续争夺' : '继续试验')
        content(el('pauseLabel'), game.front ? '战斗暂停' : '暂停营业')
        content(el('reset'), game.front ? '重开一局' : '重置场地')
        button('continue').focus({ preventScroll: true })
      }
      if (state === 'result') {
        const won = game.result === 'blue'
        const f = game.front
        content(el('resultLabel'), f ? (won ? '对岸签收！' : '退货失败') : won ? '停车成功！' : '车位被抢了')
        content(el('again'), f ? '再战一局' : '再抢一次')
        content(el('keep'), f ? '去自由试验' : '留在场内拆装')
        if (f) {
          el('bill').innerHTML =
            '<p>退货港回执 <b class="seal">' +
            stamp(game) +
            '</b></p><p>用时 <b>' +
            timeText(game.matchTime) +
            '</b></p><p>剩余兵力 <b>' +
            Math.ceil(f.reserves.blue) +
            ' / ' +
            Math.ceil(f.reserves.red) +
            '</b></p><p>击退 / 阵亡 <b>' +
            game.knockouts +
            ' / ' +
            f.losses +
            '</b></p><p>占点 / 瘫痪载具 <b>' +
            f.secured +
            ' / ' +
            f.disabled +
            '</b></p><p>救援 / 维修 / 标记 <b>' +
            game.gear.revives +
            ' / ' +
            game.gear.repairs +
            ' / ' +
            game.gear.scans +
            '</b></p><p>拼单 / 接袋 / 传成 <b>' +
            game.surplus.count +
            ' / ' +
            f.dispatch.pickups +
            ' / ' +
            f.dispatch.passes +
            '</b></p><p>金袋得分 · 蓝 / 红 <b>' +
            Math.ceil(f.dispatch.paid.blue) +
            ' / ' +
            Math.ceil(f.dispatch.paid.red) +
            (f.works.seconds || f.works.delayed ? '</b></p><p>工事扣敌 / 助攻 / 拖延 <b>' +
              Math.ceil(f.works.paid.blue) + ' / ' + Math.ceil(f.works.seconds) + '秒 / ' + Math.round(f.works.delayed) + '秒'
              : '</b></p><p>800 吨垃圾运费 <b>' + (won ? '对岸到付' : '本队承担')) +
            '</b></p>'
        } else
          el('bill').innerHTML =
            '<p>幸福花园停车场</p><p>耗时 <b>' +
            game.matchTime.toFixed(1) +
            ' 秒</b></p><p>打飞物业 <b>' +
            game.knockouts +
            ' 次</b></p><p>拆装零件 <b>' +
            (game.detached + game.assembled) +
            ' 次</b></p><p>节省停车费 <b>￥' +
            (won ? '2.00' : '0.00') +
            '</b></p>'
        button('again').focus({ preventScroll: true })
      }
    }
    time = performance.now()
    carry = 0
  }
  function fresh(port = !!game.front) {
    view.clear()
    game.free()
    game = new Game(port ? 'port' : 'yard')
    game.dev = flags
    game.aim.settings = tuning
    input.game = game
    hook()
  }
  function play(match: boolean, reset = false) {
    if (reset || game.front) fresh(false)
    sound.unlock()
    display('play')
    game.battle(match)
    sound.click()
  }
  function home() {
    fresh(true)
    display('lobby')
    redraw()
  }
  function dialog(page: Overlay) {
    guideReturn = state === 'play'
    if (guideReturn) display('paused')
    overlay = page
    show(page, true)
    if (page === 'developer') {
      show('paused', false)
      developer.open()
    } else el(page).querySelector<HTMLButtonElement>('.close')?.focus()
  }
  function closeDialog() {
    if (!overlay) return
    const dev = overlay === 'developer'
    show(overlay, false)
    overlay = undefined
    if (dev) {
      developer.close()
      show('paused', true)
      button('openDeveloper').focus()
    } else if (guideReturn) display('play')
    else if (state === 'paused') button('helpPause').focus()
    else button('deploy').focus()
  }
  function field(armory = false, first = false) {
    if (!game.front) return
    beforeMap = first ? 'lobby' : state === 'paused' ? 'paused' : 'play'
    display('tactics')
    sound.pause()
    station.open(game, choices, first, armory)
    button('mapResume').focus({ preventScroll: true })
  }
  function applyField() {
    choices = station.apply()
    save('kits', JSON.stringify(choices))
    display('play')
    sound.click()
    if (station.first) game.notice('占住三处签收台，让对岸付运费')
  }
  const market = new Market(station, () => display('play'))
  function shop() {
    if (state !== 'play' || !game.front || !game.moving) return
    if (game.driving || game.shop.grip) {
      game.notice(game.driving ? '下车后可以拼单' : '放下手里的东西再拼单')
      return
    }
    display('market')
    sound.pause()
    market.open(game)
  }
  button('marketBtn').onclick = shop
  function openGarage() {
    if (state !== 'play') return
    const why = game.garage.blocked(game)
    if (why) return game.notice(why)
    if (!game.garage.unlimited(game) && game.garage.charge < 1)
      return game.notice('时停恢复中 · 每 2 秒恢复 1 秒')
    const focus = game.focus()
    const target = game.shop.grip?.rig ?? (focus.part ?? focus.seat)?.rig
    display('garage')
    sound.pause()
    garage ??= new GaragePanel(() => display('play'))
    garage.open(game, target)
  }
  button('garageBtn').onclick = openGarage
  button('deploy').onclick = () => field(true, true)
  button('locate').onclick = () => field()
  button('mapResume').onclick = applyField
  button('exitMap').onclick = () => display(beforeMap)
  function switchMatch() {
    if (game.front) {
      field(false)
      return
    }
    const next = !game.inMatch
    game.battle(next)
    if (state !== 'play') display('play')
  }
  button('start').onclick = () => play(false)
  button('fight').onclick = () => play(true)
  button('again').onclick = () => {
    if (!game.front) {
      play(true, true)
      return
    }
    fresh(true)
    field(true, true)
  }
  button('keep').onclick = () => play(false)
  button('homeResult').onclick = button('home').onclick = home
  button('pause').onclick = () => display('paused')
  button('reset').onclick = () => {
    if (!game.front) {
      play(game.inMatch, true)
      return
    }
    fresh()
    field(false, true)
  }
  button('toggleMatch').onclick = switchMatch
  button('continue').onclick = () => display('play')
  button('rescue').onclick = () => {
    game.recover()
    display('play')
  }
  button('sound').onclick = mute
  button('guideBtn').onclick = button('helpPause').onclick = () => dialog('manual')
  button('creditsBtn').onclick = () => dialog('credits')
  button('openDeveloper').onclick = () => dialog('developer')
  for (const e of document.querySelectorAll<HTMLButtonElement>('[data-close]')) e.onclick = closeDialog
  for (const id of ['manual', 'credits', 'developer'])
    el(id).onclick = (e) => {
      if (e.target === el(id)) closeDialog()
    }
  const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void }
  const doc = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void }
  const fullscreen = () => !!(document.fullscreenElement || doc.webkitFullscreenElement)
  let errorTimer = 0
  const fullError = () => {
    content(el('fullNotice'), '当前浏览器或嵌入页面不允许全屏')
    show('fullNotice', true)
    clearTimeout(errorTimer)
    errorTimer = window.setTimeout(() => show('fullNotice', false), 2600)
  }
  button('fullPause').onclick = button('full').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (doc.webkitFullscreenElement) doc.webkitExitFullscreen?.()
      else if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' })
      else if (root.webkitRequestFullscreen) root.webkitRequestFullscreen()
      else fullError()
    } catch { fullError() }
  }
  const fullChanged = () => {
    const active = fullscreen()
    const label = active ? '退出全屏' : '全屏'
    show('fullNotice', false)
    button('full').replaceChildren(createElement(active ? Minimize : Maximize))
    button('full').setAttribute('aria-label', label)
    button('full').title = label
    content(button('fullPause'), label)
    view.resize()
    redraw()
  }
  for (const event of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(event, fullChanged)
  document.addEventListener('webkitfullscreenerror', fullError)
  input.action = (action) => {
    if (overlay) {
      if (action === 'escape') closeDialog()
      return
    }
    if (action === 'escape') {
      if (state === 'garage') {
        garage!.escape()
        return
      }
      if (state === 'market') {
        display('play')
        return
      }
      if (state === 'tactics') {
        button('exitMap').click()
        return
      }
      if (state === 'play') display('paused')
      else if (state === 'paused') display('play')
    }
    if (action === 'pause' && state === 'play') display('paused')
    if (action === 'help') dialog('manual')
    if (action === 'garage') openGarage()
    if (action === 'mute') mute()
    if (action === 'battle') game.front ? shop() : switchMatch()
    if (action === 'map' || action === 'loadout') field(action === 'loadout')
  }
  window.addEventListener('resize', () => {
    view.resize()
    redraw()
  })
  window.addEventListener('keydown', (e) => {
    if (overlay && e.key !== 'Tab') return
    if (e.defaultPrevented) return
    if (state === 'garage') garage!.key(e)
    if (state === 'market' && !e.repeat && !e.ctrlKey && !e.metaKey) market.key(e)
    if (state === 'tactics' && !e.repeat && !e.ctrlKey && !e.metaKey) {
      if (e.code === 'KeyL') {
        e.preventDefault()
        station.change(!station.armory)
        return
      }
      if (e.key === 'Tab' && !station.first && !e.shiftKey) {
        e.preventDefault()
        applyField()
        return
      }
    }
    if (
      e.key === 'Tab' &&
      (overlay || state === 'paused' || state === 'result' || state === 'tactics' || state === 'market' || state === 'garage')
    ) {
      const panel = el(overlay ?? state)
      const nodes = Array.from(panel.querySelectorAll<HTMLElement>('button,summary,input,select')).filter(
        (n) => n.getClientRects().length && !n.matches(':disabled') && !n.closest('[inert]')
      )
      e.preventDefault()
      const selected = nodes.indexOf(document.activeElement as HTMLElement)
      nodes[(selected + (e.shiftKey ? -1 : 1) + nodes.length) % nodes.length]?.focus()
    } else if (
      state === 'lobby' &&
      e.key === 'Enter' &&
      !(document.activeElement instanceof HTMLButtonElement)
    )
      field(true, true)
  })
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    if (state === 'play') display('paused')
  })
  canvas.addEventListener('webglcontextrestored', redraw)
  function frame(t: number) {
    requestAnimationFrame(frame)
    if (document.hidden || (state === 'lobby' && t - time < 1000 / 30 - 1)) return
    const dt = Math.min(Math.max((t - time) / 1000, 0), 0.1)
    time = t
    if (state === 'lobby') {
      view.render(game, dt, input.control, true)
      return
    }
    if (state === 'tactics') {
      station.render(dt)
      return
    }
    if (state === 'garage') {
      garage!.tick()
      return
    }
    if (state !== 'play') return
    carry += dt
    game.aim.cameraFov = view.camera.fov
    while (carry >= STEP && !game.result) {
      game.tick(input.poll())
      carry -= STEP
    }
    const focus = game.focus()
    sound.motor(game.driving?.powered ? game.driving.speed : -1, game.flying)
    view.render(game, dt, input.control, false, focus.part)
    hud.update(game, view, input, focus)
    if (game.result) display('result')
  }
  display('lobby')
  redraw()
  show('load', false)
  requestAnimationFrame(frame)
}
start().catch((error) => {
  console.error(error)
  show('load', true)
  content(el('loadMessage'), '载入失败，请检查资源或开启浏览器硬件加速后重试。')
  show('retry', true)
  button('retry').onclick = () => location.reload()
})
