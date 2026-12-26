import type { Ctx } from '../../core/context.ts'
import type { Frame } from '../../types.ts'
import { TAU } from '../math.ts'
import { Mode, type Bird, type Perch } from './bird.ts'

interface Life {
  spot: Perch
  alarm: number
  wait: number
  walkX: number
  walkZ: number
  peck: number
  ox: number
  oy: number
  oz: number
}

const FAR = 230

export class Doves {
  #ctx: Ctx
  #birds: Bird[]
  #lives: Life[]
  #spots: number[][]
  #sky: number[]
  #air = 0
  #home = 0
  #coming = false

  constructor(ctx: Ctx, birds: Bird[], { spots, sky }: { spots: number[][]; sky: number[] }) {
    this.#ctx = ctx
    this.#birds = birds
    this.#spots = spots
    this.#sky = sky
    this.#lives = birds.map((bird, i) => {
      const r = bird.random
      const spot = this.#place(bird, i % 4 === 3 ? 1 : 0)
      bird.sit(spot.x, spot.y, spot.z, spot.yaw)
      const a = r() * TAU
      const d = 1.5 + 4.5 * r()
      return { spot, alarm: -1, wait: r() * 1.8, walkX: spot.x, walkZ: spot.z, peck: r() * 3, ox: Math.cos(a) * d, oy: (r() - 0.5) * 4, oz: Math.sin(a) * d }
    })
  }

  #place(bird: Bird, index: number): Perch {
    const [x, z, radius] = this.#spots[index]
    const a = bird.random() * TAU
    const d = Math.sqrt(bird.random()) * radius
    const px = x + Math.cos(a) * d
    const pz = z + Math.sin(a) * d
    return { x: px, y: this.#ctx.ground.height(px, pz), z: pz, yaw: bird.random() * TAU, taken: false }
  }

  update({ dt, time }: Frame) {
    const { camera, car } = this.#ctx
    if (Math.hypot(camera.position.x, camera.position.z) > FAR) return
    const { x: cx, z: cz } = car.position
    const pace = Math.abs(car.speed)
    const [hx, hy, hz, radius] = this.#sky
    const turn = time * 0.24
    const fx = hx + Math.cos(turn) * radius
    const fz = hz + Math.sin(turn) * radius
    const fy = hy + Math.sin(time * 0.5) * 2.4
    this.#air += dt
    let flying = 0
    this.#birds.forEach((bird, i) => {
      const life = this.#lives[i]
      if (bird.mode === Mode.Perched) {
        const away = Math.hypot(bird.x - cx, bird.z - cz)
        if (life.alarm < 0 && (away < 3.4 || (pace > 2.5 && away < 5.5 + pace * 0.32))) this.#burst(i)
        if (life.alarm >= 0) {
          life.alarm -= dt
          if (life.alarm < 0) {
            bird.walking = bird.bow = 0
            bird.leap(Math.atan2(cx - bird.x, cz - bird.z) + (bird.random() - 0.5) * 1.5, 1.4)
          }
        } else this.#graze(bird, life, dt)
      } else {
        flying++
        if (bird.mode === Mode.Flying) {
          if (this.#coming && this.#air > life.wait) {
            const { spot } = life
            const gap = Math.hypot(spot.x - bird.x, spot.z - bird.z)
            const facing = Math.cos(Math.atan2(bird.x - spot.x, bird.z - spot.z) - bird.yaw)
            if (gap < 26 && gap > 6 && facing > 0.75) bird.land(spot)
            else bird.steer(spot.x, spot.y + 4 + gap * 0.42, spot.z, 8, dt)
          } else {
            const swirl = time * 0.7 + i
            bird.steer(fx - Math.sin(turn) * 7 + life.ox + Math.cos(swirl) * 1.4, fy + life.oy, fz + Math.cos(turn) * 7 + life.oz + Math.sin(swirl) * 1.4, 10.5, dt)
          }
        }
      }
      bird.update(dt)
    })
    if (!flying) {
      this.#air = 0
      this.#coming = false
    } else if (!this.#coming && this.#air > 15) this.#return(cx, cz)
  }

  #burst(index: number) {
    const one = this.#birds[index]
    if (!this.#coming) this.#air = 0
    this.#birds.forEach((bird, i) => {
      if (bird.mode !== Mode.Perched || this.#lives[i].alarm >= 0) return
      const gap = Math.hypot(bird.x - one.x, bird.z - one.z)
      if (gap < 11) this.#lives[i].alarm = gap * 0.035 + bird.random() * 0.16
    })
  }

  #return(cx: number, cz: number) {
    const open = this.#spots.map((spot, i) => ({ i, away: Math.hypot(spot[0] - cx, spot[1] - cz) })).filter(({ i, away }) => i !== this.#home && away > 24)
    if (!open.length) return
    open.sort((a, b) => a.away - b.away)
    this.#home = open[Math.floor(this.#birds[0].random() * Math.min(3, open.length))].i
    this.#coming = true
    this.#air = 0
    this.#birds.forEach((bird, i) => (this.#lives[i].spot = this.#place(bird, this.#home)))
  }

  #graze(bird: Bird, life: Life, dt: number) {
    const { ground } = this.#ctx
    if (bird.walking > 0) {
      if (bird.stroll(life.walkX, ground.height(bird.x, bird.z), life.walkZ, 0.42, dt) || bird.walking > 4) bird.walking = 0
      return
    }
    life.peck -= dt
    if (life.peck < 0) {
      const r = bird.random
      const act = r()
      life.peck = 0.35 + r() * 1.5
      if (act < 0.42) {
        bird.bow = 0.75
        bird.gaze(bird.yaw, -1.05)
        life.peck = 0.3 + r() * 0.3
      } else {
        bird.bow = 0
        if (act > 0.72) {
          const a = r() * TAU
          const d = 0.6 + r() * 1.8
          const [x, z, radius] = this.#spots[this.#home]
          const wx = bird.x + Math.cos(a) * d
          const wz = bird.z + Math.sin(a) * d
          if (Math.hypot(wx - x, wz - z) < radius || Math.hypot(bird.x - x, bird.z - z) > radius) {
            life.walkX = wx
            life.walkZ = wz
            bird.walking = 0.001
          }
        }
      }
    }
  }
}
