import { Matrix4, Vector3 } from 'three/webgpu'
import { TEMPO, type Beat } from './beat.ts'
import { boneOf } from './bones.ts'
import { aim, hinge, type Rig, type Spot } from './rig.ts'
import { Spring, clamp, ease, mix, smooth, turnOf } from './springs.ts'

export const SIT: Spot = [-0.36, 1.0, 0.16]
export const NECK: Spot = [-0.36, 1.44, 0.11]
export const COLUMN: Spot = [-0.36, 1.36, -0.31]
export const LEAN = -0.44
export const ARM = 0.27
const EYES: Spot = [-0.36, 1.654, -0.04]
const GRIP = { x: 0.13, y: 0.1, z: 0.03 }
const FULL = 3.4
const GLANCES = [0.75, 0.75, 0.1, -0.7, -0.7, -0.2, 0, 0]
const BORED = 3

const TORSO = boneOf('torso')
const HEAD = boneOf('head')
const EYED = boneOf('eyes')
const STEERING = boneOf('steering')
const SLEEVES = [boneOf('sleeve_l'), boneOf('sleeve_r')]
const FOREARMS = [boneOf('forearm_l'), boneOf('forearm_r')]
const HANDS = [boneOf('hand_l'), boneOf('hand_r')]

export class Driver {
  hidden = false
  #lean = new Spring(2.2, 0.3)
  #nod = new Spring(2.4, 0.26)
  #bounce = new Spring(3.1, 0.17)
  #look = new Spring(3, 0.42)
  #tip = new Spring(2.8, 0.22)
  #fly = new Spring(2.6, 0.36)
  #cheer = new Spring(3.2, 0.3)
  #aloft = 0
  #glad = 0
  #heed = 0
  #toward = 0
  #blink = 1.5
  #idle = 0
  #wheel = 0
  #torso = new Matrix4()
  #head = new Matrix4()
  #matrix = new Matrix4()
  #dash = new Matrix4()
  #shoulder = new Vector3()
  #hand = new Vector3()
  #line = new Vector3()
  #out = new Vector3()
  #elbow = new Vector3()
  #down = new Vector3()
  #side = new Vector3()

  heed(angle: number, seconds = 1.1) {
    this.#toward = clamp(turnOf(angle), -1.25, 1.25)
    this.#heed = seconds
  }

  cheer(seconds = 1.3) {
    this.#glad = Math.max(this.#glad, seconds)
  }

