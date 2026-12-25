import type * as THREE from 'three/webgpu'
import { seeded } from './air'
import { blankShot, type Burst } from './burst'

export type Party = 'spark' | 'goal' | 'lap'

const TONES = [
  [1, 1, 1],
  [1, 0.82, 0.42],
  [0.42, 0.86, 1],
  [1, 0.42, 0.56],
  [0.52, 1, 0.62]
]

const PLANS: Record<Party, { count: number; plain: number; up: number; out: number; life: number; size: number; puffs: number }> = {
  spark: { count: 54, plain: 0.72, up: 4.6, out: 3.4, life: 1.1, size: 0.026, puffs: 3 },
  goal: { count: 150, plain: 0.36, up: 8.6, out: 5.2, life: 1.9, size: 0.036, puffs: 6 },
  lap: { count: 130, plain: 0.55, up: 6.6, out: 6.4, life: 1.6, size: 0.032, puffs: 5 }
}

export class Celebration {
  #burst: Burst
  #share: number
  #random = seeded(1701)
  #shot = blankShot()

  constructor(burst: Burst, share: number) {
    this.#burst = burst
    this.#share = share
  }

  fire(at: THREE.Vector3, kind: Party, time: number, calm: number) {
    const plan = PLANS[kind]
    const random = this.#random
    const shot = this.#shot
    const count = Math.round(plan.count * this.#share * (0.45 + 0.55 * calm))
    shot.glow = true
    shot.alpha = 0.98
    for (let i = 0; i < count; i++) {
      const turn = kind === 'lap' ? (i / count) * Math.PI * 2 : random() * Math.PI * 2
      const lean = kind === 'lap' ? 0.8 + random() * 0.25 : Math.sqrt(random())
      const tone = random() < plan.plain ? TONES[0] : TONES[1 + Math.floor(random() * 4)]
      const heat = 5 + random() * 6
      const strong = 0.55 + random() * 0.6
      shot.x = at.x
      shot.y = at.y + 0.1
      shot.z = at.z
      shot.vx = Math.cos(turn) * lean * plan.out * strong
      shot.vy = plan.up * strong * (kind === 'lap' ? 0.7 + random() * 0.5 : 1.15 - lean * 0.55)
      shot.vz = Math.sin(turn) * lean * plan.out * strong
      shot.life = plan.life * (0.55 + random() * 0.6)
      shot.from = plan.size * (0.6 + random() * 0.9)
      shot.to = shot.from * 0.4
      shot.drag = 1.5
      shot.fall = 5.6
      shot.r = tone[0] * heat
      shot.g = tone[1] * heat
      shot.b = tone[2] * heat
      shot.cell = random() < 0.22 ? 15 : 14
      if (shot.cell === 15) shot.from *= 3.2
      this.#burst.bit(shot, time)
    }
    for (let i = 0; i < plan.puffs; i++) {
      const turn = random() * Math.PI * 2
      shot.x = at.x
      shot.y = at.y + 0.2
      shot.z = at.z
      shot.vx = Math.cos(turn) * plan.out * 0.35
      shot.vy = plan.up * 0.24
      shot.vz = Math.sin(turn) * plan.out * 0.35
      shot.life = 0.7 + random() * 0.4
      shot.from = 0.25
      shot.to = plan.size * 42
      shot.drag = 2.6
      shot.fall = -0.4
      shot.r = shot.g = shot.b = 0.75
      shot.b = 0.85
      shot.alpha = 0.3 * (0.4 + 0.6 * calm)
      this.#burst.puff(shot, time)
    }
  }
}
