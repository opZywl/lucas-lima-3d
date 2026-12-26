import { Matrix4 } from 'three/webgpu'
import type { Beat } from './beat.ts'
import { boneOf } from './bones.ts'
import { hinge, type Rig, type Spot } from './rig.ts'
import { Spring, clamp, smooth } from './springs.ts'

const HEART: Spot = [0, 0.5, 0]
const HOOD: Spot = [0, 1.285, -0.79]
const BUMPER: Spot = [-0.52, 0.78, -1.62]
const ROOF: Spot = [0, 1.85, 0.25]
const SPARE: Spot = [0, 0.99, 1.62]
const PIPE: Spot = [0.5, 0.45, 1.5]
const DOOR: Spot[] = [[-0.86, 1.2, -0.55], [0.86, 1.2, -0.55]]
const MIRROR: Spot[] = [[-0.83, 1.42, -0.47], [0.83, 1.42, -0.47]]

const DOORS = [boneOf('door_l'), boneOf('door_r')]
const MIRRORS = [boneOf('mirror_l'), boneOf('mirror_r')]
const BODY = boneOf('body')
const HOODS = boneOf('hood')
const ROOFS = boneOf('roof')
const BUMPERS = boneOf('bumper')
const SPARES = boneOf('spare')
const PIPES = boneOf('tailpipe')

export class Chassis {
  readonly roof = new Matrix4()
  beat = 0
  #roll = new Spring(1.9, 0.25)
  #pitch = new Spring(1.75, 0.23)
  #press = new Spring(2.9, 0.19)
  #jolt = new Spring(4.6, 0.12)
  #hood = new Spring(4.2, 0.09)
  #lid = new Spring(6.4, 0.11)
  #nod = new Spring(3.6, 0.13)
  #sag = new Spring(2.2, 0.16)
  #doors = [new Spring(2.4, 0.12), new Spring(2.4, 0.12)]
  #ears = [new Spring(5.2, 0.09), new Spring(4.7, 0.09)]
  #turn = 0
  #matrix = new Matrix4()
  #none = new Matrix4()

  knock(down: number, side = 0) {
    this.#press.speed += down
    this.#roll.speed += side
    this.#hood.speed += Math.abs(down) * 1.6
    this.#lid.speed += down
    for (const ear of this.#ears) ear.speed += down * 5
  }

  step(rig: Rig, now: Beat) {
    const { dt, time, car, push, body, calm } = now
    const harm = car.damage ?? 0
    const pace = Math.min(1, car.speed / 14)
    const idle = (1 - smooth(car.speed, 0.5, 9)) * calm
    this.#turn += dt * (5.6 + car.rpm * 13)
    const wave = Math.sin(this.#turn * Math.PI * 2)
    this.beat = wave > 0 ? wave ** 3 : 0

    this.#roll.speed += clamp(push.x, -3, 3) * 0.78
    this.#pitch.speed += clamp(-push.z, -3, 3) * 0.92
    this.#press.speed += clamp(push.y, -3, 5) * 0.85
    const flying = car.airborne ? -Math.min(0.075, Math.abs(car.velocity.y) * 0.0085) * calm : 0
    this.#roll.step(0, dt)
    this.#pitch.step(0, dt)
    this.#press.step(flying, dt)
    const roll = this.#roll.hold(-0.14, 0.14) + Math.sin(time * 41) * 0.006 * smooth(harm, 0.55, 1) * calm
    const pitch = this.#pitch.hold(-0.15, 0.15) + wave * 0.0022 * idle
    const press = this.#press.hold(-0.15, 0.17)

    const shape = car.squash
    const soft = calm < 1 ? 0.35 : 1
    const wide = clamp((1 + press * 0.5) * (1 + ((shape?.x ?? 1) - 1) * soft), 0.8, 1.22)
    const tall = clamp((1 - press) * (1 + ((shape?.y ?? 1) - 1) * soft), 0.7, 1.28)
    const deep = clamp((1 + press * 0.38) * (1 + ((shape?.z ?? 1) - 1) * soft), 0.8, 1.2)
    hinge(body, this.#none, HEART, pitch, 0, roll, wide * now.fit.wide, tall, deep * now.fit.long)
    body.elements[13] += now.fit.radius - 0.54 + this.beat * 0.009 * idle
    rig.put(BODY, body)

    this.#hinges(rig, now, harm, pace)
  }

  #hinges(rig: Rig, now: Beat, harm: number, pace: number) {
    const { dt, time, push, body, calm } = now
    const matrix = this.#matrix
    const loose = smooth(harm, 0.32, 0.85)

    this.#hood.speed += (Math.abs(push.y) * 1.5 + Math.abs(push.z) * 0.5) * loose
    if (loose > 0) this.#hood.speed += (Math.sin(time * 37) + Math.sin(time * 23.3 + 1)) * dt * 26 * loose * pace * calm
    this.#hood.step(loose * 0.13, dt)
    rig.put(HOODS, hinge(matrix, body, HOOD, this.#hood.hold(0, 0.8), 0, 0))

    this.#lid.speed += push.y * 0.35
    this.#lid.step(0, dt)
    const lid = this.#lid.hold(-0.12, 0.12)
    rig.put(ROOFS, hinge(this.roof, body, ROOF, lid * 0.12, 0, 0, 1 + Math.max(0, lid) * 0.1, 1 - lid * 0.5, 1 + Math.max(0, lid) * 0.1))

    this.#nod.speed += push.y * 0.5 + push.z * 0.3
    this.#sag.speed += push.y * 0.5 * loose
    const hang = smooth(harm, 0.5, 0.75) * 0.19
    this.#sag.step(hang, dt)
    rig.put(BUMPERS, hinge(matrix, body, BUMPER, this.#nod.step(0, dt) * 0.35, 0, -clamp(this.#sag.value, -0.05, 0.34)))

    this.#jolt.speed += push.y * 0.55 - push.z * 0.25
    this.#jolt.step(0, dt)
    const jolt = this.#jolt.hold(-0.16, 0.16)
    rig.put(SPARES, hinge(matrix, body, SPARE, jolt * 0.55, 0, jolt * 0.25))

    const puff = this.beat * (0.1 + 0.12 * now.car.throttle) * calm
    rig.put(PIPES, hinge(matrix, body, PIPE, jolt * 0.4, 0, 0, 1 + puff, 1 + puff, 1 - puff * 0.35))

    const ajar = smooth(harm, 0.68, 0.95)
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1
      const door = this.#doors[i]
      door.speed += (side * -push.x * 0.6 + push.z * 0.35) * ajar
      door.step(ajar * (0.2 + Math.sin(time * (2.1 + i)) * 0.07 * pace), dt)
      rig.put(DOORS[i], hinge(matrix, body, DOOR[i], 0, side * door.hold(0, 0.95), 0))

      const ear = this.#ears[i]
      ear.speed += push.y * 1.7 + push.z * 0.9
      ear.step(0, dt)
      const flop = ear.hold(-0.42, 0.42)
      rig.put(MIRRORS[i], hinge(matrix, body, MIRROR[i], flop * 0.4, side * flop * 0.5, -side * flop * 0.75))
    }
  }

  reset() {
    for (const spring of [this.#roll, this.#pitch, this.#press, this.#jolt, this.#lid, this.#nod, ...this.#ears]) spring.reset()
  }
}
