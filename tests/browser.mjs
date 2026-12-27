import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { unzipSync } from 'fflate'
import { chromium } from 'playwright-core'

const root = new URL('../', import.meta.url)
const out = new URL('test-results/', root)
await mkdir(out, { recursive: true })
const offline = new URL('delivery/trash-vs-garbage.html', root)
const files = unzipSync(await readFile(new URL('delivery/trash-vs-garbage-toy.zip', root)))
const contentTypes = {
  html: 'text/html; charset=utf-8',
  css: 'text/css',
  js: 'text/javascript',
  webp: 'image/webp',
  woff2: 'font/woff2',
}
const mount = '/trial/embed/game/'
const errors = []
const server = createServer((req, res) => {
  if (req.url === '/frame') {
    res.setHeader('Content-Type', 'text/html')
    res.end(
      '<!doctype html><link rel="icon" href="data:,"><body style="margin:0"><iframe style="display:block;border:0;width:100%;height:100vh" sandbox="allow-scripts allow-same-origin" src="' +
        mount +
        'index.html"></iframe>'
    )
    return
  }
  const path = req.url.startsWith(mount) ? req.url.slice(mount.length) : ''
  if (!Object.hasOwn(files, path)) {
    res.writeHead(404)
    res.end()
    errors.push('missing entry ' + req.url)
    return
  }
  const ext = path.split('.').pop()
  res.setHeader('Content-Type', contentTypes[ext])
  res.end(files[path])
})
const opts = process.env.TVG_EXECUTABLE
  ? { executablePath: process.env.TVG_EXECUTABLE }
  : { channel: process.env.TVG_BROWSER || 'msedge' }
