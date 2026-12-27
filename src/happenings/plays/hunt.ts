import type { Hunt } from '../../hunt/hunt'
import type { Text } from '../../types'
import type { Mark } from '../marks'
import { Play, type Verdict } from '../play'
import { tone } from '../tones'
import { rung } from '../rules/slalom'
import { semitone } from '../voice'

const PULL = 135
const RUST = tone('#ff8a4a')
const PALE = tone('#fff3c4')
const HAIR: Text = { en: 'It got away by a hair!', pt: 'Escapou por um triz!' }
const NERVE: Text = { en: 'The fleet lost its nerve at the fog', pt: 'A frota perdeu a coragem na névoa' }
const SAFE: Text = { en: 'The dragon is free', pt: 'O dragão está livre' }

export default class HuntPlay extends Play {
  #hunt: Hunt | null = null
  readonly #marks: (Mark | null)[] = []
  #guide: Mark | null = null
  readonly #aim = { x: 0, y: 0, z: 0 }

  async build() {}

  open() {
    this.#hunt = (this.kit.world as unknown as { hunt?: Hunt | null }).hunt ?? null
    if (!this.#hunt?.chase()) return false
    this.place = this.#aim
    this.#point(this.#hunt.pursuit.spot, PULL)
    for (const { vessel } of this.#hunt.pursuit.hounds) {
      const mark = this.kit.marks.take()
      mark?.set({ x: vessel.ship.x, y: 0, z: vessel.ship.z, radius: 0.1, alpha: 0, color: RUST, arrow: 0, beam: 0 })
      this.#marks.push(mark)
    }
    this.#guide = this.kit.marks.take()
    this.#guide?.set({ radius: 0.1, alpha: 0, color: PALE, arrow: 0, beam: 0 })
    this.#show()
    return true
  }

  soon() {
    const { pursuit } = this.#hunt!
    pursuit.nearest(this.kit.car.position)
    this.#point(pursuit.spot, PULL)
    this.#show()
  }

  step(): Verdict | null {
    const { pursuit } = this.#hunt!
    const { kit } = this
    if (pursuit.out > this.done) {
      this.done = Math.min(this.goal, pursuit.out)
      kit.voice.say('star', { rate: semitone(rung(this.done)) })
    }
    this.#point(pursuit.head, Infinity)
    this.#show()
    if (this.done >= this.goal) return 'won'
    return pursuit.state === 'run' ? null : 'lost'
  }

  leave(verdict: Verdict | null) {
    this.#clear()
    this.#hunt?.pursuit.finish()
    if (verdict === 'won') this.kit.world.ui.toast(SAFE)
    else if (verdict === 'lost') this.kit.world.ui.toast(HAIR, NERVE)
  }

  shut() {
    this.#clear()
    super.shut()
  }

  #clear() {
    for (const mark of this.#marks) mark?.free()
    this.#marks.length = 0
    this.#guide?.free()
    this.#guide = null
  }

  #point(to: { x: number; z: number }, most: number) {
    const { x, z } = this.kit.car.position
    const away = Math.hypot(to.x - x, to.z - z)
    const k = away > most ? most / away : 1
    this.#aim.x = x + (to.x - x) * k
    this.#aim.y = 1
    this.#aim.z = z + (to.z - z) * k
  }

  #show() {
    const { hounds, runner } = this.#hunt!.pursuit
    if (this.#guide && runner) {
      this.#guide.x = runner.x
      this.#guide.y = runner.y
      this.#guide.z = runner.z
      this.#guide.arrow = runner.size * 0.5 + 1.8
    }
    for (let i = 0; i < hounds.length; i++) {
      const mark = this.#marks[i]
      if (!mark) continue
      const { vessel: { ship }, out } = hounds[i]
      if (out || ship.mode !== 'sail') {
        mark.free()
        this.#marks[i] = null
        continue
      }
      mark.x = ship.x
      mark.y = ship.y
      mark.z = ship.z
      mark.arrow = ship.mast + 2.4
    }
  }
}
