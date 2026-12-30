import { Quaternion, Vector3 } from 'three/webgpu'
import places from '@shared/happenings.json'
import type { StaticSpec } from '../../physics/shapes'
import type { Crowd } from '../crowd'
import { clamp, damp, elastic, mix, smooth } from '../ease'
import type { Mark } from '../marks'
import { Play, type Verdict, type Words } from '../play'
import { Flock, SEATS, ewe, type Ewe, type Pen, type Step } from '../rules/flock'
import { rung } from '../rules/slalom'
import { PARTY, WHITE, tone, tones, type Tone } from '../tones'
import { semitone } from '../voice'

const HEADS = 8
const RADIUS = 5.6
const FENCES = 12
const OPEN = 0.52
const SIZE = 0.98
const SMALL = 0.64
const LENS = 2
const CLEAR = 3.5
const PILE = [[-0.8, 0], [0, 0], [0.8, 0], [-0.42, 1], [0.42, 1], [0, 2]] as const
const DECK = 2.42
const FLOOR = 0.74
const SWAY = [0.25, 0.7, 1.25]
const REACH = 190
const PARTY_TIME = 2.8
const WOOL: Tone[] = [WHITE, tone('#fff2d8'), WHITE, tone('#ffd9ea'), WHITE, tone('#e2dcff'), WHITE, tone('#6f5fa8')]
const FLUFF = tones('#ffffff', '#fff2d8')
const FRONT = new Vector3(0, 0, 1)
const LOVE = [tone('#ff6fa8'), WHITE]
const GREEN = tone('#63e08a')
const COUNTED: Words = [{ en: 'SHEEP COUNTED.', pt: 'CARNEIRINHOS CONTADOS.' }, { en: 'and now nobody can sleep', pt: 'e agora ninguém dorme' }]

export default class Sheep extends Play {
  within = 260
  #herd!: Crowd
  #fences!: Crowd
  #flock: Flock | null = null
  #marks: (Mark | null)[] = []
  #pen: Pen = { x: 0, y: 0, z: 0, radius: RADIUS }
  #gate = 0
  #walls: number[] = []
  #age = 0
  #gone = 0
  #call = 0
  #won = false
  #sign: Mark | null = null
  #deaf: (() => void) | null = null
  readonly #aim = { x: 0, y: 0, z: 0 }
  readonly #sway = { x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0 }
  readonly #flow = new Vector3()
  readonly #push = new Vector3()
  readonly #seat = new Vector3()
  readonly #back = new Quaternion()
  readonly #turn = new Quaternion()
  readonly #size = new Float32Array(HEADS).fill(SIZE)
  #over = 0

