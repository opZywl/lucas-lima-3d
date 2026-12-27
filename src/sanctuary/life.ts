import { Cub, DRAGON_BONES } from '../wings/beasts/cub.ts'
import type { Limber } from '../wings/beasts/limber.ts'
import type { Stage } from '../wings/draw/stage.ts'
import type { DragonBones } from '../wings/sky/dragon.ts'
import { CENTRE, DEG, TAU, clamp, damp, dice, mix, polar, smooth, wrap, type Plan, type Vec } from './plan.ts'

type Role = 'watch' | 'sneeze' | 'sleep' | 'fight' | 'slide' | 'guest'

interface Kid {
  body: Cub
  role: Role
  nest: number
  seat: Vec
  yaw: number
  clock: number
  wait: number
  dive: number
  dove: boolean
  roll: number
  song: number
  fear: number
}

export interface LifeCues {
  sneeze(x: number, y: number, z: number, yaw: number): void
  splash(x: number, y: number, z: number, power: number): void
  chirp(x: number, y: number, z: number, high: number): void
}

const SCALE = 1.62
const SLIDE = [0, 3, 8, 9]
const GUESTS: [number, number, number][] = [
  [105, 11.2, 1.0],
  [197, 26.4, 5.5],
  [178, 22.6, 3.3],
  [263, 23.2, 2.2],
  [136, 33.4, 19.6],
  [292, 32.6, 25.6],
  [10, 32.8, 13.3],
  [84, 33.2, 21.1]
]
const PERIOD = 19

const eye = { x: 0, y: 0, z: 0 }

export class Children {
  readonly kids: Kid[] = []
  time = 0
  calm = false
  #plan: Pick<Plan, 'nests' | 'pools'>
  #bones: DragonBones
  #cues: LifeCues
  #random = dice(3391)

  constructor(plan: Pick<Plan, 'nests' | 'pools'>, stage: Stage, cues: LifeCues) {
    this.#plan = plan
    this.#cues = cues
    this.#bones = stage.bones('dragon', DRAGON_BONES)
    const roles: [Role, number, number, number][] = [
      ['fight', 0, -0.95, 0],
      ['fight', 0, 0.95, 0.2],
      ['sleep', 1, 0, 0],
      ['watch', 2, 0, 0],
      ['watch', 3, 0, 0],
      ['sneeze', 4, 0, 0],
      ['watch', 5, 0, 0],
      ['slide', -1, 0, 0]
    ]
    for (const [role, nest, along, across] of roles) this.#add(role, nest, along, across)
  }

