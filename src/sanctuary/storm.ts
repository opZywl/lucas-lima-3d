import * as THREE from 'three/webgpu'
import * as tsl from 'three/tsl'
import sheet from '@shared/clouds.json'
import { hold } from '../core/held.ts'
import { shared, uSunDirection, uTime } from '../core/uniforms.ts'
import { CENTRE, TAU, dice } from './plan.ts'
import type { Dials } from './skin.ts'

const { Fn, attribute, cameraPosition, clamp, cross, dot, exp, float, floor, length, max, mix, mod, normalize, positionLocal, smoothstep, texture, uv, varyingProperty, vec2, vec3, vec4 } = tsl as any

const COUNT = 15
const HEAPS = [0, 1, 2, 3, 6, 7]
const TURN = 0.011

interface Puff {
  angle: number
  r: number
  y: number
  size: number
  look: number
  flip: number
}

export class Storm {
  readonly mesh: THREE.Mesh
  readonly heat = shared(0) as any
  readonly share = shared(1) as any
  #puffs: Puff[] = []
  #order: number[] = []
  #away = new Float32Array(COUNT)
  #place: THREE.InstancedBufferAttribute
  #look: THREE.InstancedBufferAttribute
  #turn = 0
  #tick = 0

  static async create(ctx: any, sky: any, dials: Dials) {
    const load = (name: string) => ctx.assets.texture(`sky/puffs_${name}.webp`, { repeat: false, anisotropy: 1 })
    const [a, b, shape] = await Promise.all([load('a'), load('b'), load('shape')])
    return new Storm(sky, dials, a, b, shape)
  }

