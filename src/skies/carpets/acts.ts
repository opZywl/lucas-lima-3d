import { ARM, ARM_L, ARM_R, BEND, BP, BR, HP, HY, KNEE, LEG_L, LEG_R, LOOK_X, LOOK_Y, LOOSE, NP, NR, NW, PLANT, SPREAD, SQ, SWING, TWIST, act, breathe, chatter, clamp, during, foot, glance, hold, lookAbout, mix, mood, sway, wave, type Act, type Stage } from '../../people/acting/kit.ts'
import { GRIP, type Pose } from '../../people/body/pose.ts'

export type Part = 'sip' | 'treat' | 'peek' | 'scope' | 'doze' | 'study' | 'sell'

export class Mind {
  wave = 0
  tea = 0
  cheer = 0
  keen = 0
  flip = 0
  deep = 0
  drink = 0
}

const LOW = 0.135
const BELLY = 0.13
export const BREATH = 0.2

export const lap = (hips: number) => LOW * (0.7 + 0.3 * hips)
export const heightOf = (part: Part, hips: number) => (part === 'peek' || part === 'scope' ? BELLY : part === 'doze' ? 0.125 * (0.6 + 0.4 * hips) : lap(hips))

const crossed = (p: Pose, s: Stage, lean: number) => {
  p[PLANT] = 0
  p[HY] = lap(s.shape.hips[1]) - s.stand
  p[BP] = lean
  foot(p, LEG_R, -0.13, 0.035, 0.19, 0.15, 0.9)
  foot(p, LEG_L, -0.13, 0, 0.25, 0.15, 0.9)
  p[LEG_R + KNEE] = p[LEG_L + KNEE] = 0.75
}

const greet = (p: Pose, s: Stage, arm: number, up: number) => {
  if (up < 0.01) return
  const beat = wave(s.clock * 2.6)
  p[arm + SWING] = mix(p[arm + SWING], 0.2, up)
  p[arm + SPREAD] = mix(p[arm + SPREAD], 1.95 + 0.22 * beat, up)
  p[arm + BEND] = mix(p[arm + BEND], 0.6 + 0.5 * wave(s.clock * 2.6 + 0.2), up)
  p[arm + TWIST] = mix(p[arm + TWIST], 1, up)
  p[arm + GRIP] *= 1 - up
}

const sip = (mind: Mind) => act({
  gaze: 0.9,
  low: true,
  hands: ['fist', 'open'],
  write(p, s) {
    const { tea, cheer } = mind
    const t = (s.clock + s.seed * 7) % 7.4
    const drink = during(t, 2, 3.6, 0.35) * (1 - tea) * (1 - cheer)
    const talk = during(t, 4.4, 7, 0.3) * (1 - tea)
    const out = Math.max(tea, cheer)
    mind.drink = drink
    crossed(p, s, 0.08 + 0.1 * tea - 0.05 * cheer)
    lookAbout(p, s, (1 - drink) * (1 - out), 2.6)
    p[BR] = 0.05 * wave(s.clock * 0.21 + s.seed)
    hold(p, ARM_R, mix(0.07, 0.05, out), mix(mix(-0.06, 0.165, drink), 0.03 + 0.24 * cheer, out), mix(mix(0.25, 0.235, drink), 0.33, out), 1)
    hold(p, ARM_L, 0.19, -0.24, 0.2, 1)
    greet(p, s, ARM_L, mind.wave)
    p[NP] -= 0.14 * drink + 0.12 * cheer
    p[SQ] += 0.02 * talk * wave(s.clock * 1.4)
    breathe(p, s)
    mood(p, 0.8 + 0.2 * during(t, 3.6, 4.6), Math.max(talk * chatter(s.clock, s.seed) * 0.7, 0.45 * cheer), 1 - 0.85 * drink, 0.3 * out)
  }
})

const treat = (mind: Mind) => act({
  gaze: 1,
  low: true,
  write(p, s) {
    const joy = Math.max(mind.keen, 0.25 * during((s.clock + s.seed * 5) % 6, 1, 3.4, 0.3))
    const clap = 0.5 + 0.5 * wave(s.clock * 2.3)
    crossed(p, s, 0.1 + 0.14 * joy)
    lookAbout(p, s, 1 - joy, 1.8)
    p[SQ] = 0.05 * joy * Math.abs(wave(s.clock * 1.15))
    p[BR] = 0.08 * wave(s.clock * 0.55)
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) hold(p, arm, mix(0.17, 0.015 + 0.1 * clap, joy), mix(-0.22, 0.02, joy), mix(0.2, 0.27, joy), 1)
    greet(p, s, ARM_R, mind.wave)
    greet(p, s, ARM_L, mind.wave)
    breathe(p, s)
    mood(p, 1, 0.35 * joy + 0.4 * mind.wave, 1.1, 0.5 * joy)
  }
})

const kick = (p: Pose, s: Stage, leg: number, phase: number) => {
  const a = 0.5 + 0.5 * wave(s.clock * 0.75 + phase + s.seed)
  foot(p, leg, 0.02, 0.1 + 0.17 * a, -0.05 - 0.27 * a, 0.7 + 0.4 * a, 0.06)
}

const belly = (p: Pose, s: Stage, lift: number) => {
  p[PLANT] = 0
  p[LOOSE] = 1
  p[HY] = BELLY - s.stand
  p[HP] = 1.42
  p[BP] = -0.24 - 0.12 * lift
  p[NP] = -0.62 - 0.3 * lift
  kick(p, s, LEG_R, 0)
  kick(p, s, LEG_L, 0.5)
}

