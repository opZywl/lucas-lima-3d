import * as THREE from 'three/webgpu'
import { Loop, cameraViewMatrix, float, getDistanceAttenuation, max, positionWorld, smoothstep, vec3, vec4 } from './tsl'
import type { Quality } from '../types'
import { sharedArray } from '../core/uniforms'

export interface Beacon {
  at: THREE.Vector3
  color: THREE.Color
  power: number
  reach: number
  flame: number
  baked: boolean
  phase: number
  share: number
}

const SLOTS = { low: 0, medium: 3, high: 5, ultra: 5 }
const spare = new THREE.Vector3()

interface Slot {
  beacon: Beacon | null
  level: number
}

class PoolLightNode extends (THREE.AnalyticLightNode as any) {
  static get type() {
    return 'PoolLightNode'
  }

  setup(builder: any) {
    const pool = this.light.pool as Pool | null
    if (!pool || !pool.count) return
    const { lightingModel, reflectedLight } = builder.context
    const baked = builder.material.userData?.baked === true
    const diffuse = vec3(0).toVar('poolDiffuse')
    const specular = vec3(0).toVar('poolSpecular')
    ;(Loop as any)(pool.count, ({ i }: any) => {
      const place = pool.places.element(i)
      const shade = pool.shades.element(i)
      const reach = (cameraViewMatrix as any).mul(vec4(place.xyz.sub(positionWorld), 0)).xyz.toVar()
      const distance = reach.length().max(0.05).toVar()
      const fall = (getDistanceAttenuation as any)({ lightDistance: distance.max(0.35), cutoffDistance: place.w, decayExponent: float(2) })
      const directDiffuse = vec3(0).toVar()
      const directSpecular = vec3(0).toVar()
      lightingModel.direct(
        { lightDirection: reach.div(distance), lightColor: shade.rgb.mul(fall), lightNode: { light: {}, shadowNode: null }, reflectedLight: { directDiffuse, directSpecular } },
        builder
      )
      diffuse.addAssign(directDiffuse.mul(baked ? shade.w : max(shade.w, 0.35)))
      specular.addAssign(directSpecular)
    })
    reflectedLight.directDiffuse.addAssign(diffuse)
    reflectedLight.directSpecular.addAssign(specular)
  }
}

export class PoolLight extends THREE.Light {
  pool: Pool | null = null
  readonly isPoolLight = true

  constructor(pool: Pool) {
    super(0xffffff, 1)
    this.pool = pool
  }
}

;(PoolLight as any).registerNode(PoolLightNode)

export class Pool {
  readonly count: number
  readonly light: PoolLight | null
  readonly beacons: Beacon[] = []
  readonly places: any
  readonly shades: any
  #places: THREE.Vector4[]
  #shades: THREE.Vector4[]
  #slots: Slot[]
  #clock = 0
  #calm = 1

  constructor(quality: Quality) {
    this.count = SLOTS[quality.tier]
    const size = Math.max(1, this.count)
    this.#places = Array.from({ length: size }, () => new THREE.Vector4(0, -500, 0, 1))
    this.#shades = Array.from({ length: size }, () => new THREE.Vector4())
    this.#slots = Array.from({ length: size }, () => ({ beacon: null, level: 0 }))
    this.places = (sharedArray as any)(this.#places, 'vec4')
    this.shades = (sharedArray as any)(this.#shades, 'vec4')
    this.light = this.count ? new PoolLight(this) : null
  }

  set reduced(value: boolean) {
    this.#calm = value ? 0.2 : 1
  }

  around(point: any) {
    const sum = vec3(0).toVar()
    if (!this.count) return sum
    ;(Loop as any)(this.count, ({ i }: any) => {
      const place = this.places.element(i)
      const gap = place.xyz.sub(point).length().toVar()
      sum.addAssign(this.shades.element(i).rgb.mul(smoothstep(place.w, 0, gap)).div(gap.mul(gap).add(0.4)))
    })
    return sum
  }

  add(beacon: Omit<Beacon, 'share'>) {
    const kept: Beacon = { ...beacon, share: 0 }
    this.beacons.push(kept)
    return kept
  }

  #worth(beacon: Beacon, focus: THREE.Vector3, eye: THREE.Vector3) {
    const gap = Math.min(beacon.at.distanceTo(focus), beacon.at.distanceTo(eye) * 1.15)
    return (beacon.power * (beacon.flame ? 1.6 : 1)) / (gap * gap + 30) / (gap > beacon.reach + 46 ? 1e6 : 1)
  }

  #choose(focus: THREE.Vector3, eye: THREE.Vector3) {
    for (const slot of this.#slots) {
      if (!slot.beacon) continue
      const mine = this.#worth(slot.beacon, focus, eye)
      let better = 0
      for (const other of this.beacons) if (other !== slot.beacon && this.#worth(other, focus, eye) > mine * 1.25) better++
      if (better >= this.count || mine < 1e-7) slot.level = -Math.abs(slot.level)
      else slot.level = Math.abs(slot.level)
    }
    for (const slot of this.#slots) {
      if (slot.beacon) continue
      let best: Beacon | null = null
      let value = 1e-7
      for (const beacon of this.beacons) {
        if (this.#slots.some((s) => s.beacon === beacon)) continue
        const worth = this.#worth(beacon, focus, eye)
        if (worth > value) {
          value = worth
          best = beacon
        }
      }
      slot.beacon = best
      slot.level = best ? 0.0001 : 0
    }
  }

  update(dt: number, time: number, focus: THREE.Vector3, eye: THREE.Vector3) {
    if (!this.count) return
    this.#clock -= dt
    if (this.#clock <= 0) {
      this.#clock = 0.25
      this.#choose(focus, eye)
    }
    for (let i = 0; i < this.count; i++) {
      const slot = this.#slots[i]
      const { beacon } = slot
      const place = this.#places[i]
      const shade = this.#shades[i]
      if (!beacon) {
        shade.set(0, 0, 0, 0)
        continue
      }
      const leaving = slot.level < 0
      const level = Math.min(1, Math.max(0, Math.abs(slot.level) + (leaving ? -dt : dt) * 1.6))
      slot.level = leaving ? -level : level
      beacon.share = level
      if (leaving && level <= 0) {
        beacon.share = 0
        slot.beacon = null
        shade.set(0, 0, 0, 0)
        continue
      }
      const t = time + beacon.phase
      const live = beacon.flame * this.#calm
      const flutter = Math.sin(t * 11.3) * 0.4 + Math.sin(t * 17.9 + 1.3) * 0.3 + Math.sin(t * 6.1 + 4.2) * 0.5
      const gain = (beacon.power / (Math.PI * 4)) * level * level * (3 - 2 * level) * (1 + flutter * 0.13 * live)
      spare.copy(beacon.at)
      spare.x += Math.sin(t * 7.7) * 0.05 * live
      spare.y += Math.sin(t * 9.1 + 2) * 0.05 * live
      spare.z += Math.cos(t * 8.3) * 0.05 * live
      place.set(spare.x, spare.y, spare.z, beacon.reach)
      shade.set(beacon.color.r * gain, beacon.color.g * gain, beacon.color.b * gain, beacon.baked ? 0 : 1)
    }
  }
}

