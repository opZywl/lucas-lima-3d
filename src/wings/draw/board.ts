import { Board, BONES, COLUMNS, TONES, TONES_AT } from '../../life/draw/board.ts'

export { BONES, COLUMNS, LOOKS_AT, PLACE_AT, SPIN_AT, TONES, TONES_AT } from '../../life/draw/board.ts'

export const OWN_ROW = 0
export const SIGNS = 13
export const SIGNS_AT = TONES_AT
export const OWN_ZONES = 16

export class Loom extends Board {
  readonly own: number
  #bones = new Float32Array(BONES * 2 * 12)
  #low = this.#bones.subarray(0, BONES * 12)
  #high = this.#bones.subarray(BONES * 12)

  constructor(rows: number) {
    super(rows + 2)
    const blank = new Float32Array(TONES * 4)
    this.own = this.take(blank)
    this.take(blank)
  }

  get bones() {
    return this.#bones
  }

  lay(tones: Float32Array, signs: Float32Array) {
    const start = this.start(this.own)
    this.data.set(this.#low, start)
    this.data.set(tones, start + TONES_AT * 4)
    this.data.set(this.#high, start + COLUMNS * 4)
    this.data.set(signs, start + (COLUMNS + SIGNS_AT) * 4)
  }
}
