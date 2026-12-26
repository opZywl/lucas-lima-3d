import places from '@shared/happenings.json'
import type { StaticSpec } from '../../physics/shapes'
import type { Crowd } from '../crowd'
import { clamp, elastic, smooth } from '../ease'
import type { Mark } from '../marks'
import { Play, type Verdict } from '../play'
import { ewe, stepFlock, type Ewe, type Pen } from '../rules/flock'
import { rung } from '../rules/slalom'
import { PARTY, WHITE, tone, tones, type Tone } from '../tones'
import { semitone } from '../voice'

const HEADS = 8
const RADIUS = 5.6
const FENCES = 12
const OPEN = 0.52
const FLIGHT = 0.95
const SIZE = 1.18
const LOOK = 2.4
const WOOL: Tone[] = [WHITE, tone('#fff2d8'), WHITE, tone('#ffd9ea'), WHITE, tone('#e2dcff'), WHITE, tone('#6f5fa8')]
const FLUFF = tones('#ffffff', '#fff2d8')
const GREEN = tone('#63e08a')

export default class Sheep extends Play {
  #herd!: Crowd
  #fences!: Crowd
  #flock: Ewe[] = []
  #tall = new Float32Array(HEADS)
  #marks: (Mark | null)[] = []
  #pen: Pen = { x: 0, z: 0, radius: RADIUS, dx: 0, dz: 1 }
  #y = 0
  #walls: number[] = []
  #age = 0
  #gone = 0
  #turn = 0
  #call = 0
  #sign: Mark | null = null
  #from = { x: 0, y: 0, z: 0 }
  #to = { x: 0, y: 0, z: 0 }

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
    if (!pen || kit.away(pen.at[0], pen.at[2]) > 200) return false
    const yaw = (pen.yaw * Math.PI) / 180
    const [x, y, z] = pen.at
    this.#y = y
    this.#pen = { x, z, radius: RADIUS, dx: -Math.sin(yaw), dz: -Math.cos(yaw) }
    const [fx, fz, wide] = pen.field
    this.#flock = []
    for (let i = 0; i < 240 && this.#flock.length < HEADS; i++) {
      const angle = Math.random() * Math.PI * 2
      const far = Math.sqrt(Math.random()) * wide
      const sx = fx + Math.cos(angle) * far
      const sz = fz + Math.sin(angle) * far
      if (this.#flock.some((other) => Math.hypot(other.x - sx, other.z - sz) < 2.4) || kit.away(sx, sz) < 5) continue
      if (Math.hypot(sx - x, sz - z) < RADIUS + 6 || Number.isNaN(kit.free(sx, sz, 1.1, 9))) continue
      this.#flock.push(ewe(sx, sz, Math.random))
    }
    if (this.#flock.length < this.entry.goal) return false
    this.#fence()
    this.#marks = this.#flock.map(() => kit.marks.take()?.set({ radius: 0.01, alpha: 0, color: PARTY[1] }) ?? null)
    this.#sign = kit.marks.take()
    this.#sign?.set({ x, y, z, radius: RADIUS * 0.72, color: GREEN, alpha: 0.85, arrow: 4.6, beam: 30 })
    this.place = { x, y, z }
    this.#age = this.#gone = this.#turn = this.#call = 0
    this.group.visible = true
    return true
  }

  #fence() {
    const { kit } = this
    const { x, z, dx, dz } = this.#pen
    const start = Math.atan2(dz, dx) + OPEN
    const walls: StaticSpec[] = []
    for (let i = 0; i < FENCES; i++) {
      const angle = start + ((i + 0.5) / FENCES) * (Math.PI * 2 - OPEN * 2)
      const fx = x + Math.cos(angle) * RADIUS
      const fz = z + Math.sin(angle) * RADIUS
      const fy = kit.ctx.ground.height(fx, fz)
      const yaw = Math.PI / 2 - angle
      this.#fences.turn(i, fx, fy, fz, yaw, 1.06, 1, 1)
      walls.push({ shape: 'box', at: [fx, fy + 0.5, fz], half: [1.28, 0.62, 0.16], yaw, surface: 'wood', slender: true })
    }
    this.#fences.commit()
    this.#walls = kit.world.physics.addStatics(walls)
  }

