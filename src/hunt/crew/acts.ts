import type { Player } from '../draw/troupe.ts'
import { TAU, clamp, ease } from '../maths.ts'

export type Act = 'idle' | 'watch' | 'steer' | 'pull' | 'aim' | 'point' | 'shout' | 'fist' | 'panic' | 'run' | 'jump' | 'swim' | 'cling' | 'row' | 'chase' | 'trip' | 'rise' | 'haul' | 'stir' | 'surrender' | 'bow' | 'jolt'

export interface Limbs {
  hips: number
  chest: number
  head: number
  hat: number
  stache: number
  scarfA: number
  scarfB: number
  armL: number
  handL: number
  armR: number
  handR: number
  legL: number
  footL: number
  legR: number
  footR: number
  hem: number
}

export const limbsOf = (player: Player): Limbs => {
  const names = ['hips', 'chest', 'head', 'hat', 'stache', 'scarfA', 'scarfB', 'armL', 'handL', 'armR', 'handR', 'legL', 'footL', 'legR', 'footR', 'hem'] as const
  return Object.fromEntries(names.map((name) => [name, player.bone(name)])) as unknown as Limbs
}

const { sin, cos, PI } = Math

export interface Mood {
  readonly time: number
  readonly age: number
  readonly phase: number
  readonly pace: number
  readonly look: number
  readonly lift: number
}

