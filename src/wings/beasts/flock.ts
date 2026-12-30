import type { Flock, Prey, Quarry, Spot } from '../../hunt/pact.ts'
import type { Breu } from './breu.ts'
import type { Small } from './cub.ts'
import type { Realm } from './realm.ts'
import { Runaway } from './runaway.ts'
import type { Trio } from './trio.ts'

const CAPTIVES = 8
const FUGITIVES = 3
const LEAD = 14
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
    if (!target.sound || !this.#shown(target)) return null
    const { time } = this.#realm
    const lead = this.#lead
    const same = lead.id === target.id && time < lead.until
    const dark = same ? lead.kin !== 'brasa' : this.#breu.body.random() < (this.#realm.dark > 0.5 ? 0.9 : 0.7)
    const goes = (kin: 'breu' | 'brasa') => ((kin === 'breu' ? this.#breu.assault(target) : this.#trio.raid(target)) ? kin : null)
    const kin = goes(dark ? 'breu' : 'brasa') ?? (same ? null : goes(dark ? 'brasa' : 'breu'))
    if (!kin) return null
    lead.id = target.id
    lead.kin = kin
    lead.until = time + LEAD
    return kin
  }

  #shown({ x, y, z, mast, radius }: Quarry) {
    const { ctx, field } = this.#realm
    const { position: eye } = ctx.camera
    return !this.#realm.hidden(x, y + mast, z, radius) && field.open(eye.x, eye.y, eye.z, x, y + mast, z)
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
