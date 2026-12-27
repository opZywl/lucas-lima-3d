import type { Flock, Prey, Quarry, Spot } from '../../hunt/pact.ts'
import type { Breu } from './breu.ts'
import type { Small } from './cub.ts'
import type { Realm } from './realm.ts'
import { Runaway } from './runaway.ts'
import type { Trio } from './trio.ts'

const CAPTIVES = 8
const FUGITIVES = 3

export class Pack implements Flock {
  readonly prey: Prey[]
  readonly runaways: Runaway[] = []
  #realm: Realm
  #trio: Trio
  #breu: Breu
  #runs = 0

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
    if (this.runaways.filter(({ act }) => act !== 'caged').length >= FUGITIVES + CAPTIVES || this.runaways.filter(({ free }) => free).length >= FUGITIVES) return null
    const one = new Runaway(this.#realm, kin, 211 + this.#runs++, 'flee')
    one.start(from, yaw)
    this.runaways.push(one)
    this.prey.push(one)
    return one
  }

  assault(target: Quarry) {
    if (!target.sound) return null
    if (this.#realm.dark > 0.5 && this.#breu.assault(target)) return 'breu'
    return this.#trio.raid(target) ? 'brasa' : null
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
