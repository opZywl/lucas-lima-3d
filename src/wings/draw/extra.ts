import type { Puppet } from '../../life/skin/puppet.ts'
import { SIGNS } from './board.ts'
import { coat, type Kin } from './coats.ts'

const DRY = -1e5

export class Extra {
  row = -1
  away = 0
  seen = -99
  near = false
  shut = 0
  wet = 0
  line = DRY
  live = false
  force = false
  reach = 0
  close = 1
  readonly kin: Kin
  readonly tones: Float32Array
  readonly crowned: boolean
  readonly signs: Float32Array | null

  constructor(kin: Kin, pick: number, crowned = false) {
    this.kin = kin
    this.tones = coat(kin, pick)
    this.crowned = crowned
    this.signs = kin === 'breu' ? new Float32Array(SIGNS * 4) : null
  }
}

export type Pose = (puppet: Puppet) => void
