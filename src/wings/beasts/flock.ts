import type { Flock, Prey, Quarry, Spot } from '../../hunt/pact.ts'
import { wrapAngle } from '../math.ts'
import type { Breu } from './breu.ts'
import type { Small } from './cub.ts'
import type { Realm } from './realm.ts'
import { Runaway } from './runaway.ts'
import type { Trio } from './trio.ts'

const CAPTIVES = 8
const FUGITIVES = 3
const LEAD = 14
const DONE = 40
const PATIENCE = 40
const ABOVE = 30
const FORGETS = 12
const BESIDE = 1.3
const STROLL = 4
const STEADY = 5
const COMING = 0.25
const DECK = 4
const CROWD = 240
const PASSED = 90
const RUNWAY = 200
const WAVES = 8

export class Pack implements Flock {
  readonly prey: Prey[]
  readonly runaways: Runaway[] = []
  #realm: Realm
  #trio: Trio
  #breu: Breu
  #runs = 0
  #lead = { id: '', kin: '', until: 0 }
  #asked = { first: 0, last: -1e9 }
  #faced = 0
  #crowd = 1e9

  constructor(realm: Realm, trio: Trio, breu: Breu) {
    this.#realm = realm
    this.#trio = trio
    this.#breu = breu
    this.prey = [...trio.prey, breu]
  }

  captive(kin: Small, seed: number) {
    if (this.runaways.filter(({ act }) => act === 'caged').length >= CAPTIVES) return null
    const one = new Runaway(this.#realm, kin, seed, 'caged')
    this.runaways.push(one)
    return one
  }

  fugitive(kin: Small, from: Spot, yaw: number) {
    const { ctx, field } = this.#realm
    if (!ctx.car.afloat && !field.open(from.x, from.y, from.z, from.x - Math.sin(yaw) * RUNWAY, WAVES, from.z - Math.cos(yaw) * RUNWAY)) return null
    if (this.runaways.filter(({ act }) => act !== 'caged').length >= FUGITIVES + CAPTIVES || this.runaways.filter(({ free }) => free).length >= FUGITIVES) return null
    const one = new Runaway(this.#realm, kin, 211 + this.#runs++, 'flee')
    one.start(from, yaw)
    this.runaways.push(one)
    this.prey.push(one)
    return one
  }

  assault(target: Quarry) {
    if (!target.sound) return null
    const { time } = this.#realm
    const lead = this.#lead
    const same = lead.id === target.id && time < lead.until
    if (same && target.coastal) return this.#breu.striking && this.#breu.assault(target) ? this.#led(target, 'breu') : null
    if (!this.#shown(target)) return null
    const dark = same ? lead.kin !== 'brasa' : target.coastal || this.#breu.body.random() < (this.#realm.dark > 0.5 ? 0.9 : 0.7)
    const goes = (kin: 'breu' | 'brasa') => ((kin === 'breu' ? this.#breu.assault(target) : this.#trio.raid(target)) ? kin : null)
    const kin = goes(dark ? 'breu' : 'brasa') ?? (same || target.coastal ? null : goes(dark ? 'brasa' : 'breu'))
    return kin && this.#led(target, kin)
  }

  #led({ id, coastal }: Quarry, kin: 'breu' | 'brasa') {
    this.#lead = { id, kin, until: this.#realm.time + (coastal ? DONE : LEAD) }
    return kin
  }

  #coming(x: number, z: number, vx: number, vz: number) {
    const { position: eye } = this.#realm.ctx.camera
    const dx = eye.x - x
    const dz = eye.z - z
    return dx * vx + dz * vz > COMING * Math.hypot(dx, dz) * Math.hypot(vx, vz)
  }

  #shown({ x, y, z, vx, vz, mast, radius, coastal }: Quarry) {
    const realm = this.#realm
    const framed = !realm.hidden(x, y + mast, z, radius)
    if (!coastal) return framed && realm.views(x, y + mast, z, radius + 3)
    const waited = this.#waited(x, z)
    const parked = realm.ctx.car.speed < STROLL
    if (!framed) this.#faced = realm.time
    if (!this.#alone() || (!parked && realm.time - this.#faced < STEADY)) return false
    if (framed && this.#coming(x, z, vx, vz) && realm.views(x, y + mast, z, radius + 3) && realm.views(x, y + DECK, z, radius + 3)) return true
    return parked && waited > PATIENCE && realm.views(x, y + ABOVE, z, radius + 3)
  }

  #waited(x: number, z: number) {
    const { time, view, ctx } = this.#realm
    const { position: eye } = ctx.camera
    const asked = this.#asked
    if (time - asked.last > FORGETS) asked.first = time
    asked.last = time
    const aside = Math.abs(wrapAngle(Math.atan2(eye.x - x, eye.z - z) - view))
    return aside < BESIDE ? time - asked.first : 0
  }

  #alone() {
    const { family, ctx } = this.#realm
    const { position: eye } = ctx.camera
    let gap = 1e9
    for (const { x, z } of family) gap = Math.min(gap, Math.hypot(x - eye.x, z - eye.z))
    const nearing = gap < this.#crowd
    this.#crowd = gap
    return gap > (nearing ? CROWD : PASSED)
  }

  alarm(x: number, z: number, reach: number) {
    this.#trio.alarm(x, z, reach)
    this.#breu.alarm(x, z, reach * 0.8)
    for (const one of this.runaways) if (one.free && Math.hypot(one.x - x, one.z - z) < reach) one.threatened({ x, y: one.y - 1, z })
  }

  update(dt: number) {
    const { runaways, prey } = this
    for (let i = runaways.length - 1; i >= 0; i--) {
      const one = runaways[i]
      one.update(dt)
      if (!one.gone) continue
      runaways.splice(i, 1)
      const at = prey.indexOf(one)
      if (at >= 0) prey.splice(at, 1)
    }
  }

  show() {
    for (const one of this.runaways) one.show()
  }
}
