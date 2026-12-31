import type { Prey, Quarry, Spot } from '../../hunt/pact.ts'
import { clamp, damp, ease } from '../math.ts'
import { attend, climbs, gaze, guest, lair, visits } from './breu/acts/lair.ts'
import { rouse, snared } from './breu/acts/net.ts'
import { raid } from './breu/acts/ships.ts'
import { race } from './breu/acts/sky.ts'
import { cling } from './breu/acts/snatch.ts'
import { FLIGHTS, soar } from './breu/acts/soar.ts'
import { barred, facing, leads, spurn } from './breu/acts/spurn.ts'
import { debut } from './breu/acts/strike.ts'
import { BREU_BONES } from './breu/body.ts'
import { IDEAS, Plan, type Idea } from './breu/plan.ts'
import { M, Self, type Roost, type Script } from './breu/self.ts'
import type { Realm } from './realm.ts'

export { BREU_BONES }
export type { Roost }

const FIRST = [1.6, 2.2] as const
const SEEN = [62, 96] as const
const BRIEF = [16, 30] as const
const UNSEEN = [7, 13] as const
const RAIDED = [34, 60] as const
const HOMED = [5, 11] as const
const HOSTED = [16, 26] as const
const FULL = 2.6
const GONE = 420
const BORED = 7.5
const LOST = 1.3
const HOMELY = new Set(['home', 'raid', 'lair', 'launch', 'landing', 'snatch'])
const NEARBY = new Set(['debut', 'block', 'loom'])
const RESERVE = new Set<string>(FLIGHTS)
const AFAR = ['launch', 'landing'] as const
const RARE = 240
const PEEK = 2
const RETURNS = 6
const MIEN = { grin: 0, slant: 1, squint: 0.35, pupil: 0, lids: 0.1, glow: 1, perk: -0.2, brow: 0 }
const TRIED = 120
const PICKY = 24
const NEAR = 12 + 36 * M
const RETURN = 9
const LEAVE = 5
const ABOVE = 17
const WIDE = 38 + 92 * M
const SPARE = [40, 64] as const
const DRY = 22
const DAMP = 16
const SPENT = 39
const LATE = 130
const RUSH = 22
const ENOUGH = 3
const LEAST = 0.6

export class Breu implements Prey {
  readonly kin = 'breu'
  readonly size = 39 * M
  readonly me: Self
  readonly plan = new Plan()
  wait: number
  name = ''
  fresh = true
  tried = 0
  #script: Script | null = null
  #idea: Idea | null = null
  #until = 0
  #target: Quarry | null = null
  #wary = 0
  #called = 0
  #rested = 0
  #taken = false
  #dry = -1
  #last = 0
  #round = 0
  #peek = 0
  #off: () => void

  constructor(realm: Realm) {
    this.me = new Self(realm)
    this.wait = this.me.dice(...FIRST)
    this.flyer.spot[1] = -1e4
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

  get home() {
    return this.#script ? this.me.inside : !this.#taken && this.#rested >= RETURN && this.wait > LEAVE
  }

  get bolting() {
    return this.me.bolting
  }

  get free() {
    return this.about && !this.me.bolting && this.body.standing < 0.3 && this.name !== 'snared'
  }

  get idle() {
    return !this.#script || (this.name === 'home' && this.me.act !== 'warn' && this.me.gap > NEAR)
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
    if (!this.idle || climbs(this.me)) return false
    this.#target = target
    this.#play('raid', raid(this.me, target))
    return true
  }

  alarm(x: number, z: number, reach: number) {
    const { me } = this
    const far = Math.hypot(this.x - x, this.z - z)
    if (!this.about) return
    if (this.name === 'home' || this.name === 'lair') {
      if (far < Math.max(110, reach)) me.flinched = true
      return
    }
    if (far > reach || me.grand || me.bolting || this.name === 'raid' || this.name === 'snared' || this.body.standing < 0.6 || me.act === 'rouse') return
    this.#play(this.name, rouse(me, x, z))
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
    this.body.far = ease(12 + 14 * M, 48 + 50 * M, me.realm.away(this.x, this.y, this.z))
    this.body.update(me.dt)
    return true
  }

  #play(name: string, script: Script) {
    const { me, body } = this
    const { fade, twirl } = body
    const { tall } = me
    me.drop()
    me.tall = tall
    body.fade = fade >= 1 ? 1 : fade
    body.twirl = twirl
    this.name = name
    this.#script = script
  }

