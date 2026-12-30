import { MathUtils, Vector3 } from 'three/webgpu'
import type { World } from '../world/world'
import type { View } from '../camera/rig'
import { HOOK, type Flight } from './rules/flight.ts'
import type { Shot } from './rules/route.ts'

const { clamp, damp, smootherstep } = MathUtils
const turnOf = (angle: number) => angle - Math.PI * 2 * Math.round(angle / (Math.PI * 2))
const MARGIN = 2.2
const CLIMB = [0.22, 0.4, 0.6, 0.8, 1]
const LEAD = 0.65
const QUICK = 7
const SLOW = 2.6
const OVER = 0.45
export type Sides = Record<string, readonly [up: number, down: number]>
const SIDES: Sides = {
  poente: [1, -1],
  penhasco: [-1, 1],
  noroeste: [1, -1],
  vila: [1, 1],
  estacao: [-1, -1],
  nordeste: [1, 1],
  nascente: [1, -1]
}
const CALM = [1, -1] as const
const ABOVE = 34
const DOWN = { x: 0, y: -1, z: 0 }
const RAY = { x: 0, y: 0, z: 0 }
const SHOT: Shot = { angle: 0, side: 0, far: 0, lift: 0, high: 0, fov: 0 }

export class Lens {
  on = false
  #world: World
  #sides: Sides
  #view: View = 'chase'
  #eye = new Vector3()
  #look = new Vector3()
  #wish = new Vector3()
  #spot = new Vector3()
  #ahead = new Vector3()
  #fromEye = new Vector3()
  #fromLook = new Vector3()
  #from = 0
  #angle = 0
  #first = 0
  #side = 1
  #reach = 1
  #fov = 50
  #age = 0
  #rise = 0
  #climb = 0
  #arc = 0
  #tail = 0
  #crest = 0
  #until = 0
  #now = new Vector3()
  #move = new Vector3()
  #nextLook = new Vector3()
  #nextEye = new Vector3()

  constructor(world: World, sides = SIDES) {
    this.#world = world
    this.#sides = sides
  }

