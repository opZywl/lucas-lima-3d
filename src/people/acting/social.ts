import { ARM, ARM_L, ARM_R, BP, BR, BW, FP, FY, HR, HW, HX, HY, LEG_L, LEG_R, LIFT, LOOK_X, LOOK_Y, NP, NR, NW, SQ, act, arc, breathe, chance, chatter, clamp, during, ease, foldArms, hold, mix, mood, ramp, shiftWeight, sway, swell, wave, type Stage } from './kit.ts'
import type { Pose } from '../body/pose.ts'

const gesture = (p: Pose, s: Stage, amount: number, still = false) => {
  const every = 1.15 + 0.5 * s.seed
  const n = Math.floor(s.clock / every)
  const u = s.clock / every - n
  const kind = Math.floor(chance(n, s.seed) * 6)
  const hit = ease(u * 5) * (1 - ease((u - 0.72) * 3.6)) * amount
  const stress = arc(u, 0.06, 0.4) * amount
  if (!still) {
    p[SQ] += 0.035 * stress
    p[HX] += 0.012 * wave(n * 0.37)
  }
  p[NP] += 0.12 * stress
  p[NW] += 0.16 * (chance(n, s.seed + 0.2) - 0.5) * amount
  sway(p, ARM_R, 0.32, 0.2, 1.25, -0.25)
  sway(p, ARM_L, 0.32, 0.2, 1.25, -0.25)
  if (kind <= 1) {
    sway(p, ARM_R, mix(0.32, 0.95, hit), mix(0.2, 0.42, hit), mix(1.25, 1.05, hit), mix(-0.25, 0.5, hit), -0.35 * hit, 1.2 * hit)
  } else if (kind === 2) {
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) sway(p, arm, mix(0.32, 0.72, hit), mix(0.2, 0.85, hit), mix(1.25, 1.0, hit), mix(-0.25, 0.55, hit), -0.3 * hit, 1.3 * hit)
    p[BP] -= 0.07 * hit
  } else if (kind === 3) {
    sway(p, ARM_L, mix(0.32, 1.15, hit), 0.24, mix(1.25, 0.85, hit) + 0.35 * hit * wave(s.clock * 2.6), 0.1, 0.1)
  } else if (kind === 4) {
    sway(p, ARM_R, 0.7, 0.2, 1.8, -0.6)
    hold(p, ARM_R, 0.02, 0.11, 0.2, hit)
  } else {
    for (let arm = ARM_R, k = 0; arm <= ARM_L; arm += ARM, k = 0.5) sway(p, arm, 0.6 + 0.35 * hit * wave(s.clock * 1.7 + k), 0.3, 1.4, 0, -0.1)
  }
  return stress
}

export const talk = act({
  gaze: 0.95,
  write(p, s) {
    shiftWeight(p, s, 0.8)
    const stress = gesture(p, s, 1)
    p[BP] += 0.04
    breathe(p, s)
    mood(p, 0.55, chatter(s.clock, s.seed) * 0.8, 1, 0.2 + 0.7 * stress, 0, 0.92)
  }
})

export const listen = act({
  gaze: 0.95,
  hands: ['fist', 'fist'],
  write(p, s) {
    const nod = during((s.clock + s.seed * 4) % 3.1, 0.4, 1.3, 0.15) * wave(s.clock * 2.1)
    const fun = during((s.clock + s.seed * 3) % 9.3, 6.4, 7.8, 0.2)
    shiftWeight(p, s, 1)
    p[NP] += 0.13 * nod - 0.18 * fun
    p[NR] += 0.1 * wave(s.clock * 0.11 + s.seed)
    p[SQ] += 0.03 * fun * wave(s.clock * 4.6)
    const style = chance(5, s.seed)
    if (style > 0.6) {
      foldArms(p)
    } else if (style > 0.3) {
      sway(p, ARM_R, -0.2, 0.7, 1.5, 0.5)
      hold(p, ARM_R, 0.225, -0.2, 0, 1)
      sway(p, ARM_L, 0.08, 0.22, 0.5)
    } else {
      hold(p, ARM_R, 0.03, -0.12, 0.22, 1)
      hold(p, ARM_L, 0.03, -0.12, 0.22, 1)
    }
    breathe(p, s)
    mood(p, 0.6 + 0.4 * fun, 0.7 * fun, 1 - 0.2 * fun, 0.25 + 0.3 * nod)
  }
})

