import { ARM, ARM_L, ARM_R, BP, BR, BW, FP, HR, HX, HY, LEG, LEG_L, LEG_R, LIFT, LOOK_Y, NP, NR, NW, PLANT, SQ, act, breathe, chance, chatter, clamp, during, ease, foldArms, foot, hold, lookAbout, mix, mood, shiftWeight, sway, swell, wave } from './kit.ts'

export const warm = act({
  gaze: 0.7,
  write(p, s) {
    const cycle = (s.clock + s.seed * 7) % 6.4
    const rub = during(cycle, 3.6, 5.6, 0.3)
    const shiver = wave(s.clock * 6.5) * 0.006 * during(cycle, 5.4, 6.4, 0.2)
    shiftWeight(p, s, 0.8)
    p[HY] -= 0.02
    p[BP] += 0.1 - 0.05 * rub
    p[SQ] += shiver
    p[NP] += 0.06
    for (let arm = ARM_R, k = 1; arm <= ARM_L; arm += ARM, k = -1) {
      sway(p, arm, 0.95, 0.28, 0.9, 0.1, mix(-0.75, 0, rub), 0.2)
      hold(p, arm, mix(0.12, 0.028, rub), mix(0.0, 0.05, rub) + 0.022 * k * rub * wave(s.clock * 2.6), mix(0.43, 0.265, rub), 1)
    }
    breathe(p, s)
    mood(p, 0.85, 0, 0.75 + 0.2 * rub, 0.2)
  }
})

export const sing = act({
  gaze: 0.35,
  item: 'item:sheet',
  grip: { hand: 'both', at: [0, 0.03, -0.01], turn: [0.75, 0, 0], follow: 0, size: 1 },
  halo: 'note',
  write(p, s) {
    const side = wave(s.beat / 4)
    const beat = swell(s.beat / 2)
    const long = during((s.beat + s.seed) % 8, 5, 7.4, 0.4)
    p[HX] = 0.045 * side
    p[HR] = -0.07 * side
    p[BR] = 0.13 * side
    p[NR] = -0.1 * side
    p[SQ] = 0.02 * beat + 0.03 * long
    p[BP] = -0.05 - 0.06 * long
    p[NP] = 0.04 - 0.26 * long
    p[LOOK_Y] = -0.4 * (1 - long)
    p[LEG_R + FP] = 0.35 * Math.max(0, wave(s.beat / 2))
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) {
      sway(p, arm, 0.8, 0.24, 1.4)
      hold(p, arm, 0.17, -0.02 + 0.02 * long, 0.265, 1)
    }
    breathe(p, s)
    mood(p, 0.7, 0.35 + 0.35 * swell(s.beat / 2 + s.seed * 0.3) + 0.3 * long, 1 - 0.75 * long, 0.6 + 0.3 * long, 0, 0.75)
  }
})

export const train = act({
  gaze: 0.3,
  snap: 1.6,
  fade: 0.3,
  write(p, s) {
    const part = Math.floor((s.beat / 8) % 3)
    const b = s.beat % 8
    const fade = during(b, 0, 8, 0.6)
    p[PLANT] = 0
    foot(p, LEG_R, 0.05, 0, 0.0, 0, 0.18)
    foot(p, LEG_L, 0.05, 0, 0.0, 0, 0.18)
    if (part === 0) {
      const u = s.beat % 1
      const wide = fade * (Math.floor(s.beat) % 2 ? 1 - ease(u * 2.2) : ease(u * 2.2))
      const air = fade * Math.sin(clamp(u * 2.2) * Math.PI)
      p[LIFT] = 0.075 * air
      p[HY] = -0.05 * fade * (1 - air)
      p[SQ] = 0.07 * air - 0.035 * fade * (1 - air)
      for (let leg = LEG_R; leg <= LEG_L; leg += LEG) foot(p, leg, 0.04 + 0.13 * wide, 0, 0, -0.4 * air, 0.16 + 0.2 * wide)
      for (let arm = ARM_R; arm <= ARM_L; arm += ARM) sway(p, arm, -0.02, mix(0.3, 2.75, wide), mix(0.3, 0.42, wide))
      mood(p, 0.9, 0.5, 1, 0.5)
    } else if (part === 1) {
      const low = fade * swell(s.beat / 2)
      p[HY] = -0.2 * low
      p[BP] = 0.3 * low
      p[NP] = -0.22 * low
      p[SQ] = -0.05 * low + 0.03 * (1 - low)
      for (let leg = LEG_R; leg <= LEG_L; leg += LEG) foot(p, leg, 0.09, 0, 0, 0, 0.35)
      for (let arm = ARM_R; arm <= ARM_L; arm += ARM) sway(p, arm, mix(0.1, 1.5, low), 0.16, mix(0.4, 0.08, low))
      mood(p, 0.5, 0.35 * low, 0.9, 0.2, -0.2 * low, 0.8)
    } else {
      const side = fade * wave(s.beat / 4)
      const up = side > 0 ? ARM_R : ARM_L
      const down = side > 0 ? ARM_L : ARM_R
      const k = Math.abs(side)
      p[HX] = 0.05 * side
      p[BR] = 0.42 * side
      p[NR] = 0.12 * side
      p[HR] = -0.08 * side
      for (let leg = LEG_R; leg <= LEG_L; leg += LEG) foot(p, leg, 0.12, 0, 0, 0, 0.3)
      sway(p, up, 0, mix(0.4, 2.85, k), mix(0.4, 0.5, k))
      sway(p, down, -0.1, mix(0.4, 0.7, k), 1.4, 0.5)
      hold(p, down, 0.22, -0.2, 0, k)
      mood(p, 0.7, 0.2, 0.8, 0.4)
    }
    breathe(p, s, 1.4)
  }
})