const browser = await chromium.launch({ ...opts, headless: true })
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const site = 'http://127.0.0.1:' + server.address().port
const zipURL = site + mount + 'index.html'
async function pageAt(width, height, touch = false) {
  const p = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch })
  p.setDefaultTimeout(10500)
  p.on('pageerror', (e) => errors.push(e.stack))
  p.on('requestfailed', (r) => errors.push(r.url().slice(0, 120) + ' ' + r.failure()?.errorText))
  await p.route(/^https?:/, (route) => {
    if (
      !route
        .request()
        .url()
        .startsWith(site + '/')
    ) {
      errors.push('outbound ' + route.request().url().slice(0, 100))
      return route.abort()
    }
    return route.continue()
  })
  return p
}
async function see(p, id, text) {
  await p
    .locator('#' + id)
    .filter({ hasText: text })
    .waitFor({ state: 'visible' })
}
async function shot(p, name) {
  const { fileURLToPath } = await import('node:url')
  await p.screenshot({ path: fileURLToPath(new URL(name + '.png', out)) })
}
async function fps(p) {
  const dt = await p.evaluate(async () => {
    const next = () => new Promise((r) => requestAnimationFrame(r))
    let t = await next()
    const values = []
    for (let i = 0; i < 100; i++) {
      const end = await next()
      if (i >= 10) values.push(end - t)
      t = end
    }
    return values
  })
  dt.sort((a, b) => a - b)
  const average = dt.reduce((a, b) => a + b, 0) / dt.length
  console.log(
    '帧间隔中位数',
    dt[45].toFixed(1),
    'ms，p95',
    dt[85].toFixed(1),
    'ms，平均',
    (1000 / average).toFixed(1),
    'fps'
  )
}
async function battlefield() {
  const p = await pageAt(1280, 720)
  await p.context().setOffline(true)
  await p.goto(offline.href)
  await p.click('#deploy')
  await see(p, 'benchName', '易拉罐突突机')
  await p.click('#fitMod')
  await see(p, 'gearReadout', '弹匣 45')
  await shot(p, 'gear')
  await p.click('#loadSlots button:nth-child(2)')
  assert.ok(await p.locator('#fitMod').isHidden())
  await p.click('#loadSlots button:first-child')
  await see(p, 'fitMod', '拆下')
  await p.click('#exitMap')
  await p.click('#deploy')
  await see(p, 'gearReadout', '弹匣 30')
  for (let i = 1; i <= 4; i++) {
    await p.click('#gearOptions button:nth-child(' + i + ')')
    const vanilla = await p.locator('#gearReadout').textContent()
    await p.click('#fitMod')
    await see(p, 'fitMod', '拆下')
    assert.notEqual(await p.locator('#gearReadout').textContent(), vanilla)
    await p.click('#fitMod')
    assert.equal(await p.locator('#gearReadout').textContent(), vanilla)
  }
  for (let j = 1; j <= 4; j++) {
    await p.click('#crewList button:nth-child(' + j + ')')
    for (let i = 1; i <= 5; i++) {
      await p.click('#loadSlots button:nth-child(' + i + ')')
      if (i !== 3) await p.click('#gearOptions button:last-child')
      const id = await p.locator('#loadSlots button[aria-pressed=true] b').textContent()
      assert.equal(await p.locator('#benchName').textContent(), id)
    }
  }
  await p.click('#crewList button:nth-child(1)')
  await p.click('#gearOptions button:first-child')
  await p.click('#fitMod')
  await p.click('#mapTab')
  await p.click('#pins button:nth-child(2)')
  await see(p, 'selectedOrder', '西货场')
  assert.equal(await p.locator('#spawnList button:enabled').count(), 3)
  await shot(p, 'order')
  await p.click('#mapResume')
  await p.waitForFunction(() => !!document.pointerLockElement)
  await see(p, 'weapon', '易拉罐突突机')
  await see(p, 'count', /^45$/)
  await see(p, 'total', '135')
  await see(p, 'thing', '装甲垃圾车')
  await see(p, 'task', '西货场')
  await see(p, 'kitBar', '沙发')
  await shot(p, 'arrival')
  await p.keyboard.press('3')
  await see(p, 'warning', '咖啡')
  await p.keyboard.press('4')
  await see(p, 'notice', '沙发')
  await p.keyboard.press('c')
  await p.waitForFunction(() => document.querySelector('#kitBar').textContent.includes('s'))
  await p.keyboard.press('2')
  await see(p, 'weapon', '汽水榴弹炮')
  await p.keyboard.press('q')
  await see(p, 'weapon', '易拉罐突突机')
  await p.keyboard.press('l')
  await p.click('#crewList button:nth-child(4)')
  await p.click('#gearOptions button:nth-child(3)')
  await see(p, 'benchName', '板砖发射器')
  await p.click('#fitMod')
  await p.click('#mapResume')
  await see(p, 'count', /^08$/)
  await see(p, 'weapon', '板砖发射器')
  await p.mouse.down({ button: 'right' })
  await p.waitForSelector('#scope')
  await p.mouse.up({ button: 'right' })
  await p.keyboard.press('Tab')
  await see(p, 'mapLabel', '退货港')
  await p.click('#pins button:nth-child(4)')
  await p.keyboard.press('Tab')
  await see(p, 'task', '东船坞')
  await p.keyboard.press('p')
  await p.click('#reset')
  await p.click('#kitTab')
  await see(p, 'benchName', '板砖发射器')
  await p.click('#mapTab')
  await p.click('#pins button:nth-child(3)')
  await p.click('#mapResume')
  await p.keyboard.press('f')
  await see(p, 'weapon', '装甲垃圾车')
  await p.keyboard.down('w')
  await p.waitForFunction(() => Number(document.querySelector('#count').textContent) > 33)
  await p.keyboard.down('Enter')
  await p.waitForFunction(
    () =>
      document.querySelector('#timer').textContent.startsWith('9:5') &&
      Number(document.querySelector('#timer').textContent.slice(2)) <= 52,
    {},
    { timeout: 17800 }
  )
  await p.keyboard.up('Enter')
  await p.keyboard.up('w')
  await shot(p, 'combat')
  await fps(p)
  await p.keyboard.press('p')
  await p.click('#home')
  await p.click('#deploy')
  await see(p, 'benchName', '板砖发射器')
  await see(p, 'fitMod', '拆下')
  await p.click('#exitMap')
  await p.waitForSelector('#lobby')
  await p.close()
  console.log('通过 · 断网配装、实机模型、命令与重开、技能、瞄准镜、桥头驾驶和开炮')
}

