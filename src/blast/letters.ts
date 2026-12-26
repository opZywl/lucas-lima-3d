import * as THREE from 'three/webgpu'
import { normalLocal } from 'three/tsl'
import { smoothstep, vec3 } from '../weather/tsl'
import { uNight } from '../core/uniforms'
import { painted } from '../core/paint'
import type { DynamicPart, Physics } from '../physics/world'
import type { Frame } from '../types'
import type { Model } from './models'
import { CENTRE, FLOOR, seatsOf } from './name'
import { dropAt, DROP_LAST, DROP_STEP, hopAt, landsAt, LETTER_LAST, LETTER_STEP, mayRise, thudsAt } from './regrow'

export const LETTERS = true

const MASS = 95
const DOWN = 0.76
const SHOVED = 1.1
const LEAP = 0.5
const KNOCK = 0.7
const AHEAD = new THREE.Vector3(0, 0, 1)
const SIGHT = { low: 220, medium: 320, high: 420, ultra: 520 }

interface Letter {
  mesh: THREE.Mesh
  handle: number
  home: THREE.Vector3
  turn: THREE.Quaternion
  tall: number
  at: THREE.Vector3
  spin: THREE.Quaternion
  from: THREE.Vector3
  lean: THREE.Quaternion
  pace: THREE.Vector3
  down: boolean
  hop: number
  order: number
  squash: number
  push: number
}

export interface LettersHooks {
  onDown(down: number, total: number, at: THREE.Vector3): void
  onLand(at: THREE.Vector3): void
}

export class Letters {
  readonly group = new THREE.Group()
  readonly #physics: Physics
  readonly #letters: Letter[] = []
  readonly #material: THREE.Material
  readonly #hooks: LettersHooks
  readonly #reach: number
  readonly #size = new THREE.Vector3(1, 1, 1)
  readonly #centre = new THREE.Vector3(CENTRE.x, FLOOR + 1.1, CENTRE.z)
  readonly #up = new THREE.Vector3()
  readonly #v = { x: 0, y: 0, z: 0 }
  #down = 0
  #quiet = 0
  #rising = -1
  #arriving = -1
  readonly #tilt = new THREE.Quaternion()
  #target = { handles: [] as number[], positions: new Float32Array(0), quaternions: new Float32Array(0), seen: 0 }