  #over() {
    const { me, body } = this
    this.#rested = me.inside ? RETURN : 0
    me.drop()
    this.#script = null
    this.#target = null
    body.fade = 1
    this.flyer.spot[1] = -1e4
    const met = me.seen > 1.1 || this.name === 'raid'
    if (met) {
      me.met = true
      this.#last = me.age
    }
    if (this.name === 'debut') {
      me.hush(0.8)
      if (met) me.cheer(me.car.position.x + me.ux * 8, me.car.position.z + me.uz * 8, 0.5)
    }
    const [from, to] = this.name === 'raid' ? RAIDED : this.name === 'home' ? HOMED : visits(me) ? HOSTED : this.name === 'lair' && !me.inside ? SEEN : !met ? UNSEEN : me.seen > FULL ? SEEN : RESERVE.has(this.name) ? SPARE : BRIEF
    this.wait = me.dice(from, to)
    this.name = ''
    me.act = 'away'
  }

  #open() {
    const { me } = this
    const { vehicle } = (me.realm.joined ?? {}) as any
    if (me.car.afloat || ++this.tried > TRIED) return false
    this.wait = 0.25
    if (leads(me)) return true
    if (me.car.airborne || vehicle?.ride || me.pace > 30 || !this.#begin('debut', debut(me, this.tried > PICKY))) return true
    this.fresh = false
    me.hush(10)
    return true
  }

  #choose() {
    const { me, plan } = this
    if (this.#tied) {
      this.wait = 1.5
      return
    }
    if (leads(me)) {
      this.wait = 1
      return
    }
    if (this.#dry < 0) this.#dry = me.age
    if (this.#soar()) return
    if (!this.#idea || me.age > this.#until || this.#idea.keen(me, plan.now) <= 0) {
      this.#idea = plan.pick(me)
      this.#until = me.age + (this.#idea?.patience ?? 0)
    }
    const idea = this.#idea
    if (!idea) {
      this.wait = plan.stuck && me.age - this.#dry < DRY ? 3 : 0.8
      return
    }
    this.wait = 0.12
    if (this.#begin(idea.name, idea.run(me))) this.#chosen(idea.name)
  }

  #afar() {
    const { me, plan } = this
    this.wait = Math.max(this.wait, RETURNS)
    if (this.fresh || me.age < this.#peek || this.#tied) return
    this.#peek = me.age + PEEK
    for (const name of AFAR) {
      const idea = IDEAS.find((one) => one.name === name)!
      if (!this.#rare(name) || idea.keen(me, plan.now) <= 0 || !this.#begin(name, idea.run(me))) continue
      return this.#chosen(name)
    }
  }

  get #tied() {
    const { vehicle, wings } = (this.me.realm.joined ?? {}) as any
    return this.me.car.airborne || vehicle?.ride || wings?.beasts?.clash?.on
  }

  #rare(name: string) {
    return this.me.age - (this.plan.done.get(name) ?? -RARE) >= RARE
  }

  #soar() {
    const { me, plan } = this
    const dry = me.age - this.#dry + (me.age - this.#last > LATE ? RUSH : 0)
    if (dry < DRY) return false
    const round = this.#round++
    const flight = FLIGHTS[round % FLIGHTS.length]
    const least = dry > SPENT ? 0 : Math.max(LEAST, ENOUGH * (1 - (dry - DRY) / DAMP))
    if (flight === plan.last || !this.#begin(flight, soar(me, flight, round >> 1, least))) return false
    this.#chosen(flight)
    return true
  }

  #chosen(name: string) {
    this.plan.begun(this.me, name)
    this.#idea = null
    this.#dry = -1
  }

  #host() {
    const { me } = this
    if (guest(me) && !this.home) this.#taken = true
    if (!this.home && this.wait > 0) return
    this.wait = Math.max(this.wait, 0.5)
    if (this.home || !(me.realm.joined as any)?.vehicle?.ride) this.#begin('lair', lair(me, this.home))
  }

  #turned() {
    const { me, body } = this
    if (HOMELY.has(this.name) || this.name === 'spurn' || this.name === 'snared' || (me.guarded && me.parting)) return false
    const [x, y, z] = this.flyer.spot
    return facing(me) || (barred(me) && (body.standing > 0.5 || me.realm.away(x, y, z) > ABOVE))
  }

  #overlooked() {
    const { me, body } = this
    return me.clock > BORED && me.seen < 0.25 && body.standing > 0.6 && !HOMELY.has(this.name) && this.name !== 'snared' && me.pace > 3
  }

  #lost() {
    const { me } = this
    return NEARBY.has(this.name) && !me.parting && me.clock > 1.4 && me.blind > LOST && me.act !== 'race'
  }

  #pressed() {
    const { me } = this
    const { velocity, position } = me.car
    const dx = this.x - position.x
    const dz = this.z - position.z
    const flat = Math.hypot(dx, dz) || 1
    const closing = (velocity.x * dx + velocity.z * dz) / flat
    return closing > 2.4 && flat < 4.4 + 8 * M + closing * 0.55 && Math.abs(this.y - position.y) < 5 + 6 * M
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
      this.#rested += dt
      this.wait -= dt * (realm.dark > 0.5 ? 1.25 : 1)
      if (visits(me)) return this.#host()
      this.#taken = false
      if (climbs(me) && this.#rested > RETURN) this.wait = Math.max(this.wait, LEAVE + 1)
      if (barred(me)) return this.#afar()
      if (this.wait > 0 || (this.fresh && this.#open())) return
      return this.#choose()
    }
    const gap = me.distance()
    if (gap > GONE && this.about && !HOMELY.has(this.name) && !me.bolting) return this.#over()
    if (!me.bolting) {
      if (this.#turned()) {
        if (body.fade >= 1) return this.#over()
        this.#play('spurn', spurn(me))
      } else if ((me.guarded && this.#pressed()) || this.#overlooked()) this.#play(this.name, me.vanish())
      else if (this.#lost()) this.#play(this.name, me.pace > 6 ? race(me) : me.vanish())
    }
    body.easy()
    Object.assign(body.wish, MIEN)
    body.dark += (Math.max(realm.ctx.climate.night, realm.dark * 0.7) - body.dark) * damp(1.2, dt)
    if (this.#script.next().done) return this.#over()
    if (this.name !== 'snared') me.tower()
    if (this.name === 'lair') attend(me)
    if (this.name === 'launch' || this.name === 'landing') gaze(me)
    const [x, y, z] = this.flyer.spot
    body.far = ease(12 + 14 * M, 48 + 50 * M, realm.away(x, y, z))
    if (this.name !== 'snared') me.snare.update(this.flyer, dt)
    body.update(dt)
    if (!this.about || me.bolting) return
    me.tread()
    if (me.plain(HOMELY.has(this.name) || this.name === 'far' ? 330 : undefined)) {
      me.seen += dt
      me.blind = 0
    } else me.blind += dt
    if (gap < (HOMELY.has(this.name) ? 280 : WIDE)) realm.heed(x, y + 6 * M, z)
    if (body.beat && gap < 60 + 90 * M && body.standing < 0.4) me.sound('soft', 0.8 * clamp(body.beat, 0, 1.2), 0.42 - 0.12 * M, 26 + 40 * M)
  }

  show() {
    const { me } = this
    const { stage } = me.realm
    let shown = false
    if (this.#script) {
      me.snare.show(stage)
      shown = me.body.show(stage)
      if (this.name === 'snatch') cling(me)
    }
    me.draw(shown)
    return shown
  }

  dispose() {
    this.#off()
    this.me.dispose()
  }
}