const scope = (mind: Mind) => act({
  gaze: 0.5,
  low: true,
  hands: ['fist', 'fist'],
  write(p, s) {
    const scan = glance(s.clock, 2.1, s.seed) * (1 - mind.keen)
    belly(p, s, 0.35)
    p[NW] = 0.42 * scan
    p[NR] = 0.1 * scan
    for (let arm = ARM_R; arm <= ARM_L; arm += ARM) {
      sway(p, arm, 1, 0.5, 1.8, 0.2)
      hold(p, arm, 0.115, 0.235, 0.33, 1, 1)
    }
    greet(p, s, ARM_L, mind.wave)
    mood(p, 0.9, 0.3 * mind.keen + 0.3 * mind.wave, 1.1, 0.6)
  }
})

const peek = (mind: Mind) => act({
  gaze: 1,
  low: true,
  hands: ['point', 'open'],
  write(p, s) {
    const t = (s.clock + s.seed * 9) % 8.5
    const show = Math.max(mind.keen, during(t, 2.2, 4.9, 0.3))
    belly(p, s, 0.3)
    lookAbout(p, s, 0.8, 1.7)
    sway(p, ARM_R, 1, 0.5, 1.8, 0.2)
    hold(p, ARM_R, mix(0.07, 0.17, show), mix(0.16, 0.2 + 0.02 * wave(s.clock * 2.4), show), mix(0.17, 0.4, show), 1)
    sway(p, ARM_L, 1, 0.5, 1.8, 0.2)
    hold(p, ARM_L, 0.07, 0.16, 0.17, 1)
    greet(p, s, ARM_R, mind.wave)
    p[LOOK_Y] -= 0.3
    mood(p, 1, Math.max(0.55 * show * chatter(s.clock, s.seed), 0.5 * mind.wave), 1.15, 0.7 * show)
  }
})

const doze = (mind: Mind) => act({
  gaze: 0,
  low: true,
  fade: 0.5,
  halo: 'sleep',
  write(p, s) {
    const air = wave(s.clock * BREATH)
    const puff = clamp(air) * (1 + 0.5 * mind.deep)
    p[PLANT] = 0
    p[LOOSE] = 1
    p[HP] = -1.47
    p[HY] = 0.125 * (0.6 + 0.4 * s.shape.hips[1]) - s.stand
    p[BP] = 0.05 - 0.04 * air
    p[NP] = 0.2 - 0.05 * puff
    p[NR] = 0.16 + 0.1 * wave(s.clock * 0.031)
    p[SQ] = 0.02 * air
    foot(p, LEG_R, 0.03, 0.02, 0.02, 0.5, 0.3)
    foot(p, LEG_L, 0.03, 0.02, 0.02, 0.5, 0.3)
    hold(p, ARM_R, 0.03, -0.05, 0.22 + 0.02 * air, 1)
    hold(p, ARM_L, 0.05, -0.11, 0.23 + 0.02 * air, 1)
    mood(p, 0.25, 0.42 * puff, 0, 0.1, 0, 0.6 + 0.2 * mind.deep)
  }
})

const study = (mind: Mind) => act({
  gaze: 0.05,
  low: true,
  hands: ['point', 'open'],
  write(p, s) {
    const { flip } = mind
    const t = (s.clock + s.seed * 11) % 13
    const smile = during(t, 5, 8.5, 0.5)
    const amazed = during(t, 9.5, 11, 0.2)
    const line = (s.clock * 0.55) % 1
    crossed(p, s, 0.12 - 0.06 * amazed)
    p[NP] = 0.12 - 0.12 * amazed
    p[NW] = 0.14 * (0.5 - line) * (1 - flip) + 0.25 * flip
    hold(p, ARM_L, 0.05, 0.2, 0.17, 1)
    hold(p, ARM_R, mix(0.17, -0.02, flip), mix(-0.2, 0.12, flip), mix(0.2, 0.36, flip), 1)
    greet(p, s, ARM_R, mind.wave)
    breathe(p, s)
    mood(p, 0.4 + 0.6 * smile, 0.6 * amazed, 0.85 + 0.25 * amazed, 0.8 * amazed)
    p[LOOK_X] = 0.5 - line
    p[LOOK_Y] = -0.25
  }
})

const sell = (mind: Mind) => act({
  gaze: 1,
  low: true,
  write(p, s) {
    const { keen } = mind
    const n = Math.floor(s.clock / 1.5)
    const hit = during(s.clock - n * 1.5, 0.1, 1.2, 0.25)
    const wide = n % 3 === 0 ? 1 : 0.4
    const pull = 0.5 + 0.5 * wave(s.clock * 1.5)
    crossed(p, s, 0.04 + 0.1 * keen)
    lookAbout(p, s, 1 - keen, 2.4)
    p[BR] = 0.09 * wave(s.clock * 0.33)
    sway(p, ARM_L, 0.5 + 0.3 * hit, 0.35 + 0.6 * hit * wide, 1.2 - 0.5 * hit, 0.5 * hit, -0.2 * hit, 1.1 * hit)
    sway(p, ARM_R, mix(0.5 + 0.3 * hit, 1.15, keen), mix(0.35 + 0.6 * hit * wide, 0.5, keen), mix(1.2 - 0.5 * hit, 0.7 + 1.1 * pull, keen), 0.5 * hit, -0.2, 1.1)
    greet(p, s, ARM_L, mind.wave)
    p[SQ] = 0.03 * hit
    breathe(p, s)
    mood(p, 1, chatter(s.clock, s.seed) * (0.5 + 0.35 * keen), 1, 0.4 * hit + 0.3 * keen)
  }
})

export const ACTS: Record<Part, (mind: Mind) => Act> = { sip, treat, peek, scope, doze, study, sell }