  async build() {
    const { kit, group } = this
    await kit.models.load()
    this.#herd = kit.cast('sheep', HEADS, { tinted: true, shadow: true })
    this.#fences = kit.cast('fence', FENCES)
    WOOL.forEach((wool, i) => this.#herd.tint(i, ...wool))
    group.add(this.#herd.mesh, this.#fences.mesh)
    await Promise.all([kit.enter(group), kit.bits.prepare(['ball', 'heart*', 'star*'])])
    group.visible = false
  }

  open() {
    const { kit } = this
    const pen = (places.pens as unknown as Record<string, { at: number[]; yaw: number; field: number[] }>)[this.biome]
    if (!pen || kit.away(pen.at[0], pen.at[2]) > REACH) return false
    const [x, y, z] = pen.at
    Object.assign(this.#pen, { x, y, z })
    this.#gate = Math.atan2(-Math.cos((pen.yaw * Math.PI) / 180), -Math.sin((pen.yaw * Math.PI) / 180))
    const [fx, fz, wide] = pen.field
    const { ground } = kit.ctx
    const all: Ewe[] = []
    for (let i = 0; i < 240 && all.length < HEADS; i++) {
      const angle = Math.random() * Math.PI * 2
      const far = Math.sqrt(Math.random()) * wide
      const sx = fx + Math.cos(angle) * far
      const sz = fz + Math.sin(angle) * far
      if (all.some((other) => Math.hypot(other.x - sx, other.z - sz) < 5) || kit.away(sx, sz) < 9) continue
      if (Math.hypot(sx - x, sz - z) < RADIUS + 9 || Number.isNaN(kit.free(sx, sz, 1.9, 9))) continue
      all.push(ewe(sx, ground.height(sx, sz), sz, Math.random))
    }
    if (all.length < this.entry.goal) return false
    this.#flock = new Flock(all, this.#pen, (px, pz) => ground.height(px, pz), (seat, out) => this.#mount(seat, out))
    this.#flow.copy(kit.flow)
    Object.assign(this.#sway, { x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0 })
    this.#fence()
    this.#marks = all.map(() => kit.marks.take()?.set({ radius: 0.01, alpha: 0, color: PARTY[1] }) ?? null)
    this.#sign = kit.marks.take()
    this.#sign?.set({ x, y, z, radius: RADIUS * 0.72, color: GREEN, alpha: 0.85, arrow: 4.6, beam: 30 })
    this.#deaf = kit.ctx.events.on('horn', () => this.#flock?.honk())
    this.#age = this.#gone = this.#call = this.#over = 0
    this.#won = false
    this.#size.fill(SIZE)
    this.place = this.#aim
    this.#point()
    this.group.visible = true
    return true
  }

  #fence() {
    const { kit } = this
    const walls: StaticSpec[] = []
    for (let i = 0; i < FENCES; i++) {
      const { x, y, z, yaw } = this.#post(i)
      this.#fences.turn(i, x, y, z, yaw, 1.06, 1, 1)
      walls.push({ shape: 'box', at: [x, y + 0.5, z], half: [1.28, 0.62, 0.16], yaw, surface: 'wood', slender: true })
    }
    this.#fences.commit()
    this.#walls = kit.world.physics.addStatics(walls)
  }

  #post(i: number) {
    const angle = this.#gate + OPEN + ((i + 0.5) / FENCES) * (Math.PI * 2 - OPEN * 2)
    const x = this.#pen.x + Math.cos(angle) * RADIUS
    const z = this.#pen.z + Math.sin(angle) * RADIUS
    return { x, y: this.kit.ctx.ground.height(x, z), z, yaw: Math.PI / 2 - angle }
  }

  #point() {
    const flock = this.#flock!
    const { position } = this.kit.car
    const enough = this.done + flock.riders.length + flock.all.filter(({ mood, next }) => mood === 'leap' && next === 'home').length >= this.goal
    let gap = Infinity
    let best: { x: number; y: number; z: number } = this.#pen
    if (!enough)
      for (const own of flock.all) {
        const away = own.mood === 'loose' ? Math.hypot(own.x - position.x, own.z - position.z) : Infinity
        if (away < gap) [best, gap] = [own, away]
      }
    this.#aim.x = best.x
    this.#aim.y = best.y
    this.#aim.z = best.z
  }

  soon(dt: number) {
    this.#graze(dt, false)
  }

  step(dt: number): Verdict | null {
    return this.#graze(dt, true)
  }

  #graze(dt: number, live: boolean): Verdict | null {
    const { kit } = this
    const flock = this.#flock!
    this.#age += dt
    this.#lean(dt)
    this.#spill(dt)
    flock.step(dt, kit.car.position, live)
    this.#point()
    this.#draw()
    this.#call -= dt
    if (this.#call <= 0) {
      this.#call = 1.1 + Math.random() * 1.8
      const { x, y, z } = flock.all[Math.floor(Math.random() * flock.all.length)]
      kit.voice.say('bleat', { position: { x, y: y + 1, z }, near: 14, rate: 0.9 + Math.random() * 0.4 })
    }
    let news: Verdict | null = null
    for (const { kind, who } of flock.news) {
      const own = flock.all[who]
      if (kind === 'join') this.#join(own, flock.riders.length)
      else if (kind === 'vault') kit.voice.say('whoosh', { position: own, near: 16, rate: 1.25, volume: 0.6 })
      else if (kind === 'land') news = this.#land(own) ?? news
    }
    return news
  }

