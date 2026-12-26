import type * as THREE from 'three/webgpu'
import { seeded } from './air'
import { blankShot, type Burst } from './burst'
import { CONFETTI, STARS, tone } from './kits'
import { SHAPE } from './shapes'

export type Party = 'spark' | 'goal' | 'lap' | 'pop'

const PAPERS = [SHAPE.paper, SHAPE.paper, SHAPE.strip, SHAPE.dot, SHAPE.star, SHAPE.heart, SHAPE.paper, SHAPE.strip]
const CLOUDS = [tone('#ffffff'), tone('#fff0c2'), tone('#ffd9ec')]
const TAU = Math.PI * 2

const PLANS: Record<Party, { papers: number; stars: number; balls: number; up: number; out: number; life: number; waves: number }> = {
  pop: { papers: 0, stars: 3, balls: 6, up: 5, out: 3, life: 0.8, waves: 1 },
  spark: { papers: 16, stars: 7, balls: 5, up: 6, out: 3.4, life: 1.5, waves: 1 },
  goal: { papers: 90, stars: 10, balls: 8, up: 11, out: 6.5, life: 3, waves: 3 },
  lap: { papers: 80, stars: 12, balls: 8, up: 10, out: 7.5, life: 2.8, waves: 2 }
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

  #aim(at: THREE.Vector3, turn: number, out: number, up: number, colour: [number, number, number]) {
    const shot = this.#shot
    shot.x = at.x + Math.cos(turn) * 0.15
    shot.y = at.y + 0.2
    shot.z = at.z + Math.sin(turn) * 0.15
    shot.vx = Math.cos(turn) * out
    shot.vy = up
    shot.vz = Math.sin(turn) * out
    shot.r = colour[0]
    shot.g = colour[1]
    shot.b = colour[2]
    shot.wait = 0
    shot.glow = 0
    return shot
  }

  fire(at: THREE.Vector3, kind: Party, time: number, calm: number) {
    const plan = PLANS[kind]
    const random = this.#random
    const amount = (count: number) => count && Math.max(2, Math.round(count * Math.min(1.1, 0.35 + this.#share * 0.65) * (0.35 + 0.65 * calm)))
    const papers = amount(plan.papers)
    for (let i = 0; i < papers; i++) {
      const lean = Math.sqrt(random())
      const strong = 0.7 + random() * 0.7
      const shot = this.#aim(at, random() * TAU, lean * plan.out * strong, plan.up * strong * (1.2 - lean * 0.5), CONFETTI[i % CONFETTI.length])
      shot.wait = (i % plan.waves) * 0.22 + random() * 0.05
      shot.life = plan.life * (0.65 + random() * 0.5)
      shot.cell = PAPERS[i % PAPERS.length]
      shot.from = shot.to = shot.cell === SHAPE.paper || shot.cell === SHAPE.dot ? 0.07 + random() * 0.04 : 0.1 + random() * 0.05
      shot.drag = 2.1 + random() * 0.9
      shot.fall = 4.6
      this.#burst.bit(shot, time)
    }
    const stars = amount(plan.stars)
    for (let i = 0; i < stars; i++) {
      const strong = 0.8 + random() * 0.4
      const shot = this.#aim(at, (i / stars) * TAU + random() * 0.3, plan.out * 0.8 * strong, plan.up * 0.62 * strong, STARS[i % STARS.length])
      shot.life = 0.8 + random() * 0.4
      shot.cell = SHAPE.star
      shot.from = 0.2 + random() * 0.1
      shot.to = shot.from * 1.15
      shot.drag = 1.8
      shot.fall = 5
      shot.glow = 0.5
      this.#burst.bit(shot, time)
    }
    const balls = amount(plan.balls)
    for (let i = 0; i < balls; i++) {
      const shot = this.#aim(at, (i / balls) * TAU, plan.out * 0.55, 0.9 + random(), CLOUDS[i % CLOUDS.length])
      shot.life = 0.6 + random() * 0.2
      shot.from = 0.14
      shot.to = 0.34 + random() * 0.2 + plan.waves * 0.06
      shot.drag = 2.8
      shot.fall = -0.8
      shot.glow = 0.2
      this.#burst.puff(shot, time)
    }
  }
}