  start(flight: Flight) {
    const { rig, engine } = this.#world
    if (rig.view === 'photo') return
    const { camera, car } = engine.ctx
    this.#view = rig.view === 'free' ? 'chase' : rig.view
    rig.view = 'free'
    this.on = true
    this.#age = this.#rise = this.#climb = 0
    this.#reach = 1
    this.#fov = this.#from = camera.fov
    this.#fromEye.copy(camera.position)
    camera.getWorldDirection(this.#ahead)
    this.#fromLook.copy(camera.position).addScaledVector(this.#ahead, 9)
    this.#spot.copy(car.position)
    this.#crest = this.#until = 0
    this.#first = Math.atan2(camera.position.x - car.position.x, camera.position.z - car.position.z)
    const { route } = flight
    const shot = route.shot?.(flight.way, SHOT)
    const travel = shot?.angle ?? route.face(flight.way, flight.up)
    this.#side = shot ? 0 : ((rig.still ? CALM : this.#sides[route.spec.id])?.[flight.up ? 0 : 1] ?? (turnOf(this.#first - travel) >= 0 ? 1 : -1))
    this.#arc = turnOf(travel + this.#side * 0.55 - this.#first)
    this.#tail = 0
    this.#angle = this.#first
  }

  stop() {
    if (!this.on) return
    this.on = false
    const { rig, engine } = this.#world
    if (rig.view !== 'free') return
    const { camera, car } = engine.ctx
    rig.view = this.#view
    this.#fromEye.copy(camera.position)
    this.#fromLook.copy(this.#look)
    const { fov } = camera
    rig.snap(car)
    rig.glide(1.1, this.#fromEye, this.#fromLook, fov)
  }

  update(flight: Flight, dt: number) {
    if (!this.on) return
    const { rig, engine, physics } = this.#world
    if (rig.view !== 'free') {
      this.on = false
      return
    }
    if (dt <= 0) return
    const { camera, car, ground } = engine.ctx
    const still = rig.still
    this.#age += dt
    const t = flight.time - HOOK
    const share = flight.share
    const { left } = flight
    const shot = flight.route.shot?.(flight.way, SHOT)
    const wide = smootherstep(t, -0.75, 1.9) * (1 - (shot ? smootherstep(-left, -3.6, -0.3) : smootherstep(share, 0.7, 1)))
    const spot = this.#spot
    const pull = shot ? 20 : still ? 14 : 9
    spot.x = damp(spot.x, car.position.x, pull, dt)
    spot.z = damp(spot.z, car.position.z, pull, dt)
    spot.y = damp(spot.y, car.position.y, pull * 0.8, dt)
    const travel = shot?.angle ?? flight.route.face(flight.way, flight.up)
    const middle = travel + this.#side * (still ? 0.55 : 0.55 + 0.75 * smootherstep(share, 0.1, 0.75))
    const last = flight.last + this.#side * 0.18
    this.#arc += turnOf(middle - this.#first - this.#arc)
    const away = this.#first + this.#arc * smootherstep(t, 0, 3)
    const home = smootherstep(-left, -3.1, -0.2)
    this.#tail = home > 0 ? this.#tail + turnOf(last - away - this.#tail) : turnOf(last - away)
    const angle = away + this.#tail * home
    this.#angle = angle
    const close = t < 0 ? 9.4 : 10.5
    const distance = close + ((shot?.far ?? 27) - close) * wide
    const climb = smootherstep(t, 0.1, 1.5) * (1 - smootherstep(share, 0.3, 0.62))
    const lift = shot ? 0.3 + (shot.lift - 0.3) * wide : 0.3 - 0.36 * climb + 0.34 * smootherstep(share, 0.5, 0.82) * (1 - smootherstep(-left, -1.1, 0.1)) + (flight.up ? 0 : OVER) * smootherstep(t, -0.7, 0.35) * (1 - smootherstep(t, 1.5, 3.4))
    const high = 2.1 + ((shot?.high ?? 7.1) - 2.1) * wide
    const aside = (shot?.side ?? 0) * wide * (still ? 0.7 : flight.up ? 1 : 0.88)
    const look = this.#wish.set(spot.x + Math.cos(angle) * aside, spot.y + high, spot.z - Math.sin(angle) * aside)
    const flat = Math.cos(lift) * distance
    const eye = this.#eye.set(look.x + Math.sin(angle) * flat, look.y + Math.sin(lift) * distance, look.z + Math.cos(angle) * flat)
    const move = this.#move
    flight.peek(LEAD, move)
    flight.peek(0, this.#now)
    move.sub(this.#now)
    const soon = this.#nextLook.copy(look).add(move)
    const there = this.#nextEye.copy(eye).add(move)
    const crest = Math.max(0, this.#need(soon, there))
    if (crest >= this.#crest || this.#age > this.#until) {
      this.#crest = crest
      this.#until = this.#age + LEAD + 0.15
    }
    const need = Math.min(Math.max(this.#crest, this.#need(look, eye)), distance * 1.1)
    const pace = need > this.#rise ? QUICK : SLOW
    this.#climb += ((need - this.#rise) * pace - this.#climb * 2) * pace * dt
    this.#rise = Math.max(0, this.#rise + this.#climb * dt)
    eye.y += this.#rise
    there.y += Math.max(this.#rise, need)
    const floor = Math.max(ground.height(eye.x, eye.z), ground.water(eye.x, eye.z)) + MARGIN
    if (eye.y < floor) {
      this.#rise += floor - eye.y
      eye.y = floor
    }
    const free = Math.min(physics.clearance(look, eye, 'camera'), physics.clearance(soon, there, 'camera'))
    const reach = clamp(free < 1 ? free - 0.05 : 1, 0.24, 1)
    this.#reach = reach < this.#reach ? damp(this.#reach, reach, 16, dt) : damp(this.#reach, reach, 2.4, dt)
    eye.lerpVectors(look, eye, this.#reach)
    this.#fov = damp(this.#fov, 46 + ((shot?.fov ?? 55) - 46) * wide * (still ? 0 : 1), 3, dt)
    const blend = still ? 1 : smootherstep(this.#age, 0, 1)
    camera.position.lerpVectors(this.#fromEye, eye, blend)
    this.#look.lerpVectors(this.#fromLook, look, blend)
    camera.fov = this.#from + (this.#fov - this.#from) * blend
    camera.up.set(0, 1, 0)
    camera.lookAt(this.#look)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  #need(look: Vector3, eye: Vector3) {
    const { engine, physics } = this.#world
    const { ground } = engine.ctx
    let need = 0
    for (const f of CLIMB) {
      const x = look.x + (eye.x - look.x) * f
      const z = look.z + (eye.z - look.z) * f
      const low = Math.max(ground.height(x, z), ground.water(x, z))
      const from = Math.max(look.y, eye.y) + ABOVE
      let top = low
      if (from > low) {
        RAY.x = x
        RAY.y = from
        RAY.z = z
        const hit = physics.cast(RAY, DOWN, from - low, 'camera')
        if (hit) top = Math.max(low, from - hit.distance)
      }
      need = Math.max(need, look.y + (top + MARGIN - look.y) / f - eye.y)
    }
    return need
  }
}