export const greet = act({
  gaze: 0.9,
  fade: 0.16,
  write(p, s) {
    const up = ease(s.t / 0.2)
    const flap = wave(s.t * 2.5)
    sway(p, ARM_R, -0.12 * up, mix(0.2, 2.42, up) + 0.16 * flap * up, mix(0.5, 0.5, up) - 0.42 * flap * up, 0.1, -0.35 * flap * up, 0.2 * up)
    sway(p, ARM_L, 0, 0.32, 0.6)
    p[BR] = -0.12 * up - 0.03 * flap
    p[NR] = 0.1 * up
    p[SQ] = 0.03 * up + 0.012 * Math.abs(flap)
    p[HY] = 0.008 * Math.abs(flap)
    p[BP] = -0.05 * up
    breathe(p, s)
    mood(p, 1, 0.62, 1.06, 0.8)
  }
})

export const bigWave = act({
  gaze: 0.95,
  fade: 0.16,
  write(p, s) {
    const beat = s.t * 1.55
    const hop = Math.max(0, wave(beat))
    const side = wave(beat / 2)
    p[LIFT] = 0.075 * hop
    p[SQ] = 0.1 * wave(beat - 0.06) * 0.7 - 0.02
    p[HY] = -0.03 * (1 - hop)
    for (let arm = ARM_R, k = 1; arm <= ARM_L; arm += ARM, k = -1) sway(p, arm, -0.1, 2.35 + 0.42 * side * k, 0.32 - 0.2 * side * k, 0, -0.3 * side * k)
    p[BR] = 0.14 * side
    p[NR] = -0.08 * side
    p[NP] = -0.1
    mood(p, 1, 0.85, 1.12, 1)
  }
})

export const cheer = act({
  gaze: 0.8,
  fade: 0.14,
  snap: 1.5,
  write(p, s) {
    const u = (s.t * 1.62) % 1
    const crouch = u < 0.34 ? ease(u / 0.17) * (1 - ease((u - 0.2) / 0.14)) : 0
    const air = clamp((u - 0.32) / 0.6)
    const high = air > 0 && air < 1 ? 4 * air * (1 - air) : 0
    const size = 0.9 + 0.35 * s.seed
    p[LIFT] = 0.27 * high * size
    p[HY] = -0.13 * crouch - 0.03
    p[SQ] = -0.15 * crouch + 0.11 * high
    p[BP] = 0.2 * crouch - 0.12 * high
    p[NP] = 0.1 * crouch - 0.22 * high
    const pump = 0.24 * wave(s.t * 3.24)
    for (let arm = ARM_R, k = 1; arm <= ARM_L; arm += ARM, k = -1) sway(p, arm, 0.35 * crouch - 0.12, mix(2.6, 1.0, crouch) + pump * k * 0.5, mix(0.28, 1.6, crouch), 0, -0.2)
    p[LEG_R + FP] = p[LEG_L + FP] = -0.7 * high
    p[LEG_R + FY] = 0.03 * high
    p[LEG_L + FY] = 0.055 * high
    mood(p, 1, 0.95, 1.15, 1, 0, 1.05)
  },
  hands: ['fist', 'fist']
})

export const clap = act({
  gaze: 0.9,
  fade: 0.18,
  snap: 1.5,
  write(p, s) {
    const beat = s.t * 2.9 + s.seed
    const near = Math.pow(0.5 + 0.5 * wave(beat), 0.6)
    const x = mix(0.17, 0.028, near)
    p[HY] = -0.018 + 0.014 * near
    p[SQ] = 0.02 * near
    p[BP] = -0.04 + 0.03 * near
    p[HX] = 0.022 * wave(s.t * 0.72)
    p[BR] = 0.05 * wave(s.t * 0.72)
    p[NP] = -0.06 + 0.05 * near
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) {
      sway(p, arm, 0.9, 0.3, 1.5, 0.2, 0, 0.6)
      hold(p, arm, x, 0.13, 0.275, 1)
    }
    breathe(p, s)
    mood(p, 1, 0.55, 1, 0.6)
  }
})

export const point = act({
  gaze: 1,
  fade: 0.14,
  hands: ['point', 'open'],
  write(p, s) {
    const jab = 0.09 * Math.max(0, wave(s.t * 1.9)) * (1 - ramp(s.t, 1.4, 2))
    sway(p, ARM_R, 1.42 + s.lean, 0.12, 0.08 + jab * 2, 0, 0)
    sway(p, ARM_L, -0.2, 0.72, 1.5, 0.5)
    hold(p, ARM_L, 0.225, -0.2, 0, 1)
    p[BP] = 0.07 + jab
    p[BW] = 0.16
    p[SQ] = 0.03
    breathe(p, s)
    mood(p, 0.7, 0.5 * during(s.t, 0, 1.2), 1.12, 0.9)
  }
})

