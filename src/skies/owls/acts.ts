import { ease, lerp } from '../../wings/math.ts'
import type { Owl } from './owl.ts'

export const CH = { lidR: 0, lidL: 1, pupil: 2, puff: 3, tuck: 4, lean: 5, dip: 6, hop: 7, side: 8, armR: 9, armL: 10, liftR: 11, liftL: 12, beak: 13, brow: 14 } as const
export const CHANNELS = 15
export const RATES = [30, 30, 7, 15, 8, 13, 12, 34, 14, 17, 17, 24, 24, 26, 12]

export type ActId = 'watch' | 'sleep' | 'nod' | 'preen' | 'shuffle' | 'puff' | 'stretch' | 'salute' | 'hoot' | 'tilt' | 'huff' | 'startle' | 'peek'

interface Play {
  span: number
  play: (owl: Owl, t: number, wish: Float32Array) => void
}

const bump = (t: number, from: number, to: number, fade = 0.18) => ease(from, from + fade, t) * (1 - ease(to - fade, to, t))
const { lidR, lidL, pupil, puff, tuck, lean, dip, hop, side, armR, armL, liftR, liftL, beak, brow } = CH

const lids = (wish: Float32Array, open: number, other = open) => {
  wish[lidR] = open
  wish[lidL] = other
}

