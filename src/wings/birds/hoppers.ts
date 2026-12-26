import type { Ctx } from '../../core/context.ts'
import type { Frame } from '../../types.ts'
import { clamp } from '../math.ts'
import { Mode, type Bird, type Perch } from './bird.ts'

interface Life {
  timer: number
  goal: Perch | null
  lead: number
  hold: number
}

export class Hoppers {
  #ctx: Ctx
  #birds: Bird[]
  #lives: Life[]
  #perches: Perch[]
  #far: number
  #rise: number

  constructor(ctx: Ctx, birds: Bird[], perches: Perch[], { pairs, far, rise }: { pairs: boolean; far: number; rise: number }) {
    this.#ctx = ctx
    this.#birds = birds
    this.#perches = perches
    this.#far = far
    this.#rise = rise
    this.#lives = birds.map((bird, i) => ({ timer: 3 + bird.random() * 16, goal: null, lead: pairs && i % 2 ? i - 1 : -1, hold: 0 }))
    birds.forEach((bird, i) => {
      const { lead } = this.#lives[i]
      const free = perches.filter((perch) => !perch.taken)
      const perch = lead < 0 ? free[Math.floor(bird.random() * free.length)] : this.#close(birds[lead].x, birds[lead].z, bird)
      if (!perch) return bird.soar(0, -500, 0, 0)
      perch.taken = true
      bird.sit(perch.x, perch.y, perch.z, perch.yaw, perch)
    })
  }

  #close(x: number, z: number, bird: Bird) {
    let best: Perch | null = null
    let least = Infinity
    for (const perch of this.#perches) {
      if (perch.taken || perch === bird.perch) continue
      const gap = Math.hypot(perch.x - x, perch.z - z)
      if (gap < least) {
        least = gap
        best = perch
      }
    }
    return best
  }

  #choose(bird: Bird) {
    const { car, camera } = this.#ctx
    const r = bird.random
    let best: Perch | null = null
    let least = Infinity
    for (let i = 0; i < 9; i++) {
      const perch = this.#perches[Math.floor(r() * this.#perches.length)]
      if (perch.taken) continue
      const gap = Math.hypot(perch.x - bird.x, perch.z - bird.z)
      if (gap < 14 || gap > this.#far) continue
      const mx = (perch.x + bird.x) / 2
      const mz = (perch.z + bird.z) / 2
      const cost = Math.hypot(mx - car.position.x, mz - car.position.z) + Math.hypot(perch.x - camera.position.x, perch.z - camera.position.z) * 0.3 + r() * 40
      if (cost < least) {
        least = cost
        best = perch
      }
    }
    return best
  }

  update({ dt }: Frame) {
    const { camera, car } = this.#ctx
    this.#birds.forEach((bird, i) => {
      if (bird.y < -100 || Math.abs(bird.x - camera.position.x) > 380 || Math.abs(bird.z - camera.position.z) > 380) return
      const life = this.#lives[i]
      life.timer -= dt
      if (bird.mode === Mode.Perched) {
        const away = Math.hypot(bird.x - car.position.x, bird.z - car.position.z)
        if (life.lead >= 0) {
          const { goal } = this.#lives[life.lead]
          if (goal && this.#birds[life.lead].mode !== Mode.Perched && !life.goal) {
            life.hold += dt
            if (life.hold > 0.45) this.#go(bird, life, this.#close(goal.x, goal.z, bird))
          }
        } else if (life.timer < 0 || (away < 11 && Math.abs(bird.y - car.position.y) < 7)) this.#go(bird, life, this.#choose(bird))
        if (away < 45 && bird.clock > 1) bird.gaze(Math.atan2(bird.x - car.position.x, bird.z - car.position.z), clamp((car.position.y - bird.y) / Math.max(8, away), -0.9, 0.5), Math.sin(bird.clock * 0.8) * 0.25)
      } else if (bird.mode === Mode.Flying && life.goal) this.#fly(bird, life, dt)
      bird.update(dt)
    })
  }

  #go(bird: Bird, life: Life, goal: Perch | null) {
    life.timer = 9 + bird.random() * 18
    life.hold = 0
    if (!goal) return
    life.goal = goal
    goal.taken = true
    bird.leap(Math.atan2(bird.x - goal.x, bird.z - goal.z) + (bird.random() - 0.5) * 0.5)
  }

  #fly(bird: Bird, life: Life, dt: number) {
    const goal = life.goal!
    const gap = Math.hypot(goal.x - bird.x, goal.z - bird.z)
    const facing = Math.cos(Math.atan2(bird.x - goal.x, bird.z - goal.z) - bird.yaw)
    if (gap < 15 && gap > 4 && facing > 0.8) {
      life.goal = null
      life.timer = 8 + bird.random() * 22
      return bird.land(goal)
    }
    bird.steer(goal.x, goal.y + clamp(gap * 0.16, 0.8, this.#rise), goal.z, gap < 24 ? 8 : bird.habit.cruise, dt)
  }
}
