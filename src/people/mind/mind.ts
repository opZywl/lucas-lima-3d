import { ACTS } from '../acting/index.ts'
import type { Floor } from '../body/steps.ts'
import type { CarState, Ground } from '../../types.ts'
import type { Heap } from '../surroundings.ts'
import { Brink } from './brink.ts'
import { Chairs } from './chairs.ts'
import { Clutter } from './clutter.ts'
import { clamp, dice, span, type Luck } from './dice.ts'
import { back, follow, gossip, run, skating, swimming, walk } from './errands.ts'
import { playing, Rally, SnowFight } from './games.ts'
import type { Home, Scene } from './homes.ts'
import { facing, goes, turnTo } from './moving.ts'
import { calm, cringing, News, softly } from './news.ts'
import type { Fear, Person, Town } from './person.ts'
import { riding } from './rides.ts'
import { perform, proceed, SCRIPTS, slide } from './scripts.ts'
import type { Solids } from './solids.ts'
import { converse, perch, resume, spot } from './stays.ts'
import { Shows } from './shows.ts'
import { flying, leap, leaping, struck } from './stunts.ts'
import type { Things } from './things.ts'
import { HALF_WIDTH, Threat } from './threat.ts'
import { Finder } from './trail.ts'
import { REAL } from '../real.ts'

const TEMPO = 1.8
const SWEEP = 0.24
const RAM = 2.3
const CLOSE = 0.5
const AUDIENCE = 3
const REACH = 0.42
const AWAY = 70
const ALOFT = 0.3
const TALK = 5
const BLIND = 14
const SQUEEZE = 1.5
const STRIDE = 0.3
const EFFORT = 140
const SWEEPING = 13
const VAULT = 2.2
const SCARY = 21
const FROZEN = 0.03
const PARKED = 2.4

export class Mind implements Town {
  readonly ground: Ground
  readonly solids: Solids
  readonly finder: Finder
  readonly threat = new Threat()
  readonly luck: Luck
  readonly people: Person[]
  readonly near: Person[] = []
  readonly news: News
  readonly shows: Shows
  readonly brink: Brink
  dread: Fear | null = null
  time = REAL
  beat = REAL
  effort = EFFORT
  still = false
  thud: Town['thud'] = () => {}
  splash: Town['splash'] = () => {}
  tide: (x: number, z: number, deep: number) => number = () => 0
  #car: CarState
  #talks: Scene[]
  #fans = 0
  #invited = REAL
  tick = 0
  #chairs: Chairs | null = null
  clutter: Clutter | null = null
  readonly games: (Rally | SnowFight)[] = []

  constructor(ground: Ground, solids: Solids, car: CarState, people: Person[], scenes: Scene[], seed = 7, homes: readonly Home[] = scenes.flatMap((scene) => scene.homes)) {
    this.ground = ground
    this.solids = solids
    this.finder = new Finder(solids, this.threat)
    this.people = people
    this.luck = dice(seed)
    this.#car = car
    this.#talks = scenes.filter(({ chatty }) => chatty)
    this.news = new News(this)
    this.shows = new Shows(this)
    this.brink = new Brink(this, homes.filter(({ part }) => part))
    this.threat.update(car, 0)
    for (const scene of scenes) if (scene.game) this.games.push(scene.game.kind === 'snow' ? new SnowFight(scene, this) : new Rally(scene, scene.game, this))
  }

  seat(homes: readonly Home[], things: Things, heaps: readonly Heap[] = []) {
    this.clutter = new Clutter(this.solids, things, heaps)
    this.#chairs = new Chairs(homes, things)
    this.#chairs.update(this, true)
  }

  readonly floor: Floor = (foot, { y }) => {
    const high = this.solids.floor(foot.toX, foot.toZ, y)
    foot.toY = high > y - 0.5 ? high : y - 0.02
  }