  #mount(seat: number, out: Step) {
    const { position, quaternion, forward } = this.kit.car
    const [side, level] = PILE[Math.min(seat, SEATS - 1)]
    const { x, y, z } = this.#sway
    const lean = SWAY[level]
    this.#seat.set(side + x * lean, DECK + level * FLOOR + Math.max(-0.12, y) * (level + 1) * 0.5, 0.36 + z * lean).applyQuaternion(quaternion)
    out.x = position.x + this.#seat.x
    out.y = position.y + this.#seat.y
    out.z = position.z + this.#seat.z
    out.yaw = Math.atan2(-forward.x, -forward.z)
    return out
  }

  #lean(dt: number) {
    if (dt <= 0) return
    const { flow, car } = this.kit
    const sway = this.#sway
    const push = this.#push.copy(this.#flow).sub(flow).divideScalar(Math.max(dt, 1 / 120)).applyQuaternion(this.#back.copy(car.quaternion).invert())
    this.#flow.copy(flow)
    const pull = (at: number, speed: number, goal: number, stiff: number) => speed + ((goal - at) * stiff - speed * 6.5) * dt
    sway.vx = pull(sway.x, sway.vx, clamp(push.x * 0.045, -0.8, 0.8), 90)
    sway.vz = pull(sway.z, sway.vz, clamp(push.z * 0.035, -0.6, 0.6), 90)
    sway.vy = pull(sway.y, sway.vy, clamp(push.y * 0.03, -0.3, 0.9), 120)
    sway.x += sway.vx * dt
    sway.z += sway.vz * dt
    sway.y += sway.vy * dt
  }

  #spill(dt: number) {
    const { kit } = this
    const flock = this.#flock!
    const { x, z } = kit.car.quaternion
    this.#over = 1 - 2 * (x * x + z * z) < 0.2 || kit.world.vehicle.wrecked ? this.#over + dt : 0
    if (this.#over < 0.25 || !flock.riders.length) return
    const { position } = kit.car
    kit.voice.say('bleat', { position, near: 30, rate: 0.7 })
    kit.bits.toss({ shape: 'ball', count: 14, x: position.x, y: position.y + 1.4, z: position.z, colors: FLUFF, out: 6, up: 5, size: 0.6, life: 1, gravity: 3, drag: 2 })
    flock.scatter((who) => {
      for (let i = 0; i < 9; i++) {
        const angle = who * 1.05 + i * 2.1
        const spot = { x: position.x + Math.cos(angle) * (9 + i), z: position.z + Math.sin(angle) * (9 + i) }
        if (Number.isFinite(kit.free(spot.x, spot.z, 1.1, 9))) return spot
      }
      return { x: position.x + 6, z: position.z + 6 }
    })
  }

  #join({ x, y, z }: Ewe, count: number) {
    const { kit } = this
    kit.bits.toss({ shape: 'ball', count: 8, x, y: y + 1, z, colors: FLUFF, out: 4, up: 4, size: 0.5, life: 0.9, gravity: 3, drag: 2 })
    kit.bits.toss({ shape: 'heart*', count: 3, x, y: y + 1.6, z, colors: LOVE, out: 2, up: 5, size: 0.7, life: 1.1, gravity: 1, drag: 1, spin: 1 })
    kit.voice.say('bleat', { position: kit.car.position, near: 18, rate: 1 + count * 0.09 })
    kit.voice.say('pop', { position: kit.car.position, rate: semitone(rung(count - 1)), volume: 0.7 })
  }

  #land({ x, y, z }: Ewe) {
    const { kit } = this
    kit.bits.toss({ shape: 'ball', count: 6, x, y: y + 0.4, z, colors: FLUFF, out: 5, up: 2, size: 0.45, life: 0.7, gravity: 3, drag: 2 })
    kit.bits.toss({ shape: 'heart*', count: 4, x, y: y + 2, z, colors: LOVE, out: 3, up: 5, size: 0.7, life: 1.3, gravity: 1, drag: 1, spin: 1 })
    kit.wave(this.#pen.x, this.#pen.y, this.#pen.z, RADIUS + 1.5, GREEN)
    kit.voice.say('star', { rate: semitone(rung(this.done)) })
    return this.count()
  }

  #draw() {
    const flock = this.#flock!
    const hold = this.#won ? PARTY_TIME : 0.5
    const out = 1 - smooth((this.#gone - hold) / 0.6)
    const { quaternion } = this.kit.car
    const { position: eye } = this.kit.ctx.camera
    const posing = this.kit.world.ui.photographing
    flock.all.forEach((own, i) => {
      const { mood, next, k } = own
      const riding = mood === 'ride'
      const leaping = mood === 'leap'
      this.#size[i] = riding ? SMALL : leaping ? mix(this.#size[i], next === 'ride' ? SMALL : SIZE, smooth(k)) : damp(this.#size[i], SIZE, 8, 1 / 60)
      const room = posing ? 1 : smooth((Math.hypot(own.x - eye.x, own.y + 0.8 - eye.y, own.z - eye.z) - LENS) / CLEAR)
      const size = Math.max(0.001, this.#size[i] * elastic(clamp(this.#age / 0.9 - i * 0.09)) * out * room)
      const beat = own.hop * Math.PI
      const glad = mood === 'home' ? (this.#won ? 1.5 : 0.7) : riding ? 0.35 + clamp(this.kit.pace / 14) * 0.4 : own.glad
      const wave = leaping ? 0.5 : Math.abs(Math.sin(beat + (riding ? own.seat * 0.9 : 0)))
      const squash = 1 + (wave - 0.5) * 0.3 * glad
      const pitch = leaping ? -k * Math.PI * 2 : Math.cos(beat) * 0.2 * glad * Math.sign(Math.sin(beat) || 1)
      const lift = leaping ? 0.3 : riding ? own.air : wave * 0.62 * glad
      if (riding) this.#turn.setFromAxisAngle(FRONT, -this.#sway.x * 0.35 * PILE[own.seat][1]).premultiply(quaternion)
      else {
        const c = Math.cos(own.yaw / 2)
        const s = Math.sin(own.yaw / 2)
        const pc = Math.cos(pitch / 2)
        const ps = Math.sin(pitch / 2)
        this.#turn.set(c * ps, s * pc, -s * ps, c * pc)
      }
      const { x, y, z, w } = this.#turn
      this.#herd.put(i, own.x, own.y + lift, own.z, x, y, z, w, size * (2 - squash), size * squash, size * (2 - squash))
      const mark = this.#marks[i]
      if (!mark) return
      mark.x = own.x
      mark.y = own.y
      mark.z = own.z
      mark.arrow = mood === 'loose' && this.#gone <= 0 && flock.riders.length < SEATS ? 2.7 : 0
    })
    for (let i = flock.all.length; i < HEADS; i++) this.#herd.hide(i)
    this.#herd.commit()
    if (this.#sign) this.#sign.arrow = flock.riders.length || this.done ? 6 + Math.sin(this.#age * 5) * 0.4 : 4.6
  }

  peek() {
    const flock = this.#flock
    if (!flock) return []
    if (this.#aim.x === this.#pen.x && this.#aim.z === this.#pen.z) return [{ ...this.#pen }]
    return flock.all.filter(({ mood }) => mood === 'loose').map(({ x, y, z }) => ({ x, y, z }))
  }

  words(verdict: Verdict) {
    return verdict === 'won' ? COUNTED : null
  }

  leave(verdict: Verdict | null) {
    this.#won = verdict === 'won'
    this.#clear()
  }

  #clear() {
    this.#deaf?.()
    this.#deaf = null
    this.#sign?.free()
    this.#sign = null
    for (const mark of this.#marks) mark?.free()
    this.#marks = []
  }

  fade(dt: number) {
    this.#gone += dt
    this.#graze(dt, false)
    const hold = this.#won ? PARTY_TIME : 0.5
    const size = 1 - smooth((this.#gone - hold - 0.2) / 0.5)
    if (size < 1) {
      for (let i = 0; i < FENCES; i++) {
        const { x, y, z, yaw } = this.#post(i)
        this.#fences.turn(i, x, y, z, yaw, 1.06 * size, size, size)
      }
      this.#fences.commit()
    }
    return this.#gone > hold + 0.8
  }

  shut() {
    if (this.#walls.length) this.kit.world.physics.removeStatics(this.#walls)
    this.#walls = []
    this.#clear()
    super.shut()
  }
}
