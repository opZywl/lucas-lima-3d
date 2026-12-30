import { crossing, type Gate, type Spot3 } from './gate.ts'

const PATIENCE = 100
const TELEPORT = 30

export type CourseNews = 'start' | 'gate' | 'finish' | 'lost' | null

export class Course {
  seconds = 0
  running = false
  passed = 0
  order: number[] = []
  readonly start: Gate
  readonly gates: Gate[]
  #since = 0
  #way: 1 | -1 = 1
  #before: Spot3 | null = null

  constructor(start: Gate, gates: Gate[]) {
    this.start = start
    this.gates = gates
  }

  get way() {
    return this.#way
  }

  get next(): Gate {
    return this.running && this.passed < this.order.length ? this.gates[this.order[this.passed]] : this.start
  }

  get after(): Gate | null {
    if (!this.running || this.passed >= this.order.length) return null
    const index = this.passed + 1
    return index < this.order.length ? this.gates[this.order[index]] : this.start
  }

  stop() {
    this.running = false
    this.seconds = 0
    this.passed = 0
  }

  update(dt: number, at: Spot3): CourseNews {
    const before = this.#before
    this.#before = { x: at.x, y: at.y, z: at.z }
    if (!before || Math.abs(at.x - before.x) + Math.abs(at.z - before.z) > TELEPORT) return null
    if (this.running) {
      this.seconds += dt
      this.#since += dt
    }
    const line = crossing(this.start, before, at)
    if (!this.running) {
      if (!line) return null
      this.#begin(line)
      return 'start'
    }
    if (this.passed < this.order.length) {
      if (crossing(this.gates[this.order[this.passed]], before, at)) {
        this.passed++
        this.#since = 0
        return 'gate'
      }
      if (line && this.passed === 0 && this.seconds > 0.5) {
        this.#begin(line)
        return 'start'
      }
      if (this.#since > PATIENCE) {
        this.stop()
        return 'lost'
      }
      return null
    }
    if (line === this.#way) {
      this.running = false
      return 'finish'
    }
    if (this.#since > PATIENCE) {
      this.stop()
      return 'lost'
    }
    return null
  }

  #begin(way: 1 | -1) {
    this.#way = way
    this.seconds = 0
    this.#since = 0
    this.passed = 0
    this.running = true
    this.order = this.gates.map((_, i) => i)
    if (way < 0) this.order.reverse()
  }
}
