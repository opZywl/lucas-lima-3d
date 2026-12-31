import { Color, Euler, MathUtils, Matrix4, Vector3 } from 'three/webgpu'
import { HALO, type Glow } from '../hunt/draw/glow.ts'
import type { Piece } from '../shores/gear.ts'
import type { Line } from './line.ts'
import type { Timetable } from './timetable.ts'
import type { RailStage } from './train.ts'

const { clamp, damp } = MathUtils
const SOON = 12
const PAST = 6
const SIGHT = 240
const HIGH = 3.95
const AHEAD = 0.29
const EYES = [-0.22, 0.22] as const
const RED = new Color('#ff3b4e')
const GREEN = new Color('#3dffa8')
const place = new Matrix4()
const turn = new Euler(0, 0, 0, 'YXZ')

export interface Mast {
  readonly at: readonly number[]
  readonly yaw: number
  readonly s: number
}

interface Lamp {
  piece: Piece
  spot: Vector3
}

export class Signals {
  #masts: { s: number; yaw: number; go: number; lamps: Lamp[] }[]

  constructor(stage: RailStage, masts: readonly Mast[]) {
    this.#masts = masts.map(({ at: [x, y, z], yaw, s }) => {
      const c = Math.cos(yaw)
      const n = Math.sin(yaw)
      return { s, yaw, go: 0, lamps: EYES.map((aside) => ({ piece: stage.take('signal'), spot: new Vector3(x + aside * c + AHEAD * n, y + HIGH, z - aside * n + AHEAD * c) })) }
    })
  }

  update(dt: number, table: Timetable, line: Line, eye: Vector3, glow: Glow) {
    for (const mast of this.#masts) {
      const { s, yaw, lamps } = mast
      const far = eye.distanceTo(lamps[0].spot)
      if (far > SIGHT) {
        for (const { piece } of lamps) piece.hide()
        continue
      }
      const gone = line.ahead(s, table.s)
      mast.go = damp(mast.go, table.due(s) < SOON || gone < PAST ? 1 : 0, 14, dt)
      for (let i = 0; i < 2; i++) {
        const { piece, spot } = lamps[i]
        const lit = i ? mast.go : 1 - mast.go
        const ink = i ? GREEN : RED
        place.makeRotationFromEuler(turn.set(0, yaw, 0)).setPosition(spot)
        piece.put(place)
        piece.tint(ink).glow(0.1 + lit * 2.8)
        if (lit > 0.1) glow.add(HALO, spot.x, spot.y, spot.z, 1.2 + clamp(far / 90, 0, 1.6), ink.r * lit * 1.2, ink.g * lit * 1.2, ink.b * lit * 1.2)
      }
    }
  }
}
