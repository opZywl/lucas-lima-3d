import type { Puppet } from '../../life/skin/puppet.ts'
import { twist } from '../draw/turn.ts'
import { clamp, lerp } from '../math.ts'
import type { Field } from './field.ts'
import type { Agility } from './flyer.ts'
import { ARMS, CROUCH, DROP, EARS, FAN, FLARE, FOLD_FORE, FOLD_HIND, JAW, LEAN, LEGS, LOOK_PITCH, LOOK_YAW, Limber, POWER, SHOW_L, SHOW_R, TILT, type Frame } from './limber.ts'

export const BRASA_BONES = [
  'body', 'chest', 'neck1', 'neck2', 'head', 'jaw', 'earR', 'earL', 'tail1', 'tail2', 'tail3', 'tail4', 'fan1R', 'fan1L', 'fan2R', 'fan2L',
  'fore1R', 'fore1L', 'fore2R', 'fore2L', 'fore3R', 'fore3L', 'hind1R', 'hind1L', 'hind2R', 'hind2L', 'hind3R', 'hind3L', 'armR', 'armL', 'legR', 'legL'
] as const
export type BrasaBones = Record<(typeof BRASA_BONES)[number], number>

export const SIZE = 1.55
export const FEET = 0.425 * SIZE
export const BRISK: Agility = { span: 3.3, belly: 1.7, cruise: 16, slow: 7, fast: 31, turn: 1.5, climb: 1.05, bank: 1.25, push: 13 }
export const GROWN: Frame = { size: SIZE, feet: 0.425, tail: 4, heave: 0.1, head: 1, rate: [1.25, 2.35], agility: BRISK }

const FORE = [['fore1R', 'fore2R', 'fore3R'], ['fore1L', 'fore2L', 'fore3L']] as const
const HIND = [['hind1R', 'hind2R', 'hind3R'], ['hind1L', 'hind2L', 'hind3L']] as const
const TAIL = ['tail1', 'tail2', 'tail3', 'tail4'] as const
const FORE_SWING = [0.66, 0.4, 0.34]
const HIND_SWING = [0.6, 0.36, 0.3]
const REST = [0.1, -0.03, -0.05]
const LAG = 0.62

export class Brasa extends Limber {
  #bones: BrasaBones

  constructor(field: Field, bones: BrasaBones, pick: number, frame = GROWN) {
    super('brasa', field, pick, frame)
    this.#bones = bones
  }

