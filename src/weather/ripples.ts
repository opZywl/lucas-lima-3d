import type * as THREE from 'three/webgpu'
import { Discard, Fn, attribute, cos, exp, float, length, max, mix, positionLocal, positionWorld, sin, smoothstep, step, texture, uv, varyingProperty, vec2, vec3, vec4 } from './tsl'
import { uSunColor, uSunDirection, uTime } from '../core/uniforms'
import { cards, seedOf, staged, veil, type Air } from './air'
import { Ring } from './ring'

const ROOM = { low: 16, medium: 40, high: 72, ultra: 100 }

export class Ripples {
  readonly mesh: THREE.Mesh
  #ring: Ring
  #last = -1

  constructor(air: Air, foam: THREE.Texture) {
    this.#ring = new Ring(ROOM[air.ctx.quality.tier], 8)
    for (let i = 0; i < this.#ring.count; i++) this.#ring.data[i * 8 + 3] = -1e4
    const origin = (attribute as any)('origin', 'vec4')
    const form = (attribute as any)('form', 'vec4')
    const seed = seedOf()
    const trait = varyingProperty('vec4', 'rippleTrait') as any
    const material = veil(air.ctx, false)
    material.polygonOffset = true
    material.polygonOffsetFactor = -1
    material.polygonOffsetUnits = -4
    material.positionNode = (Fn as any)(() => {
      const age = (uTime as any).sub(origin.w).div(form.z).toVar()
      const alive = step(0, age).mul(step(age, 1)).toVar()
      const size = mix(form.x, form.y, age.max(0).pow(0.62)).mul(alive).toVar()
      const c = cos(seed.x.mul(6.28))
      const s = sin(seed.x.mul(6.28))
      const corner = vec2(positionLocal.x.mul(c).sub(positionLocal.y.mul(s)), positionLocal.x.mul(s).add(positionLocal.y.mul(c)))
      trait.assign(vec4(age, form.w.mul(smoothstep(0, 0.06, age)).mul(smoothstep(1, 0.25, age)), size, seed.y))
      return vec3(origin.x.add(corner.x.mul(size)), origin.y.add(0.035), origin.z.add(corner.y.mul(size)))
    })()
    material.colorNode = (Fn as any)(() => {
      const r = length(uv().mul(2).sub(1)).toVar()
      const age = trait.x
      const lace = (texture as any)(foam, positionWorld.xz.div(2.3).add(trait.w)).toVar()
      const fine = (texture as any)(foam, positionWorld.xz.div(0.9).sub(trait.w)).r
      const rim = exp(r.sub(0.86).mul(mix(float(9), float(17), age)).pow(2).negate()).toVar()
      const heart = smoothstep(0.9, 0.1, r).mul(smoothstep(0.65, 0, age)).mul(0.75)
      const cover = rim.add(heart).mul(trait.y).toVar()
      const torn = smoothstep(cover.oneMinus().mul(0.8), cover.oneMinus().mul(0.8).add(0.4), max(lace.r, fine.mul(0.85)).add(lace.g.mul(0.3)))
      const alpha = torn.mul(smoothstep(0, 0.25, cover)).mul(smoothstep(1, 0.95, r)).mul(0.85).toVar()
      Discard(alpha.lessThan(0.02))
      const light = (uSunColor as any).mul((air.maps.sunlight as any)()).mul(max(uSunDirection.y, 0)).add(air.dome().mul(Math.PI))
      return vec4(light.mul(0.72 / Math.PI).mul(alpha), alpha)
    })()
    this.mesh = staged(cards(this.#ring.count, { origin: this.#ring.part(4, 0), form: this.#ring.part(4, 4) } as any, 79), material, 'ripples', -11)
  }

  add(x: number, y: number, z: number, from: number, to: number, life: number, strength: number, time: number) {
    const at = this.#ring.next()
    const { data } = this.#ring
    data[at] = x
    data[at + 1] = y
    data[at + 2] = z
    data[at + 3] = time
    data[at + 4] = from
    data[at + 5] = to
    data[at + 6] = life
    data[at + 7] = strength
    this.#last = Math.max(this.#last, time + life)
  }

  update(time: number) {
    this.#ring.flush()
    this.mesh.visible = time < this.#last
  }
}
