import { rest } from '../../core/rest.ts'
import type { StaticSpec } from '../../physics/shapes.ts'
import type { Puppet } from '../../life/skin/puppet.ts'
import { Extra } from '../draw/extra.ts'
import { twist } from '../draw/turn.ts'
import { TAU, clamp, damp, ease, lerp, seeded, wrapAngle } from '../math.ts'
import { Chain } from './chain.ts'
import type { Realm } from './realm.ts'
import { Rock } from './rock.ts'
import { Springs } from './spring.ts'

export const ILHEU_BONES = ['body', 'neck1', 'neck2', 'neck3', 'neck4', 'head', 'jaw', 'eyeR', 'eyeL', 'lidR', 'lidL', 'nose', 'fallR', 'fallL', 'flipR', 'flipL', 'hindR', 'hindL', 'lamp', 'tree1', 'tree2', 'tree3'] as const
type Bones = Record<(typeof ILHEU_BONES)[number], number>

export const SIZE = 34
export const HOME = { x: -512, z: 140, yaw: Math.PI, shift: 2 }
export const BREATH = 12
export const HEAVE = 0.75
const DEG = Math.PI / 180
const LINKS = [
  [0, 0.6, -35],
  [0, 0.8, -43],
  [0, 1, -51],
  [0, 1.3, -58],
  [0, 1.8, -64]
]
const CROOK = [-13, 6, 3, -8, 0].map((v) => v * DEG)
const LIFT = [27, 17, 4, -13, -27].map((v) => v * DEG)
const SHARE = [0.05, 0.2, 0.25, 0.22, 0.28]
const EYE = [7.5, 2.7, -12.4]
const OUT = [0.8, 0.1, -0.6].map((v) => v / Math.hypot(0.8, 0.1, 0.6))
const SHUT = 78 * DEG
const PERIOD = 3.6 * DEG
const [RAISE, YAW, PITCH, JAW, LIDR, LIDL, GAZEX, GAZEY] = [0, 1, 2, 3, 4, 5, 6, 7]
const NECK = 5
const FLIPS = [
  [17, 0.8, -25],
  [-17, 0.8, -25]
]

export type IlheuAct = 'sleep' | 'peek' | 'rise' | 'sink'

interface Solid {
  meshes: { surface: string; points: number[]; indices: number[] }[]
  posts: number[][]
  hulls: Record<string, number[]>
}

const at = [0, 0, 0]
const held = new Float32Array(4)

export class Ilheu {
  readonly extra = new Extra('ilheu', 0)
  readonly springs = new Springs(8)
  readonly chain = new Chain(LINKS)
  readonly random = seeded(1601)
  act: IlheuAct = 'sleep'
  clock = 0
  wait = 26
  phase = 0
  heave = 0
  aboard = false
  eye: 'R' | 'L' = 'R'
  readonly x = HOME.x + HOME.shift * Math.sin(HOME.yaw)
  readonly z = HOME.z + HOME.shift * Math.cos(HOME.yaw)
  #realm: Realm
  #bones: Bones
  #time = 0
  #met = false
  #said = false
  #solid: 'none' | 'loading' | 'ready' | 'gone' = 'none'
  #rock: Rock | null = null
  #posts = 0
  #hulls: number[] = []
  #detach: (() => void) | null = null
  #off: () => void
  #stop: () => void
  #puff = 0
  #drip = 0
  #far = Infinity
  #seen = 0
  #wetter = 0
  #pose = (puppet: Puppet) => this.#bend(puppet)

  constructor(realm: Realm) {
    this.#realm = realm
    this.#bones = realm.stage.bones('ilheu', ILHEU_BONES)
    const { springs } = this
    springs.set(LIDR, 1)
    springs.set(LIDL, 1)
    this.#off = realm.ctx.events.on('horn', () => this.#horn())
    this.#stop = () => undefined
    this.#carry()
  }

  local(x: number, z: number, out: number[]) {
    const dx = x - this.x
    const dz = z - this.z
    const c = Math.cos(HOME.yaw)
    const s = Math.sin(HOME.yaw)
    out[0] = dx * c - dz * s
    out[2] = dx * s + dz * c
    return out
  }