  constructor(physics: Physics, models: Map<string, Model>, tier: keyof typeof SIGHT, hooks: LettersHooks) {
    this.#physics = physics
    this.#hooks = hooks
    this.#reach = SIGHT[tier]
    this.group.name = 'name'
    const made: any = painted({ color: '#e2cdf6', tinted: true, shaded: true, rough: 0.9 })
    const face = smoothstep(0.7, 0.98, (normalLocal as any).z.abs())
    made.emissiveNode = vec3(1, 0.95, 0.9).mul(face).mul((uNight as any).mul(0.07))
    this.#material = made
    const modelOf = (char: string) => models.get(`letter_${char}`)!
    const seats = seatsOf((char) => modelOf(char).extras.wide)
    seats.forEach(({ char, x, z, yaw, wide }, order) => {
      const { geometry, extras } = modelOf(char)
      const tall = extras.tall as number
      const mesh = new THREE.Mesh(geometry, this.#material)
      mesh.name = `name/${order}${char}`
      mesh.castShadow = mesh.receiveShadow = true
      mesh.matrixAutoUpdate = false
      const home = new THREE.Vector3(x, FLOOR + tall / 2 + 0.01, z)
      const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
      const [handle] = physics.addDynamics([
        {
          id: `blast/name/${order}`,
          mass: MASS * (0.7 + (0.3 * wide) / 2.4),
          impact: 'wood',
          friction: 0.55,
          restitution: 0.12,
          damping: 0.25,
          parts: (extras.parts as { at: number[]; half: number[] }[]).map(({ at, half }) => ({ shape: 'box', at, half }) as DynamicPart),
          at: home.toArray(),
          yaw,
          sleeping: true
        }
      ])
      this.#letters.push({ mesh, handle, home, turn, tall, at: home.clone(), spin: turn.clone(), from: new THREE.Vector3(), lean: new THREE.Quaternion(), pace: new THREE.Vector3(), down: false, hop: -1, order, squash: 0, push: 0 })
      this.group.add(mesh)
    })
    const count = this.#letters.length
    this.#target = { handles: this.#letters.map((letter) => letter.handle), positions: new Float32Array(count * 3), quaternions: new Float32Array(count * 4), seen: 0 }
    for (const letter of this.#letters) this.#draw(letter, 0, 0)
  }

  get total() {
    return this.#letters.length
  }

  get down() {
    return this.#down
  }

  #draw({ mesh, at, spin, tall, squash }: Letter, lift: number, press: number) {
    const flat = Math.min(0.32, Math.max(-0.24, press + squash))
    const wide = 1 + flat * 0.45
    this.#size.set(wide, 1 - flat, wide)
    mesh.matrix.compose(at, spin, this.#size)
    this.#up.set(0, 1, 0).applyQuaternion(spin)
    const drop = (flat * tall) / 2
    mesh.matrix.elements[12] -= this.#up.x * drop
    mesh.matrix.elements[13] += lift - this.#up.y * drop
    mesh.matrix.elements[14] -= this.#up.z * drop
    mesh.matrixWorldNeedsUpdate = true
  }

  wait() {
    this.#arriving = 0
    for (const { mesh } of this.#letters) mesh.visible = false
  }

  arrive() {
    if (this.#arriving === 0) this.#arriving = 1e-4
  }

  #drop(dt: number) {
    if (!this.#arriving) return
    const before = this.#arriving
    this.#arriving += dt
    this.#letters.forEach((letter, order) => {
      const { mesh, home, turn } = letter
      const { shown, lift, squash, lean } = dropAt(this.#arriving, order)
      mesh.visible = shown
      if (!shown) return
      letter.at.copy(home)
      letter.spin.copy(turn).multiply(this.#tilt.setFromAxisAngle(AHEAD, lean))
      this.#draw(letter, lift, squash)
      const touch = thudsAt(order)
      if (before < touch && this.#arriving >= touch) this.#hooks.onLand(home)
    })
    if (this.#arriving > this.#letters.length * DROP_STEP + DROP_LAST) this.#arriving = -1
  }

  #hop(letter: Letter, order: number) {
    letter.from.copy(letter.at)
    letter.lean.copy(letter.spin)
    letter.hop = 0
    letter.order = order
    letter.squash = letter.push = 0
  }

  #rise() {
    let order = 0
    for (const letter of this.#letters) {
      if (!letter.down) continue
      this.#hop(letter, order++)
      this.#physics.reset(letter.handle)
    }
  }

  update({ dt }: Frame, camera: THREE.Vector3, car: THREE.Vector3) {
    this.group.visible = camera.distanceTo(this.#centre) < this.#reach
    if (this.#arriving >= 0) return this.#drop(dt)
    const { positions, quaternions } = this.#target
    const moved = this.#physics.sync(this.#target)
    const away = Math.hypot(car.x - this.#centre.x, car.z - this.#centre.z)
    if (!moved && !this.#down && this.#rising < 0) return
    this.#quiet = moved ? 0 : this.#quiet + dt
    if (this.#down && mayRise(this.#quiet, away)) {
      this.#rise()
      this.#quiet = 0
    }
    let down = 0
    let fresh: Letter | null = null
    let rising = false
    this.#letters.forEach((letter, k) => {
      const { at, spin, home, turn, from, lean, pace } = letter
      const x = positions[k * 3]
      const y = positions[k * 3 + 1]
      const z = positions[k * 3 + 2]
      const settled = Math.abs(x - home.x) + Math.abs(y - home.y) + Math.abs(z - home.z) < 0.02
      if (letter.down && letter.hop < 0 && settled && at.distanceTo(home) + spin.angleTo(turn) > LEAP) this.#hop(letter, 0)
      if (letter.hop >= 0) {
        const before = letter.hop
        letter.hop += dt
        const { share, lift, squash } = hopAt(letter.hop, letter.order)
        at.lerpVectors(from, home, share)
        spin.slerpQuaternions(lean, turn, share)
        const touch = landsAt(letter.order)
        if (before < touch && letter.hop >= touch) this.#hooks.onLand(home)
        if (letter.hop > letter.order * LETTER_STEP + LETTER_LAST) {
          letter.hop = -1
          letter.down = false
        } else rising = true
        this.#draw(letter, lift, squash)
        return
      }
      const body = this.#physics.dynamics.bodies[letter.handle]
      if (!body.isSleeping()) {
        const v = body.linvel(this.#v)
        const knock = Math.hypot(v.x - pace.x, v.y - pace.y, v.z - pace.z)
        pace.set(v.x, v.y, v.z)
        if (knock > KNOCK) letter.push = Math.min(2.6, letter.push + knock * 0.5)
      } else pace.set(0, 0, 0)
      letter.push += (-letter.squash * 420 - letter.push * 15) * dt
      letter.squash += letter.push * dt
      at.set(x, y, z)
      spin.set(quaternions[k * 4], quaternions[k * 4 + 1], quaternions[k * 4 + 2], quaternions[k * 4 + 3])
      const upright = 1 - 2 * (spin.x * spin.x + spin.z * spin.z)
      const fallen = upright < DOWN || Math.hypot(x - home.x, z - home.z) > SHOVED
      if (fallen && !letter.down) fresh = letter
      letter.down = fallen
      if (fallen) down++
      this.#draw(letter, 0, 0)
    })
    this.#rising = rising ? 1 : -1
    const before = this.#down
    this.#down = down
    if (fresh && down > before) this.#hooks.onDown(down, this.total, (fresh as Letter).at)
  }

  dispose() {
    this.#material.dispose()
    this.group.removeFromParent()
  }
}
