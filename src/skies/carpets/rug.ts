import { Group, Mesh, Quaternion, Sphere, Vector3, Vector4, type BufferGeometry, type Material } from 'three/webgpu'
import { attitude, clamp, damp } from '../../wings/math.ts'
import { span } from '../ways.ts'
import { drapeOf, seatOn, type Drape, type Seat } from './cloth.ts'
import { sizeOf, weave, type Weave } from './loom.ts'

const FOLDS = { small: [0.75, 1.35], taxi: [1.45, 3.1] } as const
const PULSE = 1.25
const TALL = 0.34
const spin = [0, 0, 0, 1]

export class Spring {
  at = 0
  #speed = 0
  readonly #stiff: number
  readonly #loose: number

  constructor(stiff: number, loose: number, at = 0) {
    this.#stiff = stiff
    this.#loose = loose
    this.at = at
  }

  to(goal: number, dt: number) {
    const parts = Math.max(1, Math.ceil(dt / 0.02))
    const h = dt / parts
    for (let i = 0; i < parts; i++) {
      this.#speed += ((goal - this.at) * this.#stiff - this.#speed * this.#loose) * h
      this.at += this.#speed * h
    }
    return this.at
  }

  kick(speed: number) {
    this.#speed += speed
  }

  set(at: number) {
    this.at = at
    this.#speed = 0
  }
}

export interface Bend {
  left: number
  right: number
  front: number
  back: number
}

const shapes = new Map<string, BufferGeometry>()
const shapeOf = (name: Weave, coarse: boolean) => {
  const key = `${name}${coarse ? '-' : '+'}`
  let shape = shapes.get(key)
  if (!shape) {
    shape = weave(name, coarse)
    const { wide, long } = sizeOf(name)
    shape.boundingSphere = new Sphere(new Vector3(0, 0.4, 0), span(wide / 2, long / 2) + 1.3)
    shapes.set(key, shape)
  }
  return shape
}

export class Rug {
  readonly group = new Group()
  readonly drape: Drape
  readonly wide: number
  readonly long: number
  readonly near: Mesh
  readonly far: Mesh
  readonly goal: Bend = { left: 0, right: 0, front: 0, back: 0 }
  readonly turn = new Quaternion()
  readonly bed = new Vector4()
  lie = 0
  x = 0
  y = 0
  z = 0
  yaw = 0
  pitch = 0
  roll = 0
  size = 1
  swell = 0.07
  ripple = 1.1
  pace = 1.3
  press = 0
  point = 0
  trail = 0
  spread = 0.45
  corner = 0
  away = 1e5
  #left = new Spring(70, 9)
  #right = new Spring(70, 9)
  #front = new Spring(60, 8)
  #back = new Spring(60, 8)
  #ahead = new Spring(46, 6)
  #behind = new Spring(38, 5)
  #lift = new Spring(50, 7)
  #phase = 0
  #swell = 0.07
  #ripple = 1.1
  #press = 0
  #pulse = 0
  #lie = 0

  constructor(name: Weave, material: Material) {
    const { wide, long } = sizeOf(name)
    const [side, end] = FOLDS[name === 'taxi' ? 'taxi' : 'small']
    this.wide = wide
    this.long = long
    this.drape = drapeOf(wide, long, side, end)
    this.near = this.#mesh(shapeOf(name, false), material, `carpet ${name}`)
    this.far = this.#mesh(shapeOf(name, true), material, `carpet ${name} far`)
    this.near.castShadow = true
    this.group.matrixAutoUpdate = false
  }

  #mesh(shape: BufferGeometry, material: Material, name: string) {
    const mesh = new Mesh(shape, material)
    mesh.name = name
    mesh.matrixAutoUpdate = false
    mesh.receiveShadow = true
    mesh.userData = this.drape as unknown as Record<string, unknown>
    this.group.add(mesh)
    return mesh
  }

  honk() {
    this.#pulse = PULSE
    this.#front.kick(5)
    this.#back.kick(3)
  }

  flap(force: number) {
    this.#left.kick(force)
    this.#right.kick(force)
    this.#front.kick(force * 0.7)
    this.#back.kick(force * 0.7)
  }

  settle(bed: Vector4) {
    for (const spring of [this.#left, this.#right, this.#front, this.#back]) spring.set(0)
    this.bed.copy(bed)
    this.lie = this.#lie = 1
  }

  seat(x: number, z: number, out: Seat) {
    return seatOn(this.drape, x, z, out)
  }

  update(dt: number, calm: boolean) {
    const { goal, drape } = this
    this.#pulse = Math.max(0, this.#pulse - dt)
    const pulse = this.#pulse > 0 ? Math.sin((1 - this.#pulse / PULSE) * Math.PI) : 0
    const quiet = calm ? 0.35 : 1
    this.#swell += (this.swell * quiet - this.#swell) * damp(3, dt)
    this.#ripple += (this.ripple - this.#ripple) * damp(1.6, dt)
    this.#press += (this.press - this.#press) * damp(7, dt)
    this.#lie += (this.lie - this.#lie) * damp(this.lie > this.#lie ? 5 : 3, dt)
    drape.bed.copy(this.bed).multiplyScalar(this.#lie)
    this.#phase += (this.pace * (calm ? 0.5 : 1) + pulse * 6.5) * dt
    drape.wave.set(this.#swell + pulse * TALL * quiet, this.#ripple * (1 - pulse * 0.32), this.#phase, clamp(this.#press * (1 - pulse * 0.6), 0, 1))
    drape.curl.set(this.#left.to(goal.left, dt), this.#right.to(goal.right, dt), this.#front.to(goal.front, dt), this.#back.to(goal.back, dt))
    drape.hang.set(this.#ahead.to(this.point, dt), this.#behind.to(this.trail, dt), this.spread, this.#lift.to(this.corner, dt))
  }

  place(eyeX: number, eyeY: number, eyeZ: number, swap: number, reach: number) {
    const { group, near, far } = this
    const away = (this.away = span(this.x - eyeX, this.y - eyeY, this.z - eyeZ))
    const shown = this.size > 0.02 && away < reach
    group.visible = shown
    if (!shown) return false
    const close = away < swap * (near.visible ? 1.06 : 0.96)
    near.visible = close
    far.visible = !close
    attitude(this.yaw, this.pitch, this.roll, spin)
    this.turn.set(spin[0], spin[1], spin[2], spin[3])
    group.position.set(this.x, this.y, this.z)
    group.quaternion.copy(this.turn)
    group.scale.setScalar(Math.max(0.001, this.size * clamp((reach - away) / (reach * 0.06), 0.05, 1)))
    group.updateMatrix()
    group.updateMatrixWorld(true)
    return true
  }
}