export const laugh = act({
  gaze: 0.5,
  fade: 0.2,
  eyes: 1,
  write(p, s) {
    const ha = wave(s.t * 4.3)
    const big = 0.6 + 0.4 * wave(s.t * 0.45)
    p[BP] = mix(0.3, -0.14, swell(s.t * 0.42)) + 0.045 * ha
    p[NP] = mix(0.12, -0.36, swell(s.t * 0.42)) - 0.04 * ha
    p[HY] = -0.05 + 0.012 * ha
    p[SQ] = 0.035 * ha * big
    p[BR] = 0.06 * wave(s.t * 0.8)
    sway(p, ARM_R, 0.5, 0.2, 1.9, -0.5)
    hold(p, ARM_R, 0.03, -0.08, 0.235, 1)
    if (s.seed > 0.5) hold(p, ARM_L, 0.05, -0.12, 0.23, 1)
    else sway(p, ARM_L, 1.25 + 0.12 * ha, 0.24, 0.2, 0, 0)
    mood(p, 1, 0.8 + 0.25 * ha, 1, 0.8, 0.2, 1.1)
  }
})

export const scold = act({
  gaze: 1,
  fade: 0.14,
  snap: 1.35,
  hands: ['fist', 'fist'],
  halo: 'bang',
  write(p, s) {
    const shake = wave(s.t * 3.8)
    const stomp = Math.max(0, wave(s.t * 1.15))
    sway(p, ARM_R, 1.25, 0.62, 1.55 + 0.38 * shake, 0.25, -0.1)
    sway(p, ARM_L, -0.25, 0.42, 0.55, 0.2)
    p[BP] = 0.17 + 0.03 * shake
    p[BW] = 0.12
    p[NP] = 0.03 - 0.04 * shake
    p[NR] = 0.04 * shake
    p[SQ] = 0.03 * shake
    p[LEG_L + FY] = 0.1 * stomp
    p[LEG_L + FP] = -0.3 * stomp
    p[HX] = 0.03 * stomp
    p[HR] = -0.06 * stomp
    mood(p, -0.9, 0.5 + 0.3 * chatter(s.t, s.seed), 0.92, -0.55, -1.15, 1)
  }
})

export const shrug = act({
  gaze: 0.8,
  fade: 0.18,
  write(p, s) {
    const up = during(s.t, 0.1, 1.2, 0.2)
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) sway(p, arm, mix(0.1, 0.35, up), mix(0.2, 0.62, up), mix(0.4, 1.75, up), mix(-0.12, 0.95, up), -0.55 * up, 1.4 * up)
    p[NR] = 0.2 * up
    p[NP] = 0.08 * up
    p[SQ] = 0.045 * up
    breathe(p, s)
    mood(p, -0.35 * up, 0, 1, 0.95 * up, 0.5 * up, 0.75)
  }
})

export const gasp = act({
  gaze: 1,
  fade: 0.1,
  write(p, s) {
    const shiver = wave(s.t * 7) * 0.012 * (1 - ramp(s.t, 0.6, 1.4))
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) {
      sway(p, arm, 0.9, 0.5, 2.1, 0.2)
      hold(p, arm, 0.2, 0.06, 0.155, 1, 1)
    }
    p[BP] = -0.1
    p[NP] = -0.02
    p[SQ] = 0.05 + shiver
    p[NR] = 0.08 * wave(s.t * 0.7)
    mood(p, -0.4, 0.95, 1.38, 1.1, 0.5, 0.62)
  }
})

export const ponder = act({
  gaze: 0.6,
  write(p, s) {
    shiftWeight(p, s, 1)
    p[NR] += 0.14
    p[NP] += 0.05
    p[LOOK_Y] = 0.5
    p[LOOK_X] = 0.5 * wave(s.clock * 0.16)
    sway(p, ARM_R, 0.7, 0.2, 2.1, -0.3)
    hold(p, ARM_R, 0.05, 0.02, 0.215, 1, 1)
    hold(p, ARM_L, -0.02, -0.06, 0.215, 1)
    breathe(p, s)
    mood(p, 0.05, 0, 0.95, 0.5, 0.3, 0.7)
  }
})

export const signal = act({
  gaze: 0.6,
  fade: 0.2,
  item: 'item:flag',
  grip: { hand: 'R', at: [0, 0.02, 0], turn: [0, 0, 0], follow: 0.85, size: 1.15 },
  hands: ['fist', 'open'],
  write(p, s) {
    const swing = wave(s.t * 1.1)
    sway(p, ARM_R, -0.1, 2.3 + 0.55 * swing, 0.35, 0, -0.2 * swing)
    sway(p, ARM_L, 0.1, 0.4 + 0.3 * swell(s.t * 1.1), 0.6)
    p[HX] = -0.05 * swing
    p[HR] = 0.08 * swing
    p[BR] = -0.17 * swing
    p[NR] = 0.1 * swing
    p[HY] = -0.02 + 0.016 * wave(s.t * 2.2)
    mood(p, 1, 0.6 * swell(s.t * 0.8), 1.05, 0.7)
  }
})

