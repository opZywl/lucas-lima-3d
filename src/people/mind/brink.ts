import { GATE, SKULL, atGate } from '../../hunt/peak/plan.ts'
import { ACTS } from '../acting/index.ts'
import { REAL } from '../real.ts'
import type { Flat, Part } from '../types.ts'
import { span } from './dice.ts'
import { dash } from './errands.ts'
import type { Home } from './homes.ts'
import { calm, tell } from './news.ts'
import type { Beat, Person, Town } from './person.ts'
import { perform } from './scripts.ts'

type Act = Beat['act']

const beat = (act: Act, low: number, high = low, face = false): Beat => ({ act, low, high, face })
const { point, behold, shrink, gasp, startle, duck, chill, look, ponder, bigWave, laugh, clap, cheer, shrug, listen } = ACTS

const OMEN = [beat(look, 0.7, 1.1, true), beat(point, 2, 2.8, true), beat(startle, 0.8, 1, true), beat(chill, 1.6, 2.4, true)]
const PEER = [beat(look, 1.4, 2.2, true), beat(gasp, 0.9, 1.3, true), beat(startle, 0.8, 1, true), beat(chill, 1.6, 2.6, true)]
const TALE = [beat(point, 1.8, 2.4, true), beat(bigWave, 1.6, 2.2), beat(gasp, 0.9, 1.3)]
const HEARD = [beat(listen, 2, 2.8), beat(gasp, 1, 1.6, true), beat(chill, 1.4, 2)]
const DARED = [beat(shrug, 1.4), beat(look, 0.8, 1.2, true)]
const TEASE = [beat(point, 1.6, 2.2, true), beat(laugh, 1.2, 1.8, true)]
const SPOOK = [beat(look, 1.1, 1.6, true), beat(chill, 0.9, 1.3, true), beat(startle, 0.7, 0.9, true)]
const PROUD = [beat(cheer, 1.86, 2.4, true)]
const BRAVO = [beat(clap, 1.6, 2.4, true), beat(laugh, 1.2, 1.8, true)]
const BEHOLD = [beat(behold, 2.8, 3.6, true), beat(gasp, 0.9, 1.3, true), beat(behold, 1.5, 2.2, true), beat(chill, 1.6, 2.4, true)]
const RETREAT = [beat(gasp, 0.35, 0.5, true), beat(shrink, 2.4, 3.2, true), beat(chill, 2, 3, true), beat(look, 1.2, 2, true)]
const CLUTCH = [beat(gasp, 1.5, 2.1, true), beat(look, 1.2, 1.8, true), beat(chill, 1.8, 2.6, true)]
const HIDE = [beat(duck, 2, 2.9, true), beat(look, 1, 1.6, true), beat(chill, 1.4, 2.2, true)]
const GLAD = [beat(look, 1.2, 1.8, true), beat(chill, 1.4, 2, true)]
const HUDDLE = [beat(gasp, 1.4, 2.2, true), beat(look, 1.8, 3, true), beat(chill, 2, 3.4, true)]
const CRINGE = [beat(duck, 1.8, 2.9, true), beat(look, 1.1, 1.8, true), beat(chill, 1.6, 2.6, true)]
const DROP = [beat(duck, 2)]
const WAIT = [beat(look, 1.6, 2.8, true), beat(ponder, 2, 3.4, true)]

const OVER = 165
const EAR = 235
const CORNER = 30
const BENEATH = 30
const PAST = 6
const LOUD = 0.6
const SAFE = 13
const CLOSE = 46
const HASTY = 9
const NEAR_CAR = 16
const JOURNEY = 24
const RECOIL = 3.3
const RETIRE = 1.15
const BACKING = 1.2
const ASIDE = 0.45
const EDGE = 2.4
const REFUGE: Record<Part, Flat> = { tale: [80, -332], omen: [76, -317.4], friend: [80, -317.6], child: [82, -317.2] }
const DARE: Flat = atGate(-3.3, 2.3) as Flat

type Script = readonly Beat[]
type Stage = 'home' | 'dared' | 'out' | 'there' | 'back'

