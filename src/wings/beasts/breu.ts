import type { Prey, Quarry, Spot } from '../../hunt/pact.ts'
import LEDGES from '../data/ledges.json' with { type: 'json' }
import { TAU, clamp, damp, ease, lerp, wrapAngle } from '../math.ts'
import { BREU_BONES, BreuBody, LOW } from './breu-body.ts'
import type { Coals } from './coals.ts'
import { HEART } from './crown.ts'
import { Foresight } from './foresight.ts'
import type { Realm } from './realm.ts'
import { Snare } from './snare.ts'

export { BREU_BONES }

export type BreuAct = 'away' | 'rest' | 'creep' | 'alight' | 'watch' | 'pour' | 'leap' | 'pass' | 'climb' | 'hush' | 'fall' | 'open' | 'part' | 'escort' | 'fade' | 'snared' | 'rise' | 'soar' | 'dive'
type Scene = 'prowl' | 'pass' | 'strike' | 'escort'

const EVERY = [34, 40]
const SOON = [7, 8]
const DEPTH = 4.7
const BEHIND = 6.5
const COMING = 2.9
const RUSH = 18
const LIFTS = [0, 3.5, 7, 11]
const HOVER = 37
const FROM = [106, 84, 66]
const SWINGS = [0.2, -0.2, 0.55, -0.55, 0.95, -0.95, 1.4, -1.4]
const PULL = 13
const GLIDE = 3.4
const SPARE = 11
const HIDE = 2.3
const GONE = 420
const COURT = 440
const RIM = 84
const EAST = -Math.PI / 2

export interface Roost {
  x: number
  y: number
  z: number
  yaw: number
  floor?(x: number, z: number): number
  update?(): void
}

const track = new Float32Array(3)
const way = new Float32Array(3)
const lip = new Float32Array(3)
const wing = new Float32Array(3)

export class Breu implements Prey {
  readonly kin = 'breu'
  readonly size = 12
  readonly body: BreuBody
  readonly snare: Snare
  act: BreuAct = 'away'
  clock = 0
  wait = SOON[0]
  roost: Roost | null = null
  #realm: Realm
  #coals: Coals
  #soon: Foresight
  #ledge = -1
  #home = false
  #nx = 0
  #ny = 0
  #nz = 0
  #span = 4
  #before = -1
  #last: Scene | null = null
  #tries = 0
  #hunger = 0
  #worn = new Float32Array(LEDGES.length).fill(-1e4)
  #age = 0
  #short = false
  #turn = 0
  #seen = 0
  #along = 0
  #left = 0
  #side = 1
  #high = 8
  #low = 6
  #reach = 30
  #rush = 18
  #hx = 0
  #hz = -1
  #crest = 0
  #probe = 0
  #ox = 0
  #oz = 0
  #out = 0
  #winged = false
  #mark: Spot = { x: 0, y: 0, z: 0 }
  #target: Quarry | null = null
  #ux = 0
  #uz = -1
  #spat = 0
  #washed = false
  #spin = 0
  #wary = 0
  #drip = 0
  #hush = 0
  #was = 0
  #off: () => void
  #floor = (x: number, z: number) => this.#ground(x, z)

  constructor(realm: Realm, coals: Coals) {
    this.#realm = realm
    this.#coals = coals
    this.#soon = new Foresight(realm)
    this.body = new BreuBody(realm.field, realm.stage.bones('breu', BREU_BONES))
    this.snare = new Snare(realm, 5)
    this.body.flyer.rovers = realm.rovers
    this.body.fade = 1
    this.#off = realm.ctx.events.on('horn', () => this.#startle())
  }

  get flyer() {
    return this.body.flyer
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

  get #throne(): Roost | null {
    return this.roost ?? this.#realm.crown
  }

  get about() {
    return this.act !== 'away' && this.body.fade < 0.5
  }

  get free() {
    return this.about && this.body.standing < 0.3 && this.act !== 'snared' && this.act !== 'rise'
  }

  get idle() {
    return this.act === 'away' || this.act === 'rest' || this.act === 'part' || this.act === 'fade'
  }

  threatened(by: Spot) {
    if (!this.free || this.#wary > 0) return
    this.#wary = 2.2
    const { yaw } = this.flyer
    const side = (by.x - this.x) * Math.cos(yaw) - (by.z - this.z) * Math.sin(yaw)
    this.#spin = side > 0 ? 1 : -1
    this.#realm.tell('breu', 'dodge', this.x, this.y, this.z)
  }

  netted(seconds: number) {
    if (!this.free) return
    this.#target = null
    this.#enter('snared')
    this.snare.hold(this.flyer, seconds, this.#side)
    this.#realm.tell('breu', 'netted', this.x, this.y, this.z)
  }

  get bound() {
    return this.act === 'snared' ? this.snare.left : 0
  }

  assault(target: Quarry) {
    if (!this.idle) return false
    if (this.act === 'rest') {
      const { position } = this.#realm.ctx.camera
      if (Math.hypot(this.x - position.x, this.z - position.z) < 280) return false
      this.#leave(0)
    }
    return this.strike(target)
  }

  #enter(act: BreuAct) {
    this.act = act
    this.clock = 0
    this.flyer.haste = 1
  }

  #leave(wait = EVERY[0] + this.body.random() * EVERY[1]) {
    this.act = 'away'
    this.wait = wait
    this.#target = null
    this.#home = this.flyer.trusted = false
    this.body.fade = 1
    this.flyer.spot[1] = -1e4
  }

