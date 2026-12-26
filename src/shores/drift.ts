import { Matrix4, Quaternion, Vector3 } from 'three/webgpu'
import type { World } from '../world/world'
import type { Afloat } from './float'
import type { Piece, Stage } from './gear'
import { pull } from './rules/current'

export const DASHES = 14
const FELT = 1.5
const HIGH = 5
const LENS = 4
const NEAREST = 2.6
const FARTHEST = 17
const UP = new Vector3(0, 1, 0)
const SIDE = new Vector3(1, 0, 0)
const P = new Vector3()
const Q = new Quaternion()
const T = new Quaternion()
const S = new Vector3()
const BASE = new Matrix4()

interface Dash {
  piece: Piece
  x: number
  z: number
  age: number
  life: number
  wide: number
}

export class Drift {
  #world: World
  #float: Afloat
  #dashes: Dash[]
  #seed = 7
  #running = false

  constructor(world: World, stage: Stage, float: Afloat) {
    this.#world = world
    this.#float = float
    this.#dashes = Array.from({ length: DASHES }, () => ({ piece: stage.take('dash'), x: 0, z: 0, age: 0, life: 0, wide: 1 }))
    for (const { piece } of this.#dashes) piece.glow(0.62)
  }

  update(dt: number) {
    const { car, camera } = this.#world.engine.ctx
    const { x, z } = car.position
    const eye = camera.position
    const far = Math.sqrt(x * x + z * z)
    const flows = pull(far) > FELT && car.position.y < HIGH
    if (!flows && !this.#running) return
    if (flows && !this.#running) for (const dash of this.#dashes) dash.life = dash.age = 0
    this.#running = false
    const most = this.#world.rig.still ? DASHES >> 1 : DASHES
    for (let i = 0; i < DASHES; i++) {
      const dash = this.#dashes[i]
      if (dash.age >= dash.life) {
        if (!flows || i >= most) {
          dash.piece.hide()
          continue
        }
        this.#spawn(dash, x, z, far)
      }
      this.#running = true
      dash.age += dt
      const gap = Math.sqrt(dash.x * dash.x + dash.z * dash.z) || 1
      const ux = -dash.x / gap
      const uz = -dash.z / gap
      const speed = pull(gap) + 2.5
      dash.x += ux * speed * dt
      dash.z += uz * speed * dt
      const clear = Math.sqrt((dash.x - eye.x) ** 2 + (dash.z - eye.z) ** 2)
      const swell = Math.sin(Math.min(1, dash.age / dash.life) * Math.PI) * Math.min(1, Math.max(0, (clear - LENS) / 5))
      const long = (1.7 + Math.min(2.8, speed * 0.11)) * (0.3 + 0.7 * swell)
      const fore = this.#float.level(dash.x + (ux * long) / 2, dash.z + (uz * long) / 2)
      const back = this.#float.level(dash.x - (ux * long) / 2, dash.z - (uz * long) / 2)
      Q.setFromAxisAngle(UP, Math.atan2(-ux, -uz)).multiply(T.setFromAxisAngle(SIDE, Math.atan2(fore - back, long)))
      dash.piece.put(BASE.compose(P.set(dash.x, (fore + back) / 2 + 0.06, dash.z), Q, S.set(dash.wide * swell + 0.001, 1, long)))
    }
  }

  #random() {
    this.#seed = (this.#seed * 16807) % 2147483647
    return this.#seed / 2147483647
  }

  #spawn(dash: Dash, x: number, z: number, far: number) {
    const ux = -x / far
    const uz = -z / far
    const speed = pull(far) + 2.5
    dash.life = Math.min(1.5, Math.max(0.55, 15 / speed))
    dash.age = dash.life && this.#random() * dash.life * 0.35
    const side = (this.#random() < 0.5 ? -1 : 1) * (NEAREST + this.#random() * (FARTHEST - NEAREST))
    const ahead = (this.#random() - 0.5) * 26 - speed * dash.life * 0.5
    dash.x = x + ux * ahead - uz * side
    dash.z = z + uz * ahead + ux * side
    dash.wide = 0.34 + this.#random() * 0.3
  }
}