  soon(dt: number) {
    this.#graze(dt, false)
  }

  step(dt: number): Verdict | null {
    return this.#graze(dt, true)
  }

  #graze(dt: number, live: boolean): Verdict | null {
    const { kit } = this
    this.#age += dt
    const { position } = kit.car
    this.#feel()
    const came = stepFlock(this.#flock, { x: position.x, z: position.z, pace: kit.pace }, this.#pen, dt)
    if (live) this.#bump()
    this.#draw(dt)
    this.#call -= dt
    if (this.#call <= 0) {
      this.#call = 1.1 + Math.random() * 1.8
      const some = this.#flock[Math.floor(Math.random() * this.#flock.length)]
      kit.voice.say('bleat', { position: { x: some.x, y: this.#y + 1, z: some.z }, near: 14, rate: 0.9 + Math.random() * 0.4 })
    }
    if (!came || !live) return null
    const { x, z } = this.#pen
    kit.bits.toss({ shape: 'heart*', count: 5, x, y: this.#y + 2, z, colors: [tone('#ff6fa8'), WHITE], out: 3, up: 5, size: 0.7, life: 1.3, gravity: 1, drag: 1, spin: 1 })
    kit.wave(x, this.#y, z, RADIUS + 1.5, GREEN)
    kit.voice.say('star', { rate: semitone(rung(this.done)) })
    return this.count(came)
  }

  #feel() {
    const { kit } = this
    const own = this.#flock[this.#turn++ % this.#flock.length]
    if (own.home || own.fly > 0) {
      own.wall = 0
      return
    }
    const { ground } = kit.ctx
    const from = this.#from
    const to = this.#to
    from.x = own.x
    from.z = own.z
    from.y = ground.height(own.x, own.z) + 0.75
    to.x = -Math.sin(own.yaw)
    to.y = 0
    to.z = -Math.cos(own.yaw)
    const x = own.x + to.x * LOOK
    const z = own.z + to.z * LOOK
    const blocked = !!kit.world.physics.raycast(from, to, LOOK, 'solid') || ground.water(x, z) > ground.height(x, z) || Math.abs(ground.height(x, z) - from.y + 0.75) > 1.9
    own.wall = blocked ? own.wall || (Math.random() < 0.5 ? 0.5 : -0.5) : 0
  }

  #bump() {
    const { kit } = this
    if (kit.pace < 1.6) return
    const { flow } = kit
    const { position } = kit.car
    for (const own of this.#flock) {
      if (own.fly > 0 || own.home) continue
      const y = kit.ctx.ground.height(own.x, own.z) + 0.95
      if (kit.gap(own.x, y, own.z) > 0.5) continue
      const dx = own.x - position.x
      const dz = own.z - position.z
      const away = Math.hypot(dx, dz) || 1
      own.fly = FLIGHT
      own.vx = clamp(flow.x * 0.9 + (dx / away) * 3, -10, 10)
      own.vz = clamp(flow.z * 0.9 + (dz / away) * 3, -10, 10)
      kit.bits.toss({ shape: 'ball', count: 7, x: own.x, y, z: own.z, colors: FLUFF, out: 4, up: 4, size: 0.5, life: 0.9, gravity: 3, drag: 2 })
      kit.bits.toss({ shape: 'star*', count: 5, x: own.x, y, z: own.z, colors: [PARTY[1]], out: 4, up: 5, size: 0.42, life: 0.7, gravity: 7 })
      kit.voice.say('bleat', { position: { x: own.x, y, z: own.z }, near: 18, rate: 1.7 })
      kit.shake(0.08)
    }
  }

  #draw(dt: number) {
    const { ground } = this.kit.ctx
    const out = 1 - smooth(this.#gone / 0.6)
    this.#flock.forEach((own, i) => {
      const born = elastic(clamp(this.#age / 0.9 - i * 0.09)) * out
      const earth = ground.height(own.x, own.z)
      this.#tall[i] += (earth - this.#tall[i]) * (this.#tall[i] ? Math.min(1, dt * 14) : 1)
      const pace = Math.hypot(own.vx, own.vz)
      const mark = this.#marks[i]
      if (own.fly > 0) {
        const k = 1 - own.fly / FLIGHT
        const high = 4 * k * (1 - k) * 3
        const spin = k * Math.PI * 4
        const c = Math.cos(spin / 2)
        const s = Math.sin(spin / 2)
        this.#herd.put(i, own.x, this.#tall[i] + high + 0.4, own.z, s * Math.cos(own.yaw), 0, -s * Math.sin(own.yaw), c, SIZE * born)
        mark?.set({ arrow: 0 })
        return
      }
      const beat = own.hop * Math.PI * 2
      const jump = own.home ? 0.3 : clamp(pace / 4) * 0.42
      const wave = Math.abs(Math.sin(beat / 2))
      const squash = 1 + (wave - 0.5) * 0.24 * clamp(pace / 2 + (own.home ? 0.6 : 0))
      const pitch = Math.cos(beat / 2) * 0.16 * clamp(pace / 3)
      const c = Math.cos(own.yaw / 2)
      const s = Math.sin(own.yaw / 2)
      const pc = Math.cos(pitch / 2)
      const ps = Math.sin(pitch / 2)
      this.#herd.put(i, own.x, this.#tall[i] + wave * jump, own.z, c * ps, s * pc, -s * ps, c * pc, SIZE * born * (2 - squash), SIZE * born * squash, SIZE * born * (2 - squash))
      const far = this.kit.away(own.x, own.z)
      mark?.set({ x: own.x, y: this.#tall[i], z: own.z, arrow: !own.home && far > 11 && this.#gone <= 0 ? 2.7 : 0 })
    })
    for (let i = this.#flock.length; i < HEADS; i++) this.#herd.hide(i)
    this.#herd.commit()
  }

  peek() {
    const { dx, dz, x, z } = this.#pen
    return this.#flock
      .filter(({ home }) => !home)
      .map((own) => {
        const gx = x + dx * (RADIUS + 2) - own.x
        const gz = z + dz * (RADIUS + 2) - own.z
        const long = Math.hypot(gx, gz) || 1
        return { x: own.x - (gx / long) * 3.4, y: this.#y, z: own.z - (gz / long) * 3.4 }
      })
  }

  leave() {
    this.#sign?.free()
    this.#sign = null
    for (const mark of this.#marks) mark?.free()
    this.#marks = []
  }

  fade(dt: number) {
    this.#age += dt
    this.#gone += dt
    const { position } = this.kit.car
    stepFlock(this.#flock, { x: position.x, z: position.z, pace: 0 }, this.#pen, dt)
    this.#draw(dt)
    const size = 1 - smooth((this.#gone - 0.2) / 0.5)
    if (size < 1) for (let i = 0; i < FENCES; i++) this.#shrink(i, size)
    this.#fences.commit()
    return this.#gone > 0.8
  }

  #shrink(i: number, size: number) {
    const { x, z, dx, dz } = this.#pen
    const start = Math.atan2(dz, dx) + OPEN
    const angle = start + ((i + 0.5) / FENCES) * (Math.PI * 2 - OPEN * 2)
    const fx = x + Math.cos(angle) * RADIUS
    const fz = z + Math.sin(angle) * RADIUS
    this.#fences.turn(i, fx, this.kit.ctx.ground.height(fx, fz), fz, Math.PI / 2 - angle, 1.06 * size, size, size)
  }

  shut() {
    if (this.#walls.length) this.kit.world.physics.removeStatics(this.#walls)
    this.#walls = []
    this.leave()
    super.shut()
  }
}
