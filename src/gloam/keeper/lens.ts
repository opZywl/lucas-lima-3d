import { Vector3 } from 'three/webgpu'
import type { View } from '../../camera/rig.ts'
import { clamp, ease, lerp, wrapAngle } from '../../wings/math.ts'
import type { World } from '../../world/world.ts'
import { CAR, gapTo } from '../shun.ts'
import type { Guest } from '../wolf/wolf.ts'
import type { Keeper } from './keeper.ts'

const FIRST = 6.6
const CLOSE = 4.8
const SPREAD = [0.44, 0.6, 0.8, 1.05, 1.35]
const HIGH = [1.95, 1.5] as const
const MIDDLE = 1.5
const ASIDE = 0.3
const FOV = 38
const BLEND = 1.6
const PUSH = 4.4
const REACH = 13
const LOST = 24
const LOW = 0.45
const STILL = 0.4
const CREEP = 0.9
const WORST = 2.2
const BACK = 1.5
const LAND = 0.4
const LIFT = 0.6
const ROOF = 2.9
const BERTH = 1.9

export class Lens {
  on = false
  blind = false
  readonly #world: World
  readonly #eye = new Vector3()
  readonly #look = new Vector3()
  readonly #fromEye = new Vector3()
  readonly #fromLook = new Vector3()
  readonly #homeEye = new Vector3()
  readonly #homeLook = new Vector3()
  #leaving = false
  #saved: View = 'chase'
  #fov = FOV
  #age = 0
  #wait = 0
  #angle = 0
  #turn = 0
  #rise = 0
  #done = false

  constructor(world: World) {
    this.#world = world
  }