export const ACTS: Record<ActId, Play> = {
  watch: { span: 0, play() {} },
  sleep: {
    span: 0,
    play(owl, t, wish) {
      const peek = owl.drowsy < 0.8 ? bump(t % 9, 6.5, 7.6, 0.12) * 0.55 : 0
      lids(wish, owl.side > 0 ? peek : 0, owl.side > 0 ? 0 : peek)
      wish[puff] = 0.22 + 0.05 * Math.sin(t * 1.5)
      wish[tuck] = 1
      wish[lean] = owl.side * (0.05 + 0.02 * Math.sin(t * 0.7))
      wish[dip] = 0.1 + 0.03 * Math.sin(t * 1.5)
      owl.look(owl.yaw + owl.side * 0.12, -0.34 - 0.05 * Math.sin(t * 1.5), owl.side * 0.1)
    }
  },
  nod: {
    span: 6.6,
    play(owl, t, wish) {
      const fall = Math.min(1, Math.max(0, (t - 1.4) / 1.9)) ** 2.4
      const wake = t > 3.3
      const panic = bump(t, 3.3, 4.05, 0.08)
      if (!wake) {
        const heavy = 1 - ease(0, 0.5, t) * 0.45 - ease(1.1, 1.5, t) * 0.35 - ease(1.9, 2.3, t) * 0.4 + bump(t, 0.8, 1.15) * 0.4
        lids(wish, Math.max(0, heavy))
        wish[lean] = owl.side * fall * 0.72
        wish[dip] = 0.12 * ease(0, 1.4, t)
        owl.look(owl.yaw, -0.08 - 0.5 * ease(0.2, 2.6, t), owl.side * fall * 0.3)
        return
      }
      lids(wish, 1.12)
      wish[pupil] = 0.5
      wish[lean] = -owl.side * 0.2 * Math.exp(-(t - 3.3) * 2.6) * Math.cos((t - 3.3) * 9)
      wish[armR] = wish[armL] = panic
      wish[liftR] = wish[liftL] = panic * (0.5 + 1.1 * Math.sin(t * 34))
      wish[hop] = panic * 0.16
      wish[beak] = panic * 0.8
      const glance = t < 4.1 ? 0 : t < 4.8 ? 1.25 : t < 5.5 ? -1.25 : 0
      owl.look(owl.yaw + owl.side * glance, 0.02)
      if (t > 5.7) lids(wish, 0.55)
    }
  },
  preen: {
    span: 3.8,
    play(owl, t, wish) {
      const on = bump(t, 0, 3.6, 0.25)
      const nib = Math.abs(Math.sin(t * 15)) * bump(t % 1.3, 0.25, 1.05, 0.1)
      owl.look(owl.yaw + owl.side * 2.25 * on, -0.62 * on - 0.12 * nib, owl.side * 0.25 * on)
      wish[beak] = nib * 0.6
      wish[puff] = 0.12 * on
      wish[dip] = 0.06 * on
      lids(wish, lerp(1, 0.32, on))
      wish[owl.side > 0 ? armR : armL] = 0
    }
  },
  shuffle: {
    span: 0.9,
    play(owl, t, wish) {
      const beat = t * 3.4
      wish[hop] = Math.abs(Math.sin(beat * Math.PI)) * 0.07 * (1 - ease(0.75, 0.9, t))
      wish[lean] = Math.sin(beat * Math.PI) * 0.12 * owl.side
      wish[side] = owl.side * 0.34 * ease(0, 0.8, t) * (1 - ease(0.86, 0.9, t) * 0)
      owl.look(owl.yaw - owl.side * 0.9, 0)
    }
  },
  puff: {
    span: 2.6,
    play(_, t, wish) {
      const big = ease(0, 0.06, t) * (1 - ease(1.3, 2.5, t))
      wish[puff] = big * 1.15
      wish[pupil] = lerp(1, 0.42, big)
      lids(wish, 1.12)
      wish[brow] = big
      wish[lean] = Math.sin(t * 40) * 0.09 * Math.exp(-t * 2.4) + Math.sin(t * 30) * 0.06 * bump(t, 1.5, 2.3)
      wish[hop] = bump(t, 0, 0.3, 0.1) * 0.22
      wish[beak] = bump(t, 0.02, 0.4, 0.08)
    }
  },
  stretch: {
    span: 2.8,
    play(owl, t, wish) {
      const on = bump(t, 0.1, 2.5, 0.35)
      const right = owl.side > 0
      wish[right ? armR : armL] = on
      wish[right ? liftR : liftL] = -0.5 * on + 0.06 * Math.sin(t * 9) * on
      wish[lean] = -owl.side * 0.13 * on
      wish[beak] = bump(t, 0.9, 1.7, 0.25) * 0.9
      lids(wish, lerp(1, 0.18, bump(t, 0.7, 1.9, 0.3)))
      wish[tuck] = right ? 0 : 0.8 * on
    }
  },
  salute: {
    span: 1.5,
    play(owl, t, wish) {
      const on = bump(t, 0, 1.4, 0.16)
      wish[armR] = on
      wish[liftR] = 1.15 * on + 0.35 * bump(t, 0.95, 1.2, 0.1)
      wish[dip] = -0.08 * on
      wish[hop] = bump(t, 0, 0.22, 0.09) * 0.1
      owl.look(owl.yaw + owl.aimYaw, 0.08, -0.12 * on)
      lids(wish, 1)
    }
  },
  hoot: {
    span: 2,
    play(_, t, wish) {
      const first = bump(t, 0.1, 0.55, 0.12)
      const second = bump(t, 0.75, 1.7, 0.16)
      wish[puff] = 0.34 * Math.max(first, second)
      wish[beak] = Math.max(first, second) * 0.8
      wish[dip] = 0.2 * Math.max(first * 0.6, second)
      lids(wish, 1 - 0.55 * Math.max(first, second))
      wish[lean] = 0.03 * Math.sin(t * 22) * second
    }
  },
  tilt: {
    span: 3,
    play(owl, t, wish) {
      const on = bump(t, 0.1, 1.35, 0.13)
      const other = bump(t, 1.5, 2.8, 0.13)
      owl.look(owl.yaw + owl.aimYaw, owl.aimPitch, owl.side * (1.42 * on - 1.15 * other))
      wish[pupil] = 1.25
      wish[dip] = 0.12 * Math.max(on, other)
      lids(wish, 1.08)
    }
  },
  huff: {
    span: 4.2,
    play(owl, t, wish) {
      const on = bump(t, 0, 3.9, 0.3)
      const peek = bump(t, 2, 2.9, 0.12)
      owl.look(owl.yaw + owl.side * lerp(0, 1.9, on), 0.24 * on)
      wish[brow] = 1.2 * on
      wish[puff] = 0.26 * on
      wish[hop] = bump(t, 0.1, 0.4, 0.12) * 0.09
      lids(wish, lerp(1, owl.side > 0 ? 0.1 : 0.1 + 0.7 * peek, on), lerp(1, owl.side > 0 ? 0.1 + 0.7 * peek : 0.1, on))
    }
  },
  startle: {
    span: 1.3,
    play(_, t, wish) {
      const on = bump(t, 0, 0.8, 0.07)
      wish[armR] = wish[armL] = on
      wish[liftR] = wish[liftL] = on * (0.35 + Math.sin(t * 32))
      wish[hop] = on * 0.3
      wish[pupil] = 0.45
      wish[beak] = on
      lids(wish, 1.14)
    }
  },
  peek: {
    span: 2.4,
    play(owl, t, wish) {
      const on = bump(t, 0.1, 2.1, 0.2)
      lids(wish, owl.side > 0 ? 0.62 * on : 0, owl.side > 0 ? 0 : 0.62 * on)
      wish[puff] = 0.22
      wish[tuck] = 1
      wish[pupil] = 0.7
    }
  }
}
