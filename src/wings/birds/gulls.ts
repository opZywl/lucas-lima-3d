import type { Ctx } from '../../core/context.ts'
import type { Frame } from '../../types.ts'
import { TAU, clamp } from '../math.ts'
import { Mode, type Bird, type Perch } from './bird.ts'

export interface Home {
  at: number[]
  radius: number
  height: number
  share: number
}

interface Life {
  home: Home
  timer: number
  angle: number
  way: number
  radius: number
  height: number
  alarm: number
  goal: Perch | null
  sand: number[] | null
  walkX: number
  walkZ: number
}

const FAR = 480

export class Gulls {
  readonly perches: Perch[] = []
  readonly sands: number[][] = []
  #ctx: Ctx
  #lives: Life[]
  #birds: Bird[]
  #settled = false

  constructor(ctx: Ctx, birds: Bird[], homes: Home[]) {
    this.#ctx = ctx
    this.#birds = birds
    const wide = homes.flatMap((home) => Array.from({ length: home.share }, () => home))
    const order = wide.map((home, i) => ({ home, key: homes.indexOf(home) * 0.35 + (i - wide.indexOf(home)) }))
    order.sort((a, b) => a.key - b.key)
    this.#lives = birds.map((bird, i) => {
      const { home } = order[i % order.length]
      const r = bird.random
      const life: Life = { home, timer: 4 + r() * 26, angle: r() * TAU, way: i % 3 ? 1 : -1, radius: home.radius * (0.55 + r() * 0.6), height: home.height + (r() - 0.4) * 9, alarm: -1, goal: null, sand: null, walkX: 0, walkZ: 0 }
      bird.soar(home.at[0] + Math.cos(life.angle) * life.radius, life.height, home.at[1] + Math.sin(life.angle) * life.radius, -life.angle - (life.way > 0 ? 0 : Math.PI))
      return life
    })
  }

  perch(x: number, y: number, z: number, yaw: number) {
    if (this.perches.some((other) => Math.hypot(other.x - x, other.y - y, other.z - z) < 1)) return
    this.perches.push({ x, y, z, yaw, taken: false })
  }

  sand(x: number, z: number, radius: number) {
    this.sands.push([x, z, radius])
  }

  seat() {
    if (this.#settled) return
    this.#settled = true
    this.#birds.forEach((bird, i) => {
      if (i % 5 > 2) return
      const life = this.#lives[i]
      const goal = this.#choose(bird, life, 1e3, i % 5 === 1)
      if (!goal) return
      goal.taken = true
      life.timer = 5 + bird.random() * 40
      bird.sit(goal.x, goal.y, goal.z, goal.yaw + (bird.random() - 0.5), goal)
    })
  }

  #choose(bird: Bird, life: Life, reach: number, ground = false): Perch | null {
    const { car, ground: land } = this.#ctx
    const r = bird.random
    const [hx, hz] = life.home.at
    if (ground || r() < 0.3) {
      const sand = this.sands.filter(([x, z]) => Math.hypot(x - hx, z - hz) < life.home.radius + 40 && Math.hypot(x - car.position.x, z - car.position.z) > 22)
      if (sand.length) {
        const [x, z, radius] = sand[Math.floor(r() * sand.length)]
        const a = r() * TAU
        const d = Math.sqrt(r()) * radius
        const px = x + Math.cos(a) * d
        const pz = z + Math.sin(a) * d
        life.sand = [x, z, radius]
        return { x: px, y: Math.max(land.height(px, pz), land.water(px, pz) - 0.03), z: pz, yaw: r() * TAU, taken: false }
      }
    }
    life.sand = null
    const free = this.perches.filter((perch) => !perch.taken && Math.hypot(perch.x - hx, perch.z - hz) < life.home.radius + 45 && Math.hypot(perch.x - bird.x, perch.z - bird.z) < reach && Math.hypot(perch.x - car.position.x, perch.z - car.position.z) > 14)
    return free.length ? free[Math.floor(r() * free.length)] : null
  }

  update({ dt, time }: Frame) {
    const { camera, car } = this.#ctx
    const { x: cx, z: cz } = car.position
    const pace = Math.abs(car.speed)
    const eye = camera.position
    this.#birds.forEach((bird, i) => {
      if (Math.abs(bird.x - eye.x) > FAR || Math.abs(bird.z - eye.z) > FAR) return
      const life = this.#lives[i]
      const r = bird.random
      life.timer -= dt
      if (bird.mode === Mode.Perched) {
        const away = Math.hypot(bird.x - cx, bird.z - cz)
        const level = Math.abs(bird.y - car.position.y)
        if (life.alarm < 0 && level < 6 && (away < 4 || (pace > 2 && away < 7 + pace * 0.45))) this.#scare(i, r() * 0.12)
        if (life.alarm >= 0) {
          life.alarm -= dt
          if (life.alarm < 0) {
            life.timer = 9 + r() * 16
            life.goal = null
            bird.walking = 0
            bird.leap(away < 40 ? Math.atan2(cx - bird.x, cz - bird.z) + (r() - 0.5) * 1.3 : bird.yaw + (r() - 0.5) * 1.5)
          }
        } else if (life.timer < 0) {
          life.timer = 14 + r() * 26
          bird.walking = 0
          bird.leap(bird.yaw + (r() - 0.5))
        } else if (life.sand) this.#wander(bird, life, dt)
        else if (away < 26 && level < 12) bird.gaze(Math.atan2(bird.x - cx, bird.z - cz), 0.1 - level * 0.02)
      } else if (bird.mode === Mode.Flying) this.#fly(bird, life, dt, time)
      bird.update(dt)
    })
  }

  leave(x: number, z: number, reach: number) {
    this.#birds.forEach((bird, i) => {
      const life = this.#lives[i]
      if (bird.mode !== Mode.Perched || life.alarm >= 0) return
      const away = Math.hypot(bird.x - x, bird.z - z)
      if (away < reach) life.alarm = away * 0.011 + bird.random() * 0.6
    })
  }

  #scare(index: number, delay: number) {
    const one = this.#birds[index]
    this.#lives[index].alarm = delay
    this.#birds.forEach((bird, i) => {
      if (i === index || bird.mode !== Mode.Perched || this.#lives[i].alarm >= 0) return
      const gap = Math.hypot(bird.x - one.x, bird.y - one.y, bird.z - one.z)
      if (gap < 9) this.#lives[i].alarm = delay + 0.06 + gap * 0.05 + bird.random() * 0.2
    })
  }

  #wander(bird: Bird, life: Life, dt: number) {
    const { ground } = this.#ctx
    if (bird.walking > 0) {
      const y = Math.max(ground.height(bird.x, bird.z), ground.water(bird.x, bird.z) - 0.03)
      if (bird.stroll(life.walkX, y, life.walkZ, 0.55, dt) || bird.walking > 6) bird.walking = 0
      return
    }
    if (bird.clock > 1.5 && bird.random() < dt * 0.35) {
      const [x, z, radius] = life.sand!
      const a = bird.random() * TAU
      life.walkX = x + Math.cos(a) * radius * bird.random()
      life.walkZ = z + Math.sin(a) * radius * bird.random()
      bird.walking = 0.001
    }
  }

  #fly(bird: Bird, life: Life, dt: number, time: number) {
    const { home, goal } = life
    if (goal) {
      const gap = Math.hypot(goal.x - bird.x, goal.z - bird.z)
      const rise = goal.y - bird.y
      if (goal.taken || life.timer < -22) {
        life.goal = null
        life.timer = 8
        return
      }
      const facing = Math.cos(Math.atan2(bird.x - goal.x, bird.z - goal.z) - bird.yaw)
      if (gap < 17 && gap > 5 && facing > 0.8 && Math.abs(rise) < 9) {
        life.goal = null
        life.timer = 10 + bird.random() * 40
        return bird.land(goal)
      }
      return bird.steer(goal.x, goal.y + clamp(gap * 0.12, 1.2, 9), goal.z, gap < 40 ? 8 : 11, dt)
    }
    if (life.timer < 0) {
      const next = this.#choose(bird, life, 260)
      if (next) {
        life.goal = next
        life.timer = 0
        return
      }
      life.timer = 12 + bird.random() * 20
      life.radius = home.radius * (0.55 + bird.random() * 0.6)
    }
    const wind = Math.sin(time * 0.11 + life.angle) * 5
    const a = Math.atan2(bird.z - home.at[1], bird.x - home.at[0] - wind) + (life.way * 14) / life.radius
    const r = life.radius * (1 + 0.16 * Math.sin(time * 0.23 + life.height))
    bird.steer(home.at[0] + wind + Math.cos(a) * r, life.height + Math.sin(time * 0.37 + life.height * 3) * 3.4, home.at[1] + Math.sin(a) * r, bird.habit.cruise, dt)
  }
}