  #wing(puppet: Puppet, names: readonly (keyof BrasaBones)[], swing: number[], phase: number, out: number, fold: number, open: number, spread: number, hind: boolean) {
    const b = this.#bones
    const { at } = this.springs
    const power = at[POWER] * (1 - fold)
    const own = fold * (1 - open)
    const flare = at[FLARE]
    const clock = this.clock
    for (let i = 0; i < 3; i++) {
      const bone = b[names[i]]
      const wave = phase - i * LAG
      const rise = Math.cos(wave)
      const up = Math.max(0, rise)
      const lift = REST[i] * (1 - power * 0.5) + swing[i] * power * Math.sin(wave) + Math.sin(clock * 9 + i * 1.4 + out) * 0.012 * (i + 1) * (1 - fold)
      twist(puppet, bone, power * (i ? 0.13 : 0.3) * rise + flare * (i ? 0 : 0.35), 0, 0)
      twist(puppet, bone, 0, -out * (power * (i ? 0.2 : 0.1) * up - (i ? 0 : flare * 0.3)), 0)
      twist(puppet, bone, 0, 0, out * (lift + (i ? 0 : spread + flare * 0.2 + open * (hind ? 0.3 : 0.75))))
      if (own > 0.001) {
        const back = hind ? [0.98, 0.2, 0.08] : [1.2, 0.16, 0.06]
        const high = hind ? [0.2, -0.22, -0.16] : [0.52, -0.38, -0.26]
        twist(puppet, bone, 0, 0, out * high[i] * own)
        twist(puppet, bone, 0, -out * back[i] * own, 0)
        if (i) puppet.size[bone] = 1 - own * 0.1
      }
      if (open > 0.001) twist(puppet, bone, i ? 0 : -0.3 * open, 0, 0)
    }
  }

  protected pose(puppet: Puppet) {
    const b = this.#bones
    const { at } = this.springs
    const { flyer, chirp } = this
    const phase = this.phase + Math.sin(this.phase) * 0.3
    const clock = this.clock
    const power = at[POWER]
    const still = this.standing
    const crouch = at[CROUCH]
    const gap = lerp(1.75, 2.6, at[FLARE])
    const air = 1 - still
    const pitch = flyer.pitch + at[FLARE] * 0.75 + at[LEAN]
    for (let side = 0; side < 2; side++) {
      const out = side ? -1 : 1
      const open = at[side ? SHOW_L : SHOW_R]
      this.#wing(puppet, FORE[side], FORE_SWING, phase - side * 0.04, out, at[FOLD_FORE], open, 0.04, false)
      this.#wing(puppet, HIND[side], HIND_SWING, phase - gap - side * 0.04, out, at[FOLD_HIND], open, -0.02, true)
      const ear = b[side ? 'earL' : 'earR']
      const twitch = Math.max(0, Math.sin(clock * 1.7 + side * 2.6) - 0.94) * 7
      const back = clamp(flyer.speed * 0.02, 0, 0.6) * air
      twist(puppet, ear, -0.1 - back + Math.sin(clock * 11 + side) * 0.04 * air + at[EARS] * 0.4, -out * (0.1 + back * 0.6 + twitch * 0.4), out * (0.1 + at[EARS] * 0.5 - back * 0.3 + Math.sin(this.shake * 50 + side * 2) * this.shake * 0.8))
      const reach = side ? 0.06 : -0.04
      twist(puppet, b[side ? 'armL' : 'armR'], lerp(-0.95 + Math.sin(phase - 0.8 + side) * 0.12 * power + at[ARMS] * 1.75 + reach, -pitch, still), 0, out * (0.1 + crouch * 0.55 * still + at[ARMS] * 0.15 * air))
      twist(puppet, b[side ? 'legL' : 'legR'], lerp(-1.2 + Math.sin(phase - 1.4 + side * 0.6) * 0.14 * power + at[LEGS] * 1.95 - reach, -pitch, still), 0, out * (0.08 + crouch * 0.6 * still + at[LEGS] * 0.18 * air))
      const close = (1 - at[FAN]) * 0.95
      const wag = Math.sin(clock * 3.1 + side) * 0.03
      twist(puppet, b[side ? 'fan1L' : 'fan1R'], 0, -out * (0.44 * close + wag), 0)
      twist(puppet, b[side ? 'fan2L' : 'fan2R'], 0, -out * (0.88 * close + wag * 2), 0)
    }
    const breath = Math.sin(clock * 2.2) * 0.03 * still
    const nod = Math.cos(phase - 0.9) * 0.05 * power
    twist(puppet, b.chest, breath + nod * 0.6, clamp(flyer.turning * 0.12, -0.2, 0.2), 0)
    const yaw = at[LOOK_YAW]
    const look = at[LOOK_PITCH] - (still ? 0 : flyer.pitch * 0.35 + at[FLARE] * 0.6)
    const level = clamp(-flyer.roll, -0.75, 0.75) * 0.6 * (flyer.busy ? 0 : 1)
    twist(puppet, b.neck1, look * 0.26 - nod + breath * 1.4, yaw * 0.27, level * 0.2)
    twist(puppet, b.neck2, look * 0.3 - nod * 0.7 + chirp * 0.18, yaw * 0.31, level * 0.3)
    twist(puppet, b.head, look * 0.44 + nod * 1.5 + chirp * 0.25 - still * at[LEAN] * 0.5, yaw * 0.42, level * 0.5 + at[TILT] + Math.sin(this.shake * 44) * this.shake * 0.35)
    twist(puppet, b.jaw, -0.6 * clamp(at[JAW], 0, 1.1) - 0.03 * Math.max(0, power), 0, 0)
    puppet.size[b.head] = this.frame.head
    const lazy = 1 + still * 1.4
    for (let i = 0; i < TAIL.length; i++) {
      const wave = Math.sin(phase - 1.2 - i * 0.8) * 0.11 * power
      const curl = Math.sin(clock * 1.3 - i * 0.9) * 0.1 * lazy + this.flick * Math.sin(this.flick * 9 - i) * 0.16
      twist(puppet, b[TAIL[i]], this.dip[i] * 0.6 + wave + at[DROP] * 0.24 - still * (i > 1 ? 0.14 : -0.16), this.sway[i] * 0.55 + curl, 0)
    }
  }
}