export const hug = act({
  gaze: 1,
  write(p, s) {
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) sway(p, arm, 1.1, 0.95, 0.7, 0.2)
    p[BP] = 0.1
    breathe(p, s)
    mood(p, 1, 0.3, 0.3, 0.6)
  }
})

export const DANCES = [
  act({
    gaze: 0.35,
    snap: 1.5,
    write(p, s) {
      const b = s.beat
      const down = 0.5 + 0.5 * wave(b + 0.25)
      const side = wave(b / 2)
      p[HY] = -0.055 * down
      p[SQ] = -0.045 * down + 0.02
      p[HX] = 0.075 * side
      p[HR] = -0.17 * side
      p[BR] = 0.24 * side
      p[NR] = -0.12 * side
      p[BW] = 0.18 * wave(b / 4)
      p[NP] = 0.12 * down - 0.05
      sway(p, ARM_R, 0.75 + 0.35 * wave(b / 2 + 0.25), 0.55, 1.75 - 0.35 * down, 0.25)
      sway(p, ARM_L, 0.75 - 0.35 * wave(b / 2 + 0.25), 0.55, 1.75 - 0.35 * down, 0.25)
      p[LEG_R + FP] = 0.4 * Math.max(0, -side)
      p[LEG_L + FP] = 0.4 * Math.max(0, side)
      mood(p, 1, 0.35 + 0.3 * swell(b / 4), 0.9, 0.6)
    },
    hands: ['fist', 'fist']
  }),
  act({
    gaze: 0.3,
    snap: 1.5,
    write(p, s) {
      const b = s.beat
      const half = Math.floor(b / 2) % 2 ? -1 : 1
      const hit = ease(((b / 2) % 1) * 4)
      const bounce = 0.5 + 0.5 * wave(b + 0.25)
      p[HY] = -0.045 * bounce
      p[SQ] = -0.03 * bounce + 0.03 * hit
      p[HX] = -0.07 * half * hit
      p[HR] = 0.16 * half * hit
      p[BR] = -0.26 * half * hit
      p[BW] = 0.22 * half
      p[NP] = -0.14
      p[NR] = 0.1 * half
      const up = half > 0 ? ARM_R : ARM_L
      const low = half > 0 ? ARM_L : ARM_R
      sway(p, up, 0.1, mix(0.8, 2.45, hit), mix(1.5, 0.1, hit), 0)
      sway(p, low, -0.2, 0.7, 1.5, 0.5)
      hold(p, low, 0.225, -0.2, 0, hit)
      mood(p, 1, 0.6, 1, 0.8)
    },
    hands: ['point', 'point']
  }),
  act({
    gaze: 0.3,
    snap: 1.6,
    write(p, s) {
      const b = s.beat
      const twist = wave(b / 2)
      p[HY] = -0.075 + 0.03 * wave(b)
      p[HW] = 0.5 * twist
      p[BW] = -0.85 * twist
      p[NW] = 0.3 * twist
      p[BP] = 0.12
      p[SQ] = 0.03 * wave(b)
      p[NP] = -0.08
      for (let arm = ARM_R, k = 1; arm <= ARM_L; arm += ARM, k = -1) sway(p, arm, 0.65 - 0.5 * twist * k, 0.42, 1.55, 0.05)
      mood(p, 0.9, 0.5 * swell(b / 2), 0.8, 0.5)
    },
    hands: ['fist', 'fist']
  }),
  act({
    gaze: 0.2,
    snap: 1.5,
    write(p, s) {
      const b = s.beat
      const hop = Math.max(0, wave(b))
      const roll = b / 2
      p[LIFT] = 0.06 * hop
      p[HY] = -0.04 * (1 - hop)
      p[SQ] = 0.07 * wave(b - 0.05)
      p[HX] = 0.04 * wave(b / 2)
      p[BR] = 0.12 * wave(b / 2)
      p[NR] = -0.12 * wave(b / 2)
      for (let arm = ARM_R, k = 0; arm <= ARM_L; arm += ARM, k = 0.5) sway(p, arm, -0.05, 2.05 + 0.5 * wave(roll + k), 0.95 + 0.5 * wave(roll + k + 0.25), 0)
      p[LEG_R + FP] = -0.4 * hop
      p[LEG_L + FP] = -0.4 * hop
      mood(p, 1, 0.8, 1, 0.9)
    }
  })
]
