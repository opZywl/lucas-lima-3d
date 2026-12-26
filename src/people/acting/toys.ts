import { ARM, ARM_L, ARM_R, BP, BR, BW, HP, HR, HX, HY, LEG_L, LEG_R, NP, NR, NW, PLANT, SQ, act, chance, clamp, drift, during, foot, mix, mood, ramp, sway, swell, wave } from './kit.ts'

const TOUCH = 0.2

export const spring = act({
  gaze: 0.15,
  fade: 0.12,
  snap: 1.8,
  write(p, s) {
    const whole = s.span || 1.1
    const t = s.t % whole
    const down = during(t, 0, TOUCH, 0.08) * (1 - ramp(t, 0.12, TOUCH))
    const u = clamp((t - TOUCH) / (whole - TOUCH))
    const open = ramp(u, 0, 0.26) * (1 - ramp(u, 0.7, 0.96))
    const rise = 1 - ramp(u, 0.1, 0.5)
    const star = s.lean < 0.5 ? open : 0
    const tuck = s.lean > 0.5 && s.lean < 1.5 ? open : 0
    const ball = s.lean > 1.5 ? open : 0
    p[PLANT] = 0
    p[HY] = -0.17 * down - 0.02
    p[SQ] = -0.19 * down + 0.12 * (1 - down) * rise * ramp(u, 0, 0.08)
    p[BP] = 0.24 * down - 0.14 * star + 0.18 * tuck + 0.75 * ball
    p[HP] = 0.35 * ball
    p[NP] = -0.14 * down - 0.18 * star + 0.3 * ball
    foot(p, LEG_R, 0.03 + 0.2 * star, 0.07 * star + 0.24 * tuck + 0.27 * ball, 0.14 * tuck + 0.17 * ball, -0.45 * open, 0.16 + 0.3 * star)
    foot(p, LEG_L, 0.03 + 0.2 * star, 0.07 * star + 0.2 * tuck + 0.27 * ball, 0.1 * tuck + 0.17 * ball, -0.45 * open, 0.16 + 0.3 * star)
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) sway(p, arm, mix(mix(-0.05, 0.9, tuck), 1.15, ball) - 0.5 * down, mix(mix(mix(0.7, 2.35, star), 1.2, tuck), 0.3, ball), mix(mix(0.3, 0.12, star), 1.1, ball))
    mood(p, 1, 0.55 + 0.45 * open, 1.12, 0.9, 0, 1.05)
  }
})

export const hop = act({
  gaze: 0.2,
  fade: 0.1,
  snap: 2,
  write(p, s) {
    const whole = s.span || 0.55
    const u = clamp((s.t / whole - 0.36) / 0.64)
    const down = s.t < whole * 0.36 ? Math.sin((s.t / (whole * 0.36)) * Math.PI) : 0
    const high = Math.sin(u * Math.PI)
    const twirl = s.lean < 0.5 ? high : 0
    const right = s.lean > 0.5 && s.lean < 1.5 ? high : 0
    const left = s.lean > 1.5 ? high : 0
    p[PLANT] = 0
    p[HY] = -0.11 * down - 0.01
    p[SQ] = -0.13 * down + 0.1 * high
    p[BP] = 0.12 * down - 0.05 * high
    p[HR] = 0.1 * (right - left)
    p[BR] = -0.14 * (right - left)
    p[HX] = 0.02 * (left - right)
    p[NP] = 0.14 - 0.1 * high
    foot(p, LEG_R, 0.02 - 0.05 * twirl, 0.03 * high + 0.19 * right + 0.02 * twirl, 0.13 * right - 0.02 * left, -0.5 * high, 0.16)
    foot(p, LEG_L, 0.02 - 0.05 * twirl, 0.03 * high + 0.19 * left + 0.08 * twirl, 0.13 * left - 0.02 * right, -0.5 * high, 0.16)
    sway(p, ARM_R, 0.55 * left - 0.4 * right, mix(0.95 + 0.35 * high, 2.7, twirl), 0.35)
    sway(p, ARM_L, 0.55 * right - 0.4 * left, mix(0.95 + 0.35 * high, 2.7, twirl), 0.35)
    mood(p, 1, 0.35 + 0.5 * high, 1.08, 0.7)
  }
})

export const whee = act({
  gaze: 0,
  fade: 0.25,
  snap: 1.3,
  write(p, s) {
    const way = chance(7, s.seed)
    const lurch = drift(s.clock * 1.5, s.seed)
    const flap = wave(s.clock * 1.9 + s.seed)
    p[PLANT] = 0
    p[HY] = -0.06 - 0.02 * swell(s.clock * 1.1 + s.seed)
    p[HX] = 0.035 * lurch
    p[HR] = -0.06 * lurch
    p[BR] = 0.16 * lurch
    p[BW] = 0.12 * wave(s.clock * 0.31 + s.seed)
    p[NR] = -0.08 * lurch
    foot(p, LEG_R, 0.1, 0, 0.05, 0, 0.35)
    foot(p, LEG_L, 0.1, 0, -0.04, 0, 0.35)
    if (way > 0.4) {
      p[BP] = -0.12
      p[NP] = -0.18
      sway(p, ARM_R, -0.05, 2.5 + 0.22 * flap, 0.3 - 0.16 * flap)
      sway(p, ARM_L, -0.05, 2.5 - 0.22 * flap, 0.3 + 0.16 * flap)
      mood(p, 1, 0.95, 1.1, 1, 0, 1.05)
    } else {
      p[BP] = 0.12
      p[NW] = 0.2 * flap
      sway(p, ARM_R, 0.2 + 0.25 * flap, 1.45 + 0.2 * lurch, 0.35)
      sway(p, ARM_L, 0.2 - 0.25 * flap, 1.45 - 0.2 * lurch, 0.35)
      mood(p, 0.4, 0.85, 1.3, 0.9, 0.4, 0.9)
    }
  }
})
