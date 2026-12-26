import { LIFT } from '../body/pose.ts'
import type { Gait } from '../body/steps.ts'
import { ARM_L, ARM_R, BP, BR, BW, HP, HR, HW, HX, HY, NP, NR, NW, SQ, breathe, chance, clamp, drift, mix, mood, sway, wave, type Act, type Stage } from './kit.ts'
import type { Pose } from '../body/pose.ts'

export interface Style extends Gait {
  speed: number
  bob: number
  low: number
  sway: number
  twist: number
  roll: number
  tilt: number
  swing: number
  back: number
  bend: number
  spread: number
  nod: number
  squash: number
  hop: number
  smile: number
}

export type StyleId = 'relaxed' | 'hurried' | 'skip' | 'proud' | 'old' | 'toddle' | 'jog' | 'flee' | 'sneak'

const style = (over: Partial<Style>): Style => ({
  speed: 1.25, duty: 0.6, rise: 0.075, toe: 0.62, heel: 0.36, wide: 1, step: 0.2, grow: 0.27,
  bob: 0.024, low: 0.012, sway: 0.022, twist: 0.16, roll: 0.07, tilt: 0.02, swing: 0.62, back: 0.08, bend: 0.42, spread: 0.2, nod: 0.05, squash: 0.03, hop: 0, smile: 0.5, ...over
})

export const STYLES: Record<StyleId, Style> = {
  relaxed: style({}),
  hurried: style({ speed: 2.05, duty: 0.56, rise: 0.085, toe: 0.72, bob: 0.026, sway: 0.012, twist: 0.22, tilt: 0.17, swing: 0.75, back: 0.12, bend: 1.25, spread: 0.24, nod: 0.03, squash: 0.035, smile: 0.1 }),
  skip: style({ speed: 2.0, duty: 0.44, rise: 0.17, toe: 0.8, heel: 0.2, step: 0.24, grow: 0.24, bob: 0.02, low: 0.02, sway: 0.03, twist: 0.3, roll: 0.12, tilt: 0.03, swing: 1.15, back: 0, bend: 0.5, spread: 0.42, nod: 0.09, squash: 0.09, hop: 0.13, smile: 0.9 }),
  proud: style({ speed: 1.15, rise: 0.095, bob: 0.034, sway: 0.034, twist: 0.2, roll: 0.1, tilt: -0.07, swing: 0.75, bend: 0.62, spread: 0.36, nod: 0.09, squash: 0.045, smile: 0.7 }),
  old: style({ speed: 0.82, duty: 0.66, rise: 0.045, toe: 0.36, heel: 0.2, step: 0.13, grow: 0.27, bob: 0.014, sway: 0.03, twist: 0.08, roll: 0.05, tilt: 0.12, swing: 0.3, bend: 0.62, spread: 0.2, nod: 0.05, squash: 0.02, smile: 0.4 }),
  toddle: style({ speed: 1.2, duty: 0.58, rise: 0.11, toe: 0.4, heel: 0.1, wide: 1.25, step: 0.2, grow: 0.22, bob: 0.03, sway: 0.05, twist: 0.2, roll: 0.17, tilt: 0.05, swing: 0.35, bend: 0.5, spread: 0.85, nod: 0.05, squash: 0.06, hop: 0.02, smile: 0.8 }),
  jog: style({ speed: 3.1, duty: 0.38, rise: 0.17, toe: 0.95, heel: 0.16, wide: 0.75, step: 0.24, grow: 0.23, bob: 0.02, low: 0.045, sway: 0.01, twist: 0.26, tilt: 0.16, swing: 0.8, back: 0.05, bend: 1.7, spread: 0.26, nod: 0.03, squash: 0.06, hop: 0.055, smile: 0.4 }),
  flee: style({ speed: 5, duty: 0.32, rise: 0.24, toe: 1.05, heel: 0.12, wide: 0.9, step: 0.28, grow: 0.2, bob: 0.03, low: 0.05, sway: 0.02, twist: 0.3, tilt: 0.2, swing: 0.5, back: 0, bend: 0.35, spread: 2.45, nod: 0.05, squash: 0.08, hop: 0.075, smile: -0.4 }),
  sneak: style({ speed: 0.9, duty: 0.62, rise: 0.12, step: 0.16, bob: 0.02, low: 0.06, tilt: 0.2, swing: 0.3, bend: 1.6, spread: 0.4, smile: 0.3 })
}

