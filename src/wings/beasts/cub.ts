import type { Puppet } from '../../life/skin/puppet.ts'
import { twist } from '../draw/turn.ts'
import { clamp, lerp } from '../math.ts'
import { DRAGON_BONES, type DragonBones } from '../sky/dragon.ts'
import { GROWN, Brasa, type BrasaBones } from './brasa.ts'
import type { Field } from './field.ts'
import type { Agility } from './flyer.ts'
import { ARMS, CROUCH, DROP, EARS, FLARE, FOLD_HIND, JAW, LEAN, LEGS, LOOK_PITCH, LOOK_YAW, Limber, POWER, SHOW_L, SHOW_R, TILT, type Frame } from './limber.ts'

export { DRAGON_BONES }

export const TINY: Agility = { span: 1.7, belly: 1, cruise: 14, slow: 6, fast: 28, turn: 2.1, climb: 1.05, bank: 1.25, push: 15 }
const SMALL: Frame = { size: 0.72, feet: 0.5, tail: 5, heave: 0.1, head: 1.46, rate: [1.6, 2.9], agility: TINY }
const YOUNG: Frame = { ...GROWN, size: 0.74, head: 1.4, rate: [1.6, 2.9], agility: TINY }

const WINGS = [['wing1R', 'wing2R', 'wing3R', 'wing4R'], ['wing1L', 'wing2L', 'wing3L', 'wing4L']] as const
const TAIL = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5'] as const
const SWING = [0.66, 0.42, 0.36, 0.34]
const REST = [0.12, -0.05, -0.07, -0.06]
const BACK = [1.24, 0.12, 0.1, 0.06]
const HIGH = [0.5, -0.3, -0.24, -0.18]
const LAG = 0.66

export class Cub extends Limber {
  #bones: DragonBones

  constructor(field: Field, bones: DragonBones, pick: number, coat: number) {
    super('dragon', field, pick, SMALL, coat)
    this.#bones = bones
  }

  protected pose(puppet: Puppet) {
    const b = this.#bones
    const { at } = this.springs
    const { flyer, chirp, clock, shake } = this
    const phase = this.phase + Math.sin(this.phase) * 0.28
    const fold = at[FOLD_HIND]
    const power = at[POWER] * (1 - fold)
    const still = this.standing
    const air = 1 - still
    const crouch = at[CROUCH]
    const flare = at[FLARE]
    const pitch = flyer.pitch + flare * 0.75 + at[LEAN]
    for (let side = 0; side < 2; side++) {
      const out = side ? -1 : 1
      const open = at[side ? SHOW_L : SHOW_R]
      const own = fold * (1 - open)
      for (let i = 0; i < 4; i++) {
        const bone = b[WINGS[side][i]]
        const wave = phase - i * LAG - side * 0.05
        const rise = Math.cos(wave)
        const lift = REST[i] * (1 - power * 0.4) + SWING[i] * power * Math.sin(wave) + Math.sin(clock * 8 + i * 1.3 + side * 2) * 0.014 * (i + 1) * (1 - fold)
        twist(puppet, bone, power * (i ? 0.1 : 0.24) * rise + flare * (i ? 0 : 0.35), 0, 0)
        twist(puppet, bone, 0, -out * (power * (i ? 0.16 : 0.08) * Math.max(0, rise) - (i ? 0 : flare * 0.25)), 0)
        twist(puppet, bone, 0, 0, out * (lift + (i ? 0 : flare * 0.2 + open * 0.6)))
        if (own > 0.001) {
          twist(puppet, bone, 0, 0, out * HIGH[i] * own)
          twist(puppet, bone, 0, -out * BACK[i] * own, 0)
        }
        puppet.size[bone] = i ? 1 - own * 0.12 : 0.92
      }
      const ear = b[side ? 'earL' : 'earR']
      const twitch = Math.max(0, Math.sin(clock * 1.7 + side * 2.6) - 0.94) * 7
      const swept = clamp(flyer.speed * 0.024, 0, 0.7) * air
      const shy = Math.max(0, -at[EARS])
      twist(puppet, ear, -0.12 - swept - shy * 0.5 + Math.sin(clock * 10 + side) * 0.05 * air, -out * (0.12 + swept * 0.8 + twitch * 0.4 + shy * 0.75), out * (Math.max(0, at[EARS]) * 0.45 - shy * 0.55 + Math.sin(shake * 50 + side * 2) * shake * 0.7))
      const reach = side ? 0.06 : -0.04
      twist(puppet, b[side ? 'armL' : 'armR'], lerp(-0.8 + Math.sin(phase - 0.8 + side) * 0.16 * power + at[ARMS] * 1.5 + reach, -pitch, still), 0, out * (0.1 + crouch * 0.55 * still + at[ARMS] * 0.2 * air))
      twist(puppet, b[side ? 'legL' : 'legR'], lerp(-1.1 + Math.sin(phase - 1.4 + side * 0.6) * 0.18 * power + at[LEGS] * 1.8 - reach, -pitch, still), 0, out * (0.08 + crouch * 0.6 * still + at[LEGS] * 0.2 * air))
    }
    const breath = Math.sin(clock * 2.6) * 0.035 * still
    const nod = Math.cos(phase - 0.9) * 0.06 * power
    const yaw = at[LOOK_YAW]
    const look = at[LOOK_PITCH] - (still ? 0 : flyer.pitch * 0.35 + flare * 0.6)
    const level = clamp(-flyer.roll, -0.75, 0.75) * 0.6 * (flyer.busy ? 0 : 1)
    twist(puppet, b.chest, breath + nod * 0.6, clamp(flyer.turning * 0.12, -0.2, 0.2), 0)
    twist(puppet, b.neck1, look * 0.26 - nod + breath * 1.4, yaw * 0.27, level * 0.2)
    twist(puppet, b.neck2, look * 0.3 - nod * 0.7 + chirp * 0.18, yaw * 0.31, level * 0.3)
    twist(puppet, b.head, look * 0.44 + nod * 1.4 + chirp * 0.25 - still * at[LEAN] * 0.5, yaw * 0.42, level * 0.5 + at[TILT] + Math.sin(shake * 44) * shake * 0.35)
    twist(puppet, b.jaw, -0.62 * clamp(at[JAW], 0, 1.1) - 0.03 * Math.max(0, power), 0, 0)
    puppet.size[b.head] = this.frame.head
    puppet.size[b.tail1] = 0.92
    const lazy = 1 + still * 1.4
    for (let i = 0; i < TAIL.length; i++) {
      const wave = Math.sin(phase - 1.2 - i * 0.75) * 0.11 * power
      const curl = Math.sin(clock * 1.5 - i * 0.85) * 0.09 * lazy + this.flick * Math.sin(this.flick * 9 - i) * 0.14
      const tucked = at[DROP]
      twist(puppet, b[TAIL[i]], this.dip[i] * 0.55 + wave + tucked * 0.16 - still * (i > 1 ? 0.12 : -0.14), this.sway[i] * 0.5 + curl * (1 - clamp(tucked, 0, 1) * 0.6) + clamp(tucked - 1, 0, 1) * still * 0.34, 0)
    }
    twist(puppet, b.fan, Math.sin(phase - 4.9) * 0.16 * power, 0, clamp(-flyer.roll, -0.5, 0.5) * 0.7)
  }
}

export type Small = 'cub' | 'brasa'

export const small = (kin: Small, field: Field, bones: { cub: DragonBones; brasa: BrasaBones }, pick: number): Limber =>
  kin === 'cub' ? new Cub(field, bones.cub, pick, 3 + (pick % 5)) : new Brasa(field, bones.brasa, pick, YOUNG)
