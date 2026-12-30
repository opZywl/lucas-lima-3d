import { ARM, ARM_L, ARM_R, BP, BR, BW, FP, HP, HR, HW, HX, HY, HZ, LEG_L, LEG_R, LIFT, LOOSE, NP, NR, NW, PLANT, SQ, act, arc, breathe, clamp, during, ease, foot, hold, mix, mood, ramp, sway, swell, wave, type Stage } from './kit.ts'
import type { Pose } from '../body/pose.ts'

const down = (p: Pose, s: Stage) => {
  p[PLANT] = 0
  p[HY] = 0.13 * (0.7 + 0.3 * s.shape.hips[1]) - s.stand
}

export const startle = act({
  gaze: 1,
  fade: 0.07,
  snap: 1.5,
  write(p, s) {
    const up = arc(s.t, 0.02, 0.4)
    const shake = wave(s.t * 9) * 0.02 * (1 - ramp(s.t, 0.5, 1.1))
    const calm = ramp(s.t, 0.75, 1.35)
    p[LIFT] = 0.19 * up
    p[SQ] = 0.14 * up - 0.1 * arc(s.t, 0.38, 0.62) + shake
    p[HY] = -0.04 * (1 - up) * (1 - calm)
    p[BP] = mix(-0.2, 0.02, calm)
    p[NP] = mix(-0.08, 0.06, calm)
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) {
      sway(p, arm, mix(0.1, 0.7, calm), mix(2.3, 0.3, calm), mix(0.55, 1.9, calm), 0.1)
      hold(p, arm, 0.03, 0.05, 0.21, calm)
    }
    p[LEG_R + FP] = p[LEG_L + FP] = -0.6 * up
    mood(p, mix(-0.4, 0.2, calm), mix(0.95, 0.15, calm), mix(1.42, 1.1, calm), mix(1.15, 0.6, calm), 0.5, 0.7)
  }
})

export const duck = act({
  gaze: 0.3,
  fade: 0.08,
  snap: 1.35,
  write(p, s) {
    const fall = ramp(s.t, 0, 0.2)
    const hit = arc(s.t, 0.14, 0.44)
    const peek = during(s.t, 1.05, 1.75, 0.2)
    const shake = wave(s.clock * 8 + s.seed) * 0.011 * fall
    p[HY] = (-0.31 - 0.03 * hit + 0.05 * peek) * fall
    p[HZ] = -0.075 * fall
    p[HP] = 0.16 * fall
    p[SQ] = -0.07 * hit + shake
    p[BP] = mix(0.66, 0.34, peek) * fall
    p[BR] = 0.05 * wave(s.seed * 3) * fall
    p[NP] = mix(0.3, -0.42, peek) * fall
    p[NW] = 0.3 * wave(s.seed * 7) * peek
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) {
      sway(p, arm, 0.5, 1.5, 2, 0.1)
      hold(p, arm, 0.185, 0.375 - 0.05 * peek, 0.035, fall, 1)
    }
    foot(p, LEG_R, 0.05, 0, 0.05, 0, 0.35, 0.2)
    foot(p, LEG_L, 0.05, 0, -0.03, 0, 0.35, 0.2)
    mood(p, -0.5, mix(0.25, 0.8, peek), mix(0.2, 1.4, peek), mix(0.4, 1.1, peek), 0.7, 0.75)
  }
})

export const behold = act({
  gaze: 1,
  fade: 0.1,
  snap: 1.2,
  hands: ['point', 'open'],
  write(p, s) {
    const jab = Math.max(0, wave(s.t * 1.7)) * (1 - ramp(s.t, 2.4, 3))
    const hop = arc(s.t, 0.05, 0.36)
    p[LIFT] = 0.09 * hop
    p[HY] = -0.05 + 0.03 * jab
    p[SQ] = 0.05 * jab
    p[BP] = -0.12
    p[BR] = -0.13
    p[BW] = 0.22
    p[HX] = -0.03
    sway(p, ARM_R, 2.38 + 0.16 * jab, 0.8, 0.06, 0, 0)
    sway(p, ARM_L, 0.4, 1.5, 2, 0.1)
    hold(p, ARM_L, 0.17, 0.3, 0.06, 1, 1)
    foot(p, LEG_L, 0.06, 0, -0.07, 0, 0.35, 0.1)
    foot(p, LEG_R, 0.04, 0, 0.05, 0, 0.2, 0.1)
    mood(p, -0.35, 0.95, 1.42, 1.15, 0.5, 0.75)
  }
})

