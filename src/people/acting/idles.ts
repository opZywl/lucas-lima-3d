import { ARM_L, ARM_R, BP, BR, BW, FP, HP, HR, HX, HY, LEG_L, LEG_R, LOOK_Y, NP, NR, NW, SQ, arc, breathe, chance, chatter, drift, during, glance, hold, lookAbout, mix, mood, ramp, shiftWeight, sway, swell, wave, type Act } from './kit.ts'

const PHONE_GRIP = { hand: 'R', at: [-0.02, 0.085, -0.03], turn: [0.62, 0, 0], follow: 0, size: 1.6 } as const

export const look: Act = {
  gaze: 0.85,
  write(p, s) {
    const side = shiftWeight(p, s)
    lookAbout(p, s)
    const stance = chance(1, s.seed)
    if (stance > 0.7) {
      for (const arm of [ARM_R, ARM_L]) {
        sway(p, arm, -0.2, 0.75, 1.5, 0.5, -0.4)
        hold(p, arm, 0.225, -0.2, 0.0, 1)
      }
      p[BP] -= 0.05
    } else if (stance > 0.5) {
      sway(p, ARM_R, -0.35, 0.3, 0.8, -0.5)
      sway(p, ARM_L, -0.35, 0.3, 0.8, -0.5)
      hold(p, ARM_R, 0.03, -0.17, -0.2, 1)
      hold(p, ARM_L, 0.03, -0.17, -0.2, 1)
      p[BP] -= 0.08
    } else {
      sway(p, ARM_R, 0.06 * side + 0.04, 0.2, 0.42)
      sway(p, ARM_L, -0.06 * side + 0.04, 0.2, 0.42)
    }
    breathe(p, s)
    mood(p, 0.5 + 0.2 * drift(s.clock * 0.3, s.seed))
  }
}

export const shift: Act = {
  gaze: 0.8,
  write(p, s) {
    const rock = wave(s.clock * 0.42 + s.seed)
    const tap = Math.floor(s.clock / 3.4 + s.seed * 7) % 2 === 0
    p[HX] = 0.05 * rock
    p[HR] = -0.09 * rock
    p[BR] = 0.13 * rock
    p[NR] = -0.1 * rock
    p[HY] = -0.012 * Math.abs(rock)
    lookAbout(p, s, 0.8, 2.8)
    sway(p, ARM_R, 0.25 * rock + 0.05, 0.24 + 0.1 * Math.max(0, rock), 0.5)
    sway(p, ARM_L, -0.25 * rock + 0.05, 0.24 + 0.1 * Math.max(0, -rock), 0.5)
    if (tap) {
      const beat = Math.max(0, wave(s.clock * 2.1))
      p[LEG_R + FP] = 0.42 * beat
      p[NP] += 0.05 * beat
    }
    breathe(p, s)
    mood(p, 0.55, 0, 1, 0.1)
  }
}

export const stretch: Act = {
  gaze: 0.35,
  write(p, s) {
    const t = s.t % 6.5
    const up = during(t, 0.45, 2.7, 0.42)
    const dip = arc(t, 0.05, 0.6)
    const drop = during(t, 2.75, 3.7, 0.2)
    const shake = wave(t * 9) * 0.02 * during(t, 1.1, 2.5, 0.3)
    p[SQ] = 0.085 * up - 0.06 * dip - 0.075 * drop
    p[HY] = 0.03 * up - 0.03 * dip - 0.012 * drop
    p[BP] = -0.24 * up + 0.14 * dip + 0.2 * drop
    p[NP] = -0.34 * up + 0.2 * dip + 0.24 * drop
    p[BR] = 0.16 * up * wave(t * 0.4) + shake
    for (const [arm, k] of [[ARM_R, 1], [ARM_L, -1]] as const) {
      sway(p, arm, -0.12 * up - 0.4 * dip, mix(0.22, 2.78, up) + shake * k, mix(0.4, 0.35 + 0.5 * swell(t * 0.5), up) + 0.3 * drop, -0.12, mix(0.12, -0.4, up))
    }
    mood(p, 0.3 + 0.3 * drop, 0.95 * during(t, 0.6, 2.3, 0.4), 1 - 0.95 * during(t, 0.5, 2.6, 0.3), 0.6 * up, 0.3 * up, 0.7)
    if (t > 3.8) lookAbout(p, s, ramp(t, 3.8, 4.4), 1.6)
    breathe(p, s)
  }
}

