import { ARM, ARM_L, ARM_R, BP, BR, HP, HX, HY, KNEE, LEG_L, LEG_R, LOOK_Y, LOOSE, NP, NR, NW, PLANT, SQ, act, breathe, chance, chatter, clamp, during, ease, foot, glance, hipJoint, hold, lookAbout, mix, mood, seatedLegs, sway, swell, wave, type Stage } from './kit.ts'
import type { Pose } from '../body/pose.ts'

const seat = (p: Pose, s: Stage, lean = 0) => {
  p[PLANT] = 0
  p[HY] = hipJoint(s) - s.stand
  p[HP] = -0.1 + lean * 0.5
  p[BP] = 0.05 + lean
}

const dangle = (p: Pose, s: Stage) => {
  const high = hipJoint(s) > 0.52
  const kick = chance(8, s.seed)
  const a = wave(s.clock * 0.55 + s.seed)
  if (high && kick > 0.35) {
    seatedLegs(p, s, LEG_R, 0.01, 0.05 * a + 0.03, 0.03 * Math.max(0, a), 0.14, -0.25 + 0.35 * a)
    seatedLegs(p, s, LEG_L, 0.01, -0.05 * a + 0.03, 0.03 * Math.max(0, -a), 0.14, -0.25 - 0.35 * a)
  } else {
    seatedLegs(p, s, LEG_R, 0.02, 0.05, 0, 0.2, high ? -0.2 : 0.3 * Math.max(0, wave(s.clock * 1.3)) * (a > 0.4 ? 1 : 0))
    seatedLegs(p, s, LEG_L, 0.02, 0.0, 0, 0.2, high ? -0.2 : 0)
  }
}

export const sit = act({
  gaze: 0.85,
  low: true,
  fade: 0.3,
  write(p, s) {
    const way = chance(4, s.seed)
    seat(p, s, way > 0.66 ? 0.22 : -0.05)
    dangle(p, s)
    lookAbout(p, s, 1, 2.8)
    if (way > 0.66) {
      hold(p, ARM_R, 0.1, -0.21, 0.26, 1)
      hold(p, ARM_L, 0.1, -0.21, 0.26, 1)
      p[NP] -= 0.12
    } else if (way > 0.33) {
      for (let arm = ARM_R; arm <= ARM_L; arm += ARM) {
        sway(p, arm, -0.3, 0.5, 0.4, 0.2)
        hold(p, arm, 0.24, -0.27, -0.02, 1)
      }
      p[SQ] = 0.02
      p[BR] = 0.05 * wave(s.clock * 0.19)
    } else {
      sway(p, ARM_R, -0.35, 1.1, 0.5, 0.3)
      hold(p, ARM_L, 0.06, -0.2, 0.2, 1)
    }
    breathe(p, s, 1.2)
    mood(p, 0.65)
  }
})

export const sitTalk = act({
  gaze: 1,
  low: true,
  write(p, s) {
    seat(p, s, 0.04)
    dangle(p, s)
    const every = 1.3
    const n = Math.floor(s.clock / every)
    const hit = ease((s.clock / every - n) * 5) * (1 - ease((s.clock / every - n - 0.7) * 3.4))
    const both = chance(n, s.seed) > 0.5
    sway(p, ARM_R, 0.45 + 0.4 * hit, 0.25 + 0.25 * hit, 1.35, 0.45 * hit, -0.2 * hit, 1.1 * hit)
    if (both) sway(p, ARM_L, 0.45 + 0.4 * hit, 0.25 + 0.25 * hit, 1.35, 0.45 * hit, -0.2 * hit, 1.1 * hit)
    else hold(p, ARM_L, 0.08, -0.2, 0.22, 1)
    p[SQ] = 0.03 * hit
    p[NP] = 0.08 * hit
    breathe(p, s)
    mood(p, 0.7, chatter(s.clock, s.seed) * 0.75, 1, 0.5 * hit)
  }
})

export const sitListen = act({
  gaze: 1,
  low: true,
  write(p, s) {
    const nod = during((s.clock + s.seed * 4) % 2.9, 0.4, 1.3, 0.15) * wave(s.clock * 2)
    seat(p, s, 0.06)
    dangle(p, s)
    hold(p, ARM_R, 0.02, -0.19, 0.24, 1)
    hold(p, ARM_L, 0.02, -0.19, 0.24, 1)
    p[NP] = 0.12 * nod
    p[NR] = 0.1 * wave(s.clock * 0.13)
    breathe(p, s)
    mood(p, 0.8, 0.5 * during((s.clock + s.seed * 6) % 7, 4, 5.2), 1, 0.25)
  }
})