async function marketAndStunts() {
  const p = await pageAt(1280, 720)
  await p.context().setOffline(true)
  await p.goto(offline.href)
  await p.click('#deploy')
  await p.click('#mapResume')
  await see(p, 'kitBar', '飞索')
  await p.keyboard.press('b')
  await see(p, 'market', '老板弹射椅')
  const previews = await p.locator('#offers canvas').evaluateAll((nodes) =>
    nodes.map((n) => {
      const rgba = n.getContext('2d').getImageData(0, 0, n.width, n.height).data
      let pixels = 0
      for (let i = 3; i < rgba.length; i += 4) if (rgba[i]) pixels++
      return pixels
    })
  )
  assert.equal(previews.length, 3)
  assert.ok(previews.every((n) => n > 3500))
  await shot(p, 'market')
  await p.keyboard.press('b')
  await p.waitForSelector('#hud')
  await p.keyboard.press('b')
  await p.keyboard.press('1')
  await see(p, 'notice', '老板弹射椅')
  await see(p, 'marketBtn', /\d+s/)
  await p.keyboard.press('b')
  assert.equal(await p.locator('#offers button:disabled').count(), 3)
  await p.click('#marketClose')
  await p.waitForFunction(
    () => parseInt(document.getElementById('marketBtn').querySelector('span').textContent) <= 74
  )
  await p.keyboard.press('f')
  await see(p, 'weapon', '老板弹射椅')
  await p.keyboard.press('q')
  await see(p, 'notice', '先走一步')
  await p.waitForSelector('#marketBtn')
  await shot(p, 'eject')
  await p.keyboard.press('l')
  await see(p, 'benchName', '易拉罐突突机')
  await p.click('#mapResume')
  await p.keyboard.press('t')
  await see(p, 'event', '低重力')
  await p.keyboard.press('t')
  await see(p, 'notice', '异变冷却')
  await p.waitForSelector('#dispatch', { timeout: 41000 })
  await see(p, 'dispatch', '跨江到付')
  await p.waitForSelector('#parcelPin')
  await p.keyboard.press('Tab')
  await see(p, 'fieldOrders', '跨江到付')
  await p.click('#exitMap')
  await p.close()
  const mobile = await pageAt(320, 568, true)
  await mobile.goto(zipURL)
  await mobile.tap('#deploy')
  await mobile.tap('#mapResume')
  await see(mobile, 'extra', '飞索')
  await mobile.tap('#marketBtn')
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [844, 390],
  ]) {
    await mobile.setViewportSize({ width, height })
    const inside = await mobile.locator('#market button').evaluateAll((nodes) =>
      nodes.every((n) => {
        const r = n.getBoundingClientRect()
        return (
          r.top >= 0 &&
          r.left >= 0 &&
          r.right <= innerWidth &&
          r.bottom <= innerHeight &&
          n.scrollWidth <= n.clientWidth + 1 &&
          n.scrollHeight <= n.clientHeight + 1
        )
      })
    )
    assert.ok(inside, width + 'x' + height + ' 拼单面板')
    if (width === 390) await shot(mobile, 'market-phone')
  }
  await mobile.tap('#offers button:nth-child(2)')
  await see(mobile, 'notice', '带薪哨所')
  await mobile.tap('#marketBtn')
  await mobile.tap('#marketWeather')
  await see(mobile, 'event', '低重力')
  await mobile.tap('#extra')
  await see(mobile, 'extra', /断开|\d+s/)
  await mobile.tap('#locate')
  await see(mobile, 'mapLabel', '退货港')
  await mobile.tap('#mapResume')
  await mobile.waitForSelector('#hud')
  await mobile.close()
  console.log('通过 · 三选一预览、弹射、金袋、异变冷却、离线键鼠与触屏飞索')
}

async function mobileFront() {
  const p = await pageAt(390, 844, true)
  await p.goto(zipURL)
  await p.tap('#deploy')
  await p.tap('#crewList button:nth-child(2)')
  await p.tap('#gearOptions button:first-child')
  await p.tap('#fitMod')
  await see(p, 'gearReadout', '弹匣 45')
  await shot(p, 'mobile-kit')
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height })
    for (const id of ['#fitMod', '#mapResume', '#crewList', '#bench']) {
      const rect = await p.locator(id).boundingBox()
      assert.ok(
        rect &&
          rect.x >= 0 &&
          rect.y >= 0 &&
          rect.x + rect.width <= width + 1 &&
          rect.y + rect.height <= height + 1,
        id
      )
    }
  }
  await p.tap('#mapTab')
  await p.tap('#pins button:nth-child(3)')
  await p.tap('#spawnList button:nth-child(3)')
  await p.tap('#mapResume')
  await see(p, 'weapon', '易拉罐突突机')
  await see(p, 'count', /^45$/)
  await see(p, 'primaryTool', '维修')
  await p.tap('#secondTool')
  await p.waitForFunction(() => document.querySelector('#secondTool').textContent.endsWith('s'))
  await p.tap('#aim')
  await p.waitForSelector('#aim.aiming')
  await p.tap('#aim')
  await p.tap('#locate')
  await see(p, 'selectedOrder', '跨江桥')
  await shot(p, 'mobile-map')
  await p.setViewportSize({ width: 844, height: 390 })
  await p.tap('#kitTab')
  await p.tap('#crewList button:nth-child(3)')
  await p.tap('#mapResume')
  await see(p, 'weapon', '废电池滚筒')
  await see(p, 'primaryTool', '补给')
  await p.tap('#primaryTool')
  await see(p, 'notice', '冰箱')
  await p.tap('#switch')
  await see(p, 'weapon', '汽水榴弹炮')
  await shot(p, 'mobile-attack')
  await p.setViewportSize({ width: 568, height: 320 })
  await p.tap('#pause')
  assert.ok(
    await p
      .locator('#paused .sheet')
      .evaluate((e) => e.clientHeight >= e.scrollHeight && e.clientWidth >= e.scrollWidth)
  )
  await p.tap('#helpPause')
  const instructions = p.locator('#manual .scroll')
  await instructions.evaluate((e) => {
    e.scrollTop = e.scrollHeight
  })
  assert.ok(await instructions.evaluate((e) => e.scrollTop > 0))
  await p.tap('#manual .close')
  await p.tap('#continue')
  await p.waitForSelector('#hud')
  await p.close()
  console.log('通过 · ZIP 触控选择兵种、指定部署、施放装备、开镜、横竖屏地图与战地换装')
}

