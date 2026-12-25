import type { CarState, Ground } from '../types.ts'
import type { Clip, Rig } from './motion.ts'
import type { BlockPlan, Pace, PersonBody, PoseId } from './types.ts'
import { Walls } from './walls.ts'

const TAU = Math.PI * 2
const wrap = (a: number) => a - TAU * Math.round(a / TAU)
const clamp = (v: number, low: number, high: number) => (v < low ? low : v > high ? high : v)
const span = (x: number, z: number) => Math.sqrt(x * x + z * z)

export const HALF_WIDTH = 1.02
export const HALF_LENGTH = 2.3
export const GAP = 0.36
export const AWAKE = 245

export const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export class Route {
  readonly loop: boolean
  readonly total: number
  readonly count: number
  readonly step: number
  readonly x: Float32Array
  readonly z: Float32Array
  px = 0
  pz = 0
  dx = 0
  dz = 0

  constructor(path: [number, number][], loop: boolean) {
    const keys = loop ? [...path, path[0]] : path
    const marks = [0]
    for (let i = 1; i < keys.length; i++) marks.push(marks[i - 1] + span(keys[i][0] - keys[i - 1][0], keys[i][1] - keys[i - 1][1]))
    this.loop = loop
    this.total = marks[marks.length - 1]
    this.count = Math.max(2, Math.ceil(this.total / 0.5))
    this.step = this.total / this.count
    let x = new Float32Array(this.count + 1)
    let z = new Float32Array(this.count + 1)
    for (let i = 0, k = 0; i <= this.count; i++) {
      const s = i * this.step
      while (k < keys.length - 2 && marks[k + 1] < s) k++
      const t = clamp((s - marks[k]) / Math.max(marks[k + 1] - marks[k], 1e-6), 0, 1)
      x[i] = keys[k][0] + (keys[k + 1][0] - keys[k][0]) * t
      z[i] = keys[k][1] + (keys[k + 1][1] - keys[k][1]) * t
    }
    const n = this.count
    for (let pass = 0; pass < 6; pass++) {
      const nx = x.slice()
      const nz = z.slice()
      for (let i = loop ? 0 : 1; i < n; i++) {
        const a = i ? i - 1 : n - 1
        nx[i] = (x[a] + 2 * x[i] + x[i + 1]) / 4
        nz[i] = (z[a] + 2 * z[i] + z[i + 1]) / 4
      }
      if (loop) {
        nx[n] = nx[0]
        nz[n] = nz[0]
      }
      x = nx
      z = nz
    }
    this.x = x
    this.z = z
  }

  sample(s: number) {
    s = this.loop ? ((s % this.total) + this.total) % this.total : clamp(s, 0, this.total)
    const f = s / this.step
    const i = Math.min(Math.floor(f), this.count - 1)
    const t = f - i
    const dx = this.x[i + 1] - this.x[i]
    const dz = this.z[i + 1] - this.z[i]
    const size = span(dx, dz) || 1
    this.px = this.x[i] + dx * t
    this.pz = this.z[i] + dz * t
    this.dx = dx / size
    this.dz = dz / size
  }
}

export type Mode = 'route' | 'follow' | 'spot' | 'act' | 'flee' | 'back'

export interface Actor {
  id: number
  body: PersonBody
  rig: Rig
  scale: number
  child: boolean
  awake: boolean
  mode: Mode
  x: number
  y: number
  z: number
  yaw: number
  spin: number
  speed: number
  a: Clip
  ta: number
  ra: number
  b: Clip | null
  tb: number
  rb: number
  w: number
  fade: number
  upper: boolean
  hold: number
  gaze: number
  nod: number
  gazeTo: number
  nodTo: number
  glance: number
  notice: number
  lift: number
  hop: number
  route: Route | null
  s: number
  dir: number
  lane: number
  laneTo: number
  laneIn: number
  pace: Pace | 'skate'
  cruise: number
  pause: number
  rest: number
  lead: Actor | null
  mate: Actor | null
  side: number
  pose: PoseId | null
  hx: number
  hy: number
  hz: number
  hyaw: number
  seat: number
  beat: number
  step: number
  actTime: number
  face: boolean
  fx: number
  fz: number
  way: number
  rush: number
  still: boolean
  calm: number
  alarm: number
  scare: number
  scareIn: number
  fan: number
}

