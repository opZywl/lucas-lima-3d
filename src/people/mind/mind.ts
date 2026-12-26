import { ACTS } from '../acting/index.ts'
import type { CarState, Ground } from '../../types.ts'
import { clamp, dice, span, type Luck } from './dice.ts'
import { back, follow, gossip, run, skating, swimming, walk } from './errands.ts'
import { playing, Rally, SnowFight } from './games.ts'
import type { Scene } from './homes.ts'
import { facing, turnTo } from './moving.ts'
import { calm, News, softly } from './news.ts'
import type { Person, Town } from './person.ts'
import { perform, proceed, SCRIPTS, slide } from './scripts.ts'
import type { Solids } from './solids.ts'
import { converse, perch, resume, spot } from './stays.ts'
import { flying, launch, leap, leaping } from './stunts.ts'
import { Threat } from './threat.ts'

const TEMPO = 1.8
const SWEEP = 0.24
const RAM = 2.3
const CLOSE = 0.5
const AUDIENCE = 3
const REACH = 0.42
const AWAY = 70

export class Mind implements Town {
  readonly ground: Ground
  readonly solids: Solids
  readonly threat = new Threat()
  readonly luck: Luck
  readonly people: Person[]
  readonly near: Person[] = []
  readonly news: News
  time = 0
  beat = 0
  still = false
  thud: Town['thud'] = () => {}
  splash: Town['splash'] = () => {}
  #car: CarState
  #scenes: Scene[]
  #fans = 0
  #tick = 0
  readonly games: (Rally | SnowFight)[] = []

  constructor(ground: Ground, solids: Solids, car: CarState, people: Person[], scenes: Scene[], seed = 7) {
    this.ground = ground
    this.solids = solids
    this.people = people
    this.luck = dice(seed)
    this.#car = car
    this.#scenes = scenes
    this.news = new News(this)
    this.threat.update(car, 0)
    for (const scene of scenes) if (scene.game) this.games.push(scene.game.kind === 'snow' ? new SnowFight(scene, this) : new Rally(scene, scene.game, this))
  }

  readonly floor = (x: number, z: number, y: number) => {
    const high = this.solids.floor(x, z, y)
    return high > y - 0.5 ? high : y - 0.02
  }

  update(dt: number) {
    if (dt <= 0) return
    this.time += dt
    this.beat += dt * TEMPO
    const { threat, near } = this
    threat.update(this.#car, dt)
    near.length = 0
    this.#fans = 0
    for (const p of this.people) {
      if (p.mode === 'off') continue
      near.push(p)
      if (p.mode === 'react' && p.fan > 20) this.#fans++
    }
    for (const scene of this.#scenes) if (scene.chatty) converse(this, scene, dt)
    for (const game of this.games) game.update(dt)
    this.#tick++
    for (let i = 0; i < near.length; i++) {
      const p = near[i]
      p.owed += dt
      const d = span(p.actor.x - threat.x, p.actor.z - threat.z)
      if (d > AWAY && (this.#tick + p.id) % 3) continue
      this.#think(p, p.owed, d)
      p.owed = 0
    }
    for (const game of this.games) game.show()
  }

  #think(p: Person, dt: number, d: number) {
    const { actor } = p
    const { threat } = this
    p.oldX = actor.x
    p.oldZ = actor.z
    actor.beat = this.beat
    if (p.born < 1) p.born = Math.min(1, p.born + dt / 0.5)
    if (d < 60) this.#heed(p, dt)
    this.#cue(p, dt)
    if (threat.still > 1.2) this.#admire(p, dt, d)
    this.#act(p, dt)
    if (p.mode !== 'spot' && p.mode !== 'perch' && p.mode !== 'fly' && (d > AWAY || (this.#tick + p.id) % 3 === 0)) this.#part(p, dt * 3)
    if (d < 6) this.#touch(p)
    this.#foot(p, dt)
    this.#gaze(p, dt, d)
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
    const { threat, solids } = this
    const { mode, actor } = p
    if (threat.speed < 1.1 || mode === 'leap' || mode === 'fly' || mode === 'swim') return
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
    if (down && !p.small) return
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

  #touch(p: Person) {
    const { threat, luck } = this
    const { actor, mode } = p
    if (mode === 'fly' || mode === 'swim' || Math.abs(p.base - threat.y) > 1.7) return
    if (mode === 'leap' && (p.small || p.air > p.wind + 0.12)) return
    const deep = threat.overlap(actor.x, actor.z, SWEEP)
    if (!deep) return
    const { gapX, gapZ, vx, vz, speed } = threat
    const ram = vx * gapX + vz * gapZ
    if (ram > RAM && !p.small) {
      const lift = 4.4 + Math.min(4.2, speed * 0.21) + luck() * 0.6
      this.thud(p, clamp(0.3 + speed * 0.03, 0.3, 0.9))
      launch(this, p, vx * 0.6 + gapX * 1.8, lift, vz * 0.6 + gapZ * 1.8)
      return
    }
    actor.x += gapX * deep
    actor.z += gapZ * deep
    if (calm(p) && p.dodge <= 0) {
      p.dodge = 1.2
      perform(this, p, SCRIPTS.step)
    }
  }

  #cue(p: Person, dt: number) {
    if (!p.cue) return
    p.cueIn -= dt
    if (p.cueIn > 0) return
    const { cue, aimed, aimX, aimZ, mode } = p
    p.cue = null
    const walking = mode === 'walk' || mode === 'follow'
    if (calm(p) && !(walking && cue === SCRIPTS.greet)) {
      perform(this, p, cue)
      p.aimed = aimed
      p.aimX = aimX
      p.aimZ = aimZ
    } else if (walking || mode === 'spot' || mode === 'skate') p.actor.layer(softly(cue), 2.1)
  }

  #admire(p: Person, dt: number, d: number) {
    p.fan -= dt
    if (p.fan > 0 || d < 2.9 || d > 10 || this.#fans >= AUDIENCE || !calm(p) || p.cue || Math.abs(p.base - this.threat.y) > 2 || this.luck() > dt * 0.8) return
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
      const level = (sea > -50 ? sea : p.base + 0.72 * tall) - 0.72 * tall + 0.035 * Math.sin(this.time * 1.7 + p.id)
      p.base += (Math.max(level, this.ground.height(actor.x, actor.z)) - p.base) * Math.min(1, dt * 5)
      actor.y = p.base
      return
    }
    this.#lay(p, dt)
    const floor = mode === 'spot' || mode === 'perch' ? home!.y : this.solids.floor(actor.x, actor.z, p.base)
    p.base = Math.abs(floor - p.base) > 1.3 ? floor : p.base + (floor - p.base) * Math.min(1, dt * 13)
    actor.y = p.base + p.lift
  }

  #lay(p: Person, dt: number) {
    const { actor, home, mode } = p
    const { puppet } = actor
    const chair = home !== null && home.seat >= 0 && (mode === 'spot' || mode === 'perch')
    p.gradeIn -= dt
    if (!p.floored || chair) p.gradeX = p.gradeZ = p.gradeIn = 0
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

  #gaze(p: Person, dt: number, d: number) {
    const { threat } = this
    p.notice -= dt
    p.peek -= dt
    if (d < 13 && threat.speed > 2.2) p.notice = Math.max(p.notice, 0.4)
    if (p.notice > 0) p.actor.watch(threat.x, threat.y + 0.9, threat.z, 1)
    else if (p.peek > 0) p.actor.watch(p.peekX, p.peekY, p.peekZ, 0.9)
    else p.actor.gaze = 0
    if (p.actor.act === ACTS.flail) p.actor.gaze = 0
  }
}