async function desktop() {
  const p = await pageAt(1280, 720)
  await p.context().setOffline(true)
  await p.goto(offline.href)
  await p.waitForSelector('#start')
  await shot(p, 'lobby')
  await p.click('#creditsBtn')
  await see(p, 'licenses', 'Rudolph.A.Furtado')
  await p.keyboard.press('Escape')
  await p.click('#guideBtn')
  await see(p, 'manual', '整件搬走')
  await p.click('#manual .close')
  const rect = await p.locator('#start').boundingBox()
  const x = rect.x + rect.width / 2,
    y = rect.y + rect.height / 2
  await p.click('#start')
  await p.waitForFunction(() => !!document.pointerLockElement)
  await see(p, 'thing', '黄包车')
  await shot(p, 'first-person')
  await fps(p)
  await p.mouse.move(x - 123, y - 32)
  await see(p, 'thing', '喷气发动机')
  await p.keyboard.down('e')
  await see(p, 'notice', '拆下了喷气发动机')
  await p.mouse.move(x + 83, y - 113, { steps: 6 })
  await p.waitForTimeout(320)
  await p.mouse.move(x - 123, y - 32, { steps: 6 })
  await see(p, 'thing', '喷气发动机 → 黄包车')
  await shot(p, 'weld')
  await p.keyboard.up('e')
  await see(p, 'notice', /喷气发动机\s*\+\s*黄包车/)
  await p.mouse.move(x, y)
  await p.waitForTimeout(240)
  await p.mouse.click(x, y)
  await see(p, 'count', '11')
  await p.waitForTimeout(270)
  assert.equal(await p.locator('#count').textContent(), '11')
  await p.keyboard.press('r')
  await see(p, 'weapon', '装填')
  await see(p, 'count', '12')
  await p.keyboard.press('q')
  await see(p, 'weapon', '汽水榴弹炮')
  await p.keyboard.press('f')
  await see(p, 'total', 'km/h')
  await p.keyboard.down('w')
  await p.waitForFunction(() => Number(document.querySelector('#count').textContent) > 12)
  await p.keyboard.up('w')
  await p.keyboard.down('Space')
  await see(p, 'count', /^0$/)
  await p.keyboard.up('Space')
  await p.keyboard.press('v')
  await shot(p, 'cockpit')
  await p.keyboard.press('f')
  await see(p, 'weapon', '汽水榴弹炮')
  await p.keyboard.press('t')
  await see(p, 'event', '低重力')
  await p.keyboard.press('h')
  await see(p, 'manual', '操作说明')
  await p.click('#manual .close')
  await p.waitForSelector('#hud')
  await p.keyboard.press('p')
  await see(p, 'stats', /拆下 1\s+拼装 1/)
  await p.check('#low')
  await p.click('#reset')
  await see(p, 'weapon', '全自动皮搋子')
  await p.keyboard.press('b')
  await see(p, 'mission', '停稳 5 秒')
  await p.keyboard.press('p')
  await p.click('#home')
  await p.waitForSelector('#start')
  await p.close()
  console.log('通过 · 单文件断网、鼠标锁定、拆装、射击、驾驶、暂停、重置与切换模式')
}

