import { ARM, ARM_L, ARM_R, BP, BR, BW, FP, HP, HR, HW, HX, HY, LEG_L, LEG_R, LIFT, NP, NR, NW, PLANT, SQ, act, arc, breathe, clamp, during, foot, hold, mix, mood, ramp, sway, swell, wave } from './kit.ts'

export const skate = act({
  gaze: 0.5,
  fade: 0.3,
  write(p, s) {
    const go = clamp(s.speed / 1.6)
    const a = s.clock * 0.62 + s.seed
    const side = wave(a)
    const pushR = Math.max(0, side)
    const pushL = Math.max(0, -side)
    p[PLANT] = 0
    p[HY] = -0.055 - 0.02 * Math.abs(side) * go
    p[HX] = -0.05 * side * go
    p[HR] = 0.1 * side * go + s.lean * 0.6
    p[HP] = 0.1 * go
    p[HW] = -0.16 * side * go
    p[BP] = 0.2 * go
    p[BR] = 0.05 * side * go + s.lean * 0.5
    p[BW] = 0.3 * side * go
    p[NP] = -0.2 * go
    p[NW] = -0.1 * side * go
    foot(p, LEG_R, 0.03 + 0.16 * pushR * go, 0.05 * pushR * go, 0.05 - 0.27 * pushR * go, -0.3 * pushR * go, 0.1 + 0.55 * pushR * go)
    foot(p, LEG_L, 0.03 + 0.16 * pushL * go, 0.05 * pushL * go, 0.05 - 0.27 * pushL * go, -0.3 * pushL * go, 0.1 + 0.55 * pushL * go)
    sway(p, ARM_R, -0.65 * side * go, 0.72 + 0.2 * Math.abs(side), 0.42)
    sway(p, ARM_L, 0.65 * side * go, 0.72 + 0.2 * Math.abs(side), 0.42)
    p[SQ] = 0.02 * wave(a * 2 + 0.2) * go
    breathe(p, s)
    mood(p, 0.9, 0.2 * swell(s.clock * 0.2 + s.seed), 1, 0.4)
  }
})

export const twirl = act({
  gaze: 0,
  fade: 0.25,
  write(p, s) {
    const up = during(s.t, 0.2, 1.9, 0.4)
    p[PLANT] = 0
    p[HY] = 0.02 * up
    p[SQ] = 0.07 * up
    foot(p, LEG_R, -0.04 * up, 0.17 * up, 0.08 * up, -0.4 * up, 0.5)
    foot(p, LEG_L, -0.06 * up, 0, 0, 0, 0)
    for (let arm = ARM_R, k = 1; arm <= ARM_L; arm += ARM, k = -1) sway(p, arm, -0.05, mix(0.9, 2.85, up) + 0.05 * k * wave(s.t * 2), mix(0.3, 0.7, up))
    p[NP] = -0.12 * up
    mood(p, 0.9, 0, 0.1, 0.5)
  }
})

export const wobble = act({
  gaze: 0,
  fade: 0.12,
  snap: 1.4,
  write(p, s) {
    const a = wave(s.t * 2.7)
    const b = wave(s.t * 2.1 + 0.3)
    p[PLANT] = 0
    p[HX] = 0.05 * a
    p[HP] = 0.12 * b
    p[BP] = 0.24 * b
    p[BR] = 0.28 * a
    p[NR] = -0.2 * a
    p[HY] = -0.07
    foot(p, LEG_R, 0.06 + 0.05 * a, 0.02 * Math.max(0, a), 0.14 * b, 0, 0.3)
    foot(p, LEG_L, 0.06 - 0.05 * a, 0.02 * Math.max(0, -a), -0.14 * b, 0, 0.3)
    sway(p, ARM_R, 0.8 * wave(s.t * 2.9), 1.5 + 0.5 * a, 0.3)
    sway(p, ARM_L, 0.8 * wave(s.t * 2.9 + 0.5), 1.5 - 0.5 * a, 0.3)
    mood(p, -0.3, 0.8, 1.35, 1, 0.5, 0.8)
  }
})

export const ready = act({
  gaze: 1,
  fade: 0.2,
  write(p, s) {
    const bounce = Math.abs(wave(s.clock * 1.15 + s.seed))
    p[HY] = -0.07 + 0.045 * bounce
    p[SQ] = 0.03 * bounce
    p[BP] = 0.14
    p[NP] = -0.1
    p[HX] = 0.04 * wave(s.clock * 0.57 + s.seed)
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) {
      sway(p, arm, 0.9, 0.35, 1.0, 0.3, -0.4)
      hold(p, arm, 0.17, 0.1 + 0.03 * bounce, 0.27, 0.8)
    }
    mood(p, 0.9, 0.25, 1.1, 0.6)
  },
  feet: [{ x: 0.05, z: 0.04, out: 0.3 }, { x: 0.05, z: -0.04, out: 0.3 }]
})

