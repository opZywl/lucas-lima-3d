import type * as THREE from 'three/webgpu'
import { Vector3 } from 'three/webgpu'
import { Fn, cameraPosition, cross, exp, normalize, positionLocal, smoothstep, uv, vec3, vec4, uniform } from './tsl'
import { cards, seeded, staged, veil, type Air } from './air'

const AWAY = 1500

export class Meteor {
  readonly mesh: THREE.Mesh
  readonly #head = uniform(new Vector3())
  readonly #tail = uniform(new Vector3())
  readonly #glow = uniform(0)
  #from = new Vector3()
  #to = new Vector3()
  #wait = 9
  #age = -1
  #life = 1
  #random = seeded(4431)

  constructor(air: Air) {
    const material = veil(air.ctx, false)
    material.positionNode = (Fn as any)(() => {
      const along = positionLocal.x.mul(0.5).add(0.5)
      const at = (this.#tail as any).add((this.#head as any).sub(this.#tail).mul(along))
      const side = normalize(cross(normalize((this.#head as any).sub(this.#tail)), normalize(at)))
      return (cameraPosition as any).add(at).add(side.mul(positionLocal.y.mul(along.mul(4.5).add(1.4))))
    })()
    material.colorNode = (Fn as any)(() => {
      const x = uv().x
      const y = uv().y.mul(2).sub(1)
      const line = exp(y.mul(y).mul(-9))
      const head = exp(x.oneMinus().mul(-70)).mul(3.2)
      const trail = smoothstep(0, 1, x).max(0).pow(2.6)
      return vec4(vec3(0.82, 0.9, 1).mul(line.mul(trail.add(head))).mul(this.#glow).mul(smoothstep(1, 0.985, x)), 0)
    })()
    this.mesh = staged(cards(1, {}, 5), material, 'meteor', -49)
    this.mesh.geometry.deleteAttribute('seed')
  }

  launch(camera: THREE.Camera) {
    const random = this.#random
    const ahead = camera.getWorldDirection(this.#to)
    const heading = Math.atan2(ahead.x, -ahead.z) + (random() - 0.5) * 1.1
    const rise = 0.38 + random() * 0.3
    const sweep = (random() < 0.5 ? -1 : 1) * (0.28 + random() * 0.2)
    const place = (turn: number, lift: number, out: Vector3) => out.set(Math.sin(turn) * Math.cos(lift), Math.sin(lift), -Math.cos(turn) * Math.cos(lift)).multiplyScalar(AWAY)
    place(heading - sweep, rise + 0.12, this.#from)
    place(heading + sweep, rise - 0.1 - random() * 0.08, this.#to)
    this.#age = 0
    this.#life = 0.85 + random() * 0.5
  }

  update(dt: number, dark: number, calm: number, camera: THREE.Camera) {
    if (this.#age < 0) {
      this.#wait -= dt * (dark > 0.6 ? 1 : 0)
      if (this.#wait <= 0) {
        this.#wait = 22 + this.#random() * 26
        this.launch(camera)
      }
      this.mesh.visible = false
      return
    }
    this.#age += dt
    const t = this.#age / this.#life
    if (t >= 1.35) {
      this.#age = -1
      this.mesh.visible = false
      return
    }
    this.mesh.visible = true
    const lead = Math.min(1, t)
    this.#head.value.lerpVectors(this.#from, this.#to, lead)
    this.#tail.value.lerpVectors(this.#from, this.#to, Math.max(0, Math.min(t - 0.34, 0.97)))
    this.#glow.value = Math.min(1, t * 6) * (t > 0.8 ? Math.max(0, (1.35 - t) / 0.55) : 1) * 2.4 * dark * (0.4 + calm * 0.6)
  }
}
