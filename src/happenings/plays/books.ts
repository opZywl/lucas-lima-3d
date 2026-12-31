import { Quaternion, Vector3 } from 'three/webgpu'
import { magic } from '../../audio/magic'
import { Sight } from '../../core/sight'
import { Books, HINGE, SHUT, gallop, lying, shelf, soar, stature, type Book } from '../../spells/draw/books'
import { Spring, clamp, damp, mix, smooth } from '../ease'
import type { Mark } from '../marks'
import { Play, type Verdict, type Words } from '../play'
import type { Spot3 } from '../reach'
import { rung } from '../rules/slalom'
import { Chart, Stampede, landings, type Runner } from '../rules/stampede'
import { PARTY, WHITE, tone, tones } from '../tones'
import { semitone } from '../voice'

const COUNT = 20
const SIZE = 1.9
const ROOST = 1.25
const RIDE = 0.95
const LAYER = 0.3 * RIDE
const DECK = 2.18
const AHEAD = -0.58
const REACH = 170
const NEAR = 8
const FAR = 27
const TOUCH = 1.25
const SURVEY = 14
const HEARD = 38
const HOP = 0.45
const WHIRL = 1.5
const PARTING = 3.7
const RUIN = 2.6
const ARROWS = 42
const COVERS = tones('#e8485a', '#2aa6b8', '#ffb43c', '#7a5ad8', '#3dbf86', '#ff7fa8', '#3f78d0')
const SCRAPS = [WHITE, tone('#fff0c8'), tone('#a48fd6')]
const SHOP = 'mistico'
const LANDS = [SHOP, 'arcano']
const ELSEWHERE = 45
const GOLDEN = 2.39996
const LEVEL = { x: 0, y: 0, z: 0, w: 1 }
const ROOM = { x: 0.85, y: 0.5, z: 0.85 }
const UP = new Vector3(0, 1, 0)
const FRONT = new Vector3(0, 0, 1)
const RETURNED: Words = [{ en: 'RETURNED ON TIME.', pt: 'DEVOLVIDOS NO PRAZO.' }, { en: 'no late fee, for once', pt: 'sem multa, pela primeira vez' }]
const OVERDUE: Words = [{ en: 'BOOKS OVERDUE.', pt: 'LIVROS ATRASADOS.' }, { en: 'the fine is on its way', pt: 'a multa já está a caminho' }]

export default class RunawayBooks extends Play {
  within = 110
  #books!: Books
  #herd = new Stampede(COUNT)
  #chart!: Chart
  #home: Spot3 = { x: 0, y: 0, z: 0 }
  #marks: (Mark | null)[] = []
  #deaf: (() => void) | null = null
  #gone = 0
  #verdict: Verdict | null = null
  #rustle = 0
  #clock = 0
  readonly #aim = { x: 0, y: 0, z: 0 }
  readonly #middle = { x: 0, y: 0, z: 0 }
  readonly #sway = { x: new Spring(0, 80, 6), z: new Spring(0, 80, 6), y: new Spring(0, 150, 9) }
  readonly #flow = new Vector3()
  readonly #push = new Vector3()
  readonly #seat = new Vector3()
  readonly #upright = new Quaternion()
  readonly #back = new Quaternion()
  readonly #goal = new Quaternion()
  readonly #tilt = new Quaternion()
  readonly #axis = new Vector3()
  readonly #sight = new Sight()

