import type { Ctx } from '../../core/context.ts'
import type { Frame } from '../../types.ts'
import { clamp } from '../math.ts'
import { Mode, type Bird, type Perch } from './bird.ts'

interface Life {
  home: Perch
  timer: number
  loop: number
}

export class Owls {
  #ctx: Ctx
  #birds: Bird[]
  #lives: Life[] = []

  constructor(ctx: Ctx, birds: Bird[]) {
    this.#ctx = ctx
    this.#birds = birds
    for (const bird of birds) bird.soar(0, -500, 0, 0)
  }

  settle(x: number, y: number, z: number, yaw: number) {
    if (this.#lives.length >= this.#birds.length || this.#lives.some(({ home }) => Math.hypot(home.x - x, home.z - z) < 5)) return
    const bird = this.#birds[this.#lives.length]
    const home = { x, y, z, yaw, taken: true }
    this.#lives.push({ home, timer: 18 + bird.random() * 25, loop: 0 })
    bird.sit(x, y, z, yaw, home)
  }

  update({ dt, time }: Frame) {
    const { camera, car, climate } = this.#ctx
    this.#lives.forEach((life, i) => {
      const bird = this.#birds[i]
      const { home } = life
      if (Math.hypot(home.x - camera.position.x, home.z - camera.position.z) > 260) return
      if (bird.mode === Mode.Perched) {
        const dx = car.position.x - bird.x
        const dz = car.position.z - bird.z
        const away = Math.hypot(dx, dz)
        if (away < 70 && Math.sin(time * 0.35 + i) > -0.35) bird.gaze(Math.atan2(-dx, -dz), clamp((car.position.y - bird.y) / Math.max(12, away), -0.9, 0.4), Math.sin(time * 0.9) > 0.55 ? 0.55 : 0)
        life.timer -= dt
        if (life.timer < 0 && climate.night > 0.4) {
          life.loop = 0
          bird.leap(home.yaw)
        }
      } else if (bird.mode === Mode.Flying) {
        life.loop += dt
        const gap = Math.hypot(home.x - bird.x, home.z - bird.z)
        if (life.loop < 13) {
          const a = Math.atan2(bird.z - home.z, bird.x - home.x) + 0.55
          bird.steer(home.x + Math.cos(a) * 19, home.y + 1.5 + Math.sin(life.loop * 0.5) * 3, home.z + Math.sin(a) * 19, bird.habit.cruise, dt)
        } else {
          const facing = Math.cos(Math.atan2(bird.x - home.x, bird.z - home.z) - bird.yaw)
          if (gap < 15 && gap > 4 && facing > 0.8) {
            life.timer = 40 + bird.random() * 50
            bird.land(home)
          } else bird.steer(home.x, home.y + clamp(gap * 0.14, 0.6, 5), home.z, 6.5, dt)
        }
      }
      bird.update(dt)
    })
  }
}
