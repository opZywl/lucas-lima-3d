import type { Hunt } from '../../hunt/hunt'
import type { Text } from '../../types'
import type { Mark } from '../marks'
import { Play, type Verdict } from '../play'
import { GOLD, tone } from '../tones'
import { Ram } from '../rules/ram'
import { rung } from '../rules/slalom'
import { semitone } from '../voice'

const RUST = tone('#ff8a4a')
const PALE = tone('#fff3c4')
const FOAM = [tone('#ffffff'), tone('#bfe9f4'), ...GOLD]
const HAIR: Text = { en: 'It got away by a hair!', pt: 'Escapou por um triz!' }
const NERVE: Text = { en: 'The fleet lost its nerve at the fog', pt: 'A frota perdeu a coragem na névoa' }
const SAFE: Text = { en: 'The dragon is free', pt: 'O dragão está livre' }

export default class HuntPlay extends Play {
  within = 340
  #hunt: Hunt | null = null
  readonly #rams: Ram[] = []
  readonly #marks: (Mark | null)[] = []
  #guide: Mark | null = null
  readonly #aim = { x: 0, y: 0, z: 0 }

  async build() {}

  open() {
    this.#hunt = (this.kit.world as unknown as { hunt?: Hunt | null }).hunt ?? null
    if (!this.#hunt?.chase()) return false
    this.place = this.#aim
    this.#point(this.#hunt.pursuit.spot)
    this.#rams.length = 0
    for (const { vessel } of this.#hunt.pursuit.hounds) {
      this.#rams.push(new Ram(vessel))
      const mark = this.kit.marks.take()
      mark?.set({ x: vessel.ship.x, y: 0, z: vessel.ship.z, radius: 0.1, alpha: 0, color: RUST, arrow: 0, beam: 0 })
      this.#marks.push(mark)
    }
    this.#guide = this.kit.marks.take()
    this.#guide?.set({ radius: 0.1, alpha: 0, color: PALE, arrow: 0, beam: 0 })
    this.#show()
    return true
  }

  soon(dt: number) {
    const { pursuit } = this.#hunt!
    pursuit.nearest(this.kit.car.position)
    this.#point(pursuit.spot)
    this.#bump(dt)
    this.#show()
  }

  step(dt: number): Verdict | null {
    const { pursuit } = this.#hunt!
    const { kit } = this
    this.#bump(dt)
    if (pursuit.out > this.done) {
      this.done = Math.min(this.goal, pursuit.out)
      kit.voice.say('star', { rate: semitone(rung(this.done)) })
    }
    this.#point(pursuit.head)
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

  #point({ x, z }: { x: number; z: number }) {
    this.#aim.x = x
    this.#aim.y = 1
    this.#aim.z = z
  }

  #bump(dt: number) {
    const { kit } = this
    if (kit.world.vehicle.wrecked) return
    for (const ram of this.#rams) {
      const push = ram.step(dt, kit.car)
      if (!push) continue
      if (!push.hit) {
        kit.nudge(push.x, 0, push.z)
        continue
      }
      const { x, y, z } = kit.car.position
      kit.fling(push.x, push.y, push.z, push.spin)
      kit.bits.toss({ shape: 'star*', count: 9, x, y: y + 1.4, z, colors: FOAM, out: 9, up: 6, size: 0.6, life: 0.7, gravity: 7, drag: 1.6, spread: 0.7 })
      kit.bits.toss({ shape: 'hoop*', count: 1, x, y: y + 1, z, colors: FOAM, out: 0, up: 0, size: 5, vary: 0, life: 0.26, gravity: 0, spin: 0, spread: 0, end: 1.6 })
      kit.voice.say('smash', { position: kit.car.position, rate: 1.1 })
      kit.shake(0.7)
    }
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