export function pose(player: Player, b: Limbs, act: Act, { time, age, phase, pace, look, lift }: Mood) {
  const t = time + phase
  const breath = sin(t * 2.1) * 0.03
  let hipX = 0
  let hipZ = 0
  let hipY = 0
  let chestX = breath
  let chestY = 0
  let chestZ = 0
  let headX = lift
  let headY = clamp(look, -1.2, 1.2)
  let headZ = 0
  let aLx = 0.12
  let aLz = -0.12
  let aRx = 0.12
  let aRz = 0.12
  let hLx = 0.35
  let hRx = 0.35
  let aLy = 0
  let aRy = 0
  let lL = 0
  let lR = 0
  let fL = 0
  let fR = 0
  let hem = 0
  let hop = 0
  let hat = sin(t * 3.3) * 0.02
  let bristle = 0
  let flap = 0.15 + sin(t * 2.6) * 0.12

  const stride = (beat: number, wide: number) => {
    lL = sin(beat) * wide
    lR = -lL
    fL = -Math.max(0, -cos(beat)) * wide * 1.25
    fR = -Math.max(0, cos(beat)) * wide * 1.25
    hop = Math.abs(cos(beat)) * 0.05 * wide
    hem = cos(beat * 2) * 0.05
    chestZ = sin(beat) * 0.09
    hat += sin(beat * 2) * 0.05
    flap = 0.7 + sin(beat * 1.3) * 0.25
  }

  switch (act) {
    case 'idle': {
      chestZ = sin(t * 0.7) * 0.05
      headZ = sin(t * 0.53) * 0.08
      const scratch = clamp(sin(t * 0.37) * 6 - 5)
      aRx = 0.12 + scratch * 2.2
      hRx = 0.35 + scratch * 1.1 + scratch * sin(t * 16) * 0.12
      break
    }
    case 'watch':
      aRx = 1.75
      hRx = 1.1
      aRz = 0.4
      chestY = sin(t * 0.5) * 0.35
      headX = 0.05
      break
    case 'steer':
      aLx = aRx = 1.15
      hLx = hRx = 0.5
      aLz = -0.15 + sin(t * 0.9) * 0.18
      aRz = 0.15 + sin(t * 0.9) * 0.18
      chestZ = sin(t * 0.9) * 0.06
      break
    case 'pull': {
      const back = ease(age / 0.8)
      chestX = 0.08 + back * 0.34
      hipX = back * 0.12
      aLx = aRx = 1.35 - back * 0.1
      hLx = hRx = 0.15 + back * 0.9
      lL = 0.35 * back
      lR = -0.45 * back
      headX = 0.15
      hop = -0.05 * back
      chestY = sin(age * 30) * 0.02 * back
      break
    }
    case 'aim':
      aLx = aRx = 1.35
      hLx = hRx = 0.2
      chestX = -0.06
      break
    case 'point': {
      const jab = sin(t * 9) * 0.12
      aRx = 1.5 + jab + lift * 0.8
      hRx = -0.05
      aLx = 0.5
      aLz = -0.6
      hLx = 1.2
      hop = Math.abs(sin(t * 4.5)) * 0.08
      headX = lift + 0.05
      flap = 0.5
      break
    }
    case 'shout':
      aRx = 1.55
      hRx = 0.95
      aRz = -0.32
      aLx = 0.8
      aLz = -0.9
      hLx = 0.8
      chestX = -0.1 + sin(t * 11) * 0.05
      headX = 0.16 + lift + sin(t * 11) * 0.06
      flap = 0.5
      break
    case 'fist': {
      const shake = sin(t * 15)
      aRx = 2.45 + shake * 0.28
      hRx = 0.85
      aRz = 0.35
      aLx = 0.35
      aLz = -0.55
      hLx = 1.4
      hop = Math.abs(sin(t * 5.5)) * 0.09
      lL = Math.max(0, sin(t * 5.5)) * 0.5
      fL = -lL * 1.4
      headX = 0.08 + shake * 0.05
      break
    }
    case 'panic': {
      stride(t * 11, 0.75)
      aLx = 2.75 + sin(t * 13) * 0.3
      aRx = 2.75 - sin(t * 13) * 0.3
      aLz = -0.35
      aRz = 0.35
      hLx = 0.35 + sin(t * 17) * 0.3
      hRx = 0.35 - sin(t * 17) * 0.3
      headX = 0.22
      headY = sin(t * 5) * 0.6
      break
    }
    case 'run':
      stride(t * (7 + pace * 1.1), 0.5 + pace * 0.09)
      hipX = -0.12 - pace * 0.02
      aLx = -lL * 1.2
      aRx = -lR * 1.2
      hLx = hRx = 1.1
      break
    case 'chase': {
      stride(t * (7 + pace * 1.1), 0.6 + pace * 0.08)
      hipX = -0.28
      const swipe = sin(t * 3.1)
      aRx = 1.7 + swipe * 0.55
      aRy = sin(t * 1.6) * 0.3
      hRx = 0.1 - swipe * 0.35
      aLx = 1.2 - lL
      hLx = 0.7
      break
    }
    case 'trip': {
      const down = ease(age / 0.42)
      hipX = -1.45 * down
      hipY = -0.42 * down
      hop = sin(clamp(age / 0.42) * PI) * 0.3
      aLx = 2.6 * down
      aRx = 2.4 * down
      lL = -0.3 * down
      lR = 0.25 * down + sin(age * 8) * 0.12 * clamp(1.4 - age)
      headX = 0.6 * down
      hat = 0.5 * down
      break
    }
    case 'rise': {
      const up = ease(age / 0.7)
      hipX = -1.45 * (1 - up)
      hipY = -0.42 * (1 - up)
      aLx = 2.6 * (1 - up)
      aRx = 1.6 * (1 - up)
      headX = sin(age * 20) * 0.12 * up
      headZ = sin(age * 17) * 0.2 * up
      hat = 0.5 * (1 - up)
      break
    }
    case 'jump':
      aRx = 1.95
      hRx = 1.75
      aRz = -0.4
      aLx = 2.6 + sin(t * 14) * 0.35
      aLz = -0.5
      lL = 0.75
      fL = -1.4
      lR = 0.35 + sin(t * 10) * 0.25
      fR = -0.9
      headX = 0.1
      flap = 1.5
      hem = 0.3
      break
    case 'swim': {
      const beat = t * 6.2
      hipX = -0.95 + sin(beat) * 0.06
      hipY = -0.5
      aLx = 1.9 + sin(beat) * 1.25
      aRx = 1.9 - sin(beat) * 1.25
      aLz = -0.3
      aRz = 0.3
      lL = sin(beat * 1.6) * 0.4
      lR = -lL
      headX = 0.85
      headY = sin(beat * 0.5) * 0.35
      break
    }
    case 'cling':
      hipX = -0.72 + sin(t * 1.8) * 0.05
      hipY = -0.45
      aLx = aRx = 1.75
      hLx = hRx = 0.55
      aLz = -0.2
      aRz = 0.2
      lL = sin(t * 7) * 0.45
      lR = -lL
      headX = 0.55
      headY = sin(t * 0.8) * 0.5
      break
    case 'row': {
      const beat = t * (2.3 + pace * 0.1)
      const pull = sin(beat)
      hipY = -0.34
      lL = lR = 1.35
      fL = fR = -1.0
      chestX = 0.04 + pull * 0.3
      aLx = aRx = 1.25 + pull * 0.22
      hLx = hRx = 0.55 - pull * 0.5
      break
    }
    case 'haul': {
      const beat = t * 4
      const pull = sin(beat)
      chestX = -0.16 + pull * 0.24
      aLx = 1.25 + pull * 0.3
      aRx = 1.25 - pull * 0.3
      hLx = 0.5 - pull * 0.45
      hRx = 0.5 + pull * 0.45
      lL = 0.25
      lR = -0.3
      break
    }
    case 'stir': {
      const turn = t * 2.6
      aRx = 1.15 + sin(turn) * 0.16
      aRy = cos(turn) * 0.22
      hRx = 0.25
      aLx = 0.4
      aLz = -0.7
      hLx = 1.5
      chestZ = cos(turn) * 0.05
      headX = -0.3
      break
    }
    case 'surrender':
      aLx = 2.8 + sin(t * 5) * 0.06
      aRx = 2.8 - sin(t * 5) * 0.06
      aLz = -0.25
      aRz = 0.25
      lL = sin(t * 14) * 0.05
      lR = -lL
      headX = 0.12
      break
    case 'jolt': {
      const buzz = sin(t * 71)
      const beat = sin(t * 47)
      aLx = 0.35 + buzz * 0.12
      aRx = 0.35 - beat * 0.12
      aLz = -1.42 + beat * 0.14
      aRz = 1.42 + buzz * 0.14
      hLx = hRx = 0.12
      lL = 0.16 + beat * 0.08
      lR = -0.16 + buzz * 0.08
      hop = 0.12 + Math.abs(beat) * 0.07
      headX = 0.34 + buzz * 0.07
      headZ = beat * 0.1
      chestZ = buzz * 0.05
      hat = 0.16 + beat * 0.12
      bristle = 1
      flap = 2.1 + buzz * 0.2
      break
    }
    case 'bow': {
      const deep = sin(clamp(age / 1.6) * PI)
      chestX = -0.7 * deep
      aRx = 0.8 * deep
      hRx = 1.2 * deep
      break
    }
  }

  player.turn(b.hips, hipX, 0, hipZ)
  player.shift(b.hips, 0, hop + hipY, 0)
  player.turn(b.chest, chestX, chestY, chestZ)
  player.turn(b.head, headX, headY * (1 - Math.min(0.8, Math.abs(hipX) * 0.4)), headZ)
  player.turn(b.hat, hat, 0, hat * 0.6)
  player.shift(b.hat, 0, bristle * (0.2 + sin(t * 53) * 0.05), 0)
  player.turn(b.stache, sin(t * 6) * 0.05 + flap * 0.08 + bristle * 0.9, 0, 0)
  player.swell(b.stache, 1 + bristle * 0.45)
  player.turn(b.scarfA, -flap * 0.6, sin(t * 2.2) * 0.2, 0)
  player.turn(b.scarfB, -flap * 0.7 + sin(t * 4.1) * 0.12, sin(t * 2.2 - 0.8) * 0.25, 0)
  player.turn(b.armL, aLx, aLy, aLz)
  player.turn(b.handL, hLx, 0, 0)
  player.turn(b.armR, aRx, aRy, aRz)
  player.turn(b.handR, hRx, 0, 0)
  player.turn(b.legL, lL, 0, 0)
  player.turn(b.footL, fL, 0, 0)
  player.turn(b.legR, lR, 0, 0)
  player.turn(b.footR, fR, 0, 0)
  player.turn(b.hem, hem, 0, 0)
  return TAU
}