  world(x: number, y: number, z: number, out: number[] | Float32Array) {
    const c = Math.cos(HOME.yaw)
    const s = Math.sin(HOME.yaw)
    out[0] = this.x + x * c + z * s
    out[1] = this.heave + y
    out[2] = this.z - x * s + z * c
    return out
  }

  get raised() {
    return this.springs.at[RAISE]
  }

  #enter(act: IlheuAct) {
    this.act = act
    this.clock = 0
    this.#said = false
  }

  #horn() {
    const { car } = this.#realm.ctx
    const [lx, , lz] = this.local(car.position.x, car.position.z, at)
    const near = Math.hypot(lx, lz + 72)
    if (this.act === 'peek') {
      this.clock = Math.min(this.clock, 1)
      return
    }
    if (this.act !== 'sleep') return
    if (this.aboard) this.rise()
    else if (near < 85) this.peek()
  }

  peek() {
    const { car } = this.#realm.ctx
    const [lx, , lz] = this.local(car.position.x, car.position.z, at)
    this.eye = lx - (lz + 40) * 0.12 > 6 ? 'R' : 'L'
    this.#enter('peek')
    const [x, y, z] = this.world(0, 6, -72, at)
    this.#realm.tell('ilheu', 'eye', x, y, z)
    this.#realm.sound('thump', x, y, z, 0.7, 0.34, 40)
  }

  rise() {
    if (this.#under()) return
    this.#enter('rise')
    const [x, y, z] = this.world(0, 6, -72, at)
    this.#realm.tell('ilheu', 'rise', x, y, z)
    this.#realm.sound('splash', x, y, z, 0.8, 0.45, 60)
    this.#realm.sound('thump', x, y, z, 0.9, 0.3, 60)
  }

  #under() {
    const { car } = this.#realm.ctx
    const [lx, , lz] = this.local(car.position.x, car.position.z, at)
    return Math.abs(lx) < 17 && lz < -34 && lz > -104 && car.position.y < 24
  }

  #carry() {
    const { chain, springs, phase } = this
    const { at: v } = springs
    const lift = v[RAISE]
    chain.start(this.x, this.heave, this.z, HOME.yaw)
    for (let i = 0; i < NECK; i++) {
      const wave = Math.sin(phase * TAU - 0.7 - i * 0.35) * (i < 4 ? 0.011 : -0.02)
      const pitch = LIFT[i] * lift + wave + (i === 4 ? v[PITCH] : v[PITCH] * 0.06)
      const yaw = CROOK[i] * (1 - lift * 0.6) + v[YAW] * SHARE[i]
      chain.link(i, yaw, pitch)
    }
  }

  #bend(puppet: Puppet) {
    const bones = this.#bones
    const { chain, springs, phase } = this
    const { at: v } = springs
    const lift = v[RAISE]
    for (let i = 0; i < NECK; i++) {
      const wave = Math.sin(phase * TAU - 0.7 - i * 0.35) * (i < 4 ? 0.011 : -0.02)
      const bone = i < 4 ? bones.neck1 + i : bones.head
      twist(puppet, bone, LIFT[i] * lift + wave + (i === 4 ? v[PITCH] : v[PITCH] * 0.06), 0, 0)
      twist(puppet, bone, 0, CROOK[i] * (1 - lift * 0.6) + v[YAW] * SHARE[i], 0)
    }
    twist(puppet, bones.jaw, -v[JAW], 0, 0)
    const { q } = puppet
    for (const s of [1, -1]) {
      const ox = OUT[0] * s
      const oy = OUT[1]
      const oz = OUT[2]
      const flat = Math.hypot(oz, ox)
      const lid = (s > 0 ? v[LIDR] : v[LIDL]) * SHUT * 0.5
      const from = (s > 0 ? bones.lidR : bones.lidL) * 4
      const sin = Math.sin(lid)
      q[from] = (oz / flat) * sin
      q[from + 1] = 0
      q[from + 2] = (-ox / flat) * sin
      q[from + 3] = Math.cos(lid)
      const turn = clamp(v[GAZEX], -0.62, 0.62)
      const tip = clamp(v[GAZEY], -0.5, 0.45)
      const ball = s > 0 ? bones.eyeR : bones.eyeL
      twist(puppet, ball, (oz / flat) * -tip, 0, (-ox / flat) * -tip)
      twist(puppet, ball, 0, turn, 0)
    }
    const fall = (this.#time * 0.2) % PERIOD
    twist(puppet, bones.fallR, 0, 0, -fall)
    twist(puppet, bones.fallL, 0, 0, fall)
    twist(puppet, bones.lamp, 0, this.#time * 0.9, 0)
    const slow = Math.sin(phase * TAU - 1.2)
    twist(puppet, bones.flipR, 0, slow * 0.035 - 0.02, slow * 0.05)
    twist(puppet, bones.flipL, 0, -slow * 0.035 + 0.02, -slow * 0.05)
    twist(puppet, bones.hindR, 0, slow * 0.08, slow * 0.03)
    twist(puppet, bones.hindL, 0, -slow * 0.08, -slow * 0.03)
    for (let i = 0; i < 3; i++) twist(puppet, bones.tree1 + i, Math.sin(this.#time * (1.1 + i * 0.13) + i) * 0.022, 0, Math.cos(this.#time * (0.9 + i * 0.17) + i * 2) * 0.026)
    void chain
  }

  #solve() {
    const rock = this.#rock
    if (!rock) return
    const { x, z, heave } = this
    for (let i = 0; i < this.#posts; i++) rock.move(i, x, heave, z)
    const { p, q } = this.chain
    for (let i = 0; i < NECK; i++) {
      const hull = this.#hulls[i]
      rock.move(hull, p[i * 3], p[i * 3 + 1], p[i * 3 + 2])
      rock.turn(hull, q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3])
    }
    for (let i = 0; i < 2; i++) {
      this.world(FLIPS[i][0], FLIPS[i][1], FLIPS[i][2], held)
      rock.move(this.#hulls[NECK + i], held[0], held[1], held[2])
    }
  }

  async #harden() {
    const { physics } = this.#realm.joined!
    this.#solid = 'loading'
    const solid = await this.#realm.ctx.assets.json<Solid>('sky/ilheu.json')
    if (this.#solid !== 'loading') return
    const rock = new Rock(physics)
    const { x, z, heave } = this
    const place = { at: [x, heave, z], yaw: HOME.yaw }
    for (const mesh of solid.meshes) {
      const pause = rest()
      if (pause) await pause
      if (this.#solid !== 'loading') return rock.drop()
      rock.add([{ shape: 'mesh', ...mesh, ...place } as StaticSpec])
    }
    const pause = rest()
    if (pause) await pause
    if (this.#solid !== 'loading') return rock.drop()
    rock.add(
      solid.posts.map(([px, py, pz, hx, hy, hz]) => {
        const points: number[] = []
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) points.push(px + hx * sx, py + hy * sy, pz + hz * sz)
        return { shape: 'hull', surface: 'wood', points, slender: hx < 0.8, ...place } as StaticSpec
      })
    )
    this.#posts = rock.handles.length
    this.#hulls = ['neck1', 'neck2', 'neck3', 'neck4', 'head', 'flipR', 'flipL'].map((name) => rock.add([{ shape: 'hull', surface: 'stone', points: solid.hulls[name], ...place } as StaticSpec]))
    this.#rock = rock
    this.#solid = 'ready'
    this.#solve()
  }

  before() {
    this.phase = (this.phase + this.#realm.joined!.physics.step / BREATH) % 1
    this.heave = Math.sin(this.phase * TAU) * HEAVE
    if (!this.#rock || this.#far > 190) return
    this.#carry()
    this.#solve()
  }

  #join() {
    const { joined } = this.#realm
    if (!joined || this.#detach) return
    this.#detach = joined.physics.attach({ before: () => this.before() })
  }

  #look(dt: number, rate: number, yaw: number, pitch: number, gazeX: number, gazeY: number) {
    const { springs } = this
    springs.pull(YAW, yaw, rate, 0.95, dt)
    springs.pull(PITCH, pitch, rate, 0.9, dt)
    springs.pull(GAZEX, gazeX, 7, 0.75, dt)
    springs.pull(GAZEY, gazeY, 7, 0.75, dt)
  }

  #toward(out: number[]) {
    const { car } = this.#realm.ctx
    const { p } = this.chain
    const yaw = Math.atan2(p[12] - car.position.x, p[14] - car.position.z)
    const off = wrapAngle(yaw - HOME.yaw)
    out[0] = off
    out[1] = Math.atan2(car.position.y + 1 - p[13] - 2, Math.hypot(car.position.x - p[12], car.position.z - p[14]))
    return out
  }

  update(dt: number) {
    const { ctx, joined } = this.#realm
    const { car, camera } = ctx
    this.#join()
    this.clock += dt
    this.#time += dt
    if (!this.#detach) {
      this.phase = (this.phase + dt / BREATH) % 1
      this.heave = Math.sin(this.phase * TAU) * HEAVE
    }
    const [lx, , lz] = this.local(car.position.x, car.position.z, at)
    const far = Math.max(0, Math.hypot(lx, Math.max(0, Math.abs(lz) - 80)) - 24)
    this.#far = far
    this.aboard = Math.abs(lx) < 24 && lz > -40 && lz < 60 && car.position.y - this.heave > 5.4 && car.position.y < 26
    this.#realm.aboard = this.aboard
    if (joined && this.#solid === 'none' && far < 330) void this.#harden()
    if (Math.hypot(camera.position.x - this.x, camera.position.z - this.z) > 1700) return
    const { springs } = this
    let lift = 0
    let jaw = 0
    let lidR = 1
    let lidL = 1
    let quick = 5
    const { act, clock } = this
    const [side, dip] = this.#toward(at)
    const about = side + CROOK.reduce((a, b) => a + b, 0) * -1
    if (far < 420 && !this.#realm.hidden(this.x, 5, this.z, 80)) this.#seen += dt
    if (act === 'sleep') {
      this.wait -= far < 900 ? dt : 0
      if (!this.#met && this.#seen > 9 && far < 260) this.wait = Math.min(this.wait, 0)
      if (this.wait < 0) {
        if (this.#under() || far > 900) this.wait = 6
        else {
          this.#met = true
          this.wait = 150 + this.random() * 90
          this.rise()
        }
      }
      this.#look(dt, 0.7, 0, 0, 0, 0)
    } else if (act === 'peek') {
      const s = this.eye === 'R' ? 1 : -1
      const open = clock < 0.25 ? 0.85 : clock < 5.4 || clock > 5.9 ? 0.02 : 0.8
      const tired = far > 120 || clock > 17
      if (this.eye === 'R') lidR = open
      else lidL = open
      quick = clock > 5.4 && clock < 6 ? 14 : 5.5
      const home = -Math.atan2(OUT[0] * s, -OUT[2])
      const want = clock < 0.6 ? 0 : wrapAngle(about - home)
      this.#look(dt, 0.8, 0, 0, clamp(want, -0.62, 0.62), clamp(dip * 0.8, -0.4, 0.4))
      if (tired) this.#enter('sleep')
    } else {
      const down = act === 'sink'
      const near = far < 260
      const steady = this.aboard ? 1 : 0
      lift = down ? 0 : ease(0, 0.6, clock)
      lidR = lidL = clock < 1.4 && !down ? 1 : clock < 2.4 && !down ? 0.55 : 0.12
      let yaw = Math.sin(clock * 0.62 - 1.6) * 0.95
      let pitch = Math.sin(clock * 0.4) * 0.06
      let gazeX = Math.sin(clock * 0.62 - 1.1) * 0.35
      let gazeY = 0
      if (!down) {
        if ((near && clock > 5.4 && clock < 9.4) || (steady && clock > 3)) {
          yaw = clamp(about, -2.3, 2.3) * 0.86
          pitch = clamp(dip * 0.7, -0.7, 0.2)
          gazeX = clamp(wrapAngle(about - yaw), -0.4, 0.4)
          gazeY = clamp(dip - pitch, -0.4, 0.3)
        }
        const yawn = ease(10, 11.6, clock) * (1 - ease(13.6, 14.6, clock))
        jaw = yawn * 0.56
        pitch += yawn * 0.34
        yaw *= 1 - yawn * 0.5
        lidR = lidL = Math.max(lidR, yawn * 0.92, Math.sin(clamp((clock - 7.4) / 0.36, 0, 1) * Math.PI))
        if (yawn > 0.5 && !this.#said) {
          this.#said = true
          const { p } = this.chain
          this.#realm.tell('ilheu', 'yawn', p[12], p[13], p[14])
          this.#realm.sound('horn', p[12], p[13], p[14], 0.5, 0.22, 70)
        }
        if (clock > 17.5 && !this.#under()) this.#enter('sink')
      } else {
        lidR = lidL = 0.3 + ease(1, 6, clock) * 0.7
        yaw = 0
        pitch = 0
        if (clock > 9) this.#enter('sleep')
      }
      this.#look(dt, 1.25, yaw, pitch, gazeX, gazeY)
    }
    const before = springs.at[RAISE]
    springs.pull(RAISE, lift, lift ? 0.85 : 0.62, 0.92, dt)
    springs.pull(JAW, jaw, 4, 0.8, dt)
    springs.pull(LIDR, lidR, quick, 0.72, dt)
    springs.pull(LIDL, lidL, quick, 0.72, dt)
    if (!this.#rock || far > 190) this.#carry()
    if (far < 260) this.#spray(dt, before)
  }

  #spray(dt: number, before: number) {
    const { mist, calm, joined } = this.#realm
    const { chain, phase, springs } = this
    const half = calm ? 2 : 1
    const out = phase > 0.26 && phase < 0.52
    this.#puff -= dt
    if (out && this.#puff < 0) {
      this.#puff = 0.16 * half
      for (const s of [1, -1]) {
        chain.point(4, 1.9 * s, 2.6, -24.6, held)
        const strong = Math.sin(((phase - 0.26) / 0.26) * Math.PI)
        const c = Math.cos(HOME.yaw + springs.at[YAW])
        const side = Math.sin(HOME.yaw + springs.at[YAW])
        mist.puff(held[0], held[1], held[2], (c * s * 1.4 - side * 1.2) * strong, 2.4 * strong + 0.6, (-side * s * 1.4 - c * 1.2) * strong, 2.4 + strong * 2.6, 3 + this.random() * 1.6)
      }
    }
    const lift = springs.at[RAISE]
    const pace = (lift - before) / Math.max(dt, 1e-3)
    this.#drip -= dt
    if (lift > 0.12 && this.#wetter > 0 && this.#drip < 0) {
      this.#drip = 0.05 * half
      for (let i = 0; i < 3; i++) {
        chain.point(2 + (i % 3), (this.random() * 2 - 1) * 7, -3.4, -this.random() * (i === 2 ? 24 : 7), held)
        mist.drop(held[0], held[1], held[2], 0, -1, 0, 0.5 + this.random() * 0.5, 1.6)
      }
      this.#wetter -= 0.05 * half
    }
    if (pace > 0.02 && before < 0.12 && lift >= 0.12) {
      this.#wetter = 5
      this.#break(1)
    } else if (pace < -0.02 && before > 0.16 && lift <= 0.16) {
      this.#break(1.4)
      if (this.#far < 70 && !calm) joined?.rig.kick(0.35)
    }
  }

  #break(power: number) {
    const { mist } = this.#realm
    for (let i = 0; i < 7; i++) {
      const z = -46 - i * 7
      for (const s of [1, -1]) {
        this.world(s * (8 + Math.sin(i * 1.7) * 1.5), 0, z, held)
        mist.crown(held[0], 0, held[2], 3.4 * power, 3.2 * power, 1.5, i * 0.07)
        if (i % 2 === 0) mist.ring(held[0], 0, held[2], 3, 15 * power, 2.6, i * 0.07)
      }
    }
    this.world(0, 0, -72, held)
    this.#realm.sound('splash', held[0], 0, held[2], 0.9 * power, 0.5, 60)
  }

  show() {
    const { extra, heave } = this
    extra.line = 0
    extra.wet = 1.6
    this.#realm.stage.draw(extra, this.x, heave, this.z, SIZE, HOME.yaw, 0, 0, this.#pose)
  }

  dispose() {
    this.#off()
    this.#stop()
    this.#detach?.()
    this.#solid = 'gone'
    this.#rock?.drop()
    this.#rock = null
  }
}
