import type { Prey, Quarry, Spot } from '../../hunt/pact.ts'
import { clamp, damp, ease } from '../math.ts'
import { snared, startle } from './breu/acts/net.ts'
import { raid } from './breu/acts/ships.ts'
import { debut } from './breu/acts/strike.ts'
import { BREU_BONES } from './breu/body.ts'
import { IDEAS, Plan } from './breu/plan.ts'
import { Self, type Roost, type Script } from './breu/self.ts'
import type { Realm } from './realm.ts'

export { BREU_BONES }
export type { Roost }

const FIRST = [6.4, 7.6] as const
const SEEN = [82, 132] as const
const BRIEF = [9, 24] as const
const UNSEEN = [7, 13] as const
const AGAIN = [2.4, 5.5] as const
const RAIDED = [34, 60] as const
const HOMED = [5, 11] as const
const ENCORE = 0.3
const FULL = 2.6
const GONE = 420
const BORED = 6.5
const HOMELY = new Set(['home', 'raid'])
const MIEN = { grin: 0, slant: 0.65, squint: 0.3, pupil: 0.1, lids: 0.1, glow: 0.45, perk: 0 }
const PICKY = 28
const TRIED = 120
const CLOSE = new Set(['greet', 'hall', 'welcome'])

export class Breu implements Prey {
  readonly kin = 'breu'
  readonly size = 12
  readonly me: Self
  readonly plan = new Plan()
  wait: number
  name = ''
  fresh = true
  tried = 0
  #script: Script | null = null
  #target: Quarry | null = null
  #wary = 0
  #called = 0
  #encore = 0
  #off: () => void

  constructor(realm: Realm) {
    this.me = new Self(realm)
    this.wait = this.me.dice(...FIRST)
    this.#off = realm.ctx.events.on('horn', () => this.#heard())
  }

  get body() {
    return this.me.body
  }

  get snare() {
    return this.me.snare
  }

  get flyer() {
    return this.me.body.flyer
  }

  get act() {
    return this.#script ? this.me.act : 'away'
  }

  get clock() {
    return this.me.clock
  }

  get roost() {
    return this.me.roost
  }

  set roost(value: Roost | null) {
    this.me.roost = value
  }

  get x() {
    return this.flyer.spot[0]
  }

  get y() {
    return this.flyer.spot[1]
  }

  get z() {
    return this.flyer.spot[2]
  }

  get vx() {
    return this.flyer.velocity[0]
  }

  get vy() {
    return this.flyer.velocity[1]
  }

  get vz() {
    return this.flyer.velocity[2]
  }

  get about() {
    return this.#script !== null && this.body.fade < 0.5
  }

  get bolting() {
    return this.me.bolting
  }

  get free() {
    return this.about && !this.me.bolting && this.body.standing < 0.3 && this.name !== 'snared'
  }

  get idle() {
    return !this.#script || (this.name === 'home' && !CLOSE.has(this.me.act) && this.me.gap > 46)
  }

  get striking() {
    return this.name === 'raid'
  }

  get bound() {
    return this.name === 'snared' ? this.snare.left : 0
  }

  threatened(_: Spot) {
    if (!this.free || this.#wary > 0) return
    this.#wary = 2.2
    this.me.flinched = true
    if (this.name === 'raid') return
    this.me.roll()
    this.me.tell('dodge')
  }

  netted(seconds: number) {
    if (!this.free) return
    this.#play('snared', snared(this.me, seconds))
    this.#script!.next()
  }

  assault(target: Quarry) {
    if (this.name === 'raid') return this.#target?.id === target.id
    if (!this.idle) return false
    this.#target = target
    this.#play('raid', raid(this.me, target))
    return true
  }

  alarm(x: number, z: number, reach: number) {
    const { me } = this
    const far = Math.hypot(this.x - x, this.z - z)
    if (!this.about) {
      if (far < 200) me.mood = Math.max(me.mood, 30)
      return
    }
    if (this.name === 'home') {
      if (far < Math.max(110, reach)) me.flinched = true
      return
    }
    if (far > reach) return
    me.mood = 70
    if (this.name !== 'raid' && this.name !== 'snared' && this.body.standing > 0.6 && me.act !== 'startle') this.#play(this.name, startle(me))
  }

  perform(name: string) {
    const { me } = this
    const [first, second] = name.split(':')
    const idea = IDEAS.find((one) => one.name === first)
    if (!idea) return false
    const script = first === 'home' && second ? IDEAS.find((one) => one.name === 'home')!.run(Object.assign(me, { wanted: second })) : idea.run(me)
    return this.#begin(first, script)
  }

  leave() {
    if (this.#script) this.#over()
  }

  #heard() {
    const { me } = this
    const far = this.about ? Math.hypot(this.x - me.car.position.x, this.z - me.car.position.z) : 1e9
    if (far < (this.name === 'home' ? 400 : 150)) me.horn = 1
    else if (!this.#script && me.age - this.#called > 5) {
      this.#called = me.age
      this.wait = Math.min(this.wait, Math.max(4, this.wait - 9))
    }
  }

  #begin(name: string, script: Script) {
    const { me } = this
    me.drop()
    me.distance()
    me.seen = 0
    this.body.easy()
    if (script.next().done) {
      me.act = 'away'
      this.body.fade = 1
      this.flyer.spot[1] = -1e4
      return false
    }
    this.name = name
    this.#script = script
    this.body.far = ease(12, 48, me.realm.away(this.x, this.y, this.z))
    this.body.update(me.dt)
    return true
  }