  #add(role: Role, nest: number, along: number, across: number, spot?: [number, number, number]) {
    const index = this.kids.length
    const body = new Cub({} as any, this.#bones, index + 3, 3 + ((index * 2 + (index > 7 ? 1 : 0)) % 5))
    body.size = SCALE * (role === 'fight' ? 0.92 : role === 'guest' ? 1.12 : 1)
    body.stand(1)
    body.settle(1)
    const [deg, r, y] = spot ?? (nest >= 0 ? this.#plan.nests[nest] : [0, 0, 0])
    const inward = nest >= 0 && role !== 'sleep' && role !== 'fight' ? 1.5 : 0
    const base = polar(deg, r - inward, y + (nest >= 0 ? (inward ? 0.62 : 0.3) : 0))
    const side = polar(deg + 90, along)
    const seat: Vec = [base[0] + side[0] + Math.cos(deg * DEG) * across, base[1], base[2] + side[2] + Math.sin(deg * DEG) * across]
    const yaw = Math.atan2(seat[0], seat[2])
    this.kids.push({ body, role, nest, seat, yaw, clock: this.#random() * 9, wait: 1 + this.#random() * 6, dive: 0, dove: false, roll: 0, song: 0, fear: 0 })
  }

  welcome() {
    const taken = this.kids.filter(({ role }) => role === 'guest').length
    if (taken >= GUESTS.length) return false
    this.#add('guest', -1, 0, 0, GUESTS[taken])
    return true
  }

  feed(nest: number, x: number, z: number) {
    const kid = this.kids.find((item) => item.role === 'watch' && item.nest === nest)
    if (!kid || kid.dive > 0) return false
    kid.dive = 0.001
    kid.dove = false
    this.#meal = [x, z]
    return true
  }
  #meal = [0, 0]

  sing() {
    for (const kid of this.kids) if (kid.role !== 'sleep' && kid.song <= 0) kid.song = 0.25 + this.#random() * 1.7
  }

  hush(x: number, y: number, z: number) {
    for (const kid of this.kids) {
      const far = Math.hypot(x - CENTRE.x - kid.seat[0], y - kid.seat[1], z - CENTRE.z - kid.seat[2])
      if (far < 80) kid.fear = 2.2 + this.#random() * 1.2
    }
  }

  update(dt: number, car: { x: number; y: number; z: number }) {
    this.time += dt
    eye.x = car.x
    eye.y = car.y
    eye.z = car.z
    for (const kid of this.kids) this.#move(kid, dt)
  }

  #sit(kid: Kid, x: number, y: number, z: number, yaw: number, pitch: number, roll: number) {
    const { flyer } = kid.body
    flyer.spot[0] = CENTRE.x + x
    flyer.spot[1] = y + kid.body.feet * 0.92
    flyer.spot[2] = CENTRE.z + z
    flyer.yaw = yaw
    flyer.pitch = pitch
    flyer.roll = roll
    flyer.speed = 0
  }

  #move(kid: Kid, dt: number) {
    const { body, role, seat } = kid
    const { wish } = body
    kid.clock += dt
    body.easy()
    wish.fold = 1
    wish.power = 0
    const away = Math.hypot(eye.x - CENTRE.x - seat[0], eye.y - seat[1], eye.z - CENTRE.z - seat[2])
    const keen = away < 34 && kid.fear <= 0 ? 1 : 0
    if (kid.song > 0) {
      kid.song -= dt
      if (kid.song <= 0) {
        body.chirp = 1
        this.#cues.chirp(body.flyer.spot[0], body.flyer.spot[1], body.flyer.spot[2], 1.2 + this.#random() * 0.9)
      }
    }
    if (kid.dive > 0) this.#dive(kid, dt)
    else if (role === 'fight') this.#fight(kid)
    else if (role === 'sleep') this.#sleep(kid, dt)
    else if (role === 'slide') this.#slide(kid)
    else {
      const bob = Math.sin(kid.clock * 1.3) * 0.05
      const bearing = Math.atan2(-(eye.x - CENTRE.x - seat[0]), -(eye.z - CENTRE.z - seat[2]))
      const want = kid.yaw + clamp(wrap(bearing - kid.yaw), -0.8, 0.8) * keen
      const yaw = body.flyer.yaw + wrap(want - body.flyer.yaw) * damp(2.2, dt)
      this.#sit(kid, seat[0], seat[1] + bob * 0.3, seat[2], yaw, keen ? -0.16 : 0, 0)
      if (keen) {
        body.gaze(eye.x, eye.y + 0.8, eye.z)
        wish.ears = 0.8
        wish.squint = 0
        wish.lean = -0.1
        wish.tilt = Math.sin(kid.clock * 0.7) * 0.3
      } else {
        wish.lookYaw = Math.sin(kid.clock * 0.37 + kid.nest) * 0.9
        wish.squint = 0.2
      }
      kid.wait -= dt
      if (kid.wait < 0) {
        kid.wait = role === 'sneeze' ? 5.5 + this.#random() * 5 : 5 + this.#random() * 9
        if (role !== 'sneeze' && keen) {
          body.chirp = 1
          this.#cues.chirp(body.flyer.spot[0], body.flyer.spot[1], body.flyer.spot[2], 1.5 + this.#random() * 0.5)
        }
      }
      if (role === 'sneeze') {
        const left = kid.wait
        if (left < 1.1) {
          const pull = smooth(1.1, 0.25, left)
          wish.lookPitch = 0.7 * pull
          wish.squint = 0.8 * pull
          wish.jaw = 0.35 * pull
          wish.ears = 1
        }
        if (left < 0.16 && !kid.dove) {
          kid.dove = true
          body.chirp = 1
          body.shake = 1
          const { spot, yaw: way } = body.flyer
          this.#cues.sneeze(spot[0] - Math.sin(way) * body.size * 0.9, spot[1] + body.size * 0.5, spot[2] - Math.cos(way) * body.size * 0.9, way)
        }
        if (left > 2) kid.dove = false
      }
    }
    kid.fear = Math.max(0, kid.fear - dt)
    if (kid.fear > 0 && kid.dive <= 0 && role !== 'slide') {
      const shy = smooth(0, 0.6, kid.fear)
      body.flyer.spot[1] -= 0.55 * shy * body.size
      wish.crouch = 1.3 * shy
      wish.ears = -1
      wish.squint = shy
      wish.jaw = 0
      if (kid.fear > 1.6) body.shake = 0.6
    }
    body.update(dt)
  }

  #fight(kid: Kid) {
    const { body, seat } = kid
    const first = kid === this.kids[0]
    const t = this.time * 1.15
    const k = Math.sin(t) * Math.sin(t * 0.43 + 1)
    const [a, b] = [this.kids[0].seat, this.kids[1].seat]
    const mx = (a[0] + b[0]) / 2
    const mz = (a[2] + b[2]) / 2
    const spin = t * 0.34 + (first ? 0 : Math.PI)
    const r = 1.05 - Math.max(0, k) * 0.42
    const x = mx + Math.cos(spin) * r
    const z = mz + Math.sin(spin) * r
    const face = Math.atan2(x - mx, z - mz)
    const pounce = Math.max(0, Math.sin(t * 2.2 + (first ? 0 : 1.7)))
    this.#sit(kid, x, seat[1] + pounce * pounce * 0.4, z, face, -0.12 + pounce * 0.35, Math.sin(t * 1.7 + (first ? 0 : 2)) * 0.32)
    body.wish.jaw = 0.5 + 0.5 * Math.sin(t * 5 + (first ? 0 : 1.4))
    body.wish.crouch = 0.6 - pounce * 0.6
    body.wish.open = Math.sin(t * 0.9 + (first ? 0 : 2)) * 0.7
    body.wish.ears = 0.7
    if (pounce > 0.98 && body.shake <= 0) body.shake = 0.5
  }