  private constructor(sky: any, dials: Dials, a: THREE.Texture, b: THREE.Texture, shape: THREE.Texture) {
    const random = dice(6061)
    for (let i = 0; i < COUNT; i++) {
      const k = Math.sqrt((i + 0.4) / COUNT)
      this.#puffs.push({ angle: i * 2.39996, r: 16 + 88 * k, y: 110 + 30 * k + (random() - 0.5) * 17, size: 36 + 28 * k + random() * 16, look: HEAPS[Math.floor(random() * HEAPS.length)], flip: random() < 0.5 ? -1 : 1 })
      this.#order.push(i)
    }
    this.#place = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4).setUsage(THREE.DynamicDrawUsage)
    this.#look = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4).setUsage(THREE.DynamicDrawUsage)
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, -1, 0.5, 0], 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2))
    geometry.setAttribute('place', this.#place)
    geometry.setAttribute('look', this.#look)
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    geometry.instanceCount = COUNT
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4)
    this.mesh = new THREE.Mesh(geometry, this.#skin(sky, dials, a, b, shape))
    this.mesh.name = 'sanctuary storm'
    this.mesh.renderOrder = -9
    this.#arrange(new THREE.Vector3())
  }

  #skin(sky: any, dials: Dials, a: THREE.Texture, b: THREE.Texture, shape: THREE.Texture) {
    const place: any = attribute('place', 'vec4')
    const look: any = attribute('look', 'vec4')
    const cell: any = varyingProperty('vec2', 'v_cell')
    const across: any = varyingProperty('vec3', 'v_across')
    const above: any = varyingProperty('vec3', 'v_above')
    const facing: any = varyingProperty('vec3', 'v_facing')
    const traits: any = varyingProperty('vec3', 'v_traits')
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide })
    material.forceSinglePass = true
    material.positionNode = Fn(() => {
      const from = vec3(CENTRE.x, 0, CENTRE.z)
      const towards = normalize(cameraPosition.sub(place.xyz).sub(from)).toVar()
      const right = normalize(cross(vec3(0, 1, 0), towards)).toVar()
      const up = cross(towards, right).toVar()
      across.assign(right.mul(look.y))
      above.assign(up)
      facing.assign(towards)
      cell.assign(vec2(mod(look.x, sheet.columns), floor(look.x.div(sheet.columns))))
      traits.assign(vec3(look.z, look.w, length(cameraPosition.sub(place.xyz).sub(from))))
      return place.xyz.add(right.mul(positionLocal.x.mul(place.w).mul(look.y))).add(up.mul(positionLocal.y.mul(place.w)))
    })() as any
    const seen = Fn(() => {
      const base: any = uv()
      const stir = vec2(tsl.sin(base.y.mul(9).add(uTime.mul(0.21)).add(traits.x.mul(30)) as any), tsl.cos(base.x.mul(11).sub(uTime.mul(0.17)).add(traits.x.mul(20)) as any)).mul(vec2(0.006, 0.012))
      const spot = cell.add(clamp(base.add(stir), 0.004, 0.996)).div(vec2(sheet.columns, sheet.rows)).toVar()
      const first = (texture as any)(a, spot).toVar()
      const second = (texture as any)(b, spot).toVar()
      const p = first.rgb.mul(first.rgb).mul(sheet.peak)
      const n = second.rgb.mul(second.rgb).mul(sheet.peak)
      const sun = vec3(dot(uSunDirection, across), dot(uSunDirection, above), dot(uSunDirection, facing).negate()).toVar()
      const plus = max(sun, 0)
      const minus = max(sun.negate(), 0)
      const key = dot(p, plus.mul(plus)).add(dot(n, minus.mul(minus)))
      const glowing = key.mul(1.15).add(p.y.mul(0.55)).sub(n.y.mul(0.35)).toVar()
      const bright = smoothstep(0.2, 0.34, glowing).mul(0.55).add(smoothstep(0.5, 0.66, glowing).mul(0.45))
      const lit = mix(mix(vec3(0.03, 0.03, 0.115), sky.cloudLow, 0.07), mix(vec3(0.085, 0.09, 0.25), sky.cloudTop, 0.3), bright).toVar()
      const under = smoothstep(0.16, 0.5, n.y).mul(traits.y).mul(dials.breath.mul(6.28318).sin().mul(0.5).add(0.5).mul(0.3).add(0.25).add(this.heat))
      lit.addAssign(vec3(0.3, 0.1, 0.95).mul(under))
      const skyline = sky.radiance(normalize(vec3(facing.x.negate(), 0.12, facing.z.negate()))).toVar()
      const veil = float(1).sub(exp(traits.z.mul(-0.00045))).mul(0.7)
      const alpha = smoothstep(0.16, 0.62, (texture as any)(shape, spot).r).mul(this.share).mul(smoothstep(26, 90, traits.z)).mul(0.96)
      return vec4(hold(mix(lit, skyline, veil).toVar()), alpha)
    })() as any
    material.colorNode = seen.rgb
    material.opacityNode = seen.a
    return material
  }

  #arrange(eye: THREE.Vector3) {
    const away = this.#away
    if (this.#tick++ % 12 === 0) {
      for (let i = 0; i < COUNT; i++) {
        const { angle, r, y } = this.#puffs[i]
        const a = angle + this.#turn
        away[i] = (CENTRE.x + Math.cos(a) * r - eye.x) ** 2 + (y - eye.y) ** 2 + (CENTRE.z + Math.sin(a) * r - eye.z) ** 2
      }
      this.#order.sort(this.#nearest)
    }
    const place = this.#place.array as Float32Array
    const look = this.#look.array as Float32Array
    for (let slot = 0; slot < COUNT; slot++) {
      const i = this.#order[slot]
      const { angle, r, y, size, look: kind, flip } = this.#puffs[i]
      const a = (angle + this.#turn) % TAU
      const k = slot * 4
      place[k] = Math.cos(a) * r
      place[k + 1] = y
      place[k + 2] = Math.sin(a) * r
      place[k + 3] = size
      look[k] = kind
      look[k + 1] = flip
      look[k + 2] = i / COUNT
      look[k + 3] = Math.max(0, 1 - r / 105)
    }
    this.#place.needsUpdate = true
    this.#look.needsUpdate = true
  }

  #nearest = (p: number, q: number) => this.#away[q] - this.#away[p]

  update(dt: number, eye: THREE.Vector3, inside: number, heat: number) {
    this.share.value = 1 - inside
    this.mesh.visible = inside < 0.98
    this.heat.value = heat
    this.#turn += dt * TURN * (1 + heat * 5)
    if (this.mesh.visible) this.#arrange(eye)
  }
}