  #play(name: string, script: Script) {
    const { body } = this
    const { fade, twirl } = body
    this.me.drop()
    body.fade = fade >= 1 ? 1 : fade
    body.twirl = twirl
    this.name = name
    this.#script = script
  }

  #over() {
    const { me, body } = this
    me.drop()
    this.#script = null
    this.#target = null
    body.fade = 1
    this.flyer.spot[1] = -1e4
    const met = me.seen > 1.1 || this.name === 'raid'
    if (met) me.met = true
    const full = me.seen > FULL
    const again = met && full && !this.#encore && !HOMELY.has(this.name) && me.pace > 3 && me.random() < ENCORE
    if (met && full) this.#encore = again ? 1 : 0
    const [from, to] = this.name === 'raid' ? RAIDED : this.name === 'home' ? HOMED : !met ? UNSEEN : again ? AGAIN : full ? SEEN : BRIEF
    this.wait = me.dice(from, to)
    this.name = ''
    me.act = 'away'
  }

  #open() {
    const { me } = this
    const { vehicle } = (me.realm.joined ?? {}) as any
    if (me.car.afloat || ++this.tried > TRIED) return false
    this.wait = 0.25
    const loose = this.tried > PICKY
    if (!me.car.airborne && !vehicle?.ride && (loose || (me.pace < 14 && me.steady > 0.4)) && me.pace < 24 && this.#begin('debut', debut(me, loose))) this.fresh = false
    return true
  }

  #choose() {
    const { me, plan } = this
    const { vehicle, wings } = (me.realm.joined ?? {}) as any
    if (me.car.airborne || vehicle?.ride || wings?.beasts?.clash?.on) {
      this.wait = 1.5
      return
    }
    const idea = plan.pick(me)
    if (!idea) {
      this.wait = plan.stuck ? 3 : 0.8
      return
    }
    if (this.#begin(idea.name, idea.run(me))) plan.begun(me, idea.name)
    else this.wait = 0.05
  }

  #overlooked() {
    const { me, body } = this
    return me.clock > BORED && me.seen < 0.25 && body.standing > 0.6 && !HOMELY.has(this.name) && this.name !== 'snared' && me.pace > 3
  }

  #pressed() {
    const { me } = this
    const { velocity, position } = me.car
    const dx = this.x - position.x
    const dz = this.z - position.z
    const flat = Math.hypot(dx, dz) || 1
    const closing = (velocity.x * dx + velocity.z * dz) / flat
    return closing > 2.4 && flat < 5.4 + closing * 0.62 && Math.abs(this.y - position.y) < 7
  }

  update(dt: number) {
    const { me, plan, body } = this
    const { realm } = me
    me.tick(dt)
    plan.look(me, dt)
    this.#wary = Math.max(0, this.#wary - dt)
    if (!this.#script) {
      const { started, paused } = (realm.joined ?? {}) as any
      if (started === false || paused) return
      this.wait -= dt * (realm.dark > 0.5 ? 1.25 : 1)
      if (this.wait > 0 || (this.fresh && this.#open())) return
      return this.#choose()
    }
    const gap = me.distance()
    if (gap > GONE && !HOMELY.has(this.name) && !me.bolting) return this.#over()
    if (!me.bolting && ((me.guarded && this.#pressed()) || this.#overlooked())) this.#play(this.name, me.vanish())
    body.easy()
    Object.assign(body.wish, MIEN)
    body.dark += (Math.max(realm.ctx.climate.night, realm.dark * 0.7) - body.dark) * damp(1.2, dt)
    if (this.#script.next().done) return this.#over()
    const [x, y, z] = this.flyer.spot
    body.far = ease(12, 48, realm.away(x, y, z))
    if (this.name !== 'snared') me.snare.update(this.flyer, dt)
    body.update(dt)
    me.guest?.update(dt)
    if (!this.about || me.bolting) return
    if (gap < 160 && me.plain(HOMELY.has(this.name) ? 230 : undefined)) me.seen += dt
    if (gap < (HOMELY.has(this.name) ? 280 : 90)) realm.heed(x, y + 2.4, z)
    if (body.beat && gap < 130 && body.standing < 0.4) me.sound('soft', 0.7 * clamp(body.beat, 0, 1.2), 0.34, 22)
  }

  show() {
    const { me } = this
    const { stage } = me.realm
    let shown = false
    if (this.#script) {
      me.snare.show(stage)
      me.guest?.show(stage)
      shown = me.body.show(stage)
    }
    me.draw(shown)
    return shown
  }

  dispose() {
    this.#off()
    this.me.dispose()
  }
}