export const shrink = act({
  gaze: 1,
  fade: 0.09,
  snap: 1.3,
  write(p, s) {
    const tremor = wave(s.clock * 8 + s.seed) * 0.012
    p[HY] = -0.09
    p[SQ] = tremor - 0.03
    p[HP] = -0.1
    p[BP] = -0.16
    p[NP] = 0.04
    for (let arm = ARM_R, k = 1; arm <= ARM_L; arm += ARM, k = -1) {
      sway(p, arm, 1.5, 0.95, 1.35, 0.2, -0.5)
      hold(p, arm, 0.25, 0.2 + 0.03 * k, 0.2, 0.85)
    }
    mood(p, -0.5, 0.75, 1.42, 1.1, 0.7, 0.7)
  }
})

export const leap = act({
  gaze: 0.8,
  fade: 0.05,
  snap: 1.9,
  write(p, s) {
    const wind = s.span > 0 ? s.span : 0.1
    const u = clamp((s.t - wind) / s.air)
    if (s.t < wind) {
      const k = ease(s.t / wind)
      p[HY] = -0.16 * k
      p[SQ] = -0.17 * k
      p[BP] = 0.28 * k
      p[BR] = -0.16 * s.lean * k
      for (let arm = ARM_R; arm <= ARM_L; arm += ARM) sway(p, arm, -0.7 * k, 0.3, 0.5)
      mood(p, -0.5, 0.4, 1.4, 1, 0.4, 0.7)
      return
    }
    const high = Math.sin(u * Math.PI)
    p[PLANT] = 0
    p[HY] = -0.02
    p[SQ] = 0.17 * high
    p[BR] = 0.34 * s.lean * high
    p[HR] = 0.2 * s.lean * high
    p[BP] = -0.12 * high
    p[NR] = -0.24 * s.lean * high
    const flap = wave(s.t * 4.6)
    sway(p, ARM_R, -0.05, 2.62 + 0.22 * flap, 0.22, 0)
    sway(p, ARM_L, -0.05, 2.62 - 0.22 * flap, 0.22, 0)
    foot(p, LEG_R, 0.1 - 0.16 * s.lean * high, 0.1 * high + 0.05 * Math.max(0, -s.lean) * high, 0.06, -0.5 * high, 0.3)
    foot(p, LEG_L, 0.1 + 0.16 * s.lean * high, 0.1 * high + 0.05 * Math.max(0, s.lean) * high, -0.05, -0.5 * high, 0.3)
    mood(p, -0.35, 1.05, 1.42, 1.1, 0.5, 0.95)
  }
})

export const landing = act({
  gaze: 0.8,
  fade: 0.06,
  snap: 1.3,
  write(p, s) {
    const hit = 1 - ramp(s.t, 0.05, 0.42)
    p[HY] = -0.17 * hit - 0.02
    p[SQ] = -0.19 * hit
    p[BP] = 0.36 * hit
    p[NP] = -0.2 * hit
    for (let arm = ARM_R, k = 1; arm <= ARM_L; arm += ARM, k = -1) sway(p, arm, 0.35 * hit, 0.3 + 1.0 * hit + 0.14 * k * wave(s.t * 3) * hit, 0.5)
    breathe(p, s, 1.6)
    mood(p, -0.2, 0.4 * hit + 0.2 * swell(s.t * 1.8), 1.25, 0.8, 0.3, 0.7)
  }
})

export const flail = act({
  gaze: 0,
  fade: 0.05,
  snap: 2,
  write(p, s) {
    const a = s.t * 2.7
    p[PLANT] = 0
    p[LOOSE] = 1
    p[HY] = 0
    p[SQ] = 0.05
    p[BP] = 0.12 * wave(a * 0.5)
    p[NP] = -0.12
    sway(p, ARM_R, 0.25 + 0.75 * wave(a), 1.75 + 0.5 * wave(a + 0.25), 0.3)
    sway(p, ARM_L, 0.25 + 0.75 * wave(a + 0.5), 1.75 + 0.5 * wave(a + 0.75), 0.3)
    foot(p, LEG_R, 0.12, 0.1 + 0.08 * wave(a + 0.1), 0.15 * wave(a + 0.3), 0, 0.3)
    foot(p, LEG_L, 0.12, 0.1 + 0.08 * wave(a + 0.6), 0.15 * wave(a + 0.8), 0, 0.3)
    mood(p, -0.2, 1.15, 1.42, 1.1, 0.4, 1.02)
  }
})