export const eager = act({
  gaze: 0.8,
  snap: 1.4,
  write(p, s) {
    const burst = during((s.clock + s.seed * 5) % 5.2, 0.2, 3, 0.2)
    const beat = s.clock * 2.3 + s.seed
    const up = Math.max(0, wave(beat)) * burst
    shiftWeight(p, s, 0.7)
    lookAbout(p, s, 1 - burst, 1.7)
    p[LIFT] = 0.08 * up
    p[SQ] += 0.08 * wave(beat - 0.06) * burst
    p[HY] -= 0.03 * burst * (1 - up)
    p[BW] += 0.1 * wave(beat / 4) * burst
    p[LEG_R + FP] = p[LEG_L + FP] = -0.4 * up
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) {
      sway(p, arm, mix(0.05, 0.8, burst), mix(0.24, 0.35, burst), mix(0.45, 2, burst))
      hold(p, arm, 0.07, 0.02 + 0.02 * wave(beat), 0.24, burst)
    }
    breathe(p, s)
    mood(p, 1, 0.6 * burst, 1 + 0.15 * burst, 0.7 * burst)
  }
})

export const admire = act({
  gaze: 0.9,
  write(p, s) {
    const way = chance(11, s.seed)
    const nod = during((s.clock + s.seed * 4) % 4.7, 2, 3.4, 0.2) * wave(s.clock * 1.7)
    const awe = during((s.clock + s.seed * 9) % 9, 5, 7.6, 0.4)
    shiftWeight(p, s, 1)
    p[NP] += 0.09 * nod - 0.05 * awe
    p[NW] += 0.12 * wave(s.clock * 0.17 + s.seed)
    p[BP] -= 0.05
    if (way > 0.6) {
      for (let arm = ARM_R; arm <= ARM_L; arm += ARM) {
        sway(p, arm, -0.2, 0.75, 1.5, 0.5, -0.4)
        hold(p, arm, 0.225, -0.2, 0, 1)
      }
    } else if (way > 0.28) {
      sway(p, ARM_R, 0.7, 0.2, 2.1, -0.3)
      hold(p, ARM_R, 0.05, 0.02, 0.215, 1, 1)
      hold(p, ARM_L, -0.02, -0.06, 0.215, 1)
    } else {
      for (let arm = ARM_R; arm <= ARM_L; arm += ARM) {
        sway(p, arm, -0.35, 0.3, 0.8, -0.5)
        hold(p, arm, 0.03, -0.17, -0.2, 1)
      }
    }
    breathe(p, s)
    mood(p, 0.65 + 0.3 * awe, 0.45 * awe, 1 + 0.15 * awe, 0.25 + 0.55 * awe)
    p[LOOK_Y] = 0.2
  }
})

export const chill = act({
  gaze: 0.6,
  hands: ['fist', 'fist'],
  write(p, s) {
    const shake = wave(s.clock * 7) * 0.012
    const chat = chatter(s.clock * 1.4, s.seed) * 0.2
    shiftWeight(p, s, 0.6)
    p[SQ] += shake - 0.03
    p[BP] += 0.12
    p[NP] += 0.05
    p[HY] -= 0.02
    foldArms(p, 1, 0.02)
    mood(p, -0.1, 0.2 + chat, 0.9, 0.3, 0.2, 1.1)
  }
})