async function touch() {
  const p = await pageAt(390, 844, true)
  await p.goto(zipURL)
  await p.waitForSelector('#start')
  await shot(p, 'mobile')
  await p.tap('#start')
  await see(p, 'use', '上车')
  await p.tap('#switch')
  await see(p, 'weapon', '汽水榴弹炮')
  await p.setViewportSize({ width: 844, height: 390 })
  await p.waitForTimeout(230)
  await shot(p, 'landscape')
  const cdp = await p.context().newCDPSession(p)
  const send = (type, coords) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: coords.map(([x, y], id) => ({ x, y, id })) })
  const swipe = async (a, b) => {
    await send('touchStart', [a])
    await send('touchMove', [b])
    await send('touchEnd', [])
  }
  await swipe([505, 175], [450, 160])
  await see(p, 'thing', '喷气发动机')
  await p.tap('#grab')
  await see(p, 'notice', '拆下了喷气发动机')
  await see(p, 'grab', '装上')
  await p.tap('#grab')
  await see(p, 'notice', /喷气发动机\s*\+\s*黄包车/)
  await p.tap('#use')
  await see(p, 'use', '下车')
  const center = async (id) => {
    const { x, y, width, height } = await p.locator('#' + id).boundingBox()
    return [Math.round(x + width / 2), Math.round(y + height / 2)]
  }
  const stick = await center('pad')
  await send('touchStart', [stick, await center('fire')])
  await send('touchMove', [[stick[0], stick[1] - 41], await center('fire')])
  await p.waitForFunction(() => Number(document.querySelector('#count').textContent) > 10)
  await shot(p, 'drive-touch')
  await send('touchEnd', [])
  await p.tap('#use')
  await see(p, 'weapon', '汽水榴弹炮')
  await p.tap('#pause')
  await see(p, 'stats', '拼装 1')
  await p.tap('#toggleMatch')
  await see(p, 'mission', '停稳 5 秒')
  await p.tap('#pause')
  await see(p, 'stats', '拼装 1')
  await p.tap('#toggleMatch')
  await see(p, 'mission', '自由试验')
  await p.close()
  console.log('通过 · ZIP 子目录、手机横竖屏、划动拆装、双指驾驶和开炮')
}
async function mobileControls() {
  const p = await pageAt(844, 390, true)
  await p.goto(zipURL)
  await p.tap('#start')
  await see(p, 'thing', '黄包车')
  await p.tap('#full')
  await p.waitForFunction(() => !!document.fullscreenElement)
  await p.tap('#pause')
  await see(p, 'fullPause', '退出全屏')
  await p.tap('#fullPause')
  await p.waitForFunction(() => !document.fullscreenElement)
  await p.evaluate(() => { DeviceMotionEvent.requestPermission = async () => 'denied' })
  await p.tap('[data-gyro=ads]')
  await see(p, 'gyroError', '运动传感器')
  assert.equal(await p.getAttribute('[data-gyro=off]', 'aria-pressed'), 'true')
  await p.evaluate(() => { DeviceMotionEvent.requestPermission = async () => 'granted' })
  await p.tap('[data-gyro=ads]')
  await p.waitForSelector('[data-gyro=ads][aria-pressed=true]')
  const motion = () => p.evaluate(() => {
    for (let i = 0; i < 4; i++) {
      const e = new DeviceMotionEvent('devicemotion', { rotationRate: { beta: 120, gamma: 120, alpha: 0 } })
      Object.defineProperty(e, 'timeStamp', { value: performance.now() + 16 * i })
      window.dispatchEvent(e)
    }
  })
  await motion()
  await p.locator('#gyroSpeed').press('ArrowRight')
  await see(p, 'gyroValue', '105%')
  await shot(p, 'mobile-settings')
  await p.tap('#continue')
  const angle = () => p.locator('#dial').evaluate(e => e.style.transform)
  const turned = before => p.waitForFunction(v => document.getElementById('dial').style.transform !== v, before)
  const initial = await angle()
  await motion()
  await p.waitForTimeout(220)
  assert.equal(await angle(), initial)
  await p.tap('#aim')
  await p.waitForSelector('#aim[aria-pressed=true]')
  await motion()
  await turned(initial)
  await p.tap('#aim')
  await p.waitForSelector('#aim[aria-pressed=false]')
  await p.tap('#pause')
  await p.tap('[data-gyro=always]')
  await p.tap('#continue')
  const hip = await angle()
  await motion()
  await turned(hip)
  await p.tap('#pause')
  await p.tap('[data-gyro=off]')
  await p.tap('#continue')
  const still = await angle()
  await motion()
  await p.waitForTimeout(200)
  assert.equal(await angle(), still)
  const cdp = await p.context().newCDPSession(p)
  const send = (type, points = []) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x, y], id) => ({ x, y, id }))
  })
  const center = async id => {
    const { x, y, width, height } = await p.locator('#' + id).boundingBox()
    return [Math.round(x + width / 2), Math.round(y + height / 2)]
  }
  const scope = await center('aim')
  await send('touchStart', [scope])
  await p.waitForSelector('#aim[aria-pressed=true]')
  await p.waitForTimeout(280)
  await send('touchEnd')
  await p.waitForSelector('#aim[aria-pressed=false]')
  const [x, y] = await center('fire')
  const rounds = () => p.locator('#count').textContent().then(Number)
  const full = await rounds()
  await send('touchStart', [[x, y]])
  await send('touchMove', [[x - 80, y - 45]])
  await turned(still)
  await send('touchEnd')
  assert.ok(await rounds() < full)
  await p.tap('#reload')
  await see(p, 'count', String(full))
  const [sx, sy] = await center('pad')
  const left = await center('leftFire')
  await send('touchStart', [[sx, sy], left, scope])
  await send('touchMove', [[sx, sy - 50], left, [scope[0] - 60, scope[1]]])
  await p.waitForSelector('#pad.sprinting')
  await p.waitForSelector('#aim[aria-pressed=true]')
  await p.waitForFunction(n => Number(document.getElementById('count').textContent) < n, full)
  await send('touchCancel')
  await p.waitForSelector('#aim[aria-pressed=false]')
  await p.waitForSelector('#pad:not(.sprinting)')
  const after = await rounds()
  await p.waitForTimeout(420)
  assert.equal(await rounds(), after)
  await p.reload()
  await p.tap('#start')
  await p.tap('#pause')
  await see(p, 'gyroValue', '105%')
  assert.equal(await p.getAttribute('[data-gyro=off]', 'aria-pressed'), 'true')
  await p.evaluate(() => { DeviceMotionEvent.requestPermission = async () => 'granted' })
  await p.tap('[data-gyro=always]')
  await see(p, 'gyroError', '未收到陀螺仪数据')
  assert.equal(await p.getAttribute('[data-gyro=off]', 'aria-pressed'), 'true')
  await p.close()
  console.log('通过 · 全屏切换、陀螺仪权限与三档、拖动跟枪、开镜、换弹、三指冲刺与取消')
}
async function garageFlow() {
  const p = await pageAt(1280, 720)
  await p.context().setOffline(true)
  await p.goto(offline.href)
  await p.click('#start')
  await see(p, 'thing', '黄包车')
  await p.keyboard.press('x')
  await see(p, 'freezeTime', '不限时')
  await p.click('#nearTab')
  await p.locator('#materialList article button:last-child').first().click()
  await see(p, 'garageNote', '背包')
  await p.keyboard.press('Control+z')
  await see(p, 'garageNote', '撤销')
  await p.click('#stockTab')
  await p.click('#newRig')
  await p.click('[data-kind=chair]')
  await p.click('[data-kind=engine]')
  await p.click('#turnPart')
  await see(p, 'garageNote', '90°')
  await p.click('#undoPart')
  await p.click('[data-kind=tag]')
  await p.click('[data-kind=rotor]')
  await see(p, 'rigCount', '4 件')
  await shot(p, 'garage')
  await p.click('#savePlan')
  await p.fill('#planName', '飞行座椅')
  await p.keyboard.press('Enter')
  await see(p, 'materialList', '飞行座椅')
  await p.keyboard.press('x')
  await see(p, 'notice', '拼装完成')
  await p.keyboard.press('f')
  await see(p, 'total', 'km/h')
  await p.keyboard.down('Space')
  await p.waitForFunction(() => Number(document.querySelector('#count').textContent) > 5)
  await p.keyboard.up('Space')
  await p.reload()
  await p.click('#deploy')
  await p.click('#mapResume')
  await p.keyboard.press('x')
  await p.waitForSelector('#garagePanel')
  const clock = await p.locator('#timer').textContent()
  await p.click('#newRig')
  await p.click('[data-kit="turret"]')
  await see(p, 'rigCount', '5 件')
  await see(p, 'metal', '15')
  await see(p, 'garageNote', '步兵占点')
  await shot(p, 'post')
  await p.click('#undoPart')
  await see(p, 'metal', '24')
  await p.click('#printsTab')
  await see(p, 'materialList', '飞行座椅')
  await p.click('#materialList article button:first-child')
  await see(p, 'rigCount', '4 件')
  await see(p, 'stockTab', '1/6')
  await p.waitForTimeout(1150)
  assert.equal(await p.locator('#timer').textContent(), clock)
  await p.click('#buildNow')
  await see(p, 'notice', '拼装完成')
  await p.keyboard.press('x')
  await p.click('#printsTab')
  await p.click('#materialList article button:last-child')
  await see(p, 'materialList', '确认删除')
  await p.click('#materialList article button:last-child')
  await see(p, 'printsTab', '蓝图 0')
  await p.keyboard.press('Escape')
  await p.waitForSelector('#hud')
  await p.close()

  const phone = await pageAt(568, 320, true)
  await phone.goto(zipURL)
  await phone.tap('#start')
  await phone.tap('#garageBtn')
  await phone.tap('#newRig')
  await phone.tap('[data-kind=chair]')
  await phone.tap('[data-kind=engine]')
  await see(phone, 'rigCount', '2 件')
  await phone.setViewportSize({width: 320, height: 568})
  await phone.tap('#cycleFace')
  await phone.tap('#packPart')
  await see(phone, 'rigCount', '1 件')
  await phone.tap('#garageCancel')
  await phone.tap('#garageBtn')
  await see(phone, 'stockTab', '5/6')
  await phone.tap('#garageCancel')
  await phone.close()
  console.log('通过 · 时停、背包、吸附、撤销、飞行、跨局蓝图、触屏和取消')
}
async function aimAndDeveloper() {
  const p = await pageAt(568, 320, true)
  const pause = async () => {
    await p.tap('#deploy')
    await p.tap('#mapResume')
    await p.tap('#pause')
  }
  await p.goto(zipURL)
  await pause()
  await see(p, 'assistValue', '50%')
  await p.locator('#assist').press('Home')
  await see(p, 'assistValue', '关')
  await p.locator('#assist').press('End')
  await p.locator('#assist').press('ArrowLeft')
  await see(p, 'assistValue', '95%')
  await p.tap('#openDeveloper')
  await p.fill('#devPassword', 'incorrect-password')
  await p.tap('#devUnlock')
  await see(p, 'devError', '密码错误')
  assert.ok(await p.isHidden('#devOptions'))
  assert.equal(await p.inputValue('#devPassword'), '')
  const password = process.env.TVG_DEV_PASSWORD
  if (password) {
    const unlock = async () => {
      await p.fill('#devPassword', password)
      await p.locator('#devPassword').press('Enter')
      await p.waitForSelector('#devOptions')
      assert.equal(await p.locator('#devOptions :checked').count(), 0)
    }
    await unlock()
    for (const size of [{ width: 320, height: 568 }, { width: 568, height: 320 }]) {
      await p.setViewportSize(size)
      assert.ok(await p.locator('#developer .sheet').evaluate(e =>
        e.clientHeight >= e.scrollHeight && e.clientWidth >= e.scrollWidth))
    }
    for (const box of await p.locator('#devOptions input').all()) await box.tap()
    await shot(p, 'developer')
    await p.tap('#tuneAim')
    await p.locator('#aimSpeed').press('End')
    await p.locator('#aimRange').press('Home')
    await see(p, 'speedValue', '200%')
    await see(p, 'rangeValue', '5%')
    await p.tap('#aimDefaults')
    await see(p, 'rangeValue', '68%')
    await p.locator('#aimRange').press('ArrowRight')
    await p.tap('#dev-circle')
    await shot(p, 'tuning')
    await p.tap('#aimBack')
    await p.tap('#developer .close')
    await p.tap('#continue')
    await p.tap('#aim')
    await p.tap('#fire')
    await see(p, 'count', '∞')
    await p.waitForSelector('#esp')
    const circle = await p.locator('#aimCircle').boundingBox()
    assert.ok(Math.abs(circle.width - 0.69 * 320) < 1 && circle.width === circle.height)
    assert.ok(Math.abs(circle.x + circle.width / 2 - 284) < 1)
    await p.waitForFunction(() => document.getElementById('esp').width > 300)
    const rows = await p.locator('#arrayList li').evaluateAll(nodes =>
      nodes.map(n => ({ name: n.textContent, width: n.offsetWidth, color: getComputedStyle(n).color })))
    assert.equal(rows.length, 7)
    assert.ok(rows.every((r, i) => !i || rows[i - 1].width >= r.width))
    assert.equal(rows.at(-1).name, 'ESP')
    assert.equal(new Set(rows.map(r => r.color)).size, 7)
    await shot(p, 'dev-hud')
    await p.tap('#pause')
    await p.tap('#openDeveloper')
    await p.tap('#dev-aimbot')
    await p.tap('#developer .close')
    await p.tap('#continue')
    await p.waitForSelector('#aimCircle')
    assert.ok(!(await p.locator('#arrayList').textContent()).includes('Aimbot'))
    await p.tap('#pause')
    await p.tap('#openDeveloper')
    await p.tap('#dev-aimbot')
    await p.tap('#tuneAim')
    await p.tap('#dev-circle')
    await p.tap('#aimBack')
    assert.ok(await p.isChecked('#dev-aimbot'))
    await p.tap('#devLock')
    await p.waitForSelector('#devGate')
    await p.keyboard.press('Escape')
    await p.tap('#continue')
    assert.ok(await p.isHidden('#arrayList'))
    assert.ok(await p.isHidden('#esp'))
    assert.ok(await p.isHidden('#aimCircle'))
    await see(p, 'count', /^30$/)
    await p.tap('#pause')
    await p.tap('#openDeveloper')
    await unlock()
    await p.tap('#dev-esp')
    assert.ok(!(await p.evaluate(() => JSON.stringify(localStorage))).includes(password))
  }
  await p.reload()
  await pause()
  await see(p, 'assistValue', '95%')
  await p.tap('#openDeveloper')
  await p.waitForSelector('#devGate')
  assert.ok(await p.isHidden('#devOptions'))
  await p.close()
  console.log('通过 · 触屏辅助瞄准保存、开发者口令' + (password ? '、开关、骨骼画布、彩色列表与重新锁定' : '错误处理'))
}

