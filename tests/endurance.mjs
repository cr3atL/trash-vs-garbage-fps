// A full browser match on a real clock. Use only the same keys, pointer actions and HUD a player has.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const opts = process.env.TVG_EXECUTABLE
  ? { executablePath: process.env.TVG_EXECUTABLE }
  : { channel: process.env.TVG_BROWSER || 'msedge' }
const out = new URL('../test-results/', import.meta.url)
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ ...opts, headless: true })
const errors = []
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  p.setDefaultTimeout(16000)
  p.on('pageerror', (err) => errors.push(err.message))
  p.on('requestfailed', (r) => errors.push(r.url().slice(0, 90)))
  await p.context().setOffline(true)
  await p.goto(new URL('../delivery/trash-vs-garbage.html', import.meta.url).href)
  const shot = (name) => p.screenshot({ path: fileURLToPath(new URL('endurance-' + name + '.png', out)) })
  const key = (k) => p.keyboard.press(k)
  const down = (k) => p.keyboard.down(k)
  const up = (k) => p.keyboard.up(k)
  await p.click('#deploy')
  await p.click('#fitMod')
  await p.click('#mapTab')
  await p.click('#pins button:nth-child(3)')
  await p.click('#mapResume')
  await p.waitForSelector('#hud')
  assert.equal(await p.locator('#count').textContent(), '45')
  const start = Date.now()
  const status = () =>
    p.evaluate(() => {
      const text = (id) => document.getElementById(id).textContent
      const [min, sec] = text('timer').split(':').map(Number)
      return {
        left: min * 60 + sec,
        score: [text('blueScore'), text('redScore')],
        mode: document.body.dataset.mode,
        weapon: text('weapon'),
        dead: !document.getElementById('down').hidden,
        driving: text('total') === 'km/h',
        event: text('event'),
        contract: document.getElementById('dispatch').hidden
          ? ''
          : document.querySelector('#dispatch b').textContent,
        mine:
          !document.getElementById('dispatch').hidden &&
          document.getElementById('dispatch').classList.contains('mine'),
        order:
          !document.getElementById('marketBtn').hidden &&
          document.querySelector('#marketBtn span').textContent === '拼单',
      }
    })
  const until = async (n) => {
    await p.waitForFunction(
      (value) => {
        const [min, sec] = document.getElementById('timer').textContent.split(':').map(Number)
        return document.body.dataset.mode !== 'play' || min * 60 + sec <= value
      },
      n,
      { timeout: 38000, polling: 150 }
    )
    assert.deepEqual(errors, [])
    const s = await status()
    assert.ok(s.mode === 'play' || s.mode === 'result', s.mode)
    return s
  }
  await key('f')
  await p.waitForFunction(() => document.getElementById('total').textContent === 'km/h')
  await down('w')
  await down('Enter')
  await until(592)
  await up('w')
  await down('Space')
  await key('q')
  await shot('drive')
  await until(589)
  await up('Space')
  await up('Enter')
  if ((await status()).driving) await key('f')
  await key('Tab')
  await p.click('#pins button:nth-child(3)')
  await key('Tab')
  await p.waitForSelector('#hud')
  let s = await status(),
    passes = 0,
    band = 10,
    stalled = 0,
    prevDistance = 0
  const events = new Set()
  const contracts = new Set()
  let orders = 0
  const hold = async (k, on) => (on ? down(k) : up(k))
  const release = async () => {
    for (const k of ['w', 'a', 'd', 'Enter', 'Shift']) await up(k)
  }
  let last = s.left
  while (s.mode === 'play') {
    assert.ok(Date.now() - start < 900000, 'match timeout')
    if (s.dead) await release()
    else {
      if (s.order && passes % 11 === 0) {
        await release()
        await key('b')
        if (await p.locator('#market').isVisible()) {
          await key(orders % 2 === 0 ? '2' : '3')
          if (await p.locator('#market').isVisible()) await key('b')
          else orders++
        }
      }
      if (s.contract) contracts.add(s.contract)
      if (s.mine && s.contract !== '金袋之王' && passes % 5 === 0) await key('e')
      // Read only visible markers. Relative mouse motion turns the camera like a locked desktop pointer.
      const nav = await p.evaluate(() => {
        const parcel = document.querySelector('#parcelPin:not([hidden])')
        const follow = parcel && parseInt(parcel.querySelector('span').textContent, 10) < 65
        const goal = follow ? parcel : document.querySelector('.goal.selected:not([hidden])')
        const actors = [...document.querySelectorAll('.actorPin:not([hidden])')].filter((n) =>
          ['red', 'tag'].includes(n.dataset.kind)
        )
        const center = (node) => {
          const r = node.getBoundingClientRect()
          return [r.x + r.width / 2 - innerWidth / 2, r.y + r.height / 2 - innerHeight / 2]
        }
        const enemy = actors.sort((a, b) => Math.abs(center(a)[0]) - Math.abs(center(b)[0]))[0]
        const marker = enemy || goal
        if (!marker) return { moving: false, combat: false }
        const [x, y] = center(marker)
        const d = goal ? parseInt(goal.querySelector('span').textContent, 10) : 0
        const edge = marker.dataset.side
        const yaw = edge ? (edge === 'l' ? -1.14 : 1.14) : Math.atan2(x, 506)
        const offset = enemy
          ? Math.max(-65, Math.min(65, y + 20))
          : d > 22 && !edge
            ? Math.max(-22, Math.min(22, y + 32 + 1690 / d - 28))
            : 0
        document.dispatchEvent(
          new MouseEvent('mousemove', {
            movementX: Math.round(yaw / 0.00255),
            movementY: Math.round(offset / 1.29),
          })
        )
        return { distance: d, moving: !!goal && !edge && Math.abs(yaw) < 0.82, combat: !!enemy }
      })
      stalled = nav.moving && Math.abs(nav.distance - prevDistance) < 2 ? stalled + 1 : 0
      prevDistance = nav.distance ?? 0
      if (stalled > 0) await key('Space')
      await hold('a', stalled > 1 && stalled % 6 <= 2)
      await hold('d', stalled > 1 && stalled % 6 > 2)
      await hold('w', nav.moving)
      await hold('Shift', nav.moving && !nav.combat)
      if (passes % 14 === 8 && nav.moving) await key('v')
      if (passes % 19 === 0) await key('3')
      if (passes % 15 === 0) await key('4')
      if (passes % 16 === 6) await key('c')
      await hold('Enter', nav.combat)
    }
    s = await until(Math.max(0, s.left - 1))
    assert.ok(s.left < last || s.mode === 'result')
    last = s.left
    if (s.event) events.add(s.event.split(' ')[0])
    if (s.left < band * 60) {
      band--
      console.log('倒计时', s.left, '兵力', s.score.join(' / '), s.weapon)
      if (band === 8 || band === 5 || band === 3) await shot('field-' + band)
    }
    if (s.mode === 'play' && (passes === 86 || passes === 177)) {
      await release()
      await key('l')
      await p.click('#crewList button:nth-child(' + (passes === 86 ? 2 : 3) + ')')
      await p.click('#fitMod')
      await p.click('#mapResume')
      await p.waitForSelector('#hud')
    }
    passes++
  }
  await release()
  const seconds = Math.round((Date.now() - start) / 1000)
  const bill = await p.locator('#bill').innerText()
  console.log('实耗', seconds, '秒，异变', Array.from(events), bill)
  console.log('金袋任务', Array.from(contracts), '拼单', orders)
  assert.ok(contracts.size === 3 && orders > 0)
  assert.match(bill, /金袋得分/)
  assert.match(bill, /剩余兵力/)
  assert.match(bill, /吨垃圾/)
  assert.ok(s.left < 400 && events.size > 0)
  await shot('result')
  for (const [width, height] of [
    [320, 568],
    [568, 320],
  ]) {
    await p.setViewportSize({ width, height })
    assert.ok(
      await p
        .locator('#result .sheet')
        .evaluate((e) => e.clientHeight >= e.scrollHeight && e.clientWidth >= e.scrollWidth)
    )
  }
  await p.setViewportSize({ width: 1280, height: 720 })
  await p.click('#again')
  await p.waitForSelector('#armory')
  await p.click('#mapResume')
  await p.waitForSelector('#hud')
  assert.equal(await p.locator('#blueScore').textContent(), '555')
  await key('p')
  await p.click('#home')
  await p.waitForSelector('#deploy')
  assert.deepEqual(errors, [])
  console.log('通过 · 离线整局、换装、结算、再战和返回首页')
} finally {
  await browser.close()
}