  update(dt: number) {
    if (dt <= 0) return
    this.time += dt
    this.beat += dt * TEMPO
    this.effort = EFFORT
    if (this.finder.busy) this.effort -= this.finder.search(EFFORT)
    const { threat, near } = this
    threat.update(this.#car, dt)
    near.length = 0
    this.#fans = 0
    for (const p of this.people) {
      if (p.mode === 'off') continue
      near.push(p)
      if (p.mode === 'react' && p.fan > 20) this.#fans++
    }
    const talks = this.#talks
    for (let i = this.tick % TALK; i < talks.length; i += TALK) {
      const scene = talks[i]
      if (scene.live > 1) converse(this, scene, Math.min(0.5, this.time - scene.since))
      scene.since = this.time
    }
    for (const game of this.games) game.update(dt)
    this.clutter?.update(this, dt)
    this.#chairs?.update(this)
    this.shows.update(dt)
    this.news.shade()
    this.brink.update(dt)
    if (threat.still > PARKED && this.time > this.#invited) {
      this.#invited = this.time + (threat.still < PARKED + 1 ? 0.2 : 0.7 + this.luck() * 1.2)
      this.news.flock(Math.min(5, 2 + (this.people.length >> 5)))
    }
    this.tick++
    for (let i = 0; i < near.length; i++) {
      const p = near[i]
      p.owed += dt
      p.apart = span(p.actor.x - threat.x, p.actor.z - threat.z)
      if ((this.tick + p.id) % (p.shown ? p.cadence : p.apart > BLIND ? 4 : 1)) continue
      this.#think(p, p.owed)
      p.owed = 0
    }
    for (const game of this.games) game.show()
  }

  #think(p: Person, dt: number) {
    const { actor } = p
    const d = p.apart
    const { threat } = this
    p.oldX = actor.x
    p.oldZ = actor.z
    actor.beat = this.beat
    if (p.born < 1) p.born = Math.min(1, p.born + dt / 0.5)
    if (d < 60) this.#heed(p, dt)
    if (this.clutter) this.clutter.heed(this, p, dt)
    this.#cue(p, dt)
    if (threat.still > 1.2) this.#admire(p, dt)
    this.#act(p, dt)
    if (p.mode !== 'spot' && p.mode !== 'perch' && p.mode !== 'fly' && p.mode !== 'ride' && (d > AWAY || (this.tick + p.id) % 3 === 0)) this.#part(p, dt * 3)
    if (d < 6) this.#touch(p, dt)
    this.#foot(p, dt)
    this.#gaze(p, dt)
    actor.vx = (actor.x - p.oldX) / dt
    actor.vz = (actor.z - p.oldZ) / dt
    p.publish(dt)
  }