async function frame() {
  const p = await pageAt(1024, 680)
  await p.goto(site + '/frame')
  const f = p.frameLocator('iframe')
  await f.locator('#fight').click()
  await f.locator('#mission').filter({ hasText: '停稳 5 秒' }).waitFor()
  const drag = async (dx, dy) => {
    await p.mouse.move(500, 320)
    await p.mouse.down()
    await p.mouse.move(500 + dx, 320 + dy, { steps: 4 })
    await p.mouse.up()
  }
  // Verify the view actually turns before firing. A weapon on cooldown can hide unintended clicks.
  await f.locator('#thing').filter({ hasText: '黄包车' }).waitFor()
  await drag(-123, -32)
  await f.locator('#thing').filter({ hasText: '喷气发动机' }).waitFor()
  await drag(123, 32)
  await f.locator('#thing').filter({ hasText: '黄包车' }).waitFor()
  assert.equal(await f.locator('#count').textContent(), '12')
  await f.locator('#play').click({ position: { x: 350, y: 320 } })
  await f.locator('#count').filter({ hasText: '11' }).waitFor()
  await p.waitForTimeout(380)
  await drag(26, 12)
  await p.waitForTimeout(350)
  assert.equal(await f.locator('#count').textContent(), '11')
  await p.keyboard.down('ArrowRight')
  await p.waitForTimeout(400)
  await p.keyboard.up('ArrowRight')
  await f.locator('#pause').click()
  await f.locator('#continue').click()
  await f.locator('#resultLabel').filter({ hasText: '车位被抢了' }).waitFor({ timeout: 47000 })
  await shot(p, 'result')
  await p.setViewportSize({ width: 568, height: 320 })
  assert.ok(
    await f
      .locator('#result .sheet')
      .evaluate((e) => e.clientHeight >= e.scrollHeight && e.clientWidth >= e.scrollWidth)
  )
  await f.locator('#again').click()
  await p.setViewportSize({ width: 1024, height: 680 })
  await f.locator('#mission').filter({ hasText: '停稳 5 秒' }).waitFor()
  await f.locator('#pause').click()
  await f.locator('#toggleMatch').click()
  await f.locator('#mission').filter({ hasText: '自由试验' }).waitFor()
  const count = () => f.locator('#count').textContent().then(Number)
  const before = await count()
  await p.mouse.move(500, 320)
  await p.mouse.down()
  await p.waitForTimeout(850)
  await p.mouse.up()
  await p.waitForTimeout(160)
  const after = await count()
  assert.ok(before - after >= 2)
  await p.waitForTimeout(350)
  assert.equal(await count(), after)
  await p.close()
  console.log('通过 · 禁止锁鼠标的 iframe、实际计时对局、结算与再来一局')
}
try {
  await battlefield()
  await marketAndStunts()
  await mobileFront()
  await desktop()
  await touch()
  await mobileControls()
  await garageFlow()
  await aimAndDeveloper()
  await frame()
  assert.deepEqual(errors, [])
  console.log('浏览器', browser.version(), '· 无脚本异常、缺失资源或外部请求')
} catch (e) {
  for (const context of browser.contexts())
    for (const p of context.pages()) {
      await shot(p, 'failed').catch(() => {})
    }
  console.error(errors.slice(0, 8))
  throw e
} finally {
  await browser.close()
  server.close()
}