  step(rig: Rig, now: Beat) {
    const { car, dt, push, body, calm, time } = now
    const flying = car.airborne && !car.wrecked
    this.#aloft = flying ? this.#aloft + dt : 0
    this.#glad = Math.max(0, this.#glad - dt)
    this.#heed = Math.max(0, this.#heed - dt)
    this.#wheel += (car.steer - this.#wheel) * ease(16, dt)
    this.#idle = flying || car.speed > 0.6 ? 0 : this.#idle + dt
    const glance = this.#idle > BORED ? GLANCES[Math.floor(this.#idle - BORED) % GLANCES.length] * calm : 0
    const groove = Math.cos(time * TEMPO * Math.PI * 2) * 0.05 * calm * (1 - smooth(car.speed, 2, 9))

    this.#lean.speed += clamp(push.x, -3, 3) * 0.9
    this.#nod.speed += clamp(push.z, -3, 3) * 0.95
    this.#bounce.speed += clamp(push.y, -4, 5) * -0.32
    this.#tip.speed += clamp(push.y, -4, 5) * -0.8 + clamp(push.z, -3, 3) * 0.8
    const lean = this.#lean.step(this.#wheel * 0.42 * Math.min(1, 0.25 + car.speed / 12), dt)
    const nod = this.#nod.step(car.brake * 0.06, dt)
    const lift = this.#bounce.step(flying ? 0.05 * calm : 0, dt)
    const tip = this.#tip.step(0, dt)
    const fly = this.#fly.step(this.#aloft > 0.16 ? calm : 0, dt)
    const glad = this.#cheer.step(this.#glad > 0 ? 1 : 0, dt)
    const look = this.#look.step(this.#heed > 0 ? this.#toward : this.#wheel * 1.15 + glance, dt)

    const torso = hinge(this.#torso, body, SIT, -clamp(nod, -0.32, 0.32), 0, clamp(lean, -0.3, 0.3), 1, 1 + clamp(lift, -0.06, 0.09) * 1.3)
    const up = clamp(lift, -0.05, 0.1)
    for (let i = 0; i < 3; i++) torso.elements[12 + i] += body.elements[4 + i] * up
    rig.put(TORSO, torso)

    const head = hinge(this.#head, torso, NECK, clamp(tip * 0.7 + (this.#heed > 0 ? Math.sin(time * 13) * 0.05 : groove) + fly * 0.18, -0.5, 0.5), clamp(look, -1.25, 1.25), clamp(-lean * 0.55, -0.3, 0.3))
    if (this.hidden) {
      rig.hide(HEAD)
      rig.hide(EYED)
    } else {
      rig.put(HEAD, head)
      this.#blink -= dt
      if (this.#blink < -0.13) this.#blink = 1.4 + ((time * 7.13) % 1) * 3.2
      const shut = this.#blink < 0 ? 0.12 : 1 + clamp(fly, 0, 1) * 0.3
      rig.put(EYED, hinge(this.#matrix, head, EYES, 0, 0, 0, 1, shut, 1))
    }

    const dash = this.#dash.makeRotationX(LEAN).setPosition(...COLUMN).premultiply(body)
    rig.put(STEERING, this.#matrix.makeRotationZ(this.#wheel * FULL).premultiply(dash))
    const turn = clamp(this.#wheel * FULL, -1.25, 1.25)
    for (let i = 0; i < 2; i++) this.#arm(rig, now, i, turn, clamp(fly, 0, 1.15), i ? clamp(glad, 0, 1.15) : 0)
  }

  #arm(rig: Rig, now: Beat, i: number, turn: number, fly: number, glad: number) {
    const side = i ? 1 : -1
    const { time } = now
    const shoulder = this.#shoulder.set(SIT[0] + side * 0.17, SIT[1] + 0.35, SIT[2] - 0.03).applyMatrix4(this.#torso)
    const x = side * GRIP.x
    const c = Math.cos(turn)
    const s = Math.sin(turn)
    const hand = this.#hand.set(x * c - GRIP.y * s, x * s + GRIP.y * c, GRIP.z).applyMatrix4(this.#dash)
    const high = Math.max(fly, glad)
    if (high > 0.01) {
      const shake = Math.sin(time * 17 + i * 2.1) * 0.035 * high
      const line = this.#line.set(SIT[0] + side * (0.25 + shake), SIT[1] + 0.79 + Math.abs(shake) * 0.8, SIT[2] - 0.13).applyMatrix4(this.#torso)
      hand.lerp(line, high)
    }
    const line = this.#line.subVectors(hand, shoulder)
    const far = ARM * 1.985
    if (line.length() > far) hand.copy(shoulder).add(line.setLength(far))
    const reach = Math.max(0.05, line.length())
    const out = this.#out.set(side * mix(0.7, 1.1, high), mix(-0.7, -0.15, high), 0.1)
    out.addScaledVector(line, -out.dot(line) / (reach * reach)).normalize()
    const elbow = this.#elbow.copy(shoulder).addScaledVector(line, 0.5).addScaledVector(out, Math.sqrt(Math.max(0, ARM * ARM - (reach * reach) / 4)))
    const fore = this.#side.set(1, 0, 0)
    rig.put(SLEEVES[i], aim(this.#matrix, shoulder, this.#down.subVectors(shoulder, elbow), fore))
    const down = this.#down.subVectors(elbow, hand)
    rig.put(FOREARMS[i], aim(this.#matrix, elbow, down, fore))
    rig.put(HANDS[i], aim(this.#matrix, hand, down, fore, smooth(high, 0.4, 1) * 0.12 + 1))
  }

  reset() {
    for (const spring of [this.#lean, this.#nod, this.#bounce, this.#look, this.#tip]) spring.reset()
  }
}