export const sitPhone = act({
  gaze: 0.15,
  low: true,
  item: 'item:phone',
  grip: { hand: 'R', at: [-0.02, 0.085, -0.03], turn: [0.6, 0, 0], follow: 0, size: 1.6 },
  write(p, s) {
    const giggle = during((s.clock + s.seed * 9) % 7.5, 4.2, 5.6, 0.2)
    seat(p, s, 0.16)
    dangle(p, s)
    hold(p, ARM_R, 0.07, 0.02, 0.25, 1)
    hold(p, ARM_L, 0.0 + 0.02 * glance(s.clock, 0.35, s.seed), 0.02 + 0.016 * glance(s.clock, 0.3, s.seed + 0.4), 0.24, 1)
    p[NP] = 0.4 - 0.35 * giggle
    p[SQ] = 0.03 * giggle * wave(s.clock * 5)
    p[LOOK_Y] = -0.7
    breathe(p, s)
    mood(p, 0.3 + 0.7 * giggle, 0.6 * giggle, 0.8)
  }
})

export const sitRead = act({
  gaze: 0.05,
  low: true,
  item: 'item:sheet',
  grip: { hand: 'both', at: [0, 0.03, -0.01], turn: [0.75, 0, 0], follow: 0, size: 0.92 },
  write(p, s) {
    const t = (s.clock + s.seed * 11) % 13
    const smile = during(t, 5, 8.5, 0.5)
    const amazed = during(t, 9.5, 11, 0.2)
    seat(p, s, 0.1)
    dangle(p, s)
    p[NP] = 0.36 - 0.14 * amazed
    p[NW] += 0.2 * glance(s.clock, 0.7, s.seed)
    p[SQ] = 0.02 * amazed
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) hold(p, arm, 0.17, -0.02 + 0.05 * amazed, 0.27, 1)
    breathe(p, s)
    mood(p, 0.4 + 0.5 * smile, 0.7 * amazed, 0.8 + 0.2 * amazed, 0.7 * amazed)
    p[LOOK_Y] = -0.65
  }
})

export const sitSip = act({
  gaze: 0.8,
  low: true,
  item: 'item:cup',
  grip: { hand: 'R', at: [0, 0.03, -0.03], turn: [0, 0, 0], follow: 0.35, size: 1.35 },
  write(p, s) {
    const t = (s.clock + s.seed * 7) % 5.6
    const drink = during(t, 2, 3.6, 0.35)
    seat(p, s, 0)
    dangle(p, s)
    lookAbout(p, s, 1 - drink, 2.6)
    hold(p, ARM_R, 0.07, mix(-0.06, 0.165, drink), mix(0.25, 0.235, drink), 1)
    hold(p, ARM_L, 0.08, -0.2, 0.22, 1)
    p[NP] -= 0.14 * drink
    breathe(p, s)
    mood(p, 0.7 + 0.3 * during(t, 3.6, 4.6), 0, 1 - 0.85 * drink)
  }
})

export const sitGuitar = act({
  gaze: 0.4,
  low: true,
  item: 'item:guitar',
  grip: { hand: 'chest', at: [0.07, -0.1, -0.235], turn: [0, 0.12, 2.85], follow: 0, size: 0.92 },
  halo: 'note',
  write(p, s) {
    const strum = wave(s.beat)
    const side = wave(s.beat / 4)
    seat(p, s, 0.02)
    dangle(p, s)
    p[BR] = 0.08 * side
    p[NR] = -0.12 * side
    p[NP] = 0.08 * wave(s.beat / 2)
    p[SQ] = 0.014 * wave(s.beat / 2)
    hold(p, ARM_R, 0.075, -0.06 + 0.055 * strum, 0.255, 1)
    hold(p, ARM_L, 0.275 + 0.03 * glance(s.beat, 4, s.seed), 0.05, 0.2, 1)
    mood(p, 0.9, 0.55 * swell(s.beat / 4) * chatter(s.clock * 0.6, s.seed), 0.55, 0.6)
  }
})

export const sitFish = act({
  gaze: 0.3,
  low: true,
  item: 'item:rod',
  grip: { hand: 'R', at: [0, 0, -0.05], turn: [0, 0, 0], follow: 0, size: 1 },
  write(p, s) {
    const tug = during((s.clock + s.seed * 6) % 9, 6, 8, 0.2)
    seat(p, s, 0.05 - 0.2 * tug)
    dangle(p, s)
    hold(p, ARM_R, 0.03, -0.03 + 0.05 * tug + 0.02 * tug * wave(s.clock * 5), 0.27, 1)
    hold(p, ARM_L, -0.02, -0.08 + 0.05 * tug, 0.23, 1)
    p[NP] = 0.12 - 0.2 * tug
    breathe(p, s)
    mood(p, 0.4 + 0.5 * tug, 0.7 * tug, 0.85 + 0.35 * tug, 0.8 * tug)
  }
})

