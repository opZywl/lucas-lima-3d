import type { Player } from '../draw/troupe.ts'
import { TAU, clamp, ease } from '../maths.ts'

export type Act = 'idle' | 'watch' | 'steer' | 'pull' | 'aim' | 'point' | 'shout' | 'fist' | 'panic' | 'run' | 'jump' | 'swim' | 'cling' | 'row' | 'chase' | 'trip' | 'rise' | 'haul' | 'stir' | 'surrender' | 'bow' | 'jolt' | 'sneak' | 'crouch' | 'spy' | 'peer' | 'sketch' | 'count' | 'shiver' | 'nudge' | 'whisper' | 'spot' | 'prone' | 'psst' | 'cower'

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
  readonly way?: number
}

export function pose(player: Player, b: Limbs, act: Act, { time, age, phase, pace, look, lift, way = 0 }: Mood) {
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

  const squat = (deep: number, lean = 0.2) => {
    hipX = -lean * deep
    hipY = -0.17 * deep
    lL = (0.95 + lean) * deep
    lR = (0.8 + lean) * deep
    fL = -1.45 * deep
    fR = -1.3 * deep
  }

  const shaky = (much: number) => {
    const quake = sin(t * 43) * much
    chestZ += quake
    aLz += quake * 0.8
    aRz += quake * 0.8
    headZ -= quake * 0.6
    hat += sin(t * 51) * much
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
      stride(t * 7 + way * 1.1, 0.5 + pace * 0.09)
      hipX = -0.12 - pace * 0.02
      aLx = -lL * 1.2
      aRx = -lR * 1.2
      hLx = hRx = 1.1
      break
    case 'chase': {
      stride(t * 7 + way * 1.1, 0.6 + pace * 0.08)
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
      const beat = t * 2.3 + way * 0.1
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
    case 'sneak': {
      const beat = t * 0.9 + way * 4.3
      const rise = sin(beat)
      const near = Math.max(0, rise)
      const off = Math.max(0, -rise)
      hipX = -0.2
      hipY = -0.08
      lL = 0.3 + near * 0.95 - off * 0.5
      lR = 0.3 + off * 0.95 - near * 0.5
      fL = -0.35 - near * 0.85
      fR = -0.35 - off * 0.85
      hop = Math.abs(rise) * 0.07
      chestX = -0.14 + Math.abs(rise) * 0.06
      chestZ = rise * 0.07
      aLx = 1.05 + off * 0.35
      aRx = 1.05 + near * 0.35
      hLx = hRx = 0.95
      aLz = 0.1
      aRz = -0.1
      headX = 0.26 + lift
      headY = clamp(look, -0.8, 0.8) + clamp(sin(t * 0.62) * 4, -1, 1) * 0.42
      hat += Math.abs(rise) * 0.05
      break
    }
    case 'crouch':
      squat(1)
      chestZ = sin(t * 0.8) * 0.04
      aLx = aRx = 1.2
      hLx = hRx = 0.35
      headX = 0.24 + lift + sin(t * 0.7) * 0.05
      break
    case 'spy': {
      const sweep = sin(t * 0.42) * 0.2
      squat(0.75, 0.12)
      chestX = -0.02 + breath
      chestY = sweep + look * 0.4
      aRx = 1.62 + lift * 0.6
      hRx = 1.24
      aRz = -0.42
      aLx = 1.72 + lift * 0.6
      hLx = 0.52
      aLz = 0.42
      headX = 0.12 + lift * 0.8
      headY = look * 0.5
      break
    }
    case 'peer':
      squat(0.8, 0.5)
      chestX = -0.12
      aLx = 1.25
      aRx = 1.7
      hLx = 0.5
      hRx = 0.45 + sin(t * 2.3) * 0.14
      aLz = 0.2
      aRz = -0.2
      headX = 0.58 + sin(t * 1.1) * 0.03
      headY = 0
      headZ = 0.16
      break
    case 'sketch': {
      const up = ease(clamp(sin(t * 0.75) * 2.4 - 0.7))
      const busy = 1 - up
      squat(0.35)
      aLx = 0.98
      hLx = 0.72
      aLz = 0.12
      aRx = 1.02 + sin(t * 9.7) * 0.06 * busy + up * 0.35
      hRx = 0.72 + sin(t * 13.1) * 0.08 * busy
      aRy = 0.34 + sin(t * 6.3) * 0.1 * busy - up * 0.2
      headX = -0.42 * busy + up * (0.2 + lift)
      headY = look * up
      headZ = busy * 0.12
      break
    }
    case 'count': {
      const round = (t * 0.17) % 1
      const lost = ease((round - 0.78) / 0.05) * (1 - ease((round - 0.96) / 0.04))
      const tick = Math.max(0, sin(t * 7)) * (1 - lost)
      squat(0.35)
      aLx = 1.42 - lost * 0.9
      hLx = 1.05 - lost * 0.6
      aLz = 0.18 - lost * 0.7
      aRx = 1.25 + tick * 0.18 - lost * 0.7
      hRx = 0.95 - tick * 0.12 - lost * 0.5
      aRy = 0.62 * (1 - lost)
      aRz = lost * 0.6
      headX = -0.12 - tick * 0.09
      headY = 0.12 * (1 - lost) + lost * sin(t * 13) * 0.5
      break
    }
    case 'shiver':
      squat(0.3)
      chestX = -0.2
      aLx = 0.62
      aRx = 0.72
      aLy = -0.85
      aRy = 0.85
      hLx = 1.5
      hRx = 1.35
      headX = -0.02
      headY = look * 0.6
      lL += sin(t * 19) * 0.05
      lR -= sin(t * 19) * 0.05
      shaky(0.028)
      break
    case 'nudge': {
      const beat = (t * 0.55) % 1
      const jab = Math.max(0, sin(beat * PI * 6)) * (beat < 0.34 ? 1 : 0)
      squat(0.5)
      chestZ = -0.1 - jab * 0.14
      aRz = 0.55 + jab * 0.5
      aRx = 0.3
      hRx = 1.6
      aLx = 1.1
      hLx = 0.4
      headX = 0.14
      headY = -0.95 + ease((beat - 0.5) / 0.12) * (1 - ease((beat - 0.88) / 0.1)) * 1.1
      break
    }
    case 'whisper': {
      const word = sin(t * 8.5) * 0.04
      squat(0.5)
      chestZ = 0.16
      aRx = 1.62
      hRx = 1.42 + word
      aRz = -0.5
      aRy = 0.3
      aLx = 0.9
      hLx = 0.9
      headX = 0.08 + word
      headY = 0.95
      break
    }
    case 'spot': {
      const side = clamp(sin(t * 0.8) * 5, -1, 1)
      squat(0.7)
      aRx = 1.62 + lift + sin(t * 21) * 0.03
      hRx = 0.02
      aLx = 1.55
      hLx = 1.4
      aLz = 0.42
      headX = 0.14 + lift * 0.6
      headY = look * 0.4 + (side > 0 ? side * 0.75 : 0)
      break
    }
    case 'prone': {
      const down = ease(age / 0.34)
      const peek = ease(clamp(sin(t * 0.7) * 3 - 2)) * clamp((age - 2) / 2)
      hipX = -1.47 * down
      hipY = -0.45 * down
      hop = sin(clamp(age / 0.34) * PI) * 0.16
      aLx = aRx = 2.55 * down
      hLx = hRx = 0.95 * down
      aLz = 0.3 * down
      aRz = -0.3 * down
      lL = -0.12 * down
      lR = 0.02
      headX = (0.1 + peek * 0.75) * down
      headY = look * 0.5 * peek
      shaky(0.012 * down)
      break
    }
    case 'psst': {
      const beg = sin(t * 8)
      squat(0.45)
      chestX = -0.14
      aRx = 1.55
      hRx = 1.42
      aRz = -0.44
      aLx = 0.95 + beg * 0.24
      hLx = 0.35 - beg * 0.1
      aLz = -0.55
      headX = 0.2 + Math.max(0, beg) * 0.06
      flap = 0.4
      break
    }
    case 'cower':
      squat(1.25, 0.5)
      chestX = -0.3
      aLx = aRx = 2.5
      hLx = hRx = 1.05
      aLz = 0.28
      aRz = -0.28
      headX = -0.2 + ease(clamp(sin(t * 0.6) * 3 - 2)) * 0.5
      shaky(0.03)
      break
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