const ROLES: Record<Part, readonly (readonly [script: Script, wait: number])[]> = {
  tale: [[CLUTCH, 1], [BEHOLD, 0.5], [RETREAT, 1.1]],
  friend: [[BEHOLD, 0.8], [HIDE, 1.4]],
  child: [[RETREAT, 1.2]],
  omen: [[RETREAT, 0.7], [CLUTCH, 0.9]]
}
const STARTLED = new Set<Script | null>([PEER, OMEN, RETREAT])

const calmHome = (home: Home | undefined) => {
  const p = home?.person
  return p && p.mode === 'spot' && !p.cue && calm(p) ? p : null
}

export class Brink {
  stage: Stage = 'home'
  fled = false
  readonly #town: Town
  readonly #homes: Home[]
  readonly #folk: Home[]
  readonly #friends: Home[]
  readonly #child: Home | undefined
  readonly #start: Float32Array
  readonly #low: Uint8Array
  readonly #roles: (readonly [script: Script, wait: number])[]
  readonly #turns: Float32Array
  readonly #far: Flat[]
  #lit = false
  #quiet = REAL
  #trapped = false
  #next = 5
  #dare = 9
  #left = REAL
  #hero: Person | null = null
  readonly #hops = new Map<Person, number>()
  readonly #gone = new Set<Person>()