export const plop = act({
  gaze: 0,
  fade: 0.05,
  snap: 1.25,
  low: true,
  write(p, s) {
    const hit = 1 - ramp(s.t, 0.04, 0.4)
    const bounce = arc(s.t, 0.1, 0.38)
    down(p, s)
    p[LIFT] = 0.12 * bounce
    p[SQ] = -0.24 * hit + 0.16 * bounce
    p[HP] = -0.2
    p[BP] = 0.2 * hit - 0.08
    p[NP] = 0.24 * hit
    foot(p, LEG_R, 0.09, 0.02 + 0.2 * hit, 0.4 * s.shape.stride, 0.25 + 0.4 * hit, 0.25)
    foot(p, LEG_L, 0.09, 0.02 + 0.2 * hit, 0.4 * s.shape.stride, 0.25 + 0.4 * hit, 0.25)
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) sway(p, arm, -0.1, mix(0.8, 1.9, hit), 0.3)
    mood(p, -0.2, 0.7 * hit, 0.12, 0.6, 0.6, 0.6)
  }
})

export const daze = act({
  gaze: 0,
  low: true,
  fade: 0.18,
  eyes: 2,
  halo: 'stars',
  write(p, s) {
    const a = s.t * 0.62
    down(p, s)
    p[HP] = -0.2
    p[HX] = 0.02 * wave(a)
    p[BP] = 0.02 + 0.1 * wave(a + 0.25)
    p[BR] = 0.13 * wave(a)
    p[NP] = 0.14 * wave(a + 0.2)
    p[NR] = 0.26 * wave(a - 0.05)
    p[NW] = 0.1 * wave(a * 0.5)
    foot(p, LEG_R, 0.1, 0.02, 0.4 * s.shape.stride, 0.22, 0.35)
    foot(p, LEG_L, 0.1, 0.02, 0.4 * s.shape.stride, 0.22, 0.35)
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) {
      sway(p, arm, -0.3, 0.5, 0.2)
      hold(p, arm, 0.25, -0.24, -0.02, 1)
    }
    mood(p, 0.1 * wave(a), 0.25, 1, 0.5, 0.5, 0.75)
  }
})

export const shake = act({
  gaze: 0,
  low: true,
  fade: 0.12,
  snap: 1.8,
  write(p, s) {
    const k = 1 - ramp(s.t, 0.45, 0.85)
    down(p, s)
    p[HP] = -0.16
    p[NW] = 0.62 * wave(s.t * 4.4) * k
    p[NR] = 0.12 * wave(s.t * 4.4 + 0.2) * k
    p[BW] = -0.12 * wave(s.t * 4.4) * k
    p[SQ] = 0.03 * k
    foot(p, LEG_R, 0.08, 0.01, 0.38 * s.shape.stride, 0.2, 0.3)
    foot(p, LEG_L, 0.08, 0.01, 0.38 * s.shape.stride, 0.2, 0.3)
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) {
      sway(p, arm, -0.3, 0.5, 0.2)
      hold(p, arm, 0.25, -0.24, -0.02, 1)
    }
    mood(p, -0.1, 0, mix(1.1, 0.05, k), 0.2, -0.3 * k, 0.8)
  }
})

export const rise = act({
  gaze: 0.3,
  fade: 0.12,
  snap: 1.25,
  write(p, s) {
    const rock = ease(s.t / 0.2) * (1 - ramp(s.t, 0.24, 0.42))
    const up = ramp(s.t, 0.2, 0.44)
    const hop = arc(s.t, 0.3, 0.62)
    const low = 0.13 * (0.7 + 0.3 * s.shape.hips[1]) - s.stand
    p[PLANT] = up
    p[HY] = mix(low, -0.02, up) + 0.04 * rock
    p[LIFT] = 0.1 * hop
    p[HP] = 0.1 * rock
    p[BP] = 0.62 * rock + 0.1 * (1 - up)
    p[NP] = -0.3 * rock
    p[SQ] = -0.12 * rock + 0.13 * hop
    foot(p, LEG_R, 0.05, 0, mix(0.26, 0, up), 0, 0.25)
    foot(p, LEG_L, 0.05, 0, mix(0.26, 0, up), 0, 0.25)
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) sway(p, arm, mix(0.9, 0.1, up), mix(0.4, 1.1, hop), 0.5)
    mood(p, 0, 0.2 * hop, 1, 0.3)
  }
})