export const phone: Act = {
  gaze: 0.12,
  wear: ['item:phone'],
  grip: PHONE_GRIP as any,
  write(p, s) {
    const giggle = during((s.clock + s.seed * 9) % 8.5, 5.2, 6.6, 0.2)
    const peek = during((s.clock + s.seed * 5) % 11, 8.6, 10, 0.25)
    shiftWeight(p, s, 0.8)
    p[BP] += 0.09 - 0.12 * giggle
    p[NP] += 0.42 - 0.32 * peek - 0.4 * giggle
    p[NW] += 0.5 * peek
    p[LOOK_Y] = -0.75 * (1 - peek)
    p[SQ] += 0.03 * giggle * wave(s.clock * 5)
    sway(p, ARM_R, 0.7, 0.16, 1.5, -0.35, 0.1)
    hold(p, ARM_R, 0.075, 0.075 + 0.006 * wave(s.clock * 0.7), 0.255, 1)
    if (chance(2, s.seed) > 0.45) {
      sway(p, ARM_L, 0.55, 0.16, 1.5, -0.4)
      hold(p, ARM_L, -0.0 + 0.02 * glance(s.clock, 0.35, s.seed), 0.07 + 0.016 * glance(s.clock, 0.29, s.seed + 0.3), 0.235, 1)
    } else sway(p, ARM_L, -0.1, 0.24, 0.5)
    breathe(p, s)
    mood(p, 0.25 + 0.7 * giggle, 0.55 * giggle, 0.72 + 0.3 * peek, 0.3 * giggle)
  }
}

export const call: Act = {
  gaze: 0.45,
  wear: ['item:phone'],
  grip: { hand: 'R', at: [0.0, 0.03, 0.012], turn: [0.1, 1.35, 0.12], follow: 0, size: 1.5 },
  write(p, s) {
    const speak = (s.clock * 0.21 + s.seed) % 1 < 0.62 ? 1 : 0
    const beat = glance(s.clock, 0.72, s.seed)
    shiftWeight(p, s, 1.3)
    lookAbout(p, s, 0.7, 1.9)
    p[NR] += 0.13
    p[NP] += speak ? 0.06 * beat : 0.1 * swell(s.clock * 0.9)
    sway(p, ARM_R, 0.9, 1.0, 2.2, 0.4)
    hold(p, ARM_R, 0.255, 0.165, 0.05, 1, 1)
    sway(p, ARM_L, 0.55 + 0.3 * beat * speak, 0.35 + 0.22 * Math.max(0, beat) * speak, 1.35 - 0.4 * beat * speak, 0.2 * speak, -0.25, 0.9 * speak)
    breathe(p, s)
    mood(p, 0.4, speak * chatter(s.clock, s.seed) * 0.6, 1, 0.3 * beat)
  }
}

const CAMERA = { hand: 'both', at: [0, 0.035, -0.035], turn: [0, 0, 0], follow: 0, size: 1.5 } as const

export const photo: Act = {
  gaze: 0,
  wear: ['item:camera'],
  grip: CAMERA as any,
  write(p, s) {
    const t = (s.clock + s.seed * 6) % 6.2
    const aim = during(t, 0.3, 3.9, 0.4)
    const snap = arc(t, 2.55, 2.85) + arc(t, 3.25, 3.5)
    const check = during(t, 4.05, 6.1, 0.35)
    const bend = chance(3, s.seed)
    p[HY] = -(0.03 + 0.06 * bend) * aim - 0.014 * snap
    p[HP] = 0.08 * aim
    p[BP] = (0.12 + 0.18 * bend) * aim + 0.08 * check
    p[BR] = 0.12 * aim * wave(s.clock * 0.13 + s.seed)
    p[NP] = -(0.1 + 0.16 * bend) * aim + 0.42 * check
    p[HX] = 0.02 * wave(s.clock * 0.25)
    p[SQ] = -0.035 * snap
    for (const arm of [ARM_R, ARM_L]) {
      sway(p, arm, 1.0, 0.2, 1.8, 0.2)
      hold(p, arm, 0.165, mix(0.02, 0.17, aim), mix(0.25, 0.27, aim), 1, aim)
    }
    breathe(p, s)
    mood(p, 0.45 + 0.5 * check, 0.3 * during(t, 4.3, 5, 0.2), 1 - 0.45 * aim, 0.4 * aim, 0.2)
    p[LOOK_Y] = -0.6 * check
  }
}