const PROGRAM: Record<PoseId, { clips: string[]; min: number; max: number }> = {
  idle: { clips: ['idle', 'look', 'idle', 'wait'], min: 7, max: 15 },
  talk: { clips: ['talk', 'chat', 'talk', 'nod'], min: 6, max: 13 },
  listen: { clips: ['listen', 'nod', 'listen', 'idle'], min: 6, max: 13 },
  phone: { clips: ['phone'], min: 60, max: 90 },
  call: { clips: ['call'], min: 60, max: 90 },
  photo: { clips: ['photo', 'idle', 'photo', 'phone'], min: 5, max: 9 },
  wave: { clips: ['wave', 'idle', 'signal', 'idle'], min: 3, max: 6 },
  cheer: { clips: ['cheer', 'clap', 'cheer', 'cheer'], min: 5, max: 9 },
  clap: { clips: ['clap', 'clap', 'cheer', 'clap'], min: 6, max: 11 },
  sit: { clips: ['sit', 'sitCross', 'sitLean'], min: 22, max: 48 },
  sitGround: { clips: ['sitGround'], min: 60, max: 90 },
  lie: { clips: ['lie'], min: 60, max: 90 },
  skate: { clips: ['skate'], min: 60, max: 90 },
  dance: { clips: ['dance'], min: 60, max: 90 }
}

const STILL = new Set(['sit', 'sitCross', 'sitLean', 'sitGround', 'lie'])
const CHAIR = new Set(['sit', 'sitCross', 'sitLean'])
const FOCUSED: Record<string, number> = { phone: 0.12, call: 0.3, photo: 0, lie: 0, dance: 0.4, talk: 0.45, chat: 0.45, listen: 0.45, nod: 0.45, look: 0.35 }

export class Brain {
  readonly actors: Actor[] = []
  readonly bodies: PersonBody[] = []
  #ground: Ground
  #car: CarState
  #walls: Walls
  #random: () => number
  #parked = 0
  #heading = 0
  #bend = 0
  #fans = 0
  #near: Actor[] = []

  constructor(ground: Ground, car: CarState, seed = 7, blocks?: readonly BlockPlan[]) {
    this.#ground = ground
    this.#car = car
    this.#walls = new Walls(blocks)
    this.#random = dice(seed)
    this.#heading = Math.atan2(-car.forward.x, -car.forward.z)
  }

  add(options: { rig: Rig; scale: number; child: boolean; x: number; z: number; yaw: number }): Actor {
    const { rig, scale, child, x, z, yaw } = options
    const r = this.#random
    const idle = rig.clips.get('idle')!
    const body = { x, y: 0, z, vx: 0, vz: 0, radius: 0.3 * scale, height: rig.height * scale }
    const actor: Actor = {
      id: this.actors.length, body, rig, scale, child, awake: false, mode: 'spot', x, y: this.#ground.height(x, z), z, yaw, spin: 0, speed: 0,
      a: idle, ta: r() * idle.seconds, ra: 1, b: null, tb: 0, rb: 1, w: 0, fade: 3, upper: false, hold: 0,
      gaze: 0, nod: 0, gazeTo: 0, nodTo: 0, glance: r() * 4, notice: 0, lift: 0, hop: 0,
      route: null, s: 0, dir: 1, lane: 0, laneTo: 0, laneIn: 0, pace: 'walk', cruise: 1.3, pause: 0, rest: 0, lead: null, mate: null, side: 1,
      pose: null, hx: x, hy: 0, hz: z, hyaw: yaw, seat: -1, beat: 0, step: 0, actTime: 0, face: false,
      fx: 0, fz: 0, way: 1, rush: 0, still: false, calm: 0, alarm: -1, scare: 0, scareIn: 0, fan: 4 + r() * 30
    }
    body.y = actor.y
    this.actors.push(actor)
    this.bodies.push(body)
    return actor
  }