export const dust = act({
  gaze: 0.4,
  fade: 0.16,
  snap: 1.3,
  write(p, s) {
    const pat = wave(s.t * 3)
    const side = wave(s.t * 0.75)
    p[BP] = 0.22
    p[BW] = 0.4 * side
    p[NP] = 0.24
    p[NW] = 0.25 * side
    for (let arm = ARM_R, k = 1; arm <= ARM_L; arm += ARM, k = -1) {
      sway(p, arm, 0.2, 0.5, 0.8)
      hold(p, arm, 0.2 + 0.07 * Math.max(0, pat * k), -0.22 + 0.06 * pat * k, 0.03, 1)
    }
    p[SQ] = 0.012 * Math.abs(pat)
    mood(p, -0.25, 0, 0.75, -0.2, -0.3, 0.8)
  }
})

export const dodgeStep = act({
  gaze: 1,
  fade: 0.1,
  snap: 1.5,
  write(p, s) {
    const calm = ramp(s.t, 0.4, 0.9)
    p[BP] = -0.16 * (1 - calm)
    p[HY] = -0.05 * (1 - calm)
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) sway(p, arm, mix(1.1, 0.1, calm), mix(0.5, 0.25, calm), mix(0.9, 0.4, calm), 0.2, mix(-1.1, 0.1, calm))
    breathe(p, s)
    mood(p, 0, 0.4 * (1 - calm), 1.2, 0.7, 0.3, 0.7)
  }
})

export const paddle = act({
  gaze: 1,
  fade: 0.2,
  write(p, s) {
    const a = s.clock * 0.9 + s.seed
    const go = clamp(s.speed / 0.6)
    p[PLANT] = 0
    p[LOOSE] = 1
    p[HP] = 0.1 + 0.16 * go
    p[HY] = 0.025 * wave(a * 0.8)
    p[HR] = 0.11 * wave(a * 0.5)
    p[HW] = 0.16 * wave(a * 0.35)
    p[BP] = -0.05
    p[NP] = -0.08 - 0.1 * go
    p[NR] = 0.1 * wave(a * 0.5 + 0.3)
    for (let arm = ARM_R, k = 0; arm <= ARM_L; arm += ARM, k = 0.5) {
      const pat = wave(a * 1.4 + k)
      sway(p, arm, 0.7, 0.9, 0.7, 0.4)
      hold(p, arm, 0.27 + 0.05 * wave(a * 1.4 + k + 0.25), -0.06 + 0.07 * pat, 0.16 + 0.1 * wave(a * 1.4 + k + 0.5), 1)
    }
    foot(p, LEG_R, 0.05, 0.1 + 0.05 * wave(a * 1.5), -0.1 + 0.15 * wave(a * 1.5 + 0.25), -0.5, 0.1)
    foot(p, LEG_L, 0.05, 0.1 - 0.05 * wave(a * 1.5), -0.1 - 0.15 * wave(a * 1.5 + 0.25), -0.5, 0.1)
    mood(p, 0.95, 0.5 * swell(a * 0.3), 1.05, 0.5)
  }
})

export const swim = act({
  gaze: 0.5,
  fade: 0.2,
  write(p, s) {
    const a = s.clock * 1.25 + s.seed
    const go = clamp(s.speed / 0.9)
    p[PLANT] = 0
    p[LOOSE] = 1
    p[HP] = 0.25 + 0.6 * go
    p[HY] = 0.03 * wave(a)
    p[BP] = -0.12 - 0.12 * go
    p[HR] = 0.07 * wave(a * 0.5)
    p[HW] = 0.1 * wave(a * 0.5 + 0.2)
    p[NP] = -0.14 - 0.45 * go
    for (let arm = ARM_R, k = 0; arm <= ARM_L; arm += ARM, k = 0.5) {
      sway(p, arm, 1.2, 0.6, 0.8)
      hold(p, arm, 0.17 + 0.05 * wave(a + k), 0.08 + 0.09 * wave(a + k + 0.25), 0.3 + 0.08 * wave(a + k), 1)
    }
    foot(p, LEG_R, 0.04, 0.08 + 0.05 * wave(a * 1.6), 0.13 * wave(a * 1.6), -0.7, 0.1)
    foot(p, LEG_L, 0.04, 0.08 - 0.05 * wave(a * 1.6), -0.13 * wave(a * 1.6), -0.7, 0.1)
    mood(p, 0.7, 0.35 * swell(a * 0.5), 1, 0.4)
  }
})