  #live({ deed, age }: Keeper) {
    return deed === 'open' || deed === 'bow' || deed === 'talk' || (deed === 'land' && age > 0.3) || (deed === 'close' && age < 1.5)
  }

  #place(x: number, y: number, z: number, angle: number, far: number, high: number) {
    const { ground } = this.#world.engine.ctx
    const s = Math.sin(angle)
    const c = Math.cos(angle)
    this.#look.set(x + c * ASIDE, y + MIDDLE, z - s * ASIDE)
    this.#eye.set(x + s * far, y + high, z + c * far)
    const floor = ground.height(this.#eye.x, this.#eye.z) + LOW
    const lack = Math.max(0, floor - this.#eye.y)
    this.#eye.y += lack
    return lack
  }

  #pick(x: number, y: number, z: number, guest: Guest) {
    const { engine, physics } = this.#world
    const { position } = engine.ctx.camera
    const to = Math.atan2(guest.x - x, guest.z - z)
    const own = Math.atan2(position.x - x, position.z - z)
    let best = WORST
    for (let i = 0; i < SPREAD.length * 2; i++) {
      const angle = to + SPREAD[i >> 1] * (i % 2 ? -1 : 1)
      let pay = Math.abs(wrapAngle(angle - own)) * 0.4 + SPREAD[i >> 1] * 0.2
      for (let k = 0; k < 2; k++) {
        pay += this.#place(x, y, z, angle, k ? CLOSE : FIRST, HIGH[k]) * 1.5
        pay += (1 - physics.clearance(this.#look, this.#eye, 'camera')) * 5
        if (gapTo(guest, this.#eye.x, this.#eye.z, CAR[0], CAR[1]) < 0.45) pay += 2
      }
      if (pay >= best) continue
      best = pay
      this.#angle = angle
    }
    return best < WORST
  }

  #start(x: number, y: number, z: number, guest: Guest) {
    const { rig, engine } = this.#world
    this.blind = !this.#pick(x, y, z, guest)
    if (this.blind) return
    const { camera, car } = engine.ctx
    this.on = true
    this.#leaving = false
    this.#saved = rig.view
    rig.view = 'free'
    this.#age = this.#turn = this.#rise = 0
    this.#fov = camera.fov
    this.#fromEye.copy(camera.position)
    camera.getWorldDirection(this.#fromLook).multiplyScalar(Math.hypot(x - camera.position.x, z - camera.position.z)).add(camera.position)
    this.#homeEye.copy(rig.eye).sub(car.position)
    this.#homeLook.copy(rig.target).sub(car.position)
  }

  #leave() {
    this.#leaving = true
    this.#age = 0
    this.#fromEye.copy(this.#world.engine.ctx.camera.position)
    this.#fromLook.copy(this.#look)
  }

  stop(sudden = false) {
    if (!this.on) return
    this.on = false
    const { rig, engine } = this.#world
    if (rig.view !== 'free') return
    rig.view = this.#saved
    if (sudden) rig.snap(engine.ctx.car)
    else rig.glide(LAND)
  }

  #show(guest: Guest, k: number, fov: number) {
    const { camera } = this.#world.engine.ctx
    const { position } = camera
    const gap = gapTo(guest, position.x, position.z, CAR[0], CAR[1])
    const roof = guest.y + ROOF
    if (gap < BERTH && position.y < roof && k > 0 && k < 1) position.y = lerp(position.y, roof, ease(BERTH, 0.2, gap) * Math.min(1, Math.sin(Math.PI * k) * 2.5))
    camera.fov = fov
    camera.up.set(0, 1, 0)
    camera.lookAt(this.#look)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  #home(dt: number, guest: Guest) {
    const { rig, engine } = this.#world
    const { camera, car } = engine.ctx
    this.#age += dt
    const k = rig.still ? 1 : ease(0, BACK, this.#age)
    this.#eye.copy(car.position).add(this.#homeEye)
    this.#look.copy(car.position).add(this.#homeLook)
    camera.position.lerpVectors(this.#fromEye, this.#eye, k)
    this.#look.lerpVectors(this.#fromLook, this.#look, k)
    this.#show(guest, k, lerp(FOV, this.#fov, k))
    if (k >= 1) this.stop()
  }

  step(dt: number, keeper: Keeper, guest: Guest) {
    const { rig, input, engine } = this.#world
    const { person } = keeper
    const live = this.#live(keeper)
    if (!live) this.#done = false
    const far = Math.hypot(guest.x - person.x, guest.z - person.z)
    const hands = input.throttle > 0.1 || input.brake > 0.1 || Math.abs(input.steer) > 0.35 || guest.speed > CREEP
    if (!this.on) {
      if (!live || this.#done || hands || !guest.here || guest.still < STILL || far > REACH || (rig.view !== 'chase' && rig.view !== 'close')) return false
      if ((this.#wait -= dt) > 0) return false
      this.#wait = 0.5
      this.#start(person.x, person.y, person.z, guest)
      if (!this.on) return false
    } else if (rig.view !== 'free') {
      this.on = false
      this.#done = true
      return false
    } else if (!guest.here || far > LOST) {
      this.stop(true)
      return false
    } else if (!this.#leaving && (!live || hands || far > REACH + 3)) {
      this.#done = live
      this.#leave()
    }
    if (this.#leaving) {
      this.#home(dt, guest)
      return true
    }
    const { camera } = engine.ctx
    this.#age += dt
    this.#turn = clamp(this.#turn + input.lookX, -0.8, 0.8)
    this.#rise = clamp(this.#rise - input.lookY, -0.5, 1.6)
    const push = ease(0.4, PUSH, this.#age)
    const slim = clamp(1.15 / camera.aspect, 1, 2) - 1
    this.#place(person.x, person.y, person.z, this.#angle + this.#turn, lerp(FIRST, CLOSE, push) * (1 + slim * 0.35), lerp(HIGH[0], HIGH[1], push) + this.#rise)
    const k = rig.still ? 1 : ease(0, BLEND, this.#age)
    camera.position.lerpVectors(this.#fromEye, this.#eye, k)
    camera.position.y += Math.sin(Math.PI * k) * LIFT * (rig.still ? 0 : 1)
    this.#look.lerpVectors(this.#fromLook, this.#look, k)
    this.#show(guest, k, lerp(this.#fov, FOV + slim * 13, k))
    return true
  }
}
