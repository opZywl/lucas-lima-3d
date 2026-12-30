import * as THREE from 'three/webgpu'
import { attribute, clamp, cos, max, mix, normalize, positionLocal, sin, smoothstep, step, transformNormalToView, varyingProperty, vec2, vec3 } from './tsl'
import { alive, shy } from './puffy'
import { moving, now, past, staged } from './air'
import { Ring } from './ring'

const ROOM = 6
const SPOKES = 126
const ROWS = 4
const LOBES = 9

function wall() {
  const positions: number[] = []
  const index: number[] = []
  for (let j = 0; j <= ROWS; j++) {
    for (let i = 0; i <= SPOKES; i++) {
      positions.push((i / SPOKES) * Math.PI * 2, j / ROWS, 0)
      if (i === SPOKES || j === ROWS) continue
      const a = j * (SPOKES + 1) + i
      const b = a + SPOKES + 1
      index.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  return { positions, index }
}

export class Crowns {
  readonly mesh: THREE.Mesh
  #ring = new Ring(ROOM, 8)
  #last = -1

  constructor() {
    for (let i = 0; i < ROOM; i++) this.#ring.data[i * 8 + 3] = -1e4
    const { positions, index } = wall()
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
    geometry.setAttribute('origin', this.#ring.part(4, 0) as any)
    geometry.setAttribute('form', this.#ring.part(4, 4) as any)
    geometry.setIndex(index)
    geometry.instanceCount = ROOM
    const origin = (attribute as any)('origin', 'vec4')
    const form = (attribute as any)('form', 'vec4')
    const lean = varyingProperty('vec3', 'crownLean') as any
    const foam = varyingProperty('float', 'crownFoam') as any
    const stand = (time: any, keep: boolean) => {
      const age = time.sub(origin.w).div(form.z).toVar()
      const a = clamp(age, 0, 1).toVar()
      const v = positionLocal.y
      const turn = positionLocal.x.add(form.w.mul(6.28)).toVar()
      const lobe = cos(turn.mul(LOBES)).mul(0.5).add(0.5).toVar()
      const uneven = sin(turn.mul(2).add(form.w.mul(30))).mul(0.16).add(sin(turn.mul(5).add(form.w.mul(70))).mul(0.1)).add(1)
      const rise = sin(a.max(0).pow(0.55).mul(Math.PI)).mul(form.y).mul(uneven).mul(shy(origin.xyz, form.x, 1, 5.5)).toVar()
      const tall = v.mul(mix(0.5, 1, lobe.max(0).pow(1.4).mul(v))).mul(rise)
      const open = a.oneMinus().pow2().oneMinus().mul(0.75).add(0.35)
      const gone = smoothstep(0.55, 0.95, a).toVar()
      const reach = form.x.mul(open).mul(v.mul(v).mul(a.mul(0.5).add(0.22)).mul(gone.oneMinus()).add(1)).mul(alive(age))
      const out = vec2(cos(turn), sin(turn)).toVar()
      if (keep) {
        lean.assign(normalize(vec3(out.x, 0.5, out.y)))
        foam.assign(v.add(a.mul(0.36)).add(lobe.mul(0.1)))
      }
      return vec3(origin.x.add(out.x.mul(reach)), origin.y.add(max(tall, 0)).sub(gone.mul(0.9).add(0.06)), origin.z.add(out.y.mul(reach)))
    }
    const material: any = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 })
    material.positionNode = moving(() => stand(now, true), () => stand(past, false))
    material.colorNode = mix(mix(vec3(0.1, 0.66, 0.95), vec3(0.42, 0.88, 1), step(0.4, foam)), vec3(1, 1, 1), step(0.82, foam))
    material.normalNode = transformNormalToView(lean).normalize()
    material.emissiveNode = vec3(0.16, 0.24, 0.3)
    material.side = THREE.DoubleSide
    this.mesh = staged(geometry, material, 'crowns', 0)
    this.mesh.receiveShadow = true
  }

  add(x: number, y: number, z: number, radius: number, height: number, life: number, phase: number, time: number) {
    const at = this.#ring.next()
    const { data } = this.#ring
    data[at] = x
    data[at + 1] = y
    data[at + 2] = z
    data[at + 3] = time
    data[at + 4] = radius
    data[at + 5] = height
    data[at + 6] = life
    data[at + 7] = phase
    this.#last = Math.max(this.#last, time + life)
  }

  update(time: number) {
    this.#ring.flush()
    this.mesh.visible = time < this.#last
  }
}