  #sleep(kid: Kid, dt: number) {
    const { body, seat } = kid
    const cycle = this.time % 26
    const over = smooth(11, 12.4, cycle) - smooth(22, 23.2, cycle)
    kid.roll += (over - kid.roll) * damp(6, dt)
    const breath = Math.sin(this.time * 1.4) * 0.03
    this.#sit(kid, seat[0], seat[1] - 0.2 + breath + Math.sin(kid.roll * Math.PI) * 0.5 + kid.roll * 0.35, seat[2], kid.yaw + 1.1 + kid.roll * 0.4, 0, kid.roll * 2.75)
    body.wish.crouch = 1.2
    body.wish.squint = 1
    body.wish.lookYaw = 0.9
    body.wish.lookPitch = -0.5
    body.wish.drop = 1.4
    body.wish.ears = -0.4
  }

  #slide(kid: Kid) {
    const { body } = kid
    const t = this.time % PERIOD
    const { pools } = this.#plan
    const points = SLIDE.map((i) => {
      const [deg, r, size, y] = pools[i]
      return { p: polar(deg, r, y), size }
    })
    const end = polar(228, -1.5, -0.35)
    if (t < 7.5) {
      const k = smooth(0.4, 7.2, t) * points.length
      const i = Math.min(points.length - 1, Math.floor(k))
      const f = k - i
      const from = points[i].p
      const to = points[i + 1]?.p ?? end
      const lip = 0.62
      const flat = f < lip ? (f / lip) * 0.55 : 0.55 + ((f - lip) / (1 - lip)) * 0.45
      const x = mix(from[0], to[0], flat)
      const z = mix(from[2], to[2], flat)
      const drop = smooth(lip, 1, f)
      const y = mix(from[1], to[1], drop) - 0.1
      const yaw = Math.atan2(from[0] - to[0], from[2] - to[2])
      this.#sit(kid, x, y, z, yaw + Math.sin(t * 2) * 0.2, f > lip ? -0.55 * Math.sin(drop * Math.PI) : 0, Math.sin(t * 3) * 0.12)
      body.wish.jaw = 0.7
      body.wish.ears = 1
      body.wish.open = f > lip ? 0.8 : -0.3
      body.wish.crouch = 0.9
      body.wish.squint = 0
      if (f > 0.9 && !kid.dove) {
        kid.dove = true
        body.chirp = 1
        this.#cues.splash(CENTRE.x + to[0], to[1] + 0.1, CENTRE.z + to[2], i === points.length - 1 ? 1.3 : 0.6)
      } else if (f < 0.5) kid.dove = false
      return
    }
    const swim = smooth(7.5, 12, t)
    const climb = smooth(12, 18.4, t)
    const top = points[0].p
    const foot = polar(262, 27.6, 0.2)
    const mid = polar(243, 27.2, 7)
    let x = mix(end[0], foot[0], swim)
    let z = mix(end[2], foot[2], swim)
    let y = -0.3
    if (climb > 0) {
      const k = climb
      x = (1 - k) * (1 - k) * foot[0] + 2 * k * (1 - k) * mid[0] + k * k * top[0]
      z = (1 - k) * (1 - k) * foot[2] + 2 * k * (1 - k) * mid[2] + k * k * top[2]
      y = (1 - k) * (1 - k) * 0 + 2 * k * (1 - k) * 9.5 + k * k * top[1]
      body.wish.fold = 0
      body.wish.power = 1
      body.stand(0)
    } else body.stand(1)
    if (climb > 0.985) body.stand(1)
    const next = climb > 0 ? Math.atan2(x - top[0], z - top[2]) : Math.atan2(end[0] - foot[0], end[2] - foot[2])
    this.#sit(kid, x, y, z, next, climb > 0 ? 0.3 * (1 - climb) : 0.1, Math.sin(t * 5) * 0.08)
  }

  #dive(kid: Kid, dt: number) {
    const { body, seat } = kid
    kid.dive += dt
    const t = kid.dive
    const [mx, mz] = this.#meal
    const { wish } = body
    if (t < 0.55) {
      wish.crouch = 1.2
      wish.squint = 0
      wish.lookPitch = -0.8
      this.#sit(kid, seat[0], seat[1], seat[2], Math.atan2(seat[0] - mx, seat[2] - mz), -0.1, 0)
      return
    }
    if (t < 1.75) {
      const k = (t - 0.55) / 1.2
      const x = mix(seat[0], mx, k)
      const z = mix(seat[2], mz, k)
      const y = mix(seat[1], -1.2, k * k) + Math.sin(k * Math.PI) * 2.6
      body.stand(0)
      wish.fold = k > 0.45 ? 1 : 0
      wish.power = 0.9
      wish.jaw = 0.6
      this.#sit(kid, x, y, z, Math.atan2(seat[0] - mx, seat[2] - mz), mix(0.5, -1.2, k), 0)
      if (k > 0.9 && !kid.dove) {
        kid.dove = true
        this.#cues.splash(CENTRE.x + mx, 0.1, CENTRE.z + mz, 1.6)
      }
      return
    }
    if (t < 3.1) {
      this.#sit(kid, mx, -2.6, mz, body.flyer.yaw, 0, 0)
      return
    }
    if (t < 5.4) {
      if (kid.dove) {
        kid.dove = false
        body.chirp = 1
        this.#cues.splash(CENTRE.x + mx, 0.1, CENTRE.z + mz, 1.1)
      }
      const k = smooth(3.1, 5.4, t)
      body.stand(0)
      wish.fold = 0
      wish.power = 1.1
      this.#sit(kid, mix(mx, seat[0], k), mix(-1.2, seat[1], k) + Math.sin(k * Math.PI) * 2.8, mix(mz, seat[2], k), Math.atan2(mx - seat[0], mz - seat[2]), 0.5 * (1 - k), 0)
      return
    }
    body.stand(1)
    wish.jaw = Math.max(0, Math.sin(t * 13)) * 0.6
    wish.ears = 0.6
    this.#sit(kid, seat[0], seat[1], seat[2], kid.yaw, 0, 0)
    if (t > 8.5) {
      kid.dive = 0
      body.chirp = 1
      this.#cues.chirp(body.flyer.spot[0], body.flyer.spot[1], body.flyer.spot[2], 1.7)
    }
  }

  show(stage: Stage) {
    for (const { body } of this.kids) (body as Limber).show(stage)
  }
}
