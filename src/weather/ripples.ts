import * as THREE from 'three/webgpu'
import { attribute, clamp, cos, max, mix, positionLocal, sin, smoothstep, transformNormalToView, vec2, vec3 } from './tsl'
import { swellAt } from '../water/swell'
import { alive } from './puffy'
import { moving, now, past, seeded, staged, type Air } from './air'
import { Ring } from './ring'

const ROOM = { low: 14, medium: 28, high: 44, ultra: 60 }
const SPOKES = 40

function hoop(count: number, extras: Record<string, THREE.InterleavedBufferAttribute>) {
  const random = seeded(7919)
  const positions: number[] = []
  const index: number[] = []
  for (let i = 0; i <= SPOKES; i++) {
    const turn = (i / SPOKES) * Math.PI * 2
    positions.push(turn, 0, -1, turn, 0, 1)
    if (i < SPOKES) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3)
  }
  const seeds = new Float32Array(count).map(() => random())
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 1))
  for (const [name, data] of Object.entries(extras)) geometry.setAttribute(name, data as any)
  geometry.setIndex(index)
  geometry.instanceCount = count
  return geometry
}

export class Ripples {
  readonly mesh: THREE.Mesh
  #ring: Ring
  #last = -1

  constructor(air: Air) {
    this.#ring = new Ring(ROOM[air.ctx.quality.tier], 8)
    for (let i = 0; i < this.#ring.count; i++) this.#ring.data[i * 8 + 3] = -1e4
    const origin = (attribute as any)('origin', 'vec4')
    const form = (attribute as any)('form', 'vec4')
    const seed = (attribute as any)('seed', 'float')
    const stand = (time: any) => {
      const age = time.sub(origin.w).div(form.z).toVar()
      const a = clamp(age, 0, 1).toVar()
      const turn = positionLocal.x
      const reach = mix(form.x, form.y, a.oneMinus().max(0).pow(2.2).oneMinus()).mul(sin(turn.mul(5).add(seed.mul(40))).mul(0.035).add(1)).toVar()
      const cut = smoothstep(0.45, 1, a).mul(2.6).sub(1.6)
      const arc = smoothstep(cut.sub(0.3), cut.add(0.3), cos(turn.mul(3).add(seed.mul(60))))
      const thick = form.w.mul(smoothstep(0, 0.12, a)).mul(a.oneMinus().max(0).pow(0.7)).mul(arc).mul(alive(age)).toVar()
      const spoke = max(reach.add(positionLocal.z.mul(thick)), 0)
      const flat = origin.xz.add(vec2(cos(turn), sin(turn)).mul(spoke)).toVar()
      const lift = swellAt(flat, origin.y, air.heightAt(flat).negate())
      return vec3(flat.x, origin.y.add(lift).add(0.05), flat.y)
    }
    const material: any = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0, color: 0xffffff })
    material.positionNode = moving(() => stand(now), () => stand(past))
    material.colorNode = vec3(1, 1, 1)
    material.normalNode = transformNormalToView(vec3(0, 1, 0)).normalize()
    material.emissiveNode = vec3(0.12, 0.16, 0.2)
    material.side = THREE.DoubleSide
    material.polygonOffset = true
    material.polygonOffsetFactor = -2
    material.polygonOffsetUnits = -6
    this.mesh = staged(hoop(this.#ring.count, { origin: this.#ring.part(4, 0), form: this.#ring.part(4, 4) }), material, 'ripples', 0)
  }

  add(x: number, y: number, z: number, from: number, to: number, life: number, thick: number, time: number) {
    const at = this.#ring.next()
    const { data } = this.#ring
    data[at] = x
    data[at + 1] = y
    data[at + 2] = z
    data[at + 3] = time
    data[at + 4] = from
    data[at + 5] = to
    data[at + 6] = life
    data[at + 7] = thick
    this.#last = Math.max(this.#last, time + life)
  }

  update(time: number) {
    this.#ring.flush()
    this.mesh.visible = time < this.#last
  }
}