  constructor(town: Town, homes: Home[]) {
    this.#town = town
    this.#homes = homes
    this.#folk = homes.filter(({ part }) => part === 'tale')
    this.#friends = homes.filter(({ part }) => part === 'friend')
    this.#child = homes.find(({ part }) => part === 'child')
    this.#start = new Float32Array(homes.length)
    this.#low = new Uint8Array(homes.length)
    this.#turns = new Float32Array(homes.length)
    this.#roles = homes.map(({ part }, i) => {
      const roles = ROLES[part!]
      return roles[homes.slice(0, i).filter((home) => home.part === part).length % roles.length]
    })
    this.#far = homes.map(({ part }, i) => {
      const [x, z] = REFUGE[part!]
      return [x - (i % 3) * 1.5, z + (i % 2 ? 1.1 : -0.6)]
    })
  }

  #rest() {
    this.stage = 'home'
    this.fled = false
    this.#quiet = REAL
    this.#hero = null
    this.#hops.clear()
    this.#gone.clear()
    this.#turns.fill(0)
    this.#lit = this.#town.dread?.home ?? false
  }

  #live() {
    for (const { person } of this.#homes) if (person) return true
    return false
  }

  update(dt: number) {
    if (!this.#live()) return this.#rest()
    const { dread } = this.#town
    const loud = dread !== null && dread.heard < LOUD && span(dread.roarX - GATE.x, dread.roarZ - GATE.z) < EAR
    const afraid = loud || (dread !== null && dread.over(GATE.x, GATE.z, OVER))
    this.#quiet = afraid ? 0 : this.#quiet + dt
    if (afraid && !this.fled) this.#alarm(loud ? dread.roarX : dread!.x)
    if (this.fled) return this.#flee(dt, this.#quiet < SAFE)
    if (dread && dread.home !== this.#lit) {
      this.#lit = dread.home
      if (this.#lit) this.#awe()
    }
    this.#marvel(dt)
    this.#recoil(dt)
    this.#omen()
    this.#venture(dt)
    this.#next -= dt
    if (this.#next > 0) return
    const { luck } = this.#town
    this.#next = (dread?.home ? 3 : 4.5) + luck() * 5
    this.#gossip()
  }

  #alarm(x: number) {
    const { luck } = this.#town
    this.#trapped = x < GATE.x - CORNER
    this.fled = true
    this.stage = 'home'
    this.#hero = null
    for (let i = 0; i < this.#start.length; i++) this.#start[i] = 0.05 + luck() * 0.4
    this.#low.fill(0)
    this.#turns.fill(0)
  }

  #flee(dt: number, afraid: boolean) {
    const { luck, dread } = this.#town
    if (this.#trapped && dread?.flying && dread.x > GATE.x + PAST) {
      this.#trapped = false
      this.#low.fill(1)
      for (let i = 0; i < this.#start.length; i++) this.#start[i] = 0.1 + luck() * 0.8
    }
    let away = 0
    this.#homes.forEach((home, i) => {
      const p = home.person
      if (!p || p.mode === 'fly' || p.mode === 'leap') return
      const [x, z] = this.#far[i]
      const far = this.#trapped ? 0 : span(p.actor.x - x, p.actor.z - z)
      if (this.#start[i] > 0) {
        this.#start[i] -= dt
        away++
        if (this.#start[i] > 0) return
        p.cue = null
        if (this.#trapped) return this.#cower(p, CRINGE)
        if (!this.#low[i]) {
          this.#low[i] = 1
          this.#start[i] = 0.7 + luck() * 0.7
          return this.#cower(p, DROP)
        }
        this.#run(p, x, z, 'flee', HUDDLE)
        p.haste *= 0.86 + luck() * 0.22
        return
      }
      if (!afraid || p.mode === 'run') return
      const beneath = far <= 5 && dread !== null && dread.over(p.actor.x, p.actor.z, BENEATH)
      if (p.mode === 'react') {
        if (!beneath) return
        if (p.script === CRINGE && !p.line) return void (p.left = Math.max(p.left, 0.6))
      }
      p.cue = null
      if (far > 5) this.#run(p, x, z, 'flee', HUDDLE)
      else this.#cower(p, beneath ? CRINGE : luck() < 0.5 ? HUDDLE : WAIT)
    })
    if (!afraid && !away) {
      this.fled = false
      this.#dare = 12 + luck() * 12
      this.#next = 9
    }
  }

  #run(p: Person, x: number, z: number, style: 'flee' | 'sneak' | 'relaxed' | 'hurried' | 'jog', then: Script) {
    dash(p, x, z, style, JOURNEY, then)
    p.leg = -1
    p.tries = 0
    p.aimed = true
    p.aimX = SKULL.x
    p.aimZ = SKULL.z
  }

  #face(p: Person, script: Script, x: number = SKULL.x, z: number = SKULL.z) {
    perform(this.#town, p, script)
    p.aimed = true
    p.aimX = x
    p.aimZ = z
  }

  #cower(p: Person, script: Script) {
    const { dread } = this.#town
    if (this.#trapped && dread) this.#face(p, script, dread.flying ? dread.x : dread.roarX, dread.flying ? dread.z : dread.roarZ)
    else this.#face(p, script)
  }

  #up(p: Person, seconds: number) {
    p.lookAt(SKULL.x, SKULL.y, SKULL.z, seconds)
  }

  #awe() {
    const { luck } = this.#town
    this.#roles.forEach(([, wait], i) => (this.#turns[i] = wait + luck() * 0.3))
    this.#next = 9
    this.#dare = Math.max(this.#dare, 16)
  }

  #marvel(dt: number) {
    for (let i = 0; i < this.#turns.length; i++) {
      if (this.#turns[i] <= 0) continue
      this.#turns[i] -= dt
      const { person: p, part } = this.#homes[i]
      if (this.#turns[i] > 0 || !p || p === this.#hero || p.floored || !(calm(p) || p.mode === 'react')) continue
      const [script] = this.#roles[i]
      const turn = script === BEHOLD ? ASIDE : 0
      const dx = SKULL.x - p.actor.x
      const dz = SKULL.z - p.actor.z
      p.cue = null
      this.#face(p, script, p.actor.x + dx * Math.cos(turn) + dz * Math.sin(turn), p.actor.z + dz * Math.cos(turn) - dx * Math.sin(turn))
      this.#up(p, 9)
      if (part === 'omen') this.#gone.add(p)
    }
  }

  #recoil(dt: number) {
    for (const { person: p } of this.#homes) {
      if (!p) continue
      const act = p.mode === 'react' && STARTLED.has(p.script) ? p.script![p.line].act : null
      if (act !== startle && act !== shrink) {
        this.#hops.delete(p)
        continue
      }
      const since = this.#hops.get(p) ?? 0
      this.#hops.set(p, since + dt)
      if (act === shrink ? since > BACKING : since > 0) continue
      const dx = p.actor.x - SKULL.x
      const dz = p.actor.z - SKULL.z
      const push = (act === shrink ? RETIRE : RECOIL) / span(dx, dz)
      p.dirX = dx * push
      p.dirZ = dz * push
    }
  }

  #omen() {
    for (const { part, route, person: p } of this.#homes) {
      if (part !== 'omen' || !route || !p || p.mode !== 'walk') continue
      if (this.#gone.delete(p)) {
        route.sample(0)
        this.#run(p, route.px, route.pz, p.small ? 'jog' : 'hurried', GLAD)
        continue
      }
      if (p.dir < 0) p.dir = 1
      if (p.s < route.total - EDGE) continue
      p.dir = -1
      this.#up(p, 7)
      this.#face(p, OMEN)
      this.#gone.add(p)
    }
  }

  #gossip() {
    const { luck } = this.#town
    const crowd = this.#folk.filter((home) => calmHome(home))
    if (!crowd.length) return
    const teller = calmHome(crowd[Math.floor(luck() * crowd.length)])!
    if (luck() < 0.5) {
      const [x, z] = atGate(this.#edge(teller), -0.9)
      if (span(teller.actor.x - x, teller.actor.z - z) > 1 && this.#town.solids.roomy(x, teller.base, z, 0.34)) this.#run(teller, x, z, 'relaxed', PEER)
      else this.#face(teller, PEER)
      this.#up(teller, 9)
      return
    }
    tell(teller, TALE, 0, SKULL.x, SKULL.z)
    this.#up(teller, 2.2)
    for (const home of crowd) {
      const p = calmHome(home)
      if (p && p !== teller) tell(p, HEARD, 0.5 + luck() * 0.6, SKULL.x, SKULL.z)
    }
  }

  #edge(p: Person) {
    const side = (p.actor.x - GATE.x) * Math.cos(GATE.yaw) - (p.actor.z - GATE.z) * Math.sin(GATE.yaw)
    return Math.max(-GATE.half + 0.9, Math.min(GATE.half - 0.9, side)) + (side > 0 ? 0.2 : -0.2)
  }

  #cheer(script: Script, x: number, z: number, wait: number) {
    const { luck } = this.#town
    for (const home of this.#friends) {
      const p = calmHome(home)
      if (p) tell(p, script, wait + luck() * 0.5, x, z)
    }
  }

  #venture(dt: number) {
    const { threat, luck } = this.#town
    const child = this.#child
    const p = child?.person ?? null
    this.#left -= dt
    if (this.stage === 'home') {
      this.#dare -= dt
      if (this.#dare > 0) return
      const kid = calmHome(child)
      const danger = threat.speed > HASTY && span(threat.x - GATE.x, threat.z - GATE.z) < CLOSE
      const parked = threat.covers(DARE[0], DARE[1], 0.6)
      if (!kid || danger || parked || !this.#friends.some((home) => calmHome(home))) {
        this.#dare = 1.5
        return
      }
      this.#hero = kid
      this.stage = 'dared'
      this.#left = 2.6
      this.#cheer(TEASE, kid.actor.x, kid.actor.z, 0)
      const [friend] = this.#friends
      tell(kid, DARED, 0.8, friend.x, friend.z)
      return
    }
    if (!p || p !== this.#hero || p.mode === 'fly' || p.mode === 'leap') return this.#over()
    if (this.stage === 'dared') {
      if (this.#left > 0) return
      if (this.#town.dread?.home && luck() < 0.5) return this.#over()
      p.cue = null
      this.#run(p, DARE[0], DARE[1], 'sneak', SPOOK)
      this.#up(p, 8)
      this.stage = 'out'
      this.#left = JOURNEY
      return
    }
    for (const home of this.#friends) if (home.person && home.person.mode === 'spot') home.person.lookAt(p.actor.x, p.actor.y + 0.9, p.actor.z, 0.4)
    if (this.stage === 'out') {
      if (p.mode === 'react') {
        this.stage = 'there'
        this.#left = 6
      } else if (p.mode !== 'run' || this.#left < 0 || (threat.speed > HASTY && span(threat.x - p.actor.x, threat.z - p.actor.z) < NEAR_CAR)) this.#home(p)
      return
    }
    if (this.stage === 'there') {
      if (p.mode !== 'react' || this.#left < 0) this.#home(p)
      return
    }
    if (p.mode !== 'run') this.#over()
  }

  #home(p: Person) {
    const { x, z } = this.#child!
    this.stage = 'back'
    this.#left = 8
    this.#run(p, x, z, 'flee', PROUD)
    const [friend] = this.#friends
    p.aimX = friend.x
    p.aimZ = friend.z
    this.#cheer(BRAVO, x, z, 1.4)
  }

  #over() {
    this.stage = 'home'
    this.#hero = null
    this.#dare = 15 + this.#town.luck() * 16
  }
}
