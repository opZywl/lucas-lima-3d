import { ACTS, type Act } from '../acting/index.ts'
import type { Spot3 } from '../body/puppet.ts'
import type { GamePlan } from '../types.ts'
import { clamp, span } from './dice.ts'
import { dash } from './errands.ts'
import type { Home, Scene } from './homes.ts'
import { facing, turnTo } from './moving.ts'
import type { Person, Town } from './person.ts'
import { perform, SCRIPTS } from './scripts.ts'
import { resume } from './stays.ts'
import { REAL } from '../real.ts'

const { ready, toss, kick, lob, pick } = ACTS
const PULL = 13
const BOUNCE = 0.6
const BALL = 0.15
const REACH = 0.68
const TALL = 1.1
const PATIENCE = 9
const TRIES = 3
const SULK = 1.2
const GLUE = 15
const SCOOP = 0.62
const CAST = 0.42

interface Rule {
  act: Act
  release: number
  low: number
  high: number
  rise: number
  climb: number
  miss: number
  aim: number
}

const RULES: Record<'kick' | 'catch' | 'volley', Rule> = {
  kick: { act: kick, release: 0.26, low: 0.35, high: 1, rise: 0.16, climb: 0.05, miss: 0.13, aim: 0 },
  catch: { act: toss, release: 0.3, low: 0.5, high: 1.3, rise: 0.7, climb: 0.1, miss: 0.09, aim: 0.94 },
  volley: { act: toss, release: 0.28, low: 0.7, high: 1.2, rise: 1.7, climb: 0.04, miss: 0.15, aim: 1.5 }
}

type Phase = 'held' | 'swing' | 'fly' | 'loose' | 'fetch' | 'pick'

const put = ({ actor }: Person, at: Spot3) => {
  const { free } = actor.puppet
  free[0] = at.x - actor.x
  free[1] = at.y - actor.y - actor.look.heel
  free[2] = at.z - actor.z
}

const able = (home: Home | null) => !!home?.person && home.person.mode === 'play'

export const playing = (town: Town, p: Person, dt: number) => {
  const { actor, home } = p
  p.speed = 0
  p.left -= dt
  if (p.away) {
    if (p.left <= 0) {
      p.away = false
      resume(town, p)
      return
    }
  } else {
    const k = Math.min(1, dt * 3.4)
    actor.x += (p.goalX - actor.x) * k
    actor.z += (p.goalZ - actor.z) * k
  }
  if (p.left <= 0 && actor.act !== ready) actor.play(ready)
  turnTo(p, p.aimed ? facing(p, p.aimX, p.aimZ) : home!.yaw, dt, 40, 7)
}

export class Rally {
  readonly scene: Scene
  readonly ball = { x: REAL, y: -99.5, z: REAL }
  phase: Phase = 'held'
  throws = 0
  #town: Town
  #plan: GamePlan
  #rule: Rule
  #owner: Person | null = null
  #holder: Home | null = null
  #goal: Home | null = null
  #next: Home | null = null
  #from = { x: REAL, y: REAL, z: REAL }
  #to = { x: REAL, y: REAL, z: REAL }
  #vx = REAL
  #vy = REAL
  #vz = REAL
  #t = REAL
  #span = REAL
  #high = REAL
  #wait = REAL
  #age = REAL
  #tries = 0
  #new = true
  readonly #hand = { x: REAL, y: REAL, z: REAL }
  readonly #lag = { x: REAL, y: REAL, z: REAL }
  #fault = false
  #volley: boolean
  #spin = REAL

  constructor(scene: Scene, plan: GamePlan, town: Town) {
    this.#span = this.#high = 1
    this.scene = scene
    this.#plan = plan
    this.#town = town
    this.#rule = RULES[plan.kind as keyof typeof RULES]
    this.#volley = plan.kind === 'volley'
  }