export const toss = act({
  gaze: 1,
  fade: 0.08,
  snap: 1.7,
  write(p, s) {
    const wind = during(s.t, 0, 0.3, 0.12)
    const go = ramp(s.t, 0.22, 0.36)
    const after = ramp(s.t, 0.5, 0.85)
    p[HY] = -0.12 * wind + 0.02 * go * (1 - after)
    p[SQ] = -0.1 * wind + 0.12 * arc(s.t, 0.26, 0.6)
    p[LIFT] = 0.07 * arc(s.t, 0.28, 0.58)
    p[BP] = 0.26 * wind - 0.16 * go * (1 - after)
    p[NP] = -0.2 * go * (1 - after)
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) {
      sway(p, arm, mix(0.6, 2.2, go) * (1 - 0.6 * after), 0.25, mix(1.6, 0.2, go), 0.1)
      hold(p, arm, 0.13, mix(0.04, 0.2, go), 0.26, (1 - go) * 0.95)
    }
    mood(p, 1, 0.75, 1.1, 0.8)
  }
})

export const lob = act({
  gaze: 1,
  fade: 0.1,
  snap: 1.7,
  hands: ['fist', 'open'],
  write(p, s) {
    const wind = during(s.t, 0, 0.42, 0.18)
    const go = ramp(s.t, 0.34, 0.46)
    const after = ramp(s.t, 0.62, 0.95)
    p[BW] = -0.55 * wind + 0.5 * go * (1 - after)
    p[BP] = -0.12 * wind + 0.32 * go * (1 - after)
    p[HX] = 0.03 * wind - 0.04 * go
    p[NW] = 0.45 * wind - 0.35 * go * (1 - after)
    p[SQ] = 0.05 * wind - 0.04 * go * (1 - after)
    sway(p, ARM_R, mix(-0.35, 1.25, go) * (1 - 0.7 * after), mix(0.25, mix(2.0, 0.5, go), Math.max(wind, go * (1 - after))), mix(0.4, mix(1.5, 0.15, go), Math.max(wind, go)), 0)
    sway(p, ARM_L, 1.0 * wind - 0.3 * go, 0.45, 0.4)
    p[LEG_L + FP] = 0.4 * wind
    mood(p, 0.8, 0.4 * go, 0.95, -0.2, -0.5)
  }
})

export const carry = act({
  gaze: 0.3,
  fade: 0.25,
  item: 'item:gift',
  grip: { hand: 'both', at: [0, 0.06, -0.09], turn: [0, 0, 0], follow: 0, size: 0.95 },
  write(p, s) {
    const step = wave(s.phase * 2)
    p[BP] = -0.15 + 0.02 * step
    p[BR] = 0.05 * wave(s.phase)
    p[NP] = 0.02
    p[NR] = 0.16
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) {
      sway(p, arm, 0.7, 0.3, 1.5, 0.1, -0.2, 0.9)
      hold(p, arm, 0.185, -0.09 + 0.014 * step, 0.235, 1)
    }
    mood(p, 0.35, 0, 0.95, 0.2, 0.2, 0.8)
  }
})

export const kick = act({
  gaze: 1,
  fade: 0.1,
  snap: 1.7,
  write(p, s) {
    const back = during(s.t, 0, 0.26, 0.12)
    const go = during(s.t, 0.2, 0.62, 0.1)
    foot(p, LEG_R, 0.02, 0.12 * back + 0.2 * go, -0.26 * back + 0.36 * go, -0.5 * back + 0.25 * go)
    p[HP] = 0.1 * back - 0.16 * go
    p[BP] = 0.12 * back - 0.1 * go
    p[HX] = -0.05
    p[SQ] = 0.06 * go
    sway(p, ARM_R, 0.7 * back - 0.6 * go, 0.7, 0.4)
    sway(p, ARM_L, -0.6 * back + 0.9 * go, 0.7, 0.4)
    mood(p, 0.9, 0.6 * go, 1.1, 0.5)
  }
})

export const pick = act({
  gaze: 0.5,
  fade: 0.12,
  snap: 1.4,
  write(p, s) {
    const down = during(s.t, 0, 0.5, 0.2)
    p[HY] = -0.17 * down
    p[HP] = 0.25 * down
    p[BP] = 0.85 * down
    p[NP] = -0.3 * down
    p[SQ] = 0.05 * arc(s.t, 0.4, 0.7)
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) {
      sway(p, arm, 1.1, 0.25, 0.4)
      hold(p, arm, 0.14, mix(0.08, -0.1, down), 0.3 + 0.12 * down, 0.85)
    }
    mood(p, 0.7, 0.2 * down, 1, 0.4)
  }
})