  #startle() {
    const { position } = this.#realm.ctx.car
    if (this.act === 'rest' && Math.hypot(this.x - position.x, this.z - position.z) < 260) this.#seen += 1.6
    if (!this.about || Math.hypot(this.x - position.x, this.z - position.z) > 85) return
    if (this.act === 'watch' && this.clock > 0.6) {
      this.body.spring(4)
      this.#seen = 99
      this.clock = Math.max(this.clock, 30)
      this.#realm.tell('breu', 'startle', this.x, this.y, this.z)
    } else if (this.act === 'escort') this.#part()
  }

  alarm(x: number, z: number, reach: number) {
    if (this.act === 'rest' && this.clock > 2 && this.about && Math.hypot(this.x - x, this.z - z) < Math.max(110, reach)) return this.#drop()
    if (!this.about || Math.hypot(this.x - x, this.z - z) > reach) return
    this.#startle()
  }

  #heading() {
    const { velocity, forward } = this.#realm.ctx.car
    const pace = Math.hypot(velocity.x, velocity.z)
    const fx = pace > 3 ? velocity.x : forward.x
    const fz = pace > 3 ? velocity.z : forward.z
    const size = Math.hypot(fx, fz) || 1
    this.#ux = fx / size
    this.#uz = fz / size
    return pace
  }

  #clear(x: number, y: number, z: number, vx: number, vy: number, vz: number, time: number, wide = 5.8, until = 1, room = 2.4) {
    const { spot, velocity } = this.flyer
    for (let i = 1; i <= 12 * until; i++) {
      const t = i / 12
      const a = (1 + 2 * t) * (1 - t) ** 2
      const b = t * (1 - t) ** 2 * time
      const c = t * t * (3 - 2 * t)
      const d = t * t * (t - 1) * time
      const px = a * spot[0] + b * velocity[0] + c * x + d * vx
      const py = a * spot[1] + b * velocity[1] + c * y + d * vy
      const pz = a * spot[2] + b * velocity[2] + c * z + d * vz
      if (this.#realm.field.hits(px, py, pz, wide, room)) return false
    }
    return true
  }

  #shown(ledge: number[]) {
    const { x, z, yaw } = this.#soon
    const col = Math.round((x + Math.sin(yaw) * BEHIND - ledge[0]) / 8) + 8
    const row = Math.round((z + Math.cos(yaw) * BEHIND - ledge[2]) / 8) + 8
    return row >= 0 && row < 17 && col >= 0 && col < 17 && ((ledge[10 + row] >> col) & 1) === 1
  }

  #gate(ledge: number[]) {
    const { train, time } = this.#realm
    return !!train && train.count > 0 && train.clear(ledge[0], ledge[2], 10, time - 10, 38)
  }

  prowl() {
    const soon = this.#soon
    const pace = soon.look()
    const { position } = this.#realm.ctx.car
    const picks: [number, number][] = []
    for (let i = 0; i < LEDGES.length; i++) {
      if (i === this.#before) continue
      const [x, y, z, yaw] = LEDGES[i]
      if (Math.abs(x - position.x) > 130 || Math.abs(z - position.z) > 130 || y - position.y < 0.8 || y - position.y > 26) continue
      let sum = 0
      let when = 0
      let most = 0
      for (let t = 2; t <= 7; t++) {
        let own = soon.sees(x, y + 1.6, z, soon.after(t), 66) * (1.24 - 0.08 * t)
        if (own && !this.#shown(LEDGES[i])) own = 0
        sum += own
        if (own > most) {
          most = own
          when = soon.after(t)
        }
      }
      const rail = LEDGES[i][9] === 1
      if (sum < (rail ? 0.8 : 1.1) || (!rail && soon.nearest(x, z, pace > 3 ? soon.after(6) : 0) < 8.5)) continue
      soon.at(when)
      const face = Math.abs(wrapAngle(Math.atan2(x - soon.x, z - soon.z) - yaw))
      if (face > 2 || (rail && !this.#gate(LEDGES[i]))) continue
      picks.push([Math.abs(face - 0.6) * 0.6 + this.body.random() * 0.9 + 2.6 * Math.max(0, 1 - (this.#age - this.#worn[i]) / 420) - sum - (rail ? 1 : 0), i])
    }
    picks.sort((p, q) => p[0] - q[0])
    for (const [, i] of picks.slice(0, 5)) {
      const pour = LEDGES[i][8]
      const winged = pour < HIDE || this.body.random() < 0.5
      if (winged ? !this.#glide(i) : !this.#creep(i)) if (pour < HIDE || !winged || !this.#creep(i)) continue
      this.#before = this.#ledge = i
      this.#worn[i] = this.#age
      this.#home = false
      this.#ox = this.#oz = 0
      this.#seen = 0
      return true
    }
    return false
  }

  #creep(best: number) {
    const [x, , z, yaw] = LEDGES[best]
    const { flyer } = this.body
    this.#ledge = best
    this.#home = false
    this.#winged = false
    this.#along = -DEPTH
    const px = x + Math.sin(yaw) * DEPTH
    const pz = z + Math.cos(yaw) * DEPTH
    flyer.place(px, this.#ground(px, pz) + LOW, pz, yaw, 0.4)
    flyer.speed = 0
    flyer.velocity.fill(0)
    this.body.settle(1)
    this.body.springs.set(3, 1)
    this.body.plant(this.#floor)
    this.body.fade = 1
    this.#enter('creep')
    return true
  }

  #glide(best: number) {
    const [x, y, z, yaw] = LEDGES[best]
    const { flyer } = this.body
    const { field } = this.#realm
    for (const lean of [0.45, -0.45, 1.05, -1.05, 0, 1.6, -1.6]) {
      const way = yaw + lean
      const s = Math.sin(way)
      const c = Math.cos(way)
      const sx = x + s * 50
      const sz = z + c * 50
      const sy = Math.max(y + 13, field.lowest(sx, sz, 6, 3))
      if (sy > y + 36) continue
      flyer.place(sx, sy, sz, way, -0.15)
      flyer.speed = 17
      flyer.velocity[0] = -s * 17
      flyer.velocity[1] = -2
      flyer.velocity[2] = -c * 17
      if (!this.#clear(x, y + LOW + 1.4, z, -Math.sin(yaw) * 3, -1, -Math.cos(yaw) * 3, GLIDE, 4.6, 0.84)) continue
      this.body.settle(0)
      this.body.fade = 1
      this.#winged = true
      this.#left = GLIDE
      this.#enter('alight')
      return true
    }
    this.flyer.spot[1] = -1e4
    return false
  }

  #ground(x: number, z: number) {
    const throne = this.#home ? this.#throne : null
    if (throne) return throne.floor ? throne.floor(x, z) : throne.y - Math.max(0, Math.hypot(x - throne.x, z - throne.z) - 1.4) * 0.5
    const [ox, oy, oz, yaw, fr, fl, hr, hl, pour] = LEDGES[Math.max(0, this.#ledge)]
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    const dx = x - ox
    const dz = z - oz
    const along = -(dx * s + dz * c)
    const out = dx * c - dz * s
    const front = lerp(fl, fr, clamp(out / 3.3 + 0.5, 0, 1))
    const rear = lerp(hl, hr, clamp(out / 2 + 0.5, 0, 1))
    if (along > 0) return oy + front * Math.min(1.5, along / 1.82)
    if (along > -1) return oy + rear * -along
    return oy + rear + (-pour - rear) * Math.min(1.25, (-along - 1) / 4.2)
  }

  #slide(goal: number, pace: number, dt: number) {
    const [x, , z, yaw] = LEDGES[this.#ledge]
    this.#along += clamp(goal - this.#along, -pace * dt, pace * dt)
    const { spot } = this.flyer
    const keep = Math.exp(-4 * dt)
    this.#ox *= keep
    this.#oz *= keep
    const px = x - Math.sin(yaw) * this.#along + this.#ox
    const pz = z - Math.cos(yaw) * this.#along + this.#oz
    this.flyer.velocity[0] = (px - spot[0]) / dt
    this.flyer.velocity[2] = (pz - spot[2]) / dt
    spot[0] = px
    spot[2] = pz
  }

  pass(roof = 27, sill = 21) {
    const { ctx, field } = this.#realm
    const { car } = ctx
    const soon = this.#soon
    const pace = soon.look()
    this.#heading()
    const { position } = car
    const bend = soon.at(COMING).yaw
    if (Math.abs(wrapAngle(soon.at(COMING + 3.4).yaw - bend)) > 0.5) return false
    const step = Math.max(pace, 0.01)
    const ux = -Math.sin(bend)
    const uz = -Math.cos(bend)
    soon.at(COMING)
    const px = soon.x
    const pz = soon.z
    let most = position.y + 8.6
    for (let d = -34; d <= 30; d += 8) {
      if (pace > 4) soon.at(COMING + d / step)
      const need = pace > 4 ? field.lowest(soon.x, soon.z, 5.4, 3) : field.lowest(px + ux * d, pz + uz * d, 5.4, 3)
      most = Math.max(most, need - Math.max(0, Math.abs(d) - 14) * 0.2)
    }
    if (most > position.y + roof - 2) return false
    this.#high = most - position.y
    this.#low = 5
    for (let d = 22; d <= 66; d += 9) this.#low = Math.max(this.#low, field.lowest(px + ux * d, pz + uz * d, 5, 2) - position.y)
    if (this.#low > sill) return false
    this.#reach = clamp((this.#low - 1.5) / 0.22, 23, 74)
    this.#rush = lerp(RUSH, 33, ease(23, 74, this.#reach))
    const full = (2 * (this.#reach - 6)) / this.#rush
    let shown = 0
    for (let t = 1; t <= full + 0.8; t += 0.6) {
      const d = 6 + (this.#reach - 6) * (1 - (1 - Math.min(1, t / full)) ** 2) + pace * t
      shown += soon.sees(px + ux * d, position.y + this.#low, pz + uz * d, COMING + t, 110) > 0 ? 0.6 : 0
    }
    if (shown < 1.1) return false
    const { flyer } = this.body
    const first = this.body.random() < 0.5 ? -1 : 1
    const rush = pace + this.#rush
    for (const lift of LIFTS) {
      const over = most + lift
      if (over > position.y + roof) break
      for (const side of [first, -first, first * 0.36, -first * 0.36]) {
        const x = position.x - this.#ux * 66 - this.#uz * side * 9
        const z = position.z - this.#uz * 66 + this.#ux * side * 9
        const y = Math.max(over + 13, field.lowest(x, z, 6, 3))
        if (y > over + 34) continue
        flyer.place(x, y, z, Math.atan2(-this.#ux, -this.#uz), -0.15)
        flyer.speed = pace + 20
        flyer.velocity[0] = this.#ux * (pace + 20)
        flyer.velocity[1] = -3
        flyer.velocity[2] = this.#uz * (pace + 20)
        if (!this.#clear(px, over, pz, ux * rush, 0.6, uz * rush, COMING, 7, 0.95, 5.2)) continue
        this.#high = over - position.y
        this.#side = Math.sign(side)
        this.body.settle(0)
        this.body.fade = 1
        this.#left = COMING
        this.#washed = false
        this.#enter('pass')
        return true
      }
    }
    flyer.spot[1] = -1e4
    return false
  }

  escort() {
    const { car } = this.#realm.ctx
    if (!car.afloat) return false
    const pace = this.#heading()
    const { position } = car
    const { flyer } = this.body
    for (const side of [1, -1]) {
      const x = position.x - this.#ux * 74 - this.#uz * side * 26
      const z = position.z - this.#uz * 74 + this.#ux * side * 26
      flyer.place(x, 13, z, Math.atan2(-this.#ux, -this.#uz))
      flyer.velocity[0] = this.#ux * (pace + 16)
      flyer.velocity[1] = -2
      flyer.velocity[2] = this.#uz * (pace + 16)
      const sx = position.x + car.velocity.x * 4 - this.#uz * side * 11
      const sz = position.z + car.velocity.z * 4 + this.#ux * side * 11
      if (this.#realm.field.hits(x, 13, z, 6, 3) || !this.#clear(sx, 4.2, sz, car.velocity.x, 0, car.velocity.z, 4)) continue
      this.#side = side
      flyer.speed = pace + 16
      this.body.settle(0)
      this.body.fade = 1
      this.#left = 0
      this.#enter('escort')
      this.#realm.tell('breu', 'escort', x, 13, z)
      return true
    }
    this.#leave(6)
    return false
  }

  strike(target: Quarry | null) {
    const { field, lanes } = this.#realm
    const soon = this.#soon
    const pace = soon.look()
    if (target) {
      this.#mark = target
      return this.#stoop(target)
    }
    for (let i = 0; i < 3; i++) {
      soon.at(4.8)
      const out = (this.body.random() < 0.5 ? -1 : 1) * (8 + this.body.random() * 8)
      const on = 22 + this.body.random() * 18 + pace * 0.4
      const s = Math.sin(soon.yaw)
      const c = Math.cos(soon.yaw)
      const x = soon.x - s * on + c * out
      const z = soon.z - c * on - s * out
      const y = field.floor(x, z)
      if (Math.abs(y - soon.y) > 9 || field.cover(x, z, 5) > 0 || lanes.locate(x, z) >= 0) continue
      this.#mark = { x, y, z }
      if (this.#stoop(null)) return true
    }
    if (this.act === 'away') this.#leave(0.06)
    return false
  }

  #stoop(target: Quarry | null) {
    const { field, ctx } = this.#realm
    const { camera } = ctx
    const soon = this.#soon
    const mark = this.#mark
    const eye = target ? camera.position : soon.at(3)
    const across = Math.atan2(mark.x - eye.x, mark.z - eye.z)
    const { flyer } = this.body
    const hidden = this.act === 'away'
    const flip = this.body.random() < 0.5 ? -1 : 1
    let tries = target ? 14 : 5
    for (let blind = target ? 0 : 1; blind < 2; blind++) {
      for (const from of FROM) {
        for (const swing of SWINGS) {
          const turn = across + swing * flip
          const ox = Math.sin(turn)
          const oz = Math.cos(turn)
          const x = mark.x + ox * from
          const z = mark.z + oz * from
          const y = Math.max(mark.y + HOVER * (0.4 + from / 176), field.lowest(x, z, 8, 5))
          if (y > mark.y + 84) continue
          if ((!target || !blind) && soon.sees(x, y, z, 1.2, 260) <= 0) continue
          if (tries-- <= 0) break
          if (hidden) {
            flyer.place(x + ox * 14, y - 2, z + oz * 14, Math.atan2(ox, oz))
            flyer.velocity[0] = -ox * 13
            flyer.velocity[1] = 0
            flyer.velocity[2] = -oz * 13
          }
          this.#ux = -ox
          this.#uz = -oz
          const [sx, sy, sz] = flyer.spot
          if (!hidden) {
            flyer.spot[0] = x
            flyer.spot[1] = y
            flyer.spot[2] = z
          }
          const fine = this.#clear(mark.x + ox * 32, mark.y + PULL, mark.z + oz * 32, -ox * 26, -5, -oz * 26, 3.8) && this.#open(mark, ox, oz)
          if (!hidden) {
            flyer.spot[0] = sx
            flyer.spot[1] = sy
            flyer.spot[2] = sz
          }
          if (!fine) continue
          this.#target = target
          this.#spat = 0
          if (hidden) {
            flyer.speed = 13
            this.body.settle(0)
            this.body.fade = 1
            this.#enter('hush')
          } else {
            lip[0] = x
            lip[1] = y
            lip[2] = z
            this.#enter('climb')
          }
          return true
        }
      }
    }
    if (hidden) this.#leave(6)
    return false
  }

  #open(mark: Spot, ox: number, oz: number) {
    const { field } = this.#realm
    for (let d = -16; d <= 80; d += 8) {
      const y = mark.y + 10 + Math.max(0, d - 14) * 0.38
      if (field.hits(mark.x - ox * d, y, mark.z - oz * d, 6.4, 4.4)) return false
    }
    return true
  }

  get striking() {
    return this.act === 'climb' || this.act === 'hush' || this.act === 'fall' || this.act === 'open'
  }

  #spring() {
    const { spot, yaw } = this.flyer
    const { field } = this.#realm
    const steep = !this.#home && LEDGES[Math.max(0, this.#ledge)][9] === 1
    for (const lean of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) {
      const s = Math.sin(yaw + lean)
      const c = Math.cos(yaw + lean)
      let clear = true
      for (let d = steep ? 9.5 : 5; d <= 34 && clear; d += 4.5) clear = !field.hits(spot[0] - s * d, spot[1] + 1.4 + (steep ? Math.min(17, 1 + d * 0.9) : Math.min(9, d * 0.55)), spot[2] - c * d, steep ? 3.4 : 4.4, 1.8)
      if (!clear) continue
      this.#out = wrapAngle(yaw + lean)
      this.flyer.release()
      this.#enter('leap')
      return true
    }
    this.#out = yaw
    return false
  }

  #part() {
    this.#target = null
    this.#short = this.act === 'escort' && this.clock < 6
    this.#home = this.flyer.trusted = false
    this.flyer.release()
    this.#enter('part')
    this.#scout()
  }

  #scout() {
    const { spot, yaw } = this.flyer
    const { field } = this.#realm
    let least = 1e9
    for (let i = 0; i < 15; i++) {
      const lean = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.27
      const way = yaw + lean + 0.12 * this.#side
      const s = Math.sin(way)
      const c = Math.cos(way)
      let shut = 0
      for (let d = 12; d <= 112 && !shut; d += 10) if (field.hits(spot[0] - s * d, spot[1] + d * 0.4, spot[2] - c * d, 6.2, 3)) shut = 124 - d
      const cost = Math.abs(lean) * 11 + shut
      if (cost >= least) continue
      least = cost
      this.#out = way
    }
    this.#probe = 0.45
  }

  #flee(dt: number, pace: number) {
    const { flyer } = this.body
    const { spot } = flyer
    this.#probe -= dt
    if (this.#probe < 0) this.#scout()
    flyer.steer(spot[0] - Math.sin(this.#out) * 60, spot[1] + 25, spot[2] - Math.cos(this.#out) * 60, pace, dt)
  }

  #choose() {
    const { car } = this.#realm.ctx
    const ships = this.#realm.fleet?.quarries
    if (ships) {
      for (const ship of ships) {
        if (ship.sound && Math.hypot(ship.x - car.position.x, ship.z - car.position.z) < 230 && this.body.random() < 0.6 && this.strike(ship)) return
      }
    }
    const open: Scene[] = car.afloat ? ['pass', 'escort', 'strike', 'prowl', 'escort'] : ['prowl', 'pass', 'prowl', 'strike']
    if (this.#tries === 0) this.#turn = Math.floor(this.body.random() * open.length)
    let scene = open[(this.#turn + this.#tries) % open.length]
    if (scene === this.#last && this.#tries < open.length) scene = open[(this.#turn + ++this.#tries) % open.length]
    const done = scene === 'prowl' ? this.prowl() : scene === 'pass' ? (this.#hunger > 24 ? this.pass() : this.pass(18, 12)) : scene === 'escort' ? this.escort() : this.strike(null)
    if (done) {
      this.#last = scene
      this.#tries = 0
      this.#hunger = 0
      return
    }
    this.act = 'away'
    this.#tries = (this.#tries + 1) % (open.length + 2)
    this.wait = this.#tries ? 0.06 : 1.6
    this.#hunger += this.wait
  }

  update(dt: number) {
    const { body } = this
    const { flyer } = body
    const { ctx } = this.#realm
    const { car } = ctx
    const dark = this.#realm.dark
    if (dark > 0.5 && this.#was <= 0.5) this.wait = Math.min(this.wait, SOON[0] + body.random() * SOON[1])
    this.#was = dark
    this.clock += dt
    this.#age += dt
    this.#wary = Math.max(0, this.#wary - dt)
    if (this.act === 'away') {
      const throne = this.#throne
      const off = throne ? Math.hypot(throne.x - car.position.x, throne.z - car.position.z) : 1e9
      const near = off < (dark > 0.5 ? COURT : 640)
      if (dark > 0.5 || near) this.wait -= dt
      if (this.wait < 0) {
        if (near && this.#called(throne!, off, dark)) this.#doze(throne!)
        else if (dark > 0.5) this.#choose()
      }
      if (this.act === 'away') return
    }
    body.easy()
    const { spot } = flyer
    const gap = Math.hypot(car.position.x - spot[0], car.position.y - spot[1], car.position.z - spot[2])
    if (gap > (this.act === 'rest' ? 900 : GONE)) return this.#leave()
    if (this.#spin) {
      const share = (2.2 - this.#wary) / 0.85
      body.spin = this.#spin * ease(0, 1, share) * TAU
      if (share >= 1) {
        this.#spin = 0
        body.spin = 0
      }
    }
    body.far = ease(12, 48, this.#realm.away(spot[0], spot[1], spot[2]))
    if (this.act !== 'snared') this.snare.update(flyer, dt)
    this.#play(dt, gap)
    if ((this.act as BreuAct) === 'away') return
    if (this.act === 'rest' ? (dark > 0.5 || car.afloat) && gap > 130 && gap < 400 && this.#seen < 9 : gap < (this.#home || this.act === 'dive' ? 400 : 90) && this.act !== 'part') this.#realm.heed(spot[0], spot[1] + 2.4, spot[2])
    body.update(dt)
    if (body.beat && gap < 130 && this.act !== 'hush') this.#realm.sound('soft', spot[0], spot[1], spot[2], 0.75 * body.beat, 0.34, 22)
  }

  #play(dt: number, gap: number) {
    const { body, clock } = this
    const { flyer, wish } = body
    const { ctx, field, mist } = this.#realm
    const { car } = ctx
    const { position, velocity } = car
    const { spot } = flyer
    switch (this.act) {
      case 'rest': {
        const bold = car.afloat || this.#realm.dark > 0.5
        if (!this.#throne || (gap > COURT + 60 && this.#realm.dark > 0.5)) return this.#leave(1 + body.random() * 2)
        this.#sway()
        const awake = gap < 390
        const flat = Math.hypot(spot[0] - position.x, spot[2] - position.z) || 1
        const coming = (velocity.x * (spot[0] - position.x) + velocity.z * (spot[2] - position.z)) / flat
        const mark = 176 + 7.4 * coming
        const due = coming > 3 ? flat < mark : this.#seen > 5.4
        if (awake && !this.#realm.hidden(spot[0], spot[1], spot[2], 2)) {
          if (this.#seen < 1 && this.#seen + dt >= 1) this.#realm.tell('breu', 'crown', spot[0], spot[1], spot[2])
          this.#seen += dt
        }
        const keen = !bold ? 0 : coming > 3 ? ease(mark + 14 + coming * 3, mark + 6 + coming, flat) : ease(2.4, 4.6, this.#seen)
        Object.assign(wish, { stand: 1, power: 0, crouch: awake ? lerp(0.96, 1.16, keen) : 1.22, droop: awake ? lerp(0.6, 0.95, keen) : 1.15, lids: awake ? 0.06 : 1, tilt: awake ? Math.sin(clock * 0.5) * 0.22 * (1 - keen) : 0, hunt: keen, heat: keen * 0.55 })
        if (awake) body.look(position.x, position.y, position.z, dt, 1.8)
        else body.ahead(dt, 0.5, -0.5, 1)
        body.fade = Math.max(0, body.fade - dt * 1.4)
        body.walk(dt, this.#floor)
        if (bold && clock > 3 && due && this.#seen > 1.2) this.#drop()
        break
      }
      case 'creep': {
        body.fade = Math.max(0, body.fade - dt * 2.4)
        this.#slide(0, lerp(3.4, 1.7, ease(-DEPTH, 0, this.#along)), dt)
        Object.assign(wish, { stand: 1, power: 0, crouch: 0.95, droop: 0.7, lids: 0.12, hunt: 0 })
        body.look(position.x, position.y + 0.8, position.z, dt, 6)
        body.walk(dt, this.#floor, 1.15)
        if (this.#along > -0.02) {
          this.#enter('watch')
          this.#realm.tell('breu', 'prowl', spot[0], spot[1], spot[2])
        }
        break
      }
      case 'alight': {
        body.fade = Math.max(0, body.fade - dt * 1.5)
        this.#left -= dt
        const left = this.#left
        const [x, y, z, yaw] = LEDGES[this.#ledge]
        flyer.swoop(x, y + LOW + 0.3, z, -Math.sin(yaw) * 2.4, -1.4, -Math.cos(yaw) * 2.4, left, dt, 44)
        const brake = ease(1.5, 0.75, left)
        Object.assign(wish, { power: lerp(0.12, 1.15, brake), pace: 1.1, flare: brake * ease(0.05, 0.4, left), stand: left < 0.26 ? 1 : 0, crouch: 1.1, lids: 0.05 })
        body.look(position.x, position.y + 0.8, position.z, dt, 5, ease(2.6, 1.2, left))
        if (left > 0.02) break
        this.#along = clamp(-(spot[0] - x) * Math.sin(yaw) - (spot[2] - z) * Math.cos(yaw), -1, 1)
        this.#ox = spot[0] - x + Math.sin(yaw) * this.#along
        this.#oz = spot[2] - z + Math.cos(yaw) * this.#along
        body.plant(this.#floor)
        body.spring(5)
        for (let i = 0; i < 6; i++) mist.puff(spot[0] + Math.cos(i * 1.05) * 2.4, y + 0.2, spot[2] + Math.sin(i * 1.05) * 2.4, Math.cos(i * 1.05) * 3, 1, Math.sin(i * 1.05) * 3, 0.9, 0.9)
        this.#realm.sound('thump', spot[0], spot[1], spot[2], 0.7, 0.4, 34)
        this.#enter('watch')
        this.#realm.tell('breu', 'prowl', spot[0], spot[1], spot[2])
        break
      }
      case 'watch': {
        const still = Math.abs(car.speed) < 2
        if (gap < 60 && !this.#realm.hidden(spot[0], spot[1], spot[2], 4)) this.#seen += dt
        const [, , , yaw] = LEDGES[this.#ledge]
        const want = clamp(wrapAngle(Math.atan2(spot[0] - position.x, spot[2] - position.z) - yaw), -0.42, 0.42)
        flyer.turning += (clamp(wrapAngle(yaw + want - flyer.yaw) * 1.4, -0.5, 0.5) - flyer.turning) * damp(4, dt)
        flyer.yaw = wrapAngle(flyer.yaw + flyer.turning * dt)
        const close = ease(34, 15, gap)
        this.#slide(0.35 * close + Math.sin(clock * 0.8) * 0.16, 0.7, dt)
        const blink = this.#seen > 1.7 && this.#seen < 2.7 ? 1 : 0.1
        Object.assign(wish, { stand: 1, power: 0, crouch: 1 + close * 0.2, droop: 0.72 + close * 0.35, lids: blink, tilt: Math.sin(clock * 0.7) * 0.2 * (1 - close), hunt: this.#seen > 40 || (close > 0.6 && !still) ? 1 : 0, heat: this.#seen > 40 ? 1 : close * 0.5 })
        body.look(position.x, position.y + 0.7, position.z, dt, 7)
        body.walk(dt, this.#floor)
        const past = (position.x - spot[0]) * -Math.sin(yaw) + (position.z - spot[2]) * -Math.cos(yaw) < 2
        const rail = LEDGES[this.#ledge][9] === 1
        if (clock > (rail ? 0.7 : 1.2) && (gap < (rail ? 21 : 11.5) || past || this.#seen > (still ? 11 : 5.2) || clock > 17 || gap > 105)) {
          if (!(this.#winged || (rail && body.random() < 0.65)) || !this.#spring()) this.#enter(LEDGES[this.#ledge][8] >= HIDE ? 'pour' : 'leap')
        }
        break
      }
      case 'pour': {
        Object.assign(wish, { stand: 1, power: 0, crouch: 1.3, droop: 0.2, lids: 0.05, hunt: 1, heat: 0.4 })
        this.#slide(-DEPTH - 0.6, 0.9 + clock * 4.4, dt)
        body.look(position.x, position.y + 0.8, position.z, dt, 8)
        body.walk(dt, this.#floor, 1.7)
        if (this.#along < -3) body.fade = Math.min(1, body.fade + dt * 2.6)
        if (body.fade >= 1) this.#leave()
        else if (clock > 5) this.#leave()
        break
      }
      case 'leap': {
        if (clock < 0.5) {
          if (this.#home) this.#sway()
          const swing = clamp(wrapAngle(this.#out - flyer.yaw) * 5, -1.6, 1.6)
          flyer.turning += (swing - flyer.turning) * damp(9, dt)
          flyer.yaw = wrapAngle(flyer.yaw + flyer.turning * dt)
          Object.assign(wish, { stand: 1, power: 0, crouch: 1.3 * ease(0, 0.4, clock), hunt: 1, droop: 0.4 })
          body.ahead(dt, 0, 0.2)
          body.walk(dt, this.#floor)
          break
        }
        if (body.wish.stand === 0 && clock < 0.5 + dt) body.spring(-9)
        const s = Math.sin(flyer.yaw)
        const c = Math.cos(flyer.yaw)
        const t = clock - 0.5
        const steep = !this.#home && LEDGES[Math.max(0, this.#ledge)][9] === 1
        const out = steep ? Math.min(13, 4 + t * 9) : Math.min(15, 5 + t * 11)
        const lift = (steep ? 13 : 8) - t * 3
        flyer.join(spot[0] - s * out * 0.4, spot[1] + lift * 0.4, spot[2] - c * out * 0.4, -s * out, lift, -c * out, flyer.yaw, dt, 1.2)
        Object.assign(wish, { stand: 0, power: 1.15, hunt: 1 })
        body.ahead(dt)
        if (t > 1.3) {
          flyer.release()
          if (this.#home) this.#enter('soar')
          else this.#part()
        }
        break
      }
      case 'soar': {
        const throne = this.#throne
        const out = throne ? Math.hypot(spot[0] - throne.x, spot[2] - throne.z) : RIM
        flyer.trusted = out < RIM && clock < 12
        if (!flyer.trusted) {
          this.#home = false
          if (!this.#dive()) this.#part()
          break
        }
        flyer.steer(spot[0] - Math.sin(this.#out) * 40, throne!.y + lerp(2, -this.#low, ease(18, RIM, out)), spot[2] - Math.cos(this.#out) * 40, 28, dt)
        Object.assign(wish, { stand: 0, power: 0.22, hunt: 1, heat: 0.55, lids: 0.05 })
        body.look(position.x, position.y, position.z, dt, 5, 0.9)
        break
      }
      case 'dive': {
        this.#left -= dt
        const left = this.#left
        if (left <= 0) {
          this.#wash()
          this.#part()
          break
        }
        const lean = this.#side * lerp(0.8, 5, ease(0, 1.8, left))
        const tx = position.x + velocity.x * left - this.#uz * lean
        const tz = position.z + velocity.z * left + this.#ux * lean
        const ty = position.y + this.#high + Math.max(0, velocity.y) * left
        this.#probe -= dt
        if (this.#probe < 0) {
          this.#probe = 0.2
          if (Math.hypot(tx - HEART.x, tz - HEART.z) < 92 || !this.#clear(tx, ty, tz, this.#ux * this.#rush, 0.4, this.#uz * this.#rush, left, 4.6, 1, 2.6)) {
            this.#part()
            break
          }
        }
        flyer.swoop(tx, ty, tz, this.#ux * this.#rush, 0.4, this.#uz * this.#rush, left, dt, 60)
        const wide = ease(1.15, 0.4, left)
        Object.assign(wish, { stand: 0, power: lerp(0.05, 0.3, wide), tuck: lerp(ease(0, 0.7, clock) * 0.85, 0, wide), flare: wide * 0.2, hunt: 1, heat: 0.55 + wide * 0.45, lids: 0.05 })
        body.look(position.x, position.y + 0.8, position.z, dt, 7, 0.9)
        break
      }
      case 'pass': {
        body.fade = Math.max(0, body.fade - dt * 1.6)
        this.#left -= dt
        const left = this.#left
        this.#heading()
        if (left > 0) {
          const lean = this.#side * lerp(1.5, 6, ease(0, COMING, left))
          flyer.swoop(position.x + velocity.x * left - this.#uz * lean, position.y + this.#high + Math.max(0, velocity.y) * left, position.z + velocity.z * left + this.#ux * lean, velocity.x + this.#ux * this.#rush, 0.6, velocity.z + this.#uz * this.#rush, left, dt, 62)
          Object.assign(wish, { power: left > 1.5 ? 0.9 : 0.1, hunt: 1, heat: 0.7, lids: 0.05 })
          if (left < 0.75) body.look(position.x, position.y, position.z, dt, 7, 0.85)
          else body.ahead(dt)
          break
        }
        if (!this.#washed) {
          this.#washed = true
          this.#hx = this.#ux
          this.#hz = this.#uz
          this.#crest = spot[1]
          this.#wash()
        }
        const t = -left
        const swing = clamp(wrapAngle(Math.atan2(this.#ux, this.#uz) - Math.atan2(this.#hx, this.#hz)), -0.55 * dt, 0.55 * dt)
        const c = Math.cos(swing)
        const s = Math.sin(swing)
        const hx = this.#hx * c + this.#hz * s
        this.#hz = this.#hz * c - this.#hx * s
        this.#hx = hx
        const full = (2 * (this.#reach - 6)) / this.#rush
        const k = Math.min(1, t / full)
        const along = 6 + (this.#reach - 6) * (1 - (1 - k) ** 2) + Math.max(0, t - full) * 4
        const gain = k < 1 ? this.#rush * (1 - k) + 1 : 4
        this.#probe = (this.#probe + 11) % 60
        const ahead = 4 + this.#probe
        this.#crest = Math.max(this.#crest - 5 * dt, field.lowest(spot[0] + this.#hx * ahead, spot[2] + this.#hz * ahead, 5.6, 3), position.y + 4.6)
        if (this.#crest > spot[1] + 13) return this.#part()
        const lean = this.#side * 1.5 * (1 - 2.2 * k)
        const pace = Math.hypot(velocity.x, velocity.z) + gain
        flyer.haste = 1.6
        flyer.join(position.x + this.#hx * along - this.#hz * lean, this.#crest, position.z + this.#hz * along + this.#hx * lean, this.#hx * pace, clamp((this.#crest - spot[1]) * 1.7, -7, 17), this.#hz * pace, flyer.yaw, dt, 0.85)
        const back = ease(0.55, 0.8, k)
        Object.assign(wish, { power: 1.1, hunt: 1, heat: 0.5 + back, lids: 0.05 })
        if (back > 0.05 || t < 0.5) body.look(position.x, position.y + 0.8, position.z, dt, 5, 0.9)
        else body.ahead(dt)
        if (t > full + 0.9) this.#part()
        break
      }
      case 'climb': {
        flyer.steer(lip[0], lip[1], lip[2], 24, dt)
        Object.assign(wish, { power: 1.1, hunt: 0.6, heat: 0.4 })
        body.look(this.#mark.x, this.#mark.y, this.#mark.z, dt, 3, 0.7)
        const far = Math.hypot(lip[0] - spot[0], lip[1] - spot[1], lip[2] - spot[2])
        if (far < 16) this.#enter('hush')
        else if (clock > 14 || (this.#target && !this.#target.sound)) this.#part()
        break
      }
      case 'hush': {
        body.fade = Math.max(0, body.fade - dt * 1.1)
        const mark = this.#aim(2.4)
        const dx = mark.x - spot[0]
        const dz = mark.z - spot[2]
        const flat = Math.hypot(dx, dz) || 1
        const k = ease(0, 1.25, clock)
        const pace = lerp(13, 9, k)
        flyer.join(spot[0] + (dx / flat) * pace * 0.3, spot[1] + lerp(0.8, -0.6, k) * 0.3, spot[2] + (dz / flat) * pace * 0.3, (dx / flat) * pace, lerp(2.4, -1.5, k), (dz / flat) * pace, Math.atan2(-dx, -dz), dt, 0.8)
        Object.assign(wish, { power: 0, hunt: 1, heat: k * 1.2, flare: 0.3 * (1 - k), lids: 0.05, lean: -0.1 * k })
        body.look(mark.x, mark.y, mark.z, dt, 5)
        this.#drip -= dt
        if (this.#drip < 0 && k > 0.35) {
          this.#drip = 0.1
          body.mouth(lip)
          mist.spark(lip[0], lip[1], lip[2], flyer.velocity[0] * 0.5, -1.5, flyer.velocity[2] * 0.5, 0.5, 1.2, 0, 5)
        }
        if (this.#hush <= 0) this.#realm.tell('breu', 'hush', spot[0], spot[1], spot[2])
        this.#hush = 1
        if (clock > 1.25) {
          this.#ux = dx / flat
          this.#uz = dz / flat
          this.#left = clamp(Math.hypot(flat - 32, spot[1] - mark.y - PULL) / 30, 1.9, 4.2)
          this.#enter('fall')
          this.#hush = 0
        }
        break
      }
      case 'fall': {
        this.#left -= dt
        const left = this.#left
        const mark = this.#aim(Math.max(0, left) + 0.9)
        const mast = this.#target ? this.#target.mast * 0.5 : 0
        flyer.haste = 1.6
        flyer.swoop(mark.x - this.#ux * 32, mark.y + PULL + mast, mark.z - this.#uz * 32, this.#ux * 26, -4.5, this.#uz * 26, left, dt, 64)
        Object.assign(wish, { power: 0, tuck: left > 0.42 ? 1 : 0, flare: left < 0.34 ? 0.8 : 0, hunt: 1, heat: lerp(2.8, 1.2, ease(0.1, 2, left)), lids: 0.02, jaw: left < 0.12 ? 0.8 : 0 })
        body.look(mark.x, mark.y, mark.z, dt, 9)
        this.#drip -= dt
        if (this.#drip < 0) {
          this.#drip = 0.035
          body.mouth(lip)
          const wide = this.body.random() - 0.5
          mist.spark(lip[0], lip[1], lip[2], flyer.velocity[0] * 0.18 + wide * 2, flyer.velocity[1] * 0.18 + 0.6, flyer.velocity[2] * 0.18 - wide * 2, 0.62, 1.1, 0, 0.6)
        }
        if (left <= 0.02) {
          this.#enter('open')
          this.#realm.sound('thump', spot[0], spot[1], spot[2], 1, 0.42, 50)
          this.#realm.tell('breu', 'strike', spot[0], spot[1], spot[2])
        }
        break
      }
      case 'open': {
        const goal = this.#aim(1)
        const mast = this.#target ? this.#target.mast : 0
        while (this.#spat < 3 && clock > 0.04 + this.#spat * 0.22) this.#spit()
        flyer.haste = 1.5
        const over = goal.y + mast + 9
        const left = Math.max(0.35, 1.5 - clock)
        if (clock < 1.4) flyer.swoop(goal.x + this.#ux * 20, over, goal.z + this.#uz * 20, this.#ux * 24, 7, this.#uz * 24, left, dt, 52)
        else flyer.join(spot[0] + this.#ux * 8, spot[1] + 3, spot[2] + this.#uz * 8, this.#ux * 24, 9, this.#uz * 24, flyer.yaw, dt)
        Object.assign(wish, { power: clock > 0.5 ? 1.15 : 0.2, flare: clock < 0.5 ? 1 : 0, hunt: 1, heat: clock < 0.75 ? 2.8 : 0.8, jaw: clock < 0.7 ? 1 : 0, lids: 0.03 })
        if (clock < 0.8) body.look(goal.x, goal.y, goal.z, dt, 9)
        else body.ahead(dt)
        if (clock > 1.9) this.#part()
        break
      }
      case 'escort': {
        this.#ride(dt, gap)
        break
      }
      case 'part': {
        flyer.haste = 1.25
        this.#flee(dt, 26)
        Object.assign(wish, { power: 1.05, hunt: ease(4, 1, clock), heat: 0.3 })
        body.ahead(dt)
        if (clock > 4.2 || (clock > 2.4 && gap > 130)) {
          if (this.#throne && gap > 380) this.#leave()
          else this.#enter('fade')
        }
        break
      }
      case 'fade': {
        this.#flee(dt, 24)
        Object.assign(wish, { power: 0.9 })
        body.ahead(dt)
        body.fade = ease(0, 2.2, clock)
        if (body.fade >= 1) this.#leave(this.#short ? 12 : undefined)
        break
      }
      case 'snared': {
        const torn = this.snare.update(flyer, dt)
        Object.assign(wish, { power: 0.3 + Math.abs(Math.sin(clock * 7)) * 0.4, tuck: 0.85, hunt: 1, heat: 0.8 + Math.sin(clock * 6) * 0.5, jaw: Math.max(0, Math.sin(clock * 5)), pace: 2.4 })
        body.look(position.x, position.y + 1, position.z, dt, 6)
        if (torn) {
          this.#enter('rise')
          this.#realm.tell('breu', 'loose', spot[0], spot[1], spot[2])
        }
        break
      }
      case 'rise': {
        const s = Math.sin(flyer.yaw)
        const c = Math.cos(flyer.yaw)
        const out = Math.min(16, 3 + clock * 7)
        const lift = 10 - Math.min(5, clock * 3)
        flyer.join(spot[0] - s * out * 0.4, spot[1] + lift * 0.4, spot[2] - c * out * 0.4, -s * out, lift, -c * out, flyer.yaw, dt, 1)
        Object.assign(wish, { power: 1.25, hunt: 1, heat: 1.5, pace: 1.35 })
        body.ahead(dt, 0, 0.25)
        if (clock > 1.8) this.#part()
        break
      }
    }
  }

  #aim(time: number): Spot {
    const target = this.#target
    if (!target) return this.#mark
    way[0] = target.x + target.vx * time
    way[1] = target.y
    way[2] = target.z + target.vz * time
    aimed.x = way[0]
    aimed.y = way[1]
    aimed.z = way[2]
    return aimed
  }

  #spit() {
    const i = this.#spat++
    const time = 0.95 + i * 0.1
    const mark = this.#aim(time)
    const wide = this.#target ? this.#target.radius * 0.45 : 3.6
    const shift = (i - 1) * wide
    this.body.mouth(lip)
    let x = mark.x + this.#ux * shift + this.#uz * (i - 1) * 0.7
    let z = mark.z + this.#uz * shift - this.#ux * (i - 1) * 0.7
    const { position, velocity } = this.#realm.ctx.car
    const dx = x - position.x - velocity.x * time
    const dz = z - position.z - velocity.z * time
    const near = Math.hypot(dx, dz) || 1
    if (near < SPARE) {
      x += (dx / near) * (SPARE - near)
      z += (dz / near) * (SPARE - near)
    }
    this.#coals.lob(lip[0], lip[1], lip[2], x, mark.y + (this.#target ? 1.4 : 0), z, time, 1.25 + (i === 1 ? 0.3 : 0), 1, this.#target)
  }

  #wash() {
    const { ctx, mist, calm, joined, field } = this.#realm
    const { car } = ctx
    const { position, velocity } = car
    const wet = car.afloat
    const floor = field.floor(position.x, position.z)
    const count = calm ? 6 : 14
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1
      const along = (i / count) * 15
      const wide = 2.8 + (i % 4) * 0.8
      const x = position.x + this.#ux * along - this.#uz * side * wide + velocity.x * 0.15
      const z = position.z + this.#uz * along + this.#ux * side * wide + velocity.z * 0.15
      mist.puff(x, floor + 0.2, z, velocity.x * 0.9 - this.#uz * side * 5.5 + this.#ux * 6, 0.9, velocity.z * 0.9 + this.#ux * side * 5.5 + this.#uz * 6, 0.5 + this.body.random() * 0.55, 0.7 + this.body.random() * 0.35, along * 0.03)
      if (wet && i % 2) mist.drop(x, 0.4, z, velocity.x + this.#ux * 4, 3.4, velocity.z + this.#uz * 4, 0.3, 0.9)
      if (i % 3 === 0) mist.dust(x, position.y + 2 + this.body.random() * 3, z, velocity.x * 0.8, -0.6, velocity.z * 0.8, 0.13, 1.8)
    }
    const { spot } = this.flyer
    this.#realm.sound('thump', spot[0], spot[1], spot[2], 0.95, 0.34, 40)
    this.#realm.sound('soft', position.x, position.y + 3, position.z, 0.9, 0.42, 20)
    if (!calm) joined?.rig.kick(0.5)
    joined?.physics?.dynamics?.blast({ x: position.x + this.#ux * 4, y: position.y, z: position.z + this.#uz * 4 }, 7, 1.5)
    const hull = (joined as any)?.vehicle?.body
    if (hull && !(joined as any).vehicle.ride) {
      const v = hull.angvel()
      hull.setAngvel({ x: v.x + this.#ux * this.#side * 0.9, y: v.y + this.#side * 0.12, z: v.z + this.#uz * this.#side * 0.9 }, true)
    }
    this.#realm.tell('breu', 'pass', spot[0], spot[1], spot[2])
  }

  #ride(dt: number, gap: number) {
    const { body, clock } = this
    const { flyer, wish } = body
    const { ctx, field, mist } = this.#realm
    const { car } = ctx
    const { position, velocity } = car
    const { spot } = flyer
    const pace = this.#heading()
    body.fade = Math.max(0, body.fade - dt * 1.4)
    const side = this.#side
    const sway = Math.sin(clock * 0.8) * 1.3
    const near = clock > 7 && clock < 11.5 ? 8.8 : 11.2
    track[0] = position.x - this.#uz * side * (near + sway) + this.#ux * (12.5 + Math.sin(clock * 0.5) * 2)
    track[1] = Math.max(position.y, 0) + 3.4 + Math.sin(clock * 1.1) * 0.5
    track[2] = position.z + this.#ux * side * (near + sway) + this.#uz * (12.5 + Math.sin(clock * 0.5) * 2)
    const drift = Math.min(1, clock / 4)
    if (clock < 3.6) flyer.swoop(track[0] + velocity.x * (4 - clock), track[1], track[2] + velocity.z * (4 - clock), velocity.x, 0, velocity.z, 4 - clock, dt, 38)
    else flyer.join(track[0], track[1], track[2], velocity.x, 0, velocity.z, Math.atan2(-this.#ux, -this.#uz), dt, 0.75)
    const dip = clock > 4 ? Math.max(0, Math.sin(clock * 0.62 - 1)) * 0.42 : 0
    body.bank = side * dip * drift
    Object.assign(wish, { power: dip > 0.1 ? 0.12 : 0.62 + Math.min(0.4, pace * 0.012), hunt: clock > 10.8 ? 1 : 0, heat: clock > 10.8 ? 0.8 : 0.2, lids: clock > 8.6 && clock < 9.7 ? 1 : 0.1 })
    if (clock > 6 && clock < 12) body.look(position.x, position.y + 0.8, position.z, dt, 3.6)
    else body.ahead(dt)
    this.#drip -= dt
    if (this.#drip < 0 && gap < 90) {
      this.#drip = 0.055
      for (const own of [1, -1]) {
        body.tip(own, wing)
        if (wing[1] > 0.75 || field.floor(wing[0], wing[2]) > 0.05) continue
        mist.ring(wing[0], 0, wing[2], 0.25, 1.9, 1.1)
        mist.drop(wing[0], 0.2, wing[2], velocity.x * 0.5, 2.6, velocity.z * 0.5, 0.22, 0.7)
      }
    }
    let shut = !car.afloat || pace > 27
    for (const t of [0.6, 1.2, 1.9]) if (!shut && field.hits(spot[0] + flyer.velocity[0] * t, spot[1] + 0.8, spot[2] + flyer.velocity[2] * t, 5.4, 2.2)) shut = true
    if (shut || clock > 15.5) {
      body.bank = 0
      this.#part()
    }
  }

  #called(throne: Roost, off: number, dark: number) {
    if (off < 240 && !this.#realm.hidden(throne.x, throne.y + 2, throne.z, 9)) return false
    if (dark < 0.5) return true
    const { position, velocity } = this.#realm.ctx.car
    return (velocity.x * (throne.x - position.x) + velocity.z * (throne.z - position.z)) / Math.max(off, 1) > -4
  }

  #doze(throne: Roost) {
    const { flyer } = this.body
    throne.update?.()
    this.#home = true
    this.#seen = 0
    this.#nx = throne.x
    this.#ny = throne.y
    this.#nz = throne.z
    flyer.trusted = false
    flyer.place(throne.x, throne.y + LOW, throne.z, throne.yaw)
    flyer.speed = 0
    flyer.velocity.fill(0)
    this.body.settle(1)
    this.body.springs.set(3, 1.18)
    this.#enter('rest')
    this.body.plant(this.#floor)
    this.body.fade = 1
  }

  #sway() {
    const throne = this.#throne!
    throne.update?.()
    this.body.carry(throne.x - this.#nx, throne.y - this.#ny, throne.z - this.#nz)
    this.#nx = throne.x
    this.#ny = throne.y
    this.#nz = throne.z
  }

  #drop() {
    const { position } = this.#realm.ctx.car
    const lean = clamp(wrapAngle(Math.atan2(this.x - position.x, this.z - position.z) - EAST), -1.3, 0.87)
    this.#out = wrapAngle(EAST + lean)
    this.#low = lean > -0.85 ? 30 : 14
    this.flyer.release()
    this.#enter('leap')
  }

  #dive() {
    const { field, ctx } = this.#realm
    const { position } = ctx.car
    const { spot } = this.flyer
    const soon = this.#soon
    let least = 30
    soon.look()
    for (let t = 2.6; t <= 6.2; t += 0.4) {
      soon.at(t)
      const { x, z } = soon
      const dx = x - spot[0]
      const dz = z - spot[2]
      const flat = Math.hypot(dx, dz)
      const fall = spot[1] - position.y
      const cost = Math.abs(Math.hypot(flat, fall) / t - 34) + Math.max(0, fall / flat - 0.6) * 20
      if (cost > least || flat < 20 * t || fall > flat * 1.15 || Math.hypot(x - HEART.x, z - HEART.z) < 100) continue
      const ux = dx / flat
      const uz = dz / flat
      let high = 8.6
      for (let d = -16; d <= 32; d += 8) high = Math.max(high, field.lowest(x + ux * d, z + uz * d, 5.4, 3) - position.y - Math.max(0, Math.abs(d) - 12) * 0.25)
      const rush = clamp((flat / t) * 1.1, 26, 40)
      if (high > 15 || !this.#clear(x, position.y + high, z, ux * rush, 0.4, uz * rush, t, 6, 1, 4)) continue
      least = cost
      this.#ux = ux
      this.#uz = uz
      this.#high = high
      this.#rush = rush
      this.#left = this.#span = t
    }
    if (least >= 30) return false
    this.#side = this.body.random() < 0.5 ? -1 : 1
    this.#probe = 0.2
    this.#enter('dive')
    this.#realm.tell('breu', 'dive', spot[0], spot[1], spot[2])
    return true
  }

  show() {
    if (this.act === 'away') return false
    this.snare.show(this.#realm.stage)
    return this.body.show(this.#realm.stage)
  }

  dispose() {
    this.#off()
  }
}

const aimed = { x: 0, y: 0, z: 0 }