  #side(home: Home) {
    const [x, z] = this.#plan.at
    const [ax, az] = this.#plan.across ?? [1, 0]
    return (home.x - x) * ax + (home.z - z) * az < 0 ? -1 : 1
  }

  #mate(from: Home | null, across?: boolean) {
    const { homes } = this.scene
    const fit = (home: Home) => home !== from && able(home) && (across === undefined || !from || (this.#side(home) !== this.#side(from)) === across)
    let count = 0
    for (const home of homes) if (fit(home)) count++
    if (!count) return null
    let left = Math.floor(this.#town.luck() * count)
    for (const home of homes) if (fit(home) && left-- <= 0) return home
    return null
  }

  #grasp(p: Person, dt: number) {
    const { ball } = this
    const { actor } = p
    const hand = this.#hand
    const lag = this.#lag
    if (this.#rule.aim === 0) {
      const far = 0.34 * actor.look.shape.tall + 0.1
      hand.x = actor.x - Math.sin(actor.yaw) * far
      hand.y = p.base + BALL
      hand.z = actor.z - Math.cos(actor.yaw) * far
    } else {
      hand.x = actor.x
      hand.y = actor.y + actor.look.heel
      hand.z = actor.z
      actor.puppet.reach(hand, true)
    }
    if (this.#new) {
      const near = ball.y > -50 ? 1 : 0
      lag.x = (ball.x - hand.x) * near
      lag.y = (ball.y - hand.y) * near
      lag.z = (ball.z - hand.z) * near
      this.#new = false
    }
    const keep = Math.exp(-dt * GLUE)
    lag.x *= keep
    lag.y *= keep
    lag.z *= keep
    ball.x = hand.x + lag.x
    ball.y = hand.y + lag.y
    ball.z = hand.z + lag.z
  }

  #follow(dt: number) {
    const { ball } = this
    const { homes } = this.scene
    for (const home of homes) {
      const { person } = home
      if (!person || person.mode !== 'play') continue
      person.aimed = true
      person.aimX = ball.x
      person.aimZ = ball.z
      person.lookAt(ball.x, ball.y, ball.z, 0.3)
    }
    this.#spin += dt * (this.phase === 'fly' || this.phase === 'loose' ? 5 : 0)
  }

  #send(p: Person, goal: Home) {
    const { ball } = this
    const rule = this.#rule
    const { luck } = this.#town
    const r = goal.person!
    const { tall } = r.actor.look.shape
    this.#from.x = ball.x
    this.#from.y = ball.y
    this.#from.z = ball.z
    this.#fault = luck() < rule.miss
    const wild = this.#volley ? (this.#fault ? 1.7 : 0.7) : 0.35
    const angle = luck() * 6.28
    const x = goal.x + Math.sin(angle) * wild
    const z = goal.z + Math.cos(angle) * wild
    const back = span(p.actor.x - x, p.actor.z - z) || 1
    this.#to.x = x + ((p.actor.x - x) / back) * 0.3
    this.#to.z = z + ((p.actor.z - z) / back) * 0.3
    this.#to.y = r.base + (this.#fault && this.#volley ? BALL : rule.aim === 0 ? BALL : rule.aim * tall)
    if (this.#fault && !this.#volley && rule.aim) this.#to.y = r.base + 1.42 * tall
    if (!r.away) {
      r.goalX = this.#fault && this.#volley ? goal.x : x
      r.goalZ = this.#fault && this.#volley ? goal.z : z
    }
    const d = span(this.#to.x - ball.x, this.#to.z - ball.z)
    this.#high = rule.rise + rule.climb * d
    this.#span = rule.aim === 0 ? Math.max(0.35, d / 7.5) : 2 * Math.sqrt((2 * this.#high) / PULL)
    this.#goal = goal
    this.#next = null
    this.#t = 0
    this.phase = 'fly'
    this.throws++
    p.left = Math.max(p.left, 0.5)
  }

  #drop(vx: number, vy: number, vz: number) {
    this.phase = 'loose'
    this.#holder = null
    this.#vx = vx
    this.#vy = vy
    this.#vz = vz
    this.#wait = 0
    this.#age = 0
  }

  #hold(home: Home, wait: number) {
    this.#holder = home
    this.#wait = wait
    this.#tries = 0
    this.#new = true
    this.phase = 'held'
  }

  #land() {
    const { luck } = this.#town
    const goal = this.#goal!
    const r = goal.person
    const span1 = this.#span
    const vx = (this.#to.x - this.#from.x) / span1
    const vz = (this.#to.z - this.#from.z) / span1
    const vy = (this.#to.y - this.#from.y - 4 * this.#high) / span1
    if (!r || r.mode !== 'play') return this.#drop(vx * 0.7, vy, vz * 0.7)
    if (this.#fault) {
      if (this.#volley) {
        this.#drop(vx * 0.6, -vy * BOUNCE, vz * 0.6)
        for (const home of this.scene.homes) if (able(home) && luck() < 0.8) perform(this.#town, home.person!, home === goal ? SCRIPTS.shrug : this.#side(home) !== this.#side(goal) ? SCRIPTS.cheer : SCRIPTS.gasp)
      } else if (this.#rule.aim) {
        this.#drop(-vx * 0.25, 3.6, -vz * 0.25)
        perform(this.#town, r, SCRIPTS.bonk)
        r.actor.feel('stars', 1.2)
      } else this.#drop(vx * 0.9, 0.6, vz * 0.9)
      return
    }
    if (this.#volley && this.#next && able(this.#next)) return this.#send(r, this.#next)
    this.#hold(goal, this.#rule.low + (this.#rule.high - this.#rule.low) * luck())
  }

  #roll(dt: number) {
    const { ball } = this
    const { solids, threat, thud } = this.#town
    this.#vy -= PULL * dt
    const x = ball.x + this.#vx * dt
    const z = ball.z + this.#vz * dt
    if (solids.hit(x, ball.y - 0.3, z, BALL)) {
      this.#vx *= -0.5
      this.#vz *= -0.5
    } else {
      ball.x = x
      ball.z = z
    }
    ball.y += this.#vy * dt
    const floor = Math.max(solids.floor(ball.x, ball.z, ball.y), this.#town.ground.water(ball.x, ball.z) - 0.05) + BALL
    if (ball.y < floor) {
      ball.y = floor
      if (this.#vy < -1.4) this.#vy *= -BOUNCE
      else this.#vy = 0
      const slow = Math.exp(-dt * (this.#vy === 0 ? 1.7 : 6))
      this.#vx *= slow
      this.#vz *= slow
    }
    if (threat.speed > 1 && Math.abs(ball.y - threat.y) < 1.4 && threat.overlap(ball.x, ball.z, BALL)) {
      this.#vx = threat.vx * 1.1 + threat.gapX * 1.5
      this.#vz = threat.vz * 1.1 + threat.gapZ * 1.5
      this.#vy = 2.4 + Math.min(5, threat.speed * 0.3)
      this.#wait = 0
      if (this.#owner) thud(this.#owner, 0.16)
    }
  }

  #seek() {
    const { ball } = this
    let best: Home | null = null
    let gap = 26
    for (const home of this.scene.homes) {
      if (!able(home)) continue
      const d = span(home.person!.actor.x - ball.x, home.person!.actor.z - ball.z)
      if (d >= gap) continue
      gap = d
      best = home
    }
    if (!best) return
    const p = best.person!
    this.#holder = best
    this.#age = 0
    if (this.#near(p)) return this.#scoop(p)
    if (this.#tries++ >= TRIES) return this.#lose()
    this.phase = 'fetch'
    dash(p, ball.x, ball.z, p.small ? 'skip' : 'jog', PATIENCE, null)
    p.leg = -1
    p.tries = 0
  }

  #near({ actor, base }: Person) {
    const { ball } = this
    return span(actor.x - ball.x, actor.z - ball.z) < REACH && Math.abs(ball.y - base) < TALL
  }

  #scoop(p: Person) {
    this.phase = 'pick'
    this.#new = true
    this.#wait = 0
    this.#vx = this.#vz = 0
    p.mode = 'play'
    p.away = true
    p.speed = 0
    p.left = 9
    p.trail = null
    p.actor.play(this.#rule.aim ? pick : ready, SCOOP)
  }

  #advance(dt: number) {
    const { ball } = this
    const rule = this.#rule
    const { luck } = this.#town
    const p = this.#holder?.person
    if (this.phase === 'held' || this.phase === 'swing') {
      if (!p || !able(this.#holder)) {
        if (p && ball.y > -50) return this.#drop(p.actor.vx * 0.5, 1.5, p.actor.vz * 0.5)
        const first = this.#mate(null)
        if (first) this.#hold(first, 0.8 + luck())
        return
      }
      this.#grasp(p, dt)
      if (this.phase === 'held') {
        this.#wait -= dt
        if (this.#wait > 0) return
        this.#goal = this.#volley ? (this.#mate(this.#holder, true) ?? this.#mate(this.#holder)) : this.#mate(this.#holder)
        if (!this.#goal) return void (this.#wait = 0.5)
        this.phase = 'swing'
        this.#t = 0
        p.actor.again(rule.act, 0.9)
        p.left = 0.9
        return
      }
      p.aimX = this.#goal!.x
      p.aimZ = this.#goal!.z
      this.#t += dt
      if (this.#t < rule.release) return
      if (able(this.#goal)) this.#send(p, this.#goal!)
      else this.#hold(this.#holder!, 0.4)
      return
    }
    if (this.phase === 'fly') {
      this.#t += dt
      const u = clamp(this.#t / this.#span, 0, 1)
      ball.x = this.#from.x + (this.#to.x - this.#from.x) * u
      ball.z = this.#from.z + (this.#to.z - this.#from.z) * u
      ball.y = this.#from.y + (this.#to.y - this.#from.y) * u + 4 * this.#high * u * (1 - u)
      if (this.#volley && !this.#fault && !this.#next && this.#span - this.#t < rule.release && able(this.#goal)) {
        this.#next = this.#mate(this.#goal, luck() < 0.68) ?? this.#mate(this.#goal)
        const r = this.#goal!.person!
        if (this.#next) {
          r.actor.again(rule.act, 0.8)
          r.left = 0.8
        }
      }
      if (u >= 1) this.#land()
      return
    }
    this.#age += dt
    this.#roll(dt)
    if (this.phase === 'loose') {
      this.#wait += dt
      if (this.#wait > 0.4 && span(this.#vx, this.#vz) < 2.4) this.#seek()
      if (this.#age > PATIENCE) this.#lose()
      return
    }
    if (this.#age > PATIENCE) return this.#lose()
    if (!p) return this.#drop(this.#vx, this.#vy, this.#vz)
    if (this.phase === 'fetch') {
      const { mode } = p
      if ((mode === 'run' || mode === 'back' || mode === 'play') && this.#near(p)) return this.#scoop(p)
      if (mode !== 'run') {
        this.#drop(this.#vx, this.#vy, this.#vz)
        this.#wait = -SULK
        return
      }
      p.goalX = ball.x
      p.goalZ = ball.z
      return
    }
    this.#wait += dt
    if (rule.aim && this.#wait > 0.25) this.#grasp(p, dt)
    if (this.#wait < (rule.aim ? SCOOP : 0.2)) return
    p.actor.play(ready)
    this.#hold(this.#holder!, 0.3 + luck() * 0.4)
  }

  #lose() {
    this.ball.y = -99
    this.#holder = null
    this.#tries = 0
    this.phase = 'held'
    if (this.#owner) this.#owner.actor.own = ''
    this.#owner = null
  }

  update(dt: number) {
    let owner: Person | null = null
    for (const { person } of this.scene.homes) if (person && (!owner || person === this.#owner)) owner = person
    if (owner !== this.#owner) {
      if (this.#owner?.actor.own === 'item:ball') this.#owner.actor.own = ''
      this.#owner = owner
    }
    if (!owner) {
      this.ball.y = -99
      this.phase = 'held'
      this.#holder = null
      return
    }
    this.#advance(dt)
    this.#follow(dt)
    owner.actor.own = this.ball.y > -50 ? 'item:ball' : ''
  }

  show() {
    if (!this.#owner) return
    const { free } = this.#owner.actor.puppet
    put(this.#owner, this.ball)
    free[3] = this.#spin
    free[4] = this.#spin * 0.4
    free[5] = 0
  }
}

interface Shot {
  phase: 'wait' | 'scoop' | 'swing' | 'fly'
  t: number
  span: number
  goal: Person | null
  car: boolean
  from: Spot3
  to: Spot3
  at: Spot3
  dodged: boolean
}

export class SnowFight {
  readonly scene: Scene
  hits = 0
  #town: Town
  #shots: Shot[]
  #ball = { x: REAL, y: REAL, z: REAL }

  constructor(scene: Scene, town: Town) {
    this.scene = scene
    this.#town = town
    this.#shots = scene.homes.map((_, i) => ({ phase: 'wait', t: 1 + i * 0.7, span: 1, goal: null, car: false, from: { x: REAL, y: REAL, z: REAL }, to: { x: REAL, y: REAL, z: REAL }, at: { x: REAL, y: REAL, z: REAL }, dodged: false }))
  }

  #target(shot: Shot, p: Person) {
    const { threat, luck } = this.#town
    const { homes } = this.scene
    const d = span(threat.x - p.actor.x, threat.z - p.actor.z)
    shot.car = d > 3 && d < 15 && threat.speed < 9 && luck() < 0.55
    shot.goal = null
    if (shot.car) return true
    const start = Math.floor(luck() * homes.length)
    for (let i = 0; i < homes.length; i++) {
      const { person } = homes[(start + i) % homes.length]
      if (person && person !== p && person.mode !== 'off' && person.mode !== 'fly') {
        shot.goal = person
        return true
      }
    }
    return false
  }

  #cast(shot: Shot, p: Person) {
    const { threat, luck } = this.#town
    const { from, to, goal } = shot
    from.x = this.#ball.x
    from.y = this.#ball.y
    from.z = this.#ball.z
    if (goal) {
      to.x = goal.actor.x
      to.y = goal.base + (0.9 + 0.45 * luck()) * goal.actor.look.shape.tall
      to.z = goal.actor.z
    }
    const d = shot.car ? span(threat.x - p.actor.x, threat.z - p.actor.z) : span(to.x - from.x, to.z - from.z)
    shot.span = 0.32 + d * 0.055
    if (shot.car) {
      to.x = threat.x + threat.vx * shot.span + (luck() - 0.5)
      to.y = threat.y + 0.9
      to.z = threat.z + threat.vz * shot.span + (luck() - 0.5)
    }
    shot.dodged = !shot.car && luck() < 0.3
    shot.phase = 'fly'
    shot.t = 0
  }

  #strike(shot: Shot, p: Person) {
    const town = this.#town
    const { threat, luck } = town
    this.hits++
    if (shot.car) {
      if (threat.overlap(shot.to.x, shot.to.z, 0.5)) {
        town.thud(p, 0.14)
        if (p.mode === 'play' && luck() < 0.7) perform(town, p, SCRIPTS.cheer)
      }
    } else if (shot.goal?.mode === 'play' && !shot.dodged) perform(town, shot.goal, SCRIPTS.snowed)
  }

  update(dt: number) {
    const { luck } = this.#town
    const { homes } = this.scene
    const ball = this.#ball
    for (let i = 0; i < homes.length; i++) {
      const p = homes[i].person
      if (!p) continue
      const { actor } = p
      const shot = this.#shots[i]
      shot.t += shot.phase === 'wait' ? -dt : dt
      const busy = shot.phase !== 'fly' && p.mode !== 'play'
      if (busy) {
        shot.phase = 'wait'
        shot.t = Math.max(shot.t, 0.6)
        actor.own = ''
        continue
      }
      if (shot.phase === 'wait') {
        actor.own = ''
        if (shot.t > 0 || !this.#target(shot, p)) continue
        shot.phase = 'scoop'
        shot.t = 0
        actor.again(pick, SCOOP)
        p.left = SCOOP + 1.1
        continue
      }
      const { goal } = shot
      if (shot.phase !== 'fly') {
        const { threat } = this.#town
        p.aimed = true
        p.aimX = shot.car ? threat.x : goal!.actor.x
        p.aimZ = shot.car ? threat.z : goal!.actor.z
        p.lookAt(p.aimX, p.base + 0.9, p.aimZ, 0.3)
      }
      if (shot.phase === 'scoop') {
        if (shot.t < 0.3) continue
        if (shot.t >= SCOOP) {
          shot.phase = 'swing'
          shot.t = 0
          actor.again(lob, 0.95)
        }
      }
      ball.x = actor.x
      ball.y = actor.y + actor.look.heel
      ball.z = actor.z
      if (shot.phase === 'scoop' || shot.phase === 'swing') {
        actor.puppet.reach(ball, false)
        if (shot.phase === 'swing' && shot.t >= CAST) this.#cast(shot, p)
      } else {
        const u = clamp(shot.t / shot.span, 0, 1)
        const { from, to } = shot
        ball.x = from.x + (to.x - from.x) * u
        ball.y = from.y + (to.y - from.y) * u + 4 * (0.25 + shot.span * 0.5) * u * (1 - u)
        ball.z = from.z + (to.z - from.z) * u
        if (shot.dodged && u > 0.45 && goal?.mode === 'play') perform(this.#town, goal, SCRIPTS.step)
        if (u >= 1) {
          this.#strike(shot, p)
          shot.phase = 'wait'
          shot.t = 0.9 + luck() * 2.6
          actor.own = ''
          continue
        }
      }
      actor.own = 'item:snowball'
      shot.at.x = ball.x
      shot.at.y = ball.y
      shot.at.z = ball.z
    }
  }

  show() {
    const { homes } = this.scene
    for (let i = 0; i < homes.length; i++) {
      const { person } = homes[i]
      if (person?.actor.own) put(person, this.#shots[i].at)
    }
  }
}