const stride = (p: Pose, s: Stage, g: Style) => {
  const go = clamp(s.speed / g.speed, 0, 1.25)
  const { phase } = s
  const cycle = wave(phase + 0.25)
  const mid = wave(phase - g.duty / 2 + 0.25)
  const flight = g.duty < 0.5
  const beat = flight ? wave((phase - g.duty / 2) * 2 - 0.25) : wave((phase - g.duty / 2) * 2 + 0.25)
  const up = 0.5 + 0.5 * beat
  p[HY] = (-g.low - g.bob * (1 - up)) * go
  p[LIFT] = g.hop * go * (flight ? up * up : 0)
  p[HX] = g.sway * mid * go
  p[HW] = -g.twist * 0.55 * cycle * -1 * go
  p[HR] = -g.roll * mid * go
  p[HP] = g.tilt * 0.35 * go
  p[BP] = g.tilt * 0.75 * go + 0.035 * wave(phase * 2 + 0.1) * go
  p[BW] = -g.twist * 1.35 * cycle * go
  p[BR] = g.roll * 1.15 * mid * go
  p[NP] = -g.tilt * 0.7 * go + g.nod * wave(phase * 2 - 0.1) * go
  p[NW] = g.twist * 0.55 * cycle * go
  p[NR] = -g.roll * 0.5 * mid * go
  p[SQ] = g.squash * go * (flight ? beat : wave((phase - 0.03) * 2 - 0.25))
  sway(p, ARM_R, (g.back - g.swing * cycle) * go, g.spread + 0.06 * swellOf(phase) * go, mix(0.36, g.bend + 0.32 * g.swing * clamp(-cycle, -0.4, 1), go), -0.14, 0.14 + 0.25 * wave(phase + 0.12) * go)
  sway(p, ARM_L, (g.back + g.swing * cycle) * go, g.spread + 0.06 * swellOf(phase + 0.5) * go, mix(0.36, g.bend + 0.32 * g.swing * clamp(cycle, -0.4, 1), go), -0.14, 0.14 - 0.25 * wave(phase + 0.12) * go)
  mood(p, g.smile)
}

const swellOf = (phase: number) => 0.5 - 0.5 * Math.cos(phase * Math.PI * 4)

const walkAct = (id: StyleId, extra?: (p: Pose, s: Stage) => void): Act => ({
  fade: 0.22,
  snap: STYLES[id].duty < 0.5 ? 2.6 : 2.1,
  gaze: 0.8,
  write(p, s) {
    stride(p, s, STYLES[id])
    breathe(p, s, 0.5)
    p[NW] += drift(s.clock * 0.6, s.seed) * 0.28
    extra?.(p, s)
  }
})

export const GAITS: Record<StyleId, Act> = {
  relaxed: walkAct('relaxed', (p, s) => {
    if (chance(1, s.seed) > 0.72) mood(p, 0.2, 0.22 * swellOf(s.clock * 0.5), 1, 0.5, 0, 0.55)
  }),
  hurried: walkAct('hurried', (p) => mood(p, -0.1, 0, 0.95, -0.1, -0.35)),
  skip: walkAct('skip', (p) => mood(p, 0.9, 0.42, 1.05, 0.5)),
  proud: walkAct('proud', (p) => mood(p, 0.75, 0, 0.7, 0.4)),
  old: walkAct('old', (p) => mood(p, 0.5, 0, 0.75, 0.2)),
  toddle: walkAct('toddle', (p) => mood(p, 0.9, 0.35, 1.05, 0.5)),
  jog: walkAct('jog', (p, s) => mood(p, 0.3, 0.2 + 0.22 * swellOf(s.phase), 1, 0.2, -0.2)),
  flee: {
    ...walkAct('flee', (p, s) => {
      const flap = wave(s.clock * 5.2 + s.seed)
      p[ARM_R + 1] = 2.5 + 0.34 * flap
      p[ARM_L + 1] = 2.5 - 0.34 * flap
      p[ARM_R + 3] = 0.45 - 0.3 * flap
      p[ARM_L + 3] = 0.45 + 0.3 * flap
      mood(p, -0.6, 0.85, 1.3, 0.9, 0.5, 0.95)
    }),
    halo: 'drops'
  },
  sneak: walkAct('sneak')
}

export const styleOf = (id: StyleId) => STYLES[id]
