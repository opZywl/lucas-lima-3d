import { Vector3 } from 'three/webgpu'
import { magic, type MagicName } from '../../audio/magic'
import type { SpellId } from '../../spells/book'
import { Glyph, ROOM } from '../../spells/draw/glyph'
import { FIGURES, type FigureId } from '../../spells/draw/signs'
import { damp, smooth } from '../ease'
import type { Mark } from '../marks'
import { Play, type Verdict, type Words } from '../play'
import { rung } from '../rules/slalom'
import { SCALE, Tracing, facing, lay, nearest, type Bead, type Lesson } from '../rules/tracing'
import { WHITE, tone, type Tone } from '../tones'
import { semitone } from '../voice'

interface Chapter {
  figure: FigureId
  spell: SpellId
  seconds: number
  sound: MagicName
  color: Tone
}

interface Board {
  beads: Bead[]
  centre: Vector3
  yaw: number
}

const CHAPTERS: readonly Chapter[] = [
  { figure: 'circle', spell: 'hue', seconds: 12, sound: 'spellHue', color: tone('#ff8ad8') },
  { figure: 'eight', spell: 'clone', seconds: 16, sound: 'spellClone', color: tone('#7fffd0') },
  { figure: 'braces', spell: 'turbo', seconds: 9, sound: 'spellTurbo', color: tone('#ffd24a') }
]
const DRAW = 1.1
const STAND = 0.75
const TURN = 0.9
const BURST = 0.55
const SHOW = STAND + TURN + BURST
const AROUND = 0.7
const NOTE = 4
const STONES = 12
const FEW = 7
const DOWN = { x: 0, y: -1, z: 0 }
const ABOVE = 7
const STEP = 0.55
const DISMISSED: Words = [{ en: 'CLASS DISMISSED.', pt: 'APROVADO.' }, { en: 'homework: do it backwards', pt: 'lição de casa: tudo de trás para a frente' }]
const FAILED: Words = [{ en: 'SEE YOU NEXT TERM.', pt: 'DE RECUPERAÇÃO.' }, { en: 'the blackboard was the ground', pt: 'a lousa era o chão' }]

export default class SpellClass extends Play {
  within = 130
  #glyph!: Glyph
  #trace = new Tracing(ROOM)
  #mark: Mark | null = null
  #clock = 0
  #shown = 0
  #flare = -1
  #gone = 0
  #won = false
  #boards: Board[] = []
  #lessons: Lesson[] = []
  readonly #centre = new Vector3()
  readonly #aim = { x: 0, y: 0, z: 0 }
  readonly #from = { x: 0, y: 0, z: 0 }

  async build() {
    const { kit, group } = this
    this.#glyph = new Glyph()
    group.add(this.#glyph.mesh)
    const [lessons] = await Promise.all([kit.ctx.assets.json<Lesson[]>('spells/boards.json'), kit.enter(group), kit.bits.prepare(['star*', 'ball'])])
    this.#lessons = lessons
    group.visible = false
  }

  get #chapter() {
    return CHAPTERS[Math.min(this.done, CHAPTERS.length - 1)]
  }

