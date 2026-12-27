import type { StaticSpec } from '../physics/shapes.ts'
import { Rock } from '../wings/beasts/rock.ts'
import type { Giant } from './giant.ts'
import { CENTRE } from './plan.ts'
import { spun, times } from './spine.ts'

const FLIP = [0, 1, 0, 0]
const NECK = [
  [1, 7],
  [2, 6.7],
  [3, 6.4],
  [4, 6.1],
  [5, 5.8]
]

const [q0, q1, q2, q3] = [new Float64Array(4), new Float64Array(4), new Float64Array(4), new Float64Array(4)]
const [a, b, c, d, e] = [new Float64Array(3), new Float64Array(3), new Float64Array(3), new Float64Array(3), new Float64Array(3)]
const PAD = { x: 3.2, z: 4.6, middle: -7 }
const inward = (off: number, free: number) => Math.sign(off) * Math.min(1.5, Math.max(0, Math.abs(off) - free) * 0.9)
const spot = { x: 0, y: 0, z: 0 }
const turn = { x: 0, y: 0, z: 0, w: 1 }

const shifted = (list: StaticSpec[], x: number, y: number, z: number) => list.map((spec) => ({ ...spec, at: [CENTRE.x + x, CENTRE.y + y, CENTRE.z + z], quat: FLIP }) as StaticSpec)

export class Body {
  #rock: Rock
  #head: number[] = []
  #jaw: number[] = []
  #neck: number[] = []
  #giant: Giant
  #was = new Float64Array(3)
  #turned = new Float64Array(4)
  #pushed = new Float64Array(3)
  #held = false
  #jawed = -1

  constructor(physics: any, giant: Giant) {
    this.#rock = new Rock(physics)
    this.#giant = giant
  }

  add(list: StaticSpec[]) {
    this.#rock.add(list)
  }

  head(head: StaticSpec[], jaw: StaticSpec[]) {
    const { spine } = this.#giant
    const [x, y, z] = spine.rest
    for (const spec of shifted(head, x, y, z)) this.#head.push(this.#rock.add([spec]))
    for (const spec of shifted(jaw, x, y, z)) this.#jaw.push(this.#rock.add([spec]))
    for (const [link, radius] of NECK) this.#neck.push(this.#rock.add([{ shape: 'ball', radius, surface: 'stone', at: [CENTRE.x + spine.links[link * 3], CENTRE.y + spine.links[link * 3 + 1], CENTRE.z + spine.links[link * 3 + 2]] } as StaticSpec]))
    this.#keep()
    this.follow()
  }

  #keep() {
    const { spine } = this.#giant
    this.#was.set(spine.spot)
    this.#turned.set(spine.turn)
  }

  follow() {
    const { spine, jaw } = this.#giant
    const rock = this.#rock
    const [x, y, z] = spine.spot
    times(spine.turn, FLIP, q0)
    for (const index of this.#head) {
      rock.move(index, CENTRE.x + x, CENTRE.y + y, CENTRE.z + z)
      rock.turn(index, q0[0], q0[1], q0[2], q0[3])
    }
    const half = jaw / 2
    q1[0] = Math.sin(half)
    q1[1] = q1[2] = 0
    q1[3] = Math.cos(half)
    times(spine.turn, q1, q2)
    times(q2, FLIP, q3)
    const { hinge, rest } = spine
    spine.point(hinge[0], hinge[1], hinge[2], a)
    spun(q2, rest[0] - hinge[0], rest[1] - hinge[1], rest[2] - hinge[2], b)
    for (const index of this.#jaw) {
      rock.move(index, CENTRE.x + a[0] + b[0], CENTRE.y + a[1] + b[1], CENTRE.z + a[2] + b[2])
      rock.turn(index, q3[0], q3[1], q3[2], q3[3])
    }
    this.#neck.forEach((index, i) => {
      const link = NECK[i][0] * 3
      rock.move(index, CENTRE.x + spine.links[link], CENTRE.y + spine.links[link + 1], CENTRE.z + spine.links[link + 2])
    })
  }

  carry(body: any, aboard: boolean, sim: number, idle = false) {
    const { spine, act, raise } = this.#giant
    const cradled = idle && (act === 'lift' || raise > 0)
    const { spot: now, turn: spin } = spine
    if (aboard) {
      const at = body.translation()
      const q = body.rotation()
      const v = body.linvel()
      const old = this.#turned
      q0[0] = -old[0]
      q0[1] = -old[1]
      q0[2] = -old[2]
      q0[3] = old[3]
      times(spin, q0, q1)
      spun(q1, at.x - CENTRE.x - this.#was[0], at.y - CENTRE.y - this.#was[1], at.z - CENTRE.z - this.#was[2], a)
      spot.x = CENTRE.x + now[0] + a[0]
      spot.y = CENTRE.y + now[1] + a[1]
      spot.z = CENTRE.z + now[2] + a[2]
      c[0] = (spot.x - at.x) / sim
      c[1] = (spot.y - at.y) / sim
      c[2] = (spot.z - at.z) / sim
      const moved = cradled || Math.abs(c[0]) + Math.abs(c[1]) + Math.abs(c[2]) > 1e-4
      if (cradled) this.#cradle(sim)
      if (moved) {
        body.setTranslation(spot, true)
        q2[0] = q.x
        q2[1] = q.y
        q2[2] = q.z
        q2[3] = q.w
        times(q1, q2, q3)
        turn.x = q3[0]
        turn.y = q3[1]
        turn.z = q3[2]
        turn.w = q3[3]
        body.setRotation(turn, true)
        spun(q1, v.x, v.y, v.z, b)
        if (cradled) this.#still(spin)
        spot.x = b[0]
        spot.y = b[1]
        spot.z = b[2]
        body.setLinvel(spot, true)
      }
      this.#pushed.set(c)
      this.#held = true
    } else if (this.#held) {
      this.#held = false
      const v = body.linvel()
      spot.x = v.x + this.#pushed[0]
      spot.y = v.y + Math.max(0, this.#pushed[1])
      spot.z = v.z + this.#pushed[2]
      body.setLinvel(spot, true)
    }
    this.#keep()
  }

  #cradle(sim: number) {
    const { spine } = this.#giant
    spine.back(spot.x - CENTRE.x, spot.y - CENTRE.y, spot.z - CENTRE.z, d)
    d[0] -= spine.rest[0]
    d[2] -= PAD.middle
    spun(spine.turn, inward(d[0], PAD.x) * sim, 0, inward(d[2], PAD.z) * sim, e)
    spot.x -= e[0]
    spot.y -= e[1]
    spot.z -= e[2]
  }

  #still(spin: ArrayLike<number>) {
    for (const [off, free, x, z] of [
      [d[0], PAD.x, 1, 0],
      [d[2], PAD.z, 0, 1]
    ]) {
      if (Math.abs(off) < free) continue
      spun(spin, x, 0, z, e)
      const away = b[0] * e[0] + b[1] * e[1] + b[2] * e[2]
      if (away * off <= 0) continue
      b[0] -= away * e[0]
      b[1] -= away * e[1]
      b[2] -= away * e[2]
    }
  }

  get ready() {
    return this.#head.length > 0
  }

  drop() {
    this.#rock.drop()
    this.#head.length = this.#jaw.length = this.#neck.length = 0
  }
}