  async build() {
    const { kit, group } = this
    this.#books = new Books(await shelf(kit.ctx.assets), COUNT, true)
    this.#books.all.forEach((book, i) => book.dye(...COVERS[i % COVERS.length]))
    group.add(this.#books.mesh)
    await Promise.all([kit.enter(group), kit.bits.prepare(['paper', 'star*'])])
    group.visible = false
  }

  open() {
    const { kit } = this
    const { ground } = kit.ctx
    const homes = kit.world.regions
      .points('books')
      .map(({ region, at }) => ({ at, away: kit.away(at[0], at[2]) + (region === SHOP ? 0 : ELSEWHERE), region }))
      .filter(({ region, away }) => LANDS.includes(region) && away < REACH)
    if (!homes.length) return false
    const [x, y, z] = homes.reduce((best, own) => (own.away < best.away ? own : best)).at
    Object.assign(this.#home, { x, y, z })
    this.#chart = new Chart((px, pz) => this.#cell(px, pz), (px, pz) => ground.height(px, pz))
    const spots = landings(this.#home, COUNT, NEAR, FAR, this.#chart.at, Math.random)
    if (spots.length < this.entry.goal) return false
    this.#herd.open(this.#home, spots)
    this.#marks = this.#herd.all.map(() => kit.marks.take()?.set({ radius: 0.01, alpha: 0, color: PARTY[1] }) ?? null)
    this.#deaf = kit.ctx.events.on('horn', () => this.#hush())
    this.#flow.copy(kit.flow)
    this.#gone = this.#rustle = this.#clock = 0
    this.#verdict = null
    Object.assign(this.#aim, { x, y: ground.height(x, z), z })
    this.place = this.#aim
    this.#whirl()
    this.#books.all.forEach((book, i) => {
      book.shown = true
      book.place.set(this.#herd.all[i].at.x, y, this.#herd.all[i].at.z, 0.02)
      book.keep()
    })
    this.group.visible = true
    return true
  }

  #cell(x: number, z: number) {
    const { kit } = this
    const y = kit.free(x, z, 0.9, 7)
    const middle = this.#middle
    middle.x = x
    middle.y = y + 1.15
    middle.z = z
    return Number.isNaN(y) || kit.world.physics.occupied(middle, LEVEL, ROOM) ? NaN : y
  }

  #hush() {
    const { kit } = this
    if (this.#gone > 0 || !this.#herd.honk(kit.car.position, HEARD)) return
    magic.play('pageTurn', { position: kit.car.position, volume: 1, rate: 0.7 })
  }

  #whirl() {
    const { x, y, z } = this.#home
    const spin = this.#clock * WHIRL
    this.#herd.all.forEach(({ at, legs }, i) => {
      const angle = spin * (1 + (i % 3) * 0.25) + i * GOLDEN
      const wide = 2.4 + (i % 5) * 0.75
      at.x = x + Math.sin(angle) * wide
      at.z = z + Math.cos(angle) * wide
      at.y = y + (i % 4) * 0.8 + Math.sin(spin * 1.7 + i) * 0.5
      legs.yaw = angle + Math.PI / 2
    })
  }

  soon(dt: number) {
    this.#whirl()
    this.#draw(dt)
    this.#murmur(dt, this.#home, 1.2)
  }

  go() {
    this.#herd.go()
    const { x, y, z } = this.#home
    magic.play('bookFlutter', { position: this.#home, volume: 1.4, rate: 1.1 })
    this.kit.bits.toss({ shape: 'paper', count: 24, x, y, z, colors: SCRAPS, out: 8, up: 7, size: 0.8, life: 2.6, gravity: 5, drag: 1.4, spin: 1 })
  }

  step(dt: number): Verdict | null {
    const { kit } = this
    const { position } = kit.car
    this.#run(dt)
    let news: Verdict | null = null
    for (const runner of this.#herd.all) {
      const { at } = runner
      if (!runner.abroad || Math.hypot(at.x - position.x, at.z - position.z) > 8 || kit.gap(at.x, at.y + 0.5, at.z) > TOUCH) continue
      this.#catch(runner)
      news = this.count() ?? news
    }
    for (const { mood, at } of this.#herd.steps) if (mood === 'bolt' && Math.random() < 0.5) kit.bits.toss({ shape: 'paper', count: 1, x: at.x, y: at.y + 0.3, z: at.z, colors: SCRAPS, out: 1.5, up: 3, size: 0.45, life: 1, gravity: 4, drag: 1.5, spin: 1 })
    this.#point(dt)
    this.#draw(dt)
    return news
  }

  #run(dt: number) {
    this.#chart.left = SURVEY
    this.#herd.step(dt, this.kit.car.position, this.#chart.at)
  }

  #catch(runner: Runner) {
    const { kit } = this
    const { x, y, z } = runner.at
    this.#herd.take(runner)
    this.#sway.y.speed -= 1.6
    kit.bits.toss({ shape: 'paper', count: 8, x, y: y + 0.8, z, colors: SCRAPS, out: 5, up: 5, size: 0.6, life: 1.3, gravity: 5, drag: 1.6, spin: 1 })
    kit.bits.toss({ shape: 'star*', count: 3, x, y: y + 1.4, z, colors: PARTY, out: 3, up: 5, size: 0.6, life: 0.8, gravity: 3, drag: 1.5, spin: 1 })
    magic.play('pageTurn', { position: runner.at, volume: 1, rate: 1.3 })
    kit.voice.say('pop', { position: kit.car.position, rate: semitone(rung(this.done)), volume: 0.8 })
  }

  #murmur(dt: number, position: Spot3, gap: number) {
    this.#rustle -= dt
    if (this.#rustle > 0) return
    this.#rustle = gap * (0.7 + Math.random() * 0.6)
    magic.play('bookFlutter', { position, volume: 0.8, rate: 0.95 + Math.random() * 0.3 })
  }

  #point(dt: number) {
    const { position } = this.kit.car
    let gap = Infinity
    let best: Runner | null = null
    this.#herd.all.forEach((runner, i) => {
      const { at } = runner
      const away = Math.hypot(at.x - position.x, at.z - position.z)
      const mark = this.#marks[i]
      if (mark) {
        mark.x = at.x
        mark.y = at.y
        mark.z = at.z
        mark.arrow = runner.abroad && away < ARROWS ? 3 : 0
      }
      if (!runner.abroad || away >= gap) return
      best = runner
      gap = away
    })
    if (best) Object.assign(this.#aim, (best as Runner).at)
    if (best && gap < 40) this.#murmur(dt, this.#aim, 0.8)
  }

  #lean(dt: number) {
    const { flow, car } = this.kit
    const { x, y, z } = this.#sway
    if (dt <= 0) return
    const { quaternion: q } = car
    const up = 1 - 2 * (q.x * q.x + q.z * q.z)
    this.#upright.setFromAxisAngle(UP, Math.atan2(-car.forward.x, -car.forward.z)).slerp(q, smooth((up - 0.35) / 0.4))
    const push = this.#push.copy(this.#flow).sub(flow).divideScalar(Math.max(dt, 1 / 120)).applyQuaternion(this.#back.copy(this.#upright).invert())
    this.#flow.copy(flow)
    x.goal = clamp(push.x * 0.05, -1, 1)
    z.goal = clamp(push.z * 0.04, -0.8, 0.8)
    y.goal = clamp(push.y * 0.02, -0.3, 0.5)
    x.step(dt)
    y.step(dt)
    z.step(dt)
  }

  #stack(seat: number, out: Vector3, turn: Quaternion) {
    const { x, y, z } = this.#sway
    const level = seat >> 1
    const cross = level % 2
    const aside = (seat % 2 ? 1 : -1) * 0.33 * RIDE
    const share = ((level + 1) / 8) ** 1.6
    out.set((cross ? 0 : aside) + x.value * share, DECK + level * LAYER * (1 + Math.max(-0.15, y.value)), AHEAD + (cross ? aside : 0) + z.value * share)
    out.applyQuaternion(this.#upright).add(this.kit.car.position as Vector3)
    this.#tilt.setFromAxisAngle(this.#axis.set(z.value, 0, -x.value).normalize(), Math.hypot(x.value, z.value) * share * 0.55)
    turn.copy(this.#upright).multiply(this.#tilt).multiply(lying((cross ? 0 : Math.PI / 2) + Math.sin(seat * 7.3) * 0.12 + (seat % 2) * Math.PI, this.#back))
  }

  #draw(dt: number) {
    const { kit } = this
    this.#clock += dt
    this.#lean(dt)
    const { camera } = kit.ctx
    this.#sight.aim(camera)
    this.#herd.all.forEach((runner, i) => this.#pose(runner, this.#books.all[i], i, dt))
    this.#books.flush(camera.position, this.#sight, 220)
  }

  #pose(runner: Runner, book: Book, i: number, dt: number) {
    const { legs, mood, at, age } = runner
    const time = this.#clock
    const off = this.#off(runner, i)
    const { place, pose, look } = book
    book.keep()
    const flap = Math.sin(time * 11 + i * 1.7)
    let open = 0.32 + flap * 0.62
    let bend = Math.cos(time * 11 + i * 1.7) * 0.5
    let leaf = 0
    let size = ROOST
    let lift = 0
    let quick = 14
    let glow = 0.55
    const goal = this.#goal
    if (off > 0) {
      if (mood === 'taken') this.#stack(runner.seat, this.#seat, goal)
      else this.#seat.set(at.x, at.y, at.z)
      const angle = legs.yaw + off * 2.6
      const wide = smooth(off / 0.8) * (2 + (i % 4))
      soar(angle + Math.PI / 2, 0.7, 0.5, goal)
      size = mood === 'taken' ? RIDE : SIZE
      place.x = this.#seat.x + Math.sin(angle) * wide
      place.y = this.#seat.y + off * 4 + off * off * 7
      place.z = this.#seat.z + Math.cos(angle) * wide
    } else if (mood === 'taken') {
      const k = clamp(age / HOP)
      this.#stack(runner.seat, this.#seat, goal)
      size = mix(SIZE, RIDE, smooth(k))
      open = mix(open, SHUT, smooth(k * 2.4))
      bend = 0
      glow = 0.2
      const { from } = runner
      const y = mix(from.y + 0.8, this.#seat.y, k) + Math.sin(k * Math.PI) * 2.2
      at.x = mix(from.x, this.#seat.x, k)
      at.y = y
      at.z = mix(from.z, this.#seat.z, k)
      if (k < 1) goal.multiply(this.#tilt.setFromAxisAngle(FRONT, (1 - k) * 7))
      quick = k < 1 ? 26 : 60
    } else if (mood === 'roost' || mood === 'leap') {
      soar(legs.yaw, mood === 'leap' ? -0.35 : 0.12, 0.3, goal)
      size = mood === 'leap' ? mix(ROOST, SIZE, smooth((age - runner.wait) / runner.span)) : ROOST * smooth(time / 0.7 - i * 0.05)
    } else if (mood === 'dead') {
      goal.setFromAxisAngle(UP, legs.yaw + i)
      open = 0.07 + Math.max(0, age - 2) * 0.5 * (0.5 + 0.5 * flap)
      bend = 0
      leaf = 0.12 + 0.12 * Math.sin(time * 3 + i)
      lift = 0.07
      size = SIZE
      glow = 0.3
    } else {
      const tired = mood === 'puffed'
      const k = tired ? 0 : legs.startled ? legs.hop / 2.4 : legs.hop
      const beat = Math.sin(legs.phase) >= 0 ? Math.cos(legs.phase) : -Math.cos(legs.phase)
      gallop(legs.yaw, tired ? Math.sin(age * 26) * 0.04 : beat * (mood === 'bolt' ? 0.34 : 0.22), goal)
      open = tired ? 1 + Math.sin(age * 15) * 0.17 : mix(1.42, 0.62, k)
      bend = tired ? 0 : -0.22 * beat
      leaf = 0.1 * k
      size = SIZE
      lift = k * (legs.startled ? 1.5 : mood === 'bolt' ? 0.75 : 0.45)
      quick = 20
    }
    const share = 1 - Math.exp(-quick * dt)
    pose.x += (open - pose.x) * share
    pose.y += (open - pose.y) * share
    pose.z += (bend - pose.z) * share
    pose.w += (leaf - pose.w) * share
    look.w += (glow - look.w) * share
    book.face(goal, share)
    place.w = Math.max(0.001, (mood === 'taken' || mood === 'roost' ? size : damp(place.w, size, 14, dt)) * this.#fading(off))
    if (off > 0) return
    const stands = mood === 'loose' || mood === 'bolt' || mood === 'puffed'
    const foot = stands ? stature(pose.x) : mood === 'dead' ? HINGE * 0.5 : 0
    place.x = at.x
    place.y = at.y + foot * place.w + lift
    place.z = at.z
  }

  #off({ mood, seat }: Runner, i: number) {
    return this.#verdict === 'won' ? this.#gone - 1.1 - (mood === 'taken' ? this.#herd.taken - seat : i) * 0.05 : 0
  }

  #fading(off: number) {
    if (this.#gone <= 0) return 1
    if (this.#verdict === 'won') return 1 - smooth((off - 0.9) / 0.6)
    return 1 - smooth((this.#gone - (this.#verdict ? RUIN - 0.6 : 0)) / 0.5)
  }

  peek() {
    return this.#herd.all.filter((runner) => runner.abroad).map(({ at }) => ({ ...at }))
  }

  words(verdict: Verdict) {
    return verdict === 'won' ? RETURNED : OVERDUE
  }

  leave(verdict: Verdict | null) {
    this.#verdict = verdict
    if (verdict === 'lost') this.#spill()
    this.#clear()
  }

  #spill() {
    const { position } = this.kit.car
    this.#herd.all.forEach((runner, i) => {
      if (runner.mood !== 'taken') return
      const angle = i * GOLDEN
      const [x, z] = [position.x + Math.sin(angle) * (7 + (i % 3)), position.z + Math.cos(angle) * (7 + (i % 3))]
      this.#herd.leap(runner, runner.at, { x, y: this.kit.ctx.ground.height(x, z), z }, i * 0.03)
    })
    magic.play('bookFlutter', { position, volume: 1.4, rate: 0.85 })
  }

  #clear() {
    this.#deaf?.()
    this.#deaf = null
    for (const mark of this.#marks) mark?.free()
    this.#marks = []
  }

  fade(dt: number) {
    this.#gone += dt
    if (this.#verdict === 'lost') this.#run(dt)
    this.#draw(dt)
    return this.#gone > (this.#verdict === 'won' ? PARTING : this.#verdict ? RUIN : 0.6)
  }

  shut() {
    this.#clear()
    for (const book of this.#books?.all ?? []) book.shown = false
    super.shut()
  }
}