export const fish = act({
  gaze: 0.3,
  item: 'item:rod',
  grip: { hand: 'R', at: [0, 0, -0.05], turn: [0, 0, 0], follow: 0, size: 1 },
  write(p, s) {
    const tug = during((s.clock + s.seed * 6) % 9, 6, 8.2, 0.2)
    const jerk = tug * wave(s.clock * 4.6)
    p[HX] = 0.02 * wave(s.clock * 0.2)
    p[HY] = -0.05 * tug
    p[BP] = 0.05 - 0.28 * tug
    p[SQ] = 0.02 * jerk
    hold(p, ARM_R, 0.03, 0.02 + 0.06 * tug + 0.02 * jerk, 0.27, 1)
    hold(p, ARM_L, -0.02, -0.04 + 0.06 * tug, 0.23, 1)
    p[NP] = 0.14 - 0.1 * tug
    breathe(p, s)
    mood(p, 0.4 + 0.5 * tug, 0.8 * tug, 0.85 + 0.4 * tug, 0.9 * tug)
  }
})

export const roast = act({
  gaze: 0.5,
  low: true,
  item: 'item:stick',
  grip: { hand: 'R', at: [0, 0, -0.1], turn: [-0.1, 0, 0], follow: 0, size: 0.95 },
  write(p, s) {
    seat(p, s, 0.14)
    dangle(p, s)
    hold(p, ARM_R, 0.1, -0.03 + 0.014 * wave(s.clock * 0.6), 0.27, 1)
    hold(p, ARM_L, 0.08, -0.2, 0.22, 1)
    p[NP] = 0.1
    lookAbout(p, s, 0.4, 3)
    breathe(p, s)
    mood(p, 0.8, 0, 0.9, 0.2)
  }
})

export const sitGround = act({
  gaze: 0.8,
  low: true,
  fade: 0.34,
  write(p, s) {
    const way = chance(6, s.seed)
    const bob = wave(s.clock * 0.5 + s.seed)
    p[PLANT] = 0
    p[HY] = 0.135 * (0.7 + 0.3 * s.shape.hips[1]) - s.stand
    lookAbout(p, s, 0.9, 2.7)
    if (way > 0.62) {
      p[HP] = -0.32
      p[BP] = 0.02
      foot(p, LEG_R, 0.0, 0.0, 0.4 * s.shape.stride, -0.35 + 0.3 * bob, 0.1)
      foot(p, LEG_L, -0.09, 0.07, 0.4 * s.shape.stride, -0.35 - 0.2 * bob, 0.1)
      for (let arm = ARM_R; arm <= ARM_L; arm += ARM) {
        sway(p, arm, -0.9, 0.35, 0.1)
        hold(p, arm, 0.21, -0.2, -0.25, 1)
      }
      p[NP] += 0.16
    } else if (way > 0.3) {
      p[BP] = 0.12
      foot(p, LEG_R, -0.13, 0.035, 0.19, 0.15, 0.9)
      foot(p, LEG_L, -0.13, 0.0, 0.25, 0.15, 0.9)
      p[LEG_R + KNEE] = 0.75
      p[LEG_L + KNEE] = 0.75
      hold(p, ARM_R, 0.19, -0.24, 0.2, 1)
      hold(p, ARM_L, 0.19, -0.24, 0.2, 1)
    } else {
      p[BP] = 0.2
      foot(p, LEG_R, -0.03, 0, 0.24, 0, 0.05)
      foot(p, LEG_L, -0.03, 0, 0.24, 0, 0.05)
      hold(p, ARM_R, 0.03, -0.13, 0.27, 1)
      hold(p, ARM_L, 0.03, -0.13, 0.27, 1)
      p[BR] = 0.05 * wave(s.clock * 0.16)
    }
    breathe(p, s, 1.2)
    mood(p, 0.7)
  }
})

export const lie = act({
  gaze: 0,
  low: true,
  fade: 0.4,
  write(p, s) {
    const tap = wave(s.beat / 2)
    p[PLANT] = 0
    p[LOOSE] = 1
    p[HP] = -1.47
    p[HY] = 0.125 * (0.6 + 0.4 * s.shape.hips[1]) - s.stand
    p[BP] = 0.06
    p[NP] = 0.2
    p[NR] = 0.05 * wave(s.clock * 0.12)
    p[SQ] = 0
    foot(p, LEG_R, 0.02, 0.17, 0.14, -0.1, 0.1, 0.1)
    foot(p, LEG_L, 0.0, 0.03, 0.03, 0.5 + 0.22 * tap, 0.3)
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) {
      sway(p, arm, -0.3, 2.2, 1.7, 0.2)
      hold(p, arm, 0.115, 0.27, -0.2, 1, 1)
    }
    p[BP] -= 0.03 * wave(s.clock * 0.24)
    mood(p, 0.8, 0, 0.06, 0.25)
  }
})

export const nap = act({
  gaze: 0,
  low: true,
  fade: 0.5,
  halo: 'sleep',
  write(p, s) {
    const air = wave(s.clock * 0.2)
    seat(p, s, 0.1)
    dangle(p, s)
    p[NP] = 0.42 - 0.12 * air
    p[NR] = 0.22
    p[SQ] = 0.025 * air
    hold(p, ARM_R, 0.03, -0.12, 0.23, 1)
    hold(p, ARM_L, 0.03, -0.12, 0.23, 1)
    mood(p, 0.2, 0.28 * clamp(air), 0, 0.1, 0, 0.6)
  }
})

