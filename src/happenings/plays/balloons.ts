import { CylinderGeometry, LatheGeometry, SplineCurve, Vector2, type BufferGeometry } from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { painted } from '../../core/paint'
import { tempo } from '../../core/tempo'
import { Crowd } from '../crowd'
import { elastic, smooth } from '../ease'
import type { Mark } from '../marks'
import { closestLane, stretch } from '../path'
import { Play, type Verdict } from '../play'
import { Streak, rung, slalom, type Seat } from '../rules/slalom'
import { PARTY, WHITE, type Tone } from '../tones'
import { semitone } from '../voice'

const COUNT = 24
const SPACING = 7.2
const RADIUS = 0.82
const HEIGHT = 1.75
const ONE_COLOR: Tone[] = [WHITE]

function balloon(): BufferGeometry {
  const outline = [[0, -1.02], [0.17, -1], [0.11, -0.9], [0.3, -0.74], [0.6, -0.36], [0.76, 0.02], [0.78, 0.3], [0.64, 0.62], [0.36, 0.84], [0, 0.9]]
  const skin = new LatheGeometry(new SplineCurve(outline.map(([x, y]) => new Vector2(x, y))).getPoints(15).map(({ x, y }) => new Vector2(Math.max(0, x), y)), 20)
  const string = new CylinderGeometry(0.022, 0.022, 0.9, 5, 1, true).translate(0, -1.42, 0)
  const merged = mergeGeometries([skin, string])!
  merged.deleteAttribute('uv')
  return merged
}

export default class Balloons extends Play {
  #crowd!: Crowd
  #seats: Seat[] = []
  #state = new Float32Array(COUNT)
  #tones: Tone[] = []
  #streak = new Streak()
  #mark: Mark | null = null
  #age = 0
  #leaving = 0

  async build() {
    const { kit, group } = this
    const skin = painted({ rough: 0.32 })
    this.#crowd = new Crowd('balloons', balloon(), skin, COUNT, { shadow: true, tinted: true })
    group.add(this.#crowd.mesh)
    await Promise.all([kit.enter(group), kit.bits.prepare(['paper', 'star*', 'hoop*'])])
    group.visible = false
  }

  open() {
    const { kit } = this
    const { position, forward } = kit.car
    const near = closestLane(kit.lanes, position.x, position.z)
    if (!near || near.gap > 130) return false
    const run = stretch(near.lane.path, near.at, forward.x, forward.z, 24, SPACING * (COUNT - 1))
    if (!run) return false
    this.#seats = slalom(run, COUNT, 2.7, (x, z) => kit.free(x, z, 0.9))
    if (this.#seats.length < this.entry.goal) this.goal = Math.floor(this.#seats.length * 0.84)
    else this.goal = this.entry.goal
    if (this.goal < 10) return false
    this.#age = this.#leaving = 0
    this.#state.fill(0)
    this.#tones = this.#seats.map((_, i) => PARTY[Math.floor(i / 2) % PARTY.length])
    this.#crowd.clear()
    this.#tones.forEach((tone, i) => this.#crowd.tint(i, ...tone))
    const [first] = this.#seats
    this.place = { x: first.x, y: first.y, z: first.z }
    this.#mark = kit.marks.take()
    this.#mark?.set({ ...this.place, radius: 3.4, color: PARTY[1], arrow: 4.4, beam: 26 })
    this.group.visible = true
    return true
  }

  soon(dt: number) {
    this.#draw(dt)
  }

  go() {
    this.#mark?.free()
    this.#mark = null
  }

  step(dt: number): Verdict | null {
    this.#streak.step(dt)
    this.#draw(dt)
    const { kit } = this
    let news: Verdict | null = null
    this.#seats.forEach((seat, i) => {
      if (this.#state[i]) return
      const y = seat.y + HEIGHT
      if (kit.gap(seat.x, y, seat.z) > RADIUS + 0.12) return
      this.#state[i] = 1
      this.#pop(i, seat, y)
      news = this.count() ?? news
    })
    if (news === 'won' && !kit.calm) tempo.slow(0.3, 0.5)
    return news
  }

  #pop(i: number, { x, z }: Seat, y: number) {
    const { kit } = this
    const chain = this.#streak.hit()
    const push = { vx: kit.flow.x * 0.7, vz: kit.flow.z * 0.7 }
    kit.bits.toss({ shape: 'paper', count: 12, x, y, z, colors: [this.#tones[i], this.#tones[i], WHITE], out: 6, up: 4.5, size: 0.36, life: 1, gravity: 10, drag: 1.8, spin: 10, spread: 0.5, bounce: 0.3, ...push })
    kit.bits.toss({ shape: 'hoop*', count: 1, x, y, z, colors: ONE_COLOR, out: 0, up: 0, size: 2.6, vary: 0, life: 0.24, gravity: 0, spin: 0, spread: 0, end: 1.6, ...push })
    kit.bits.toss({ shape: 'star*', count: 4, x, y, z, colors: ONE_COLOR, out: 7, up: 3, size: 0.42, life: 0.45, gravity: 2, drag: 3, spread: 0.3, ...push })
    kit.voice.say('pop', { position: { x, y, z }, rate: semitone(rung(chain - 1)), near: 16 })
    kit.shake(0.1)
  }

  #draw(dt: number) {
    this.#age += dt
    const { position } = this.kit.car
    const eye = this.kit.ctx.camera.position
    this.#seats.forEach((seat, i) => {
      if (this.#state[i]) return this.#crowd.hide(i)
      const close = Math.hypot(eye.x - seat.x, eye.y - seat.y - HEIGHT, eye.z - seat.z)
      const born = elastic(Math.min(1, Math.max(0, this.#age - 0.12 * i) / 1.1)) * smooth((close - 1.6) / 3)
      if (born <= 0.01) return this.#crowd.hide(i)
      const phase = this.#age * 1.7 + i * 1.9
      const away = Math.hypot(position.x - seat.x, position.z - seat.z)
      const scared = away < 7 ? (1 - away / 7) * 0.12 : 0
      const beat = 1 + Math.sin(phase * 1.6) * 0.03 + Math.sin(this.#age * 26) * scared
      const up = this.#leaving > 0 ? smooth(this.#leaving / 2.6) ** 1.5 * 34 : 0
      const lean = 0.12 + this.#leaving * 0.06
      const lx = Math.sin(phase) * lean
      const lz = Math.cos(phase * 0.8) * lean
      const long = Math.hypot(lx, lz, 1)
      this.#crowd.put(i, seat.x + Math.sin(phase) * (0.18 + up * 0.08), seat.y + HEIGHT + Math.sin(phase * 1.3) * 0.14 + up, seat.z + Math.cos(phase * 0.8) * 0.18, lx / long, 0, lz / long, 1 / long, born * (2 - beat), born * beat, born * (2 - beat))
    })
    for (let i = this.#seats.length; i < COUNT; i++) this.#crowd.hide(i)
    this.#crowd.commit()
  }

  peek() {
    return this.#seats.filter((_, i) => !this.#state[i])
  }

  leave() {
    this.#mark?.free()
    this.#mark = null
  }

  fade(dt: number) {
    this.#leaving += dt
    this.#draw(dt)
    return this.#leaving > 2.8
  }
}