  #publish(p: Actor) {
    const { body } = p
    body.x = p.x
    body.y = p.y
    body.z = p.z
    body.vx = body.vz = 0
  }

  walk(p: Actor, route: Route, s: number, dir: number, pace: Pace | 'skate') {
    const r = this.#random
    p.route = route
    p.s = s
    p.dir = dir
    p.pace = pace
    p.mode = 'route'
    p.lane = p.laneTo = pace === 'skate' ? (r() - 0.5) * 1.6 : 0.2 + r() * 0.75
    p.laneIn = 4 + r() * 10
    p.pause = 8 + r() * 45
    const clip = p.rig.clips.get(pace)!
    p.cruise = clip.speed * p.scale * (0.92 + r() * 0.18)
    p.speed = p.cruise
    route.sample(s)
    p.x = route.px - route.dz * dir * p.lane
    p.z = route.pz + route.dx * dir * p.lane
    p.yaw = Math.atan2(-route.dx * dir, -route.dz * dir)
    p.y = this.#ground.height(p.x, p.z)
    p.a = clip
    p.ta = r() * clip.seconds
    this.#publish(p)
  }

  follow(p: Actor, lead: Actor, side: number) {
    p.lead = lead
    lead.mate = p
    p.side = side
    p.mode = 'follow'
    p.yaw = lead.yaw
    p.x = lead.x + Math.cos(lead.yaw) * side * 0.62
    p.z = lead.z - Math.sin(lead.yaw) * side * 0.62
    p.y = this.#ground.height(p.x, p.z)
    p.speed = lead.speed
    p.a = p.rig.clips.get('walk')!
    p.ta = this.#random() * p.a.seconds
    this.#publish(p)
  }

  stay(p: Actor, wish: PoseId, at: [number, number, number], yaw: number, seat = -1) {
    const pose = wish in PROGRAM && wish !== 'skate' ? wish : 'idle'
    p.mode = 'spot'
    p.pose = pose
    p.x = p.hx = at[0]
    p.hy = Number.isFinite(at[1]) ? at[1] : this.#ground.height(at[0], at[2])
    p.y = p.hy
    p.z = p.hz = at[2]
    p.yaw = p.hyaw = yaw
    p.seat = pose !== 'sit' ? -1 : seat > 1.3 ? seat - p.hy : seat
    const program = PROGRAM[pose]
    p.step = Math.floor(this.#random() * program.clips.length)
    p.a = p.rig.clips.get(program.clips[p.step])!
    p.ta = this.#random() * p.a.seconds
    p.beat = program.min + this.#random() * (program.max - program.min)
    this.#publish(p)
  }

  honk() {
    const { x, z } = this.#car.position
    for (const p of this.actors) {
      const d = span(p.x - x, p.z - z)
      if (!p.awake || d > 26) continue
      p.scareIn = 0.05 + d * 0.004 + this.#random() * 0.22
      p.scare = d < 10 ? 2 : 1
    }
  }

  offset(p: Actor, clip: Clip) {
    return p.seat >= 0 && CHAIR.has(clip.name) ? p.seat - clip.seat * p.scale : 0
  }

  #play(p: Actor, name: string, fade: number, rate = 1) {
    const clip = p.rig.clips.get(name) ?? p.rig.clips.get('idle')!
    if (p.b && !p.upper) {
      if (p.b === clip) {
        p.rb = rate
        return
      }
      if (p.w >= 0.5) {
        p.a = p.b
        p.ta = p.tb
        p.ra = p.rb
      }
      p.b = null
      p.w = 0
    } else if (p.upper) {
      p.b = null
      p.upper = false
      p.w = 0
    }
    if (p.a === clip) {
      p.ra = rate
      if (!clip.loop && p.ta >= clip.seconds) p.ta = 0
      return
    }
    p.b = clip
    p.rb = rate
    p.w = 0
    p.fade = 1 / fade
    p.tb = !clip.loop ? 0 : clip.speed && p.a.speed ? (((p.ta / p.a.seconds - p.a.phase + clip.phase) % 1) + 1) % 1 * clip.seconds : this.#random() * clip.seconds
  }

  #overlay(p: Actor, name: string, seconds: number) {
    const clip = p.rig.clips.get(name)
    if (!clip || p.b) return
    p.b = clip
    p.tb = 0
    p.rb = 1
    p.w = 0
    p.fade = 3
    p.upper = true
    p.hold = seconds
  }

  #act(p: Actor, name: string, seconds: number, face: boolean, fade = 0.25) {
    p.mode = 'act'
    p.actTime = seconds
    p.face = face
    this.#play(p, name, fade)
  }

  #home(p: Actor) {
    p.face = false
    p.rest = 0
    if (p.route) {
      p.mode = 'route'
      p.pause = Math.max(p.pause, 6)
    } else if (p.lead) p.mode = 'follow'
    else if (span(p.x - p.hx, p.z - p.hz) > 0.3) p.mode = 'back'
    else this.#settle(p)
  }

  #settle(p: Actor) {
    const program = PROGRAM[p.pose!]
    p.mode = 'spot'
    p.beat = program.min + this.#random() * (program.max - program.min)
    this.#play(p, program.clips[p.step % program.clips.length], STILL.has(program.clips[0]) ? 0.7 : 0.4)
  }

  #turn(p: Actor, goal: number, dt: number, stiff: number, limit: number) {
    const diff = wrap(goal - p.yaw)
    const steps = Math.max(1, Math.ceil(dt * 60))
    const h = dt / steps
    for (let i = 0; i < steps; i++) {
      p.spin += (wrap(goal - p.yaw) * stiff - p.spin * 2 * Math.sqrt(stiff)) * h
      p.spin = clamp(p.spin, -limit, limit)
      p.yaw += p.spin * h
    }
    p.yaw = wrap(p.yaw)
    return Math.abs(diff)
  }

  #shut(x: number, z: number) {
    const floor = this.#ground.height(x, z)
    return this.#ground.water(x, z) > floor + 0.22 || this.#walls.hit(x, floor, z)
  }

  #ledge(p: Actor, x: number, z: number) {
    return Math.abs(this.#ground.height(x, z) - p.y) > 1.1
  }

  #open(p: Actor, x: number, z: number) {
    return !this.#shut(x, z) && !this.#ledge(p, x, z)
  }

  #steer(p: Actor, tx: number, tz: number, goal: number, dt: number) {
    let dx = tx - p.x
    let dz = tz - p.z
    const size = span(dx, dz) || 1
    dx /= size
    dz /= size
    let slow = 1
    for (const q of this.#near) {
      if (q === p || q === p.lead || q === p.mate) continue
      const rx = q.x - p.x
      const rz = q.z - p.z
      const square = rx * rx + rz * rz
      if (square > 5.76 || square < 1e-8) continue
      const d = Math.sqrt(square)
      const ahead = (rx * dx + rz * dz) / d
      if (ahead < 0.2) continue
      const across = rx * -dz + rz * dx
      const sign = Math.abs(across) < 0.1 ? -1 : -Math.sign(across)
      const push = (1 - d / 2.4) * ahead * 1.25 * sign
      const ox = -dz * push
      const oz = dx * push
      dx += ox
      dz += oz
      if (d < 0.75 && ahead > 0.8) slow = Math.min(slow, 0.45)
    }
    const { position, forward } = this.#car
    const cx = p.x - position.x
    const cz = p.z - position.z
    if (cx * cx + cz * cz < 64 && Math.abs(p.y - position.y) < 1.6) {
      const f = span(forward.x, forward.z) || 1
      const fx = forward.x / f
      const fz = forward.z / f
      const wide = HALF_WIDTH + GAP + 0.3
      const long = HALF_LENGTH + GAP + 0.3
      const lx = cx * -fz + cz * fx
      const lz = cx * fx + cz * fz
      const ax = dx * -fz + dz * fx
      const az = dx * fx + dz * fz
      const inside = (t: number) => Math.abs(lx + ax * t) < wide && Math.abs(lz + az * t) < long
      if (inside(0.5) || inside(1.2) || inside(2.2) || inside(3.4)) {
        const beside = Math.abs(lx) >= wide - 0.05
        let gx: number
        let gz: number
        if (beside) {
          gx = Math.sign(lx) * (wide + 0.25)
          gz = (Math.sign(az) || 1) * (long + 0.4)
        } else {
          gx = (Math.abs(ax) > 0.25 ? Math.sign(ax) : Math.sign(lx) || 1) * (wide + 0.25)
          gz = Math.sign(lz || 1) * (long + 0.15)
        }
        const ux = gx - lx
        const uz = gz - lz
        const n = span(ux, uz) || 1
        dx = (ux * -fz + uz * fx) / n
        dz = (ux * fx + uz * fz) / n
      }
    }
    const out = (span(dx, dz) || 1) / 0.8
    if (goal > 0 && size > 1 && !this.#open(p, p.x + dx / out, p.z + dz / out) && this.#open(p, p.x, p.z)) {
      slow = Math.min(slow, 0.4)
      p.laneTo = 0
      p.lane *= 1 - Math.min(1, dt * 2.5)
    }
    const off = this.#turn(p, Math.atan2(-dx, -dz), dt, 34, p.pace === 'skate' ? 1.8 : 3.2)
    if (off > 0.9) slow = Math.min(slow, 0.35)
    const want = goal * slow
    p.speed += clamp(want - p.speed, -4.2 * dt, 2.6 * dt)
    p.x -= Math.sin(p.yaw) * p.speed * dt
    p.z -= Math.cos(p.yaw) * p.speed * dt
  }

  #stride(p: Actor, name: string) {
    const clip = p.rig.clips.get(name)!
    this.#play(p, name, 0.3, clamp(p.speed / Math.max(0.1, clip.speed * p.scale), 0.4, 1.9))
    if (p.a.speed) p.ra = clamp(p.speed / (p.a.speed * p.scale), 0.4, 1.9)
    if (p.b?.speed && !p.upper) p.rb = clamp(p.speed / (p.b.speed * p.scale), 0.4, 1.9)
  }

  #onRoute(p: Actor, dt: number) {
    const route = p.route!
    const r = this.#random
    if (p.rest > 0) {
      p.rest -= dt
      p.speed = Math.max(0, p.speed - 4.5 * dt)
      p.x -= Math.sin(p.yaw) * p.speed * dt
      p.z -= Math.cos(p.yaw) * p.speed * dt
      if (p.rest <= 0) p.pause = 14 + r() * 50
      return
    }
    p.pause -= dt
    if (p.pause < 0 && p.pace !== 'skate' && p.pace !== 'run') {
      if (p.upper) p.hold = 0
      else {
        const idle = ['look', 'idle', 'wait', p.child ? 'look' : 'phone'][Math.floor(r() * 4)]
        p.rest = idle === 'phone' ? 6 + r() * 10 : 3 + r() * 6
        this.#play(p, idle, 0.38)
        return
      }
    }
    p.laneIn -= dt
    if (p.laneIn < 0) {
      p.laneIn = 5 + r() * 12
      p.laneTo = p.pace === 'skate' ? (r() - 0.5) * 2 : 0.1 + r() * 0.95
      if (!p.upper && !p.b && !p.child && p.pace !== 'skate' && p.pace !== 'run' && !p.mate && r() < 0.07) this.#overlay(p, 'phone', 7 + r() * 12)
    }
    p.lane += clamp(p.laneTo - p.lane, -0.22 * dt, 0.22 * dt)
    route.sample(p.s)
    p.s += clamp((p.x - route.px) * route.dx + (p.z - route.pz) * route.dz, -0.6, 0.6)
    if (!route.loop) {
      if (p.dir > 0 && p.s > route.total - 0.9) p.dir = -1
      else if (p.dir < 0 && p.s < 0.9) p.dir = 1
    } else p.s = ((p.s % route.total) + route.total) % route.total
    route.sample(p.s + p.dir * (1 + p.speed * 0.55))
    const dx = route.dx * p.dir
    const dz = route.dz * p.dir
    this.#steer(p, route.px - dz * p.lane, route.pz + dx * p.lane, p.cruise, dt)
    this.#stride(p, p.pace)
  }

  #onFollow(p: Actor, dt: number) {
    const q = p.lead!
    const sin = Math.sin(q.yaw)
    const cos = Math.cos(q.yaw)
    const side = this.#shut(q.x + cos * p.side * 0.64, q.z - sin * p.side * 0.64) ? 0 : p.side * 0.64
    const back = side ? 0.1 : 0.8
    const dx = q.x + cos * side + sin * back - p.x
    const dz = q.z - sin * side + cos * back - p.z
    const d = span(dx, dz)
    const moving = q.speed > 0.25 || d > 0.7
    if (!moving) {
      p.speed = Math.max(0, p.speed - 4 * dt)
      p.x -= Math.sin(p.yaw) * p.speed * dt
      p.z -= Math.cos(p.yaw) * p.speed * dt
      if (p.a.speed && !p.b) this.#play(p, this.#random() < 0.5 ? 'look' : 'idle', 0.35)
      this.#turn(p, q.yaw + p.side * 0.5, dt, 9, 1.8)
      return
    }
    const along = -dx * sin - dz * cos
    const goal = clamp(q.speed + along * 1.5, 0.25, p.child ? 3 : 2.4)
    const reach = Math.max(0.6, 1.8 - d)
    this.#steer(p, p.x + dx - sin * reach, p.z + dz - cos * reach, goal, dt)
    this.#stride(p, p.speed > 2 ? 'run' : 'walk')
  }

  #onSpot(p: Actor, dt: number) {
    const ease = Math.min(1, dt * 5)
    p.x += (p.hx - p.x) * ease
    p.z += (p.hz - p.z) * ease
    p.speed = 0
    const program = PROGRAM[p.pose!]
    p.beat -= dt
    const done = !p.a.loop && !p.b && p.ta >= p.a.seconds
    if (done || (p.beat < 0 && (p.a.loop || p.b) && program.clips.length > 1)) {
      p.step = (p.step + 1) % program.clips.length
      p.beat = program.min + this.#random() * (program.max - program.min)
      this.#play(p, program.clips[p.step], CHAIR.has(program.clips[0]) ? 1.1 : 0.5)
    }
    const free = p.pose === 'idle' || p.pose === 'wave' || p.pose === 'cheer' || p.pose === 'clap'
    const { position } = this.#car
    const watch = p.notice > 0 && free
    this.#turn(p, watch ? Math.atan2(p.x - position.x, p.z - position.z) : p.hyaw, dt, watch ? 12 : 8, 2.2)
  }

  #onAct(p: Actor, dt: number) {
    p.actTime -= dt
    p.speed = Math.max(0, p.speed - 6 * dt)
    p.x -= Math.sin(p.yaw) * p.speed * dt
    p.z -= Math.cos(p.yaw) * p.speed * dt
    const { position } = this.#car
    if (p.face) {
      p.notice = Math.max(p.notice, 0.2)
      this.#turn(p, Math.atan2(p.x - position.x, p.z - position.z), dt, 40, 6)
    }
    if (!p.a.loop && !p.b && p.ta >= p.a.seconds) p.actTime = Math.min(p.actTime, 0)
    if (p.actTime <= 0) this.#home(p)
  }

  #onBack(p: Actor, dt: number) {
    const d = span(p.hx - p.x, p.hz - p.z)
    if (d < 0.25 || (d < 0.6 && p.speed < 0.2 && !p.a.speed)) return this.#settle(p)
    this.#steer(p, p.hx, p.hz, Math.min(1.35, 0.5 + d), dt)
    this.#stride(p, 'walk')
  }

  #flee(p: Actor, tx: number, tz: number, lateral: number, need: number, wait: number) {
    const r = this.#random
    p.way = Math.abs(lateral) < 0.15 ? (r() < 0.5 ? -1 : 1) : Math.sign(lateral)
    const far = need + 0.3
    if (!this.#open(p, p.x - tz * p.way * far, p.z + tx * p.way * far) && this.#open(p, p.x + tz * p.way * far, p.z - tx * p.way * far)) p.way = -p.way
    p.fx = -tz * p.way
    p.fz = tx * p.way
    p.still = need < 0.85 && wait > 0.3
    p.mode = 'flee'
    p.calm = 0
    p.rest = 0
    p.rush = 0
    p.notice = 3
    if (p.still) this.#play(p, 'startle', 0.12, 1.15)
    else this.#play(p, 'run', 0.12, 1.2)
  }

  #onFlee(p: Actor, dt: number, danger: boolean, need: number, wait: number) {
    const { position } = this.#car
    if (danger) {
      p.calm = 0
      p.rush = Math.max(p.rush * (1 - dt * 2), clamp(need / Math.max(wait - 0.08, 0.1), 1.5, 7.5))
      if (p.rush > 4.3 && p.hop <= 0 && !p.still) p.hop = 0.42
      if (p.still && p.rush > 2.6) {
        p.still = false
        this.#play(p, 'run', 0.1, 1.3)
      }
    } else {
      p.calm += dt
      p.rush = Math.max(0, p.rush - dt * (p.still ? 6 : 14))
    }
    const x = p.x + p.fx * p.rush * dt
    const z = p.z + p.fz * p.rush * dt
    if (!this.#ledge(p, x, z) && (!this.#shut(x, z) || this.#shut(p.x, p.z))) {
      p.x = x
      p.z = z
    } else p.rush = Math.min(p.rush, 0.8)
    p.speed = 0
    const facing = p.still || p.calm > 0.08 ? Math.atan2(p.x - position.x, p.z - position.z) : Math.atan2(-p.fx, -p.fz)
    this.#turn(p, facing, dt, p.calm > 0.08 ? 60 : 160, 12)
    if (!p.still) {
      if (p.rush > 0.8) p.ra = p.rb = clamp(p.rush / 3.1, 0.75, 1.8)
      else if (p.calm > 0.05 && (p.a.name === 'run' || p.b?.name === 'run')) this.#play(p, 'idle', 0.22)
    }
    if (p.calm > 0.45) {
      const pick = this.#random()
      if (pick < 0.42) this.#act(p, 'signal', 3.2, true)
      else if (pick < 0.6 && !p.child) this.#act(p, 'wait', 2.4, true)
      else this.#act(p, 'idle', 1.4 + this.#random() * 1.4, true)
    }
  }

  #clear(p: Actor, fx: number, fz: number, speed: number) {
    const { position } = this.#car
    const cx = p.x - position.x
    const cz = p.z - position.z
    if (cx * cx + cz * cz > 12 || Math.abs(p.y - position.y) > 1.4) return
    let lx = cx * -fz + cz * fx
    let lz = cx * fx + cz * fz
    const wide = HALF_WIDTH + GAP - Math.abs(lx)
    const long = HALF_LENGTH + GAP - Math.abs(lz)
    if (wide <= 0 || long <= 0) return
    if (wide < long || speed > 1.5) lx = (Math.sign(lx) || p.way) * (HALF_WIDTH + GAP)
    else lz = Math.sign(lz) * (HALF_LENGTH + GAP)
    p.x = position.x + lx * -fz + lz * fx
    p.z = position.z + lx * fx + lz * fz
  }

  #tick(p: Actor, dt: number) {
    p.ta += dt * p.ra
    if (p.a.loop) p.ta %= p.a.seconds
    else p.ta = Math.min(p.ta, p.a.seconds)
    if (!p.b) return
    p.tb += dt * p.rb
    if (p.b.loop) p.tb %= p.b.seconds
    else p.tb = Math.min(p.tb, p.b.seconds)
    if (p.upper) {
      p.hold -= dt
      p.w = clamp(p.w + (p.hold > 0 ? 1 : -1) * p.fade * dt, 0, 1)
      if (p.hold <= 0 && p.w <= 0) {
        p.b = null
        p.upper = false
      }
      return
    }
    p.w += p.fade * dt
    if (p.w < 1) return
    p.a = p.b
    p.ta = p.tb
    p.ra = p.rb
    p.b = null
    p.w = 0
  }

  #watch(p: Actor, dt: number, distance: number, speed: number) {
    const r = this.#random
    const { position } = this.#car
    p.notice -= dt
    if (distance < 13 && speed > 2.2) p.notice = Math.max(p.notice, 0.5)
    const name = p.b && p.w > 0.4 ? p.b.name : p.a.name
    const freedom = FOCUSED[name] ?? 1
    let goal = p.gazeTo * freedom
    let tilt = p.nodTo * freedom
    let rate = 3
    if (p.notice > 0) {
      const side = wrap(Math.atan2(p.x - position.x, p.z - position.z) - p.yaw)
      if (Math.abs(side) < 2.3) {
        const strong = freedom < 0.2 ? freedom : Math.max(freedom, 0.85)
        goal = clamp(side, -1.15, 1.15) * strong
        tilt = clamp(Math.atan2(position.y + 0.5 - p.y - p.body.height * 0.9, Math.max(distance, 1.5)), -0.5, 0.3) * strong
        rate = 8
      }
    } else {
      p.glance -= dt
      if (p.glance < 0) {
        p.glance = 1.6 + r() * 4.5
        const mate = p.lead ?? p.mate
        const calm = p.a.speed ? 0.55 : 1
        p.gazeTo = mate && r() < 0.45 ? clamp(wrap(Math.atan2(p.x - mate.x, p.z - mate.z) - p.yaw), -0.9, 0.9) * 0.8 : (r() + r() - 1) * 0.95 * calm
        p.nodTo = (r() - 0.55) * 0.22
      }
    }
    const k = 1 - Math.exp(-dt * rate)
    p.gaze += (goal - p.gaze) * k
    p.nod += (tilt - p.nod) * k
  }

  update(dt: number, ex: number, ez: number) {
    if (dt <= 0) return
    const car = this.#car
    const { position, velocity } = car
    const f = span(car.forward.x, car.forward.z) || 1
    const fx = car.forward.x / f
    const fz = car.forward.z / f
    const speed = span(velocity.x, velocity.z)
    const tx = speed > 0.6 ? velocity.x / speed : fx
    const tz = speed > 0.6 ? velocity.z / speed : fz
    const heading = Math.atan2(-tx, -tz)
    const curve = speed > 2 ? clamp(wrap(heading - this.#heading) / dt / speed, -0.2, 0.2) : 0
    this.#bend += (curve - this.#bend) * Math.min(1, dt * 10)
    this.#heading = heading
    this.#parked = speed < 0.4 ? this.#parked + dt : 0
    const dot = Math.abs(fx * tx + fz * tz)
    const cross = Math.abs(fx * tz - fz * tx)
    const wide = HALF_WIDTH * dot + HALF_LENGTH * cross
    const long = HALF_LENGTH * dot + HALF_WIDTH * cross
    const reach = speed * 1.5 + 14
    const near = this.#near
    near.length = 0
    this.#fans = 0
    for (const p of this.actors) {
      p.awake = (p.x - ex) * (p.x - ex) + (p.z - ez) * (p.z - ez) < AWAKE * AWAKE
      if (!p.awake) {
        p.body.vx = p.body.vz = 0
        continue
      }
      near.push(p)
      if (p.mode === 'act' && p.fan > 20) this.#fans++
    }
    for (const p of near) {
      const ox = p.x
      const oz = p.z
      const rx = p.x - position.x
      const rz = p.z - position.z
      const distance = span(rx, rz)
      const level = Math.abs(p.y - position.y) < 1.6 + distance * 0.25
      p.fan -= dt
      let danger = false
      let need = 0
      let wait = 9
      let lateral = 0
      if (level && speed > 0.7 && distance < reach) {
        const along = rx * tx + rz * tz
        lateral = rx * -tz + rz * tx + clamp(0.5 * this.#bend * along * Math.abs(along), -Math.abs(along) * 0.7, Math.abs(along) * 0.7)
        const margin = wide + GAP + 0.4 + Math.max(0, along) * 0.022
        const front = along - long - GAP
        const way = p.mode === 'flee' ? p.way : Math.sign(lateral) || 1
        if (along > -long - 0.2 && front < speed * 1.35 + 0.9 && lateral * way < margin && Math.abs(lateral) < margin + 1.5) {
          danger = p.mode === 'flee' || Math.abs(lateral) < margin
          wait = Math.max(0, front) / speed
          need = margin + 0.3 - lateral * way
        }
      }
      if (danger && p.mode !== 'flee') {
        if (p.alarm < 0) p.alarm = wait < 0.75 ? 0 : Math.min(wait - 0.65, 0.05 + this.#random() * 0.25)
        else p.alarm -= dt
        p.notice = Math.max(p.notice, 1)
        if (p.alarm <= 0) this.#flee(p, tx, tz, lateral, need, wait)
      } else if (!danger) p.alarm = -1
      if (danger && p.mode === 'flee' && need > wide * 2 + 1.9 && this.#open(p, p.x - p.fx * 1.6, p.z - p.fz * 1.6)) {
        p.way = -p.way
        p.fx = -p.fx
        p.fz = -p.fz
      }
      if (p.scareIn > 0) {
        p.scareIn -= dt
        if (p.scareIn <= 0) {
          p.notice = 2.2 + this.#random() * 2
          const calm = p.mode === 'route' || p.mode === 'follow' || (p.mode === 'spot' && !STILL.has(p.a.name))
          const pick = this.#random()
          if (calm && p.pace !== 'skate' && p.scare > 1 && pick < 0.62) this.#act(p, 'startle', 1.5, true, 0.12)
          else if (calm && p.scare === 1 && pick < 0.16) this.#act(p, 'signal', 3.2, true)
        }
      }
      if (this.#parked > 1.3 && level && distance > 2.9 && distance < 10 && p.fan < 0 && this.#fans < 3 && (p.mode === 'route' || p.mode === 'follow' || (p.mode === 'spot' && !STILL.has(p.a.name))) && p.pace !== 'skate' && p.pace !== 'run' && p.pose !== 'call' && this.#random() < dt * 0.7) {
        const pick = this.#random()
        p.fan = 30 + this.#random() * 40
        this.#fans++
        p.notice = 6
        if (pick < 0.42 || p.child) this.#act(p, 'wave', 4, true)
        else if (pick < 0.84) this.#act(p, 'photo', 5 + this.#random() * 3, true, 0.35)
        else this.#act(p, 'signal', 3.4, true)
      }
      if (p.mode === 'flee') this.#onFlee(p, dt, danger, need, wait)
      else if (p.mode === 'act') this.#onAct(p, dt)
      else if (p.mode === 'route') this.#onRoute(p, dt)
      else if (p.mode === 'follow') this.#onFollow(p, dt)
      else if (p.mode === 'back') this.#onBack(p, dt)
      else this.#onSpot(p, dt)
      if (p.mode !== 'spot') {
        for (const q of near) {
          if (q === p) continue
          const sx = p.x - q.x
          const sz = p.z - q.z
          const d = sx * sx + sz * sz
          if (d > 0.2 || d < 1e-6) continue
          const size = Math.sqrt(d)
          const push = (0.447 - size) * Math.min(1, dt * 6)
          p.x += (sx / size) * push
          p.z += (sz / size) * push
        }
      }
      this.#clear(p, fx, fz, speed)
      if (p.hop > 0) {
        p.hop = Math.max(0, p.hop - dt)
        p.lift = Math.sin((1 - p.hop / 0.42) * Math.PI) * 0.26
        if (p.hop === 0) p.hop = -0.6
      } else {
        p.lift = 0
        if (p.hop < 0) p.hop = Math.min(0, p.hop + dt)
      }
      const floor = p.mode === 'spot' ? p.hy : this.#ground.height(p.x, p.z)
      p.y = Math.abs(floor - p.y) > 1.4 ? floor : p.y + (floor - p.y) * Math.min(1, dt * 16)
      this.#tick(p, dt)
      this.#watch(p, dt, distance, speed)
      const body = p.body
      body.x = p.x
      body.y = p.y
      body.z = p.z
      body.vx = (p.x - ox) / dt
      body.vz = (p.z - oz) / dt
    }
  }
}
