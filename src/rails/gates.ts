import { Color, Euler, MathUtils, Matrix4, Vector3 } from 'three/webgpu'
import { HALO, type Glow } from '../hunt/draw/glow.ts'
import type { Piece } from '../shores/gear.ts'
import type { Line } from './line.ts'
import { LENGTH, type Timetable } from './timetable.ts'
import type { RailStage } from './train.ts'

export interface Post {
  readonly at: readonly number[]
  readonly yaw: number
  readonly side: number
  readonly face: number
}

export const CROSS = 539.8
const AHEAD = 7
const TAIL = 3
const PIVOT = 1.35
const LONG = 7
const OPEN = 1.16
const SHUT = 0.03
const POLITE = 0.98
const PULL = 26
const DRAG = 5.2
const ROOM = 3.4
const WINK = 1.35
const TOLL = 0.95
const EYES = [-0.22, 0.22] as const
const RED = new Color('#ff3b4e')
const AMBER = new Color('#ffb648')
const turn = new Euler(0, 0, 0, 'YXZ')
const place = new Matrix4()
const tip = new Vector3()

interface Arm {
  at: Vector3
  yaw: number
  face: number
  angle: number
  pace: number
  boom: Piece
  eyes: Piece[]
  lamp: Piece
  spots: Vector3[]
}

export class Gates {
  shut = false
  toll: ((at: Vector3) => void) | null = null
  readonly heart = new Vector3()
  #line: Line
  #arms: Arm[]
  #bell = 0
  #clock = 0

  constructor(stage: RailStage, line: Line, posts: readonly Post[]) {
    this.#line = line
    line.at(CROSS, this.heart)
    this.#arms = posts.map(({ at, yaw, face }) => {
      const spots = EYES.map((x) => {
        const c = Math.cos(face + Math.PI)
        const s = Math.sin(face + Math.PI)
        return new Vector3(at[0] + x * c + 0.33 * s, at[1] + 2.82, at[2] - x * s + 0.33 * c)
      })
      return { at: new Vector3(at[0], at[1] + PIVOT, at[2]), yaw, face, angle: OPEN, pace: 0, boom: stage.take('boom'), eyes: EYES.map(() => stage.take('signal')), lamp: stage.take('signal'), spots }
    })
  }

  sense(table: Timetable) {
    this.shut = this.#line.ahead(CROSS, table.s) < LENGTH + TAIL || table.due(CROSS) < AHEAD
  }

  settle() {
    for (const arm of this.#arms) {
      arm.angle = this.shut ? SHUT : OPEN
      arm.pace = 0
    }
  }

  update(dt: number, moving: boolean, car: Vector3, glow: Glow) {
    this.#clock += dt
    if (this.shut && moving) {
      this.#bell -= dt
      if (this.#bell <= 0) {
        this.#bell = TOLL
        this.toll?.(this.heart)
      }
    } else this.#bell = 0
    const left = Math.sin(this.#clock * WINK * Math.PI * 2) > 0
    for (const arm of this.#arms) {
      const { at, yaw, boom, eyes, lamp, spots } = arm
      const dx = -Math.sin(yaw)
      const dz = -Math.cos(yaw)
      const along = MathUtils.clamp((car.x - at.x) * dx + (car.z - at.z) * dz, 0, LONG)
      const close = Math.hypot(at.x + dx * along - car.x, at.z + dz * along - car.z) < ROOM && Math.abs(car.y - at.y + PIVOT) < 3
      const goal = this.shut ? (close ? POLITE : SHUT) : OPEN
      const pull = close ? PULL * 3 : PULL
      const drag = close ? DRAG * 1.7 : DRAG
      const steps = Math.max(1, Math.ceil(dt / 0.02))
      for (let i = 0; i < steps; i++) {
        arm.pace += ((goal - arm.angle) * pull - arm.pace * drag) * (dt / steps)
        arm.angle += arm.pace * (dt / steps)
        if (arm.angle < SHUT - 0.02) {
          arm.angle = SHUT - 0.02
          arm.pace = Math.abs(arm.pace) * 0.32
        }
      }
      place.makeRotationFromEuler(turn.set(arm.angle, yaw, 0)).setPosition(at)
      boom.put(place)
      if (!this.shut) {
        for (const eye of eyes) eye.hide()
        lamp.hide()
        continue
      }
      tip.set(0, -0.42, -LONG + 0.1).applyMatrix4(place)
      place.makeRotationFromEuler(turn.set(0, yaw, 0)).setPosition(tip)
      lamp.put(place)
      lamp.tint(AMBER).glow(left ? 2.4 : 0.35)
      if (left) glow.add(HALO, tip.x, tip.y, tip.z, 0.9, AMBER.r, AMBER.g, AMBER.b)
      for (let i = 0; i < 2; i++) {
        const lit = left === (i === 0)
        const spot = spots[i]
        place.makeRotationFromEuler(turn.set(0, arm.face + Math.PI, 0)).setPosition(spot)
        eyes[i].put(place)
        eyes[i].tint(RED).glow(lit ? 3 : 0.12)
        if (lit) glow.add(HALO, spot.x, spot.y, spot.z, 1.5, RED.r * 1.2, RED.g * 1.2, RED.b * 1.2)
      }
    }
  }

  hide() {
    for (const { boom, eyes, lamp } of this.#arms) {
      boom.hide()
      lamp.hide()
      for (const eye of eyes) eye.hide()
    }
  }
}
