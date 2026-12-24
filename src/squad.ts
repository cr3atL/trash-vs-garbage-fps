import type { Fighter, Game } from './game.ts'
import type { Machine } from './front.ts'
import type { Vector3 } from 'three'
import { TINT } from './items.ts'

// Four columns take different routes. Each column gets one of every role.
export function duty(index: number) {
  return (Math.floor(index / 4) + index) % 4
}

type Patient = Fighter | Machine
type Job = { patient: Patient; finish: number }
const point = (p: Patient) => ('seat' in p ? p.seat.position : p.pos)

export function canAssist(g: Game, helper: Fighter, p: Patient, at: Vector3, range = 8.5) {
  const start = helper.eye
  const dir = at.clone().sub(start)
  const distance = dir.length()
  if (distance > range) return false
  const block = g.shop.ray(start, dir.normalize(), Math.max(0, distance - 0.18), helper.body, (collider) => {
    if (g.byHandle.has(collider.handle)) return false
    // A fallen soldier ejects an empty shell. It can land directly on the casualty.
    const part = g.shop.colliders.get(collider.handle)
    return !(
      part?.kind === 'bin' &&
      part.rig.parts.length === 1 &&
      part.position.distanceToSquared(at) < 1.55 ** 2
    )
  })
  return !block || ('seat' in p && block.part?.rig === p.seat.rig)
}

// Both teams use the same rules. Stopping to help leaves a short window for interruption.
export class SquadAid {
  private jobs = new Map<Fighter, Job>()
  private next = new Map<Fighter, number>()
  private checkAt = 0
  revivals = { blue: 0, red: 0 }
  repairs = { blue: 0, red: 0 }
  forget(m: Machine) {
    for (const [a, job] of this.jobs) if (job.patient === m) this.jobs.delete(a)
  }
  target(a: Fighter) {
    const job = this.jobs.get(a)
    return job && point(job.patient)
  }
  helping(a: Patient) {
    for (const job of this.jobs.values()) if (job.patient === a) return true
    return false
  }
  tick(g: Game) {
    if (g.time < this.checkAt) return
    this.checkAt = g.time + 0.19
    const front = g.front!
    for (const [a, job] of this.jobs) {
      const p = job.patient
      const at = point(p)
      const active =
        'seat' in p ? p.seat.rig.team === a.team && p.hp < p.max && p.hp > 0 : p.respawn > 0 && !p.cargo
      if (!active || !a.alive || a.knock > 0 || !canAssist(g, a, p, at)) {
        this.jobs.delete(a)
        this.next.set(a, g.time + 0.9)
        continue
      }
      if (job.finish > g.time) continue
      this.jobs.delete(a)
      this.next.set(a, g.time + 20)
      if ('seat' in p) {
        p.hp = Math.min(p.max, p.hp + 115)
        this.repairs[a.team]++
        if (p.seat.rig === g.driving) g.notice(a.name + ' 给你的车补了胶带')
      } else {
        g.gear.reviveInPlace(g, p)
        this.revivals[a.team]++
        if (p === g.player) g.emit({ type: 'respawn', at, text: a.name + ' 给你搭了电' })
      }
      g.emit({ type: 'spark', at, tint: TINT[a.team], value: 2 })
    }
    for (const a of g.actors) {
      if (
        (a.role !== 1 && a.role !== 2) ||
        !a.alive ||
        a.knock > 0 ||
        this.jobs.has(a) ||
        (this.next.get(a) ?? 0) > g.time
      )
        continue
      const pos = a.pos
      let best = 7.6 ** 2
      let patient: Patient | undefined
      const options = a.role === 1 ? front.machines : g.actors
      for (const p of options) {
        if ('seat' in p) {
          if (p.seat.rig.team !== a.team || p.hp <= 0 || p.hp > p.max * 0.73 || p.seat.rig.speed > 3.5)
            continue
        } else if (p.team !== a.team || p.cargo || p.respawn < 1.4) continue
        const at = point(p)
        const d = pos.distanceToSquared(at)
        if (d >= best || this.helping(p) || !canAssist(g, a, p, at)) continue
        patient = p
        best = d
        if (p === g.player) break
      }
      if (patient) this.jobs.set(a, { patient, finish: g.time + 1.12 })
    }
  }
}