export const wait: Act = {
  gaze: 0.8,
  write(p, s) {
    shiftWeight(p, s, 1)
    lookAbout(p, s, 0.7, 2.6)
    sway(p, ARM_R, 0.5, 0.2, 1.9, -0.6)
    sway(p, ARM_L, 0.5, 0.2, 1.9, -0.6)
    hold(p, ARM_R, -0.1, 0.03, 0.215, 1)
    hold(p, ARM_L, -0.1, -0.02, 0.205, 1)
    p[BP] -= 0.05
    const tap = Math.max(0, wave(s.clock * 1.7)) * ((s.clock * 0.2 + s.seed) % 1 < 0.5 ? 1 : 0)
    p[LEG_L + FP] = 0.36 * tap
    breathe(p, s)
    mood(p, 0.25, 0, 0.85, -0.05, 0.05)
  }
}

export const snack: Act = {
  gaze: 0.6,
  wear: ['item:icecream'],
  grip: { hand: 'R', at: [0, 0.095, 0], turn: [-0.12, 0, 0], follow: 0, size: 1.35 },
  write(p, s) {
    const t = (s.clock + s.seed * 5) % 3.6
    const lick = during(t, 1.3, 2.7, 0.28)
    const lap = lick * wave(t * 1.9)
    shiftWeight(p, s, 0.9)
    lookAbout(p, s, 1 - lick, 2.2)
    p[NP] += 0.2 * lick - 0.08 * lap
    p[SQ] += 0.012 * lap
    sway(p, ARM_R, 0.8, 0.2, 1.9, -0.2)
    hold(p, ARM_R, 0.06, mix(0.05, 0.155, lick), 0.265, 1)
    sway(p, ARM_L, 0.05, 0.26, 0.6)
    breathe(p, s)
    mood(p, 0.8, 0.5 * lick * swell(t * 1.9), 1 - 0.7 * lick, 0.4 * lick)
  }
}

export const sip: Act = {
  gaze: 0.7,
  wear: ['item:cup'],
  grip: { hand: 'R', at: [0, 0.03, -0.03], turn: [0, 0, 0], follow: 0.35, size: 1.35 },
  write(p, s) {
    const t = (s.clock + s.seed * 7) % 5.2
    const drink = during(t, 2, 3.5, 0.35)
    shiftWeight(p, s, 0.9)
    lookAbout(p, s, 1 - drink, 2.4)
    p[NP] += -0.12 * drink
    p[BP] -= 0.05 * drink
    sway(p, ARM_R, 0.7, 0.2, 1.8, -0.2)
    hold(p, ARM_R, 0.07, mix(0.02, 0.17, drink), mix(0.25, 0.235, drink), 1)
    sway(p, ARM_L, 0.3, 0.24, 1.4, -0.4)
    breathe(p, s)
    mood(p, 0.55 + 0.3 * during(t, 3.5, 4.6), 0, 1 - 0.8 * drink, 0.2)
  }
}

export const read: Act = {
  gaze: 0.05,
  wear: ['item:sheet'],
  grip: { hand: 'both', at: [0, 0.03, -0.01], turn: [0.55, 0, 0], follow: 0, size: 1 },
  write(p, s) {
    const puzzled = during((s.clock + s.seed * 7) % 7, 4, 6.3, 0.35)
    shiftWeight(p, s, 0.8)
    p[NP] += 0.34
    p[NW] += 0.18 * glance(s.clock, 0.8, s.seed)
    p[NR] += 0.24 * puzzled
    p[BW] += 0.35 * puzzled * wave(s.clock * 0.35)
    for (const arm of [ARM_R, ARM_L]) {
      sway(p, arm, 0.8, 0.2, 1.4)
      hold(p, arm, 0.17, 0.05 + 0.03 * puzzled, 0.255, 1)
    }
    breathe(p, s)
    mood(p, 0.35 - 0.6 * puzzled, 0, 0.8, 0.45 * puzzled, 0.35 * puzzled, 0.8)
    p[LOOK_Y] = -0.6
  }
}