  #act(p: Person, dt: number) {
    const { mode } = p
    if (mode === 'walk') {
      walk(this, p, dt)
      gossip(this, p)
    } else if (mode === 'spot') spot(this, p, dt)
    else if (mode === 'follow') follow(this, p, dt)
    else if (mode === 'react') this.#react(p, dt)
    else if (mode === 'leap') leaping(this, p, dt)
    else if (mode === 'fly') flying(this, p, dt)
    else if (mode === 'run') run(this, p, dt)
    else if (mode === 'back') back(this, p, dt)
    else if (mode === 'perch') perch(this, p, dt)
    else if (mode === 'skate') skating(this, p, dt)
    else if (mode === 'swim') swimming(this, p, dt)
    else if (mode === 'play') playing(this, p, dt)
    else if (mode === 'ride') riding(this, p, dt)
  }

  #react(p: Person, dt: number) {
    slide(this, p, dt, 8)
    p.speed = Math.max(0, p.speed - 7 * dt)
    const { actor } = p
    if (p.speed > 0) {
      const x = actor.x - Math.sin(actor.yaw) * p.speed * dt
      const z = actor.z - Math.cos(actor.yaw) * p.speed * dt
      if (this.solids.open(x, p.base, z)) {
        actor.x = x
        actor.z = z
      }
    }
    if (p.script![p.line].face) {
      const { threat } = this
      turnTo(p, p.aimed ? facing(p, p.aimX, p.aimZ) : facing(p, threat.x, threat.z), dt, 46, 6)
    } else p.spin *= 1 - Math.min(1, dt * 9)
    if (!proceed(this, p, dt)) resume(this, p)
  }

  #heed(p: Person, dt: number) {
    p.dodge -= dt
    p.yields -= dt
    p.stiff -= dt
    const { threat, solids } = this
    const { mode, actor } = p
    if (p.kept || threat.speed < 1.1 || mode === 'leap' || mode === 'fly' || mode === 'swim' || (mode === 'ride' && p.lift > ALOFT)) return
    if (Math.abs(p.base - threat.y) > 1.8) return
    threat.aim(actor.x, actor.z)
    const { along, lateral, wait, wide, long, tx, tz, speed } = threat
    const margin = wide + 0.42 + Math.max(0, along) * 0.02
    if (along < -long || wait > 2.4 || Math.abs(lateral) > margin) return
    p.notice = Math.max(p.notice, 1)
    if (wait < 0.8 && speed > 3.6) p.yields = 0.5
    const down = mode === 'react' && p.floored
    const quick = speed < 3.4 ? 0.95 : p.small ? 1.15 : actor.item === 'item:phone' || actor.item === 'item:camera' ? 0.52 : 0.8
    if (wait > quick) {
      if (wait < 1.75 && speed > 4 && calm(p) && p.dodge <= 0) {
        p.dodge = 1.6
        perform(this, p, SCRIPTS.jump)
      }
      return
    }
    if (!p.small && (down || p.stiff > 0)) return
    if (!p.small && speed > SCARY && this.luck() < (speed - SCARY) * FROZEN) {
      p.stiff = 1.2
      if (calm(p)) perform(this, p, SCRIPTS.jump)
      return
    }
    const way = Math.abs(lateral) < 0.12 ? p.side : Math.sign(lateral)
    let need = margin - Math.abs(lateral) + 0.4
    let dir = way
    const free = (sign: number, far: number) => solids.open(actor.x - tz * sign * far, p.base, actor.z + tx * sign * far)
    if (!free(way, need) && free(-way, margin + Math.abs(lateral) + 0.4)) {
      dir = -way
      need = margin + Math.abs(lateral) + 0.4
    }
    leap(this, p, -tz * dir, tx * dir, Math.max(0.9, need), wait)
  }

  #sweep(p: Person, dt: number, deep: number) {
    const { threat } = this
    const { actor } = p
    const { side, fx, fz, gapX, gapZ } = threat
    if (actor.y >= threat.top) return
    const aside = p.dirX * -fz + p.dirZ * fx
    const sign = Math.abs(aside) > 0.3 ? Math.sign(aside) : Math.abs(side) > 0.1 ? Math.sign(side) : p.side
    const step = Math.min(HALF_WIDTH + SWEEP - side * sign, SWEEPING * dt) * sign
    let x = actor.x - fz * step + gapX * deep
    let z = actor.z + fx * step + gapZ * deep
    if (!goes(this, p, x, z)) {
      p.high = Math.max(p.high, VAULT)
      x = actor.x - fz * step
      z = actor.z + fx * step
      if (!goes(this, p, x, z)) return
    }
    actor.x = x
    actor.z = z
  }

  #touch(p: Person, dt: number) {
    const { threat } = this
    const { actor, mode } = p
    if (p.kept || mode === 'fly' || mode === 'swim' || Math.abs(p.base - threat.y) > 1.7) return
    const deep = threat.overlap(actor.x, actor.z, SWEEP)
    if (!deep) return
    if (mode === 'leap' && (p.small || p.air > p.wind + 0.12)) return this.#sweep(p, dt, deep)
    const { gapX, gapZ, vx, vz } = threat
    const ram = vx * gapX + vz * gapZ
    if (ram > RAM && !p.small) return struck(this, p)
    const { solids } = this
    const x = actor.x + gapX * deep
    const z = actor.z + gapZ * deep
    if (goes(this, p, x, z)) {
      actor.x = x
      actor.z = z
    } else if (mode !== 'leap' && p.dodge <= 0) {
      for (let sign = -1; sign < 2; sign += 2) {
        const sx = -gapZ * sign * p.side
        const sz = gapX * sign * p.side
        let far = SQUEEZE
        while (far > 0 && solids.open(actor.x + sx * far, p.base, actor.z + sz * far)) far -= STRIDE
        if (far > 0) continue
        leap(this, p, sx, sz, SQUEEZE, 0.2)
        p.dodge = 2
        return
      }
    }
    if (calm(p) && p.dodge <= 0) {
      p.dodge = 1.2
      perform(this, p, SCRIPTS.step)
    }
  }

  #cue(p: Person, dt: number) {
    if (!p.cue) return
    p.cueIn -= dt
    if (p.cueIn > 0) return
    const { cue, mode } = p
    p.cue = null
    const walking = mode === 'walk' || mode === 'follow'
    const cowed = cue === SCRIPTS.cowed && mode === 'react' && !p.floored && !cringing(p)
    if (cowed || (calm(p) && !(walking && cue === SCRIPTS.greet))) {
      perform(this, p, cue)
      p.aimed = p.cueAimed
      p.aimX = p.cueX
      p.aimZ = p.cueZ
    } else if (walking || mode === 'spot' || mode === 'skate' || mode === 'ride') p.actor.layer(softly(cue), 2.1)
  }

  #admire(p: Person, dt: number) {
    p.fan -= dt
    if (p.fan > 0 || p.apart < 2.9 || p.apart > 10 || this.#fans >= AUDIENCE || !calm(p) || p.cue || Math.abs(p.base - this.threat.y) > 2 || this.luck() > dt * 0.8) return
    const roll = this.luck()
    p.fan = 30 + this.luck() * 40
    this.#fans++
    p.notice = 6
    perform(this, p, p.small ? (roll < 0.5 ? SCRIPTS.hello : SCRIPTS.jive) : roll < 0.36 ? SCRIPTS.greet : roll < 0.72 ? SCRIPTS.photo : roll < 0.88 ? SCRIPTS.point : SCRIPTS.dance)
  }

  #part(p: Person, dt: number) {
    const { actor } = p
    for (let i = 0; i < this.near.length; i++) {
      const q = this.near[i]
      if (q === p || q.mode === 'fly') continue
      const dx = actor.x - q.actor.x
      if (dx > CLOSE || dx < -CLOSE) continue
      const dz = actor.z - q.actor.z
      const square = dx * dx + dz * dz
      if (square > CLOSE * CLOSE || square < 1e-6 || Math.abs(p.base - q.base) > 1.2) continue
      const size = Math.sqrt(square)
      const push = (CLOSE - size) * Math.min(1, dt * 6)
      const x = actor.x + (dx / size) * push
      const z = actor.z + (dz / size) * push
      if (p.mode === 'swim' || this.solids.open(x, p.base, z)) {
        actor.x = x
        actor.z = z
      }
    }
  }

  #foot(p: Person, dt: number) {
    const { actor, mode, home } = p
    if (mode === 'fly') return
    if (mode === 'swim') {
      const { tall } = actor.look.shape
      const sea = this.ground.water(actor.x, actor.z)
      const deep = (p.afloat ? 0.73 : 0.8) * tall
      const floor = this.ground.height(actor.x, actor.z)
      const top = sea > -50 ? sea + (sea > 0.05 ? 0 : this.tide(actor.x, actor.z, sea - floor)) : p.base + deep
      p.base += (Math.max(top - deep + 0.03 * Math.sin(this.time * 1.7 + p.id), floor) - p.base) * Math.min(1, dt * 6)
      actor.y = p.base
      actor.sunk = top - p.base
      actor.own = 'item:foam'
      const { free } = actor.puppet
      free[0] = free[2] = free[3] = free[5] = 0
      free[1] = actor.sunk + 0.02 - actor.look.heel
      free[4] = this.time * 0.35 + p.id
      return
    }
    if (actor.sunk) {
      actor.sunk = 0
      actor.own = ''
    }
    this.#lay(p, dt)
    if (mode === 'ride') {
      actor.y = p.base + p.lift
      return
    }
    const floor = mode === 'spot' || mode === 'perch' ? home!.y : this.solids.floor(actor.x, actor.z, p.base)
    p.base = Math.abs(floor - p.base) > 1.3 ? floor : p.base + (floor - p.base) * Math.min(1, dt * 13)
    actor.y = p.base + p.lift
  }

  #lay(p: Person, dt: number) {
    const { actor } = p
    const { puppet } = actor
    p.gradeIn -= dt
    if (!p.floored || p.chaired) p.gradeX = p.gradeZ = p.gradeIn = 0
    else if (p.gradeIn <= 0) {
      p.gradeIn = 0.4
      const y = p.base + 0.25
      p.gradeX = clamp((this.solids.floor(actor.x + REACH, actor.z, y) - this.solids.floor(actor.x - REACH, actor.z, y)) / (2 * REACH), -0.6, 0.6)
      p.gradeZ = clamp((this.solids.floor(actor.x, actor.z + REACH, y) - this.solids.floor(actor.x, actor.z - REACH, y)) / (2 * REACH), -0.6, 0.6)
    }
    const k = p.fresh ? 1 : Math.min(1, dt * 9)
    puppet.tiltX += (p.gradeX - puppet.tiltX) * k
    puppet.tiltZ += (p.gradeZ - puppet.tiltZ) * k
    p.fresh = false
  }

  #gaze(p: Person, dt: number) {
    const { threat } = this
    const { mode, home } = p
    p.notice -= dt
    p.peek -= dt
    if (p.apart < 13 && threat.speed > 2.2) p.notice = Math.max(p.notice, 0.4)
    if (p.notice > 0) p.actor.watch(threat.x, threat.y + 0.9, threat.z, 1)
    else if (p.peek > 0) p.actor.watch(p.peekX, p.peekY, p.peekZ, 0.9)
    else if (home?.view && mode === 'spot' && Math.sin(this.time * 0.41 + p.id * 2.3) > -0.62) p.actor.watch(home.view[0], home.view[1], home.view[2], 0.75)
    else p.actor.gaze = 0
    if (p.actor.act === ACTS.flail) p.actor.gaze = 0
  }
}