  #floor = (x: number, z: number) => {
    const { ctx, world } = this.kit
    const base = ctx.ground.height(x, z)
    const from = this.#from
    from.x = x
    from.y = base + ABOVE
    from.z = z
    const top = world.physics.raycast(from, DOWN, ABOVE + 1, 'solid')?.point.y ?? base
    return top - base > STEP || ctx.ground.water(x, z) > base + 0.1 ? NaN : Math.max(base, top)
  }

  #plan(lesson: Lesson): Board[] | null {
    const { kit } = this
    let from: { x: number; z: number } = kit.car.position
    const boards: Board[] = []
    for (const [i, [x, z, turn]] of lesson.entries()) {
      const { figure } = CHAPTERS[i]
      const yaw = facing(figure, x - from.x, z - from.z, turn)
      const beads = lay(FIGURES[figure], { x, z }, yaw, this.#floor)
      if (!beads || beads.length > ROOM) return null
      boards.push({ beads, centre: new Vector3(x, kit.ctx.ground.height(x, z), z), yaw })
      from = { x, z }
    }
    return boards
  }

  #clear(x: number, z: number) {
    const { position } = this.kit.car
    const long = Math.hypot(x - position.x, z - position.z)
    const k = Math.max(0, 1 - SCALE / long)
    const door = { x: position.x + (x - position.x) * k, z: position.z + (z - position.z) * k }
    return this.#dry(door) && this.kit.lane(position, door.x, this.kit.ctx.ground.height(door.x, door.z), door.z)
  }

  #dry(goal: { x: number; z: number }) {
    const { ground, car } = this.kit.ctx
    for (let k = 1; k < STONES; k++) {
      const x = car.position.x + ((goal.x - car.position.x) * k) / STONES
      const z = car.position.z + ((goal.z - car.position.z) * k) / STONES
      if (ground.water(x, z) > ground.height(x, z) + 0.1) return false
    }
    return true
  }

  open() {
    const { position, forward } = this.kit.car
    const near = nearest(this.#lessons, position, forward).slice(0, FEW)
    const lesson = near.find(([[x, z]]) => this.#clear(x, z)) ?? near[0]
    const boards = lesson && this.#plan(lesson)
    if (!boards) return false
    this.#boards = boards
    this.#clock = this.#gone = 0
    this.#won = false
    this.#mark = this.kit.marks.take()?.set({ radius: 1.5, color: WHITE, alpha: 0.9, arrow: 3 }) ?? null
    this.#begin(boards[0])
    this.place = this.#aim
    this.group.visible = true
    return true
  }

  #begin({ beads, centre, yaw }: Board) {
    this.#trace.open(beads)
    this.#centre.copy(centre)
    this.#glyph.draw(beads, centre, yaw, this.#chapter.color as [number, number, number])
    this.#shown = this.#clock
    this.#flare = -1
    const { x, y, z } = beads[0]
    Object.assign(this.#aim, { x, y, z })
    magic.play('pageTurn', { position: this.#aim, volume: 0.8, rate: 0.8 })
  }

  soon(dt: number) {
    this.#show(dt)
    this.#point()
  }

  step(dt: number): Verdict | null {
    this.#show(dt)
    if (this.#flare >= 0) return this.#cast(dt)
    const { position, forward } = this.kit.car
    const { beads, lit } = this.#trace
    const before = Math.floor(this.#trace.touched / NOTE)
    const fresh = this.#trace.touch(position.x + forward.x * 0.9, position.y, position.z + forward.z * 0.9, this.#clock) + this.#trace.touch(position.x - forward.x * 0.9, position.y, position.z - forward.z * 0.9, this.#clock)
    if (fresh) {
      this.#glyph.light(lit, beads.length)
      const now = Math.floor(this.#trace.touched / NOTE)
      if (now > before) this.#chime(now)
    }
    if (this.#trace.done) this.#finish()
    this.#point()
    return null
  }

  #chime(step: number) {
    const { kit } = this
    const { x, y, z } = kit.car.position
    kit.voice.say('note', { position: kit.car.position, rate: semitone(rung(step)), volume: 0.7 })
    kit.bits.toss({ shape: 'star*', count: 2, x, y: y + 0.6, z, colors: [this.#chapter.color, WHITE], out: 3, up: 4, size: 0.5, life: 0.8, gravity: 2, drag: 1.4, spin: 1 })
  }

  #finish() {
    const { kit } = this
    this.#trace.fill(this.#clock)
    this.#glyph.light(this.#trace.lit, this.#trace.beads.length)
    this.#flare = 0
    if (this.#mark) this.#mark.arrow = this.#mark.alpha = 0
    kit.voice.say('star', { rate: semitone(this.done * 4) })
    kit.wave(this.#centre.x, this.#centre.y, this.#centre.z, 10, this.#chapter.color)
  }

  #cast(dt: number): Verdict | null {
    const { kit } = this
    const before = this.#flare
    this.#flare += dt
    const { spell, seconds, sound, color } = this.#chapter
    if (before < STAND + TURN && this.#flare >= STAND + TURN) {
      const { x, y, z } = this.#centre
      kit.bits.toss({ shape: 'star*', count: 26, x, y: y + 9, z, colors: [color, WHITE], out: 11, up: 8, size: 0.9, life: 1.5, gravity: 4, drag: 1.6, spin: 1 })
      kit.world.spells?.cast(spell, seconds)
      magic.play(sound, { position: kit.car.position })
      kit.confetti(x, y + 7, z, 0.6)
    }
    if (this.#flare < SHOW) return null
    const verdict = this.count()
    if (!verdict) this.#begin(this.#boards[this.done])
    return verdict
  }

  #show(dt: number) {
    this.#clock += dt
    const glyph = this.#glyph
    glyph.clock = this.#clock
    glyph.reveal = smooth((this.#clock - this.#shown) / DRAW) * 1.04
    const { x, z } = this.kit.car.position
    if (this.#flare < 0) return
    const t = this.#flare
    glyph.stand = t < STAND ? smooth(t / STAND) : 1 + AROUND * smooth((t - STAND) / TURN)
    glyph.burst = smooth((t - STAND - TURN) / BURST)
    this.#aim.x = damp(this.#aim.x, x, 4, dt)
    this.#aim.z = damp(this.#aim.z, z, 4, dt)
  }

  #point() {
    const { position } = this.kit.car
    const bead = this.#flare < 0 ? this.#trace.next(position.x, position.z) : null
    if (!bead) return
    const { x, y, z } = bead
    Object.assign(this.#aim, { x, y, z })
    this.#mark?.set({ x, y, z, alpha: 0.9, arrow: 2.8 + Math.sin(this.#clock * 5) * 0.3 })
  }

  peek() {
    const { beads, lit } = this.#trace
    return this.#flare >= 0 ? [] : beads.filter((_, i) => lit[i] < 0).map(({ x, y, z }) => ({ x, y, z }))
  }

  words(verdict: Verdict) {
    return verdict === 'won' ? DISMISSED : FAILED
  }

  leave(verdict: Verdict | null) {
    this.#won = verdict === 'won'
    this.#mark?.free()
    this.#mark = null
  }

  fade(dt: number) {
    this.#gone += dt
    this.#clock += dt
    this.#glyph.clock = this.#clock
    if (this.#won) return true
    this.#glyph.burst = smooth(this.#gone / 0.6)
    return this.#gone > 0.7
  }

  shut() {
    this.#mark?.free()
    this.#mark = null
    super.shut()
  }
}
