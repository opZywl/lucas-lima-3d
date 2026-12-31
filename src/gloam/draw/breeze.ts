import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Mesh, MeshBasicNodeMaterial, Sphere, Vector3 } from 'three/webgpu'
import { Fn, attribute, cameraPosition, cos, cross, dot, positionGeometry, sin, varying, varyingProperty, vec3, vec4 } from 'three/tsl'
import { painted } from '../../core/paint.ts'
import { RINGS, ringShow, ringSize, type Air } from '../air.ts'

const AROUND = 36
const TUBE = 9
const TRAIL = 3
const THIN = 1 / 64
const TONES = ['#ffc46a', '#8dffd6', '#ffa6d2']
const LEAVES = ['#c23d8f', '#7b3fb5', '#e0608a', '#4a56c8', '#2f9a8e', '#d98a5a']

function hoop() {
  const points: number[] = []
  const index: number[] = []
  for (let i = 0; i <= AROUND; i++) for (let j = 0; j <= TUBE; j++) points.push(i / AROUND, j / TUBE, 0)
  for (let i = 0; i < AROUND; i++) {
    for (let j = 0; j < TUBE; j++) {
      const a = i * (TUBE + 1) + j
      const b = a + TUBE + 1
      index.push(a, a + 1, b, a + 1, b + 1, b)
    }
  }
  return { points: new Float32Array(points), index }
}

function blade() {
  const geometry = new BufferGeometry()
  const points = [0, 0, -0.36, 0.17, 0.05, 0, 0, 0, 0.3, -0.17, 0.05, 0]
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, -0.3, 0.95, 0, 0, 1, 0, 0.3, 0.95, 0]), 3))
  geometry.setIndex([0, 2, 1, 0, 3, 2])
  return geometry
}

export class Breeze {
  readonly group = new Group()
  readonly rings: Mesh
  readonly leaves: InstancedMesh
  readonly #air: Air
  readonly #at: InstancedBufferAttribute
  readonly #way: InstancedBufferAttribute
  readonly #dye: InstancedBufferAttribute
  readonly #geometry = new InstancedBufferGeometry()
  readonly #tones = TONES.map((tone) => new Color(tone))
  #fresh = true

  constructor(air: Air, center: { x: number; y: number; z: number }, room: number) {
    this.#air = air
    const geometry = this.#geometry
    const { points, index } = hoop()
    geometry.setAttribute('position', new BufferAttribute(points, 3))
    geometry.setIndex(index)
    const make = (name: string) => {
      const set = new InstancedBufferAttribute(new Float32Array(RINGS * TRAIL * 4), 4)
      set.setUsage(DynamicDrawUsage)
      geometry.setAttribute(name, set)
      return set
    }
    this.#at = make('airAt')
    this.#way = make('airWay')
    this.#dye = make('airDye')
    geometry.instanceCount = 1
    geometry.boundingSphere = new Sphere(new Vector3(center.x, center.y, center.z), 60)
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide })
    material.forceSinglePass = true
    material.name = 'gloam rings'
    const at: any = attribute('airAt', 'vec4')
    const way: any = attribute('airWay', 'vec4')
    const dye: any = attribute('airDye', 'vec4')
    const corner: any = positionGeometry
    const facing: any = varyingProperty('float', 'v_air_facing')
    const tone: any = varying(dye, 'v_air_tone')
    material.positionNode = Fn(() => {
      const axis = vec3(way.xyz).toVar()
      const side = cross(axis, vec3(0, 1, 0)).normalize().toVar()
      const up = cross(side, axis).toVar()
      const a = corner.x.mul(Math.PI * 2)
      const b = corner.y.mul(Math.PI * 2)
      const out = side.mul(cos(a)).add(up.mul(sin(a))).toVar()
      const normal = out.mul(cos(b)).add(axis.mul(sin(b))).toVar()
      const spot = at.xyz.add(out.mul(at.w)).add(normal.mul(way.w)).toVar()
      facing.assign(dot(normal, vec3(cameraPosition).sub(spot).normalize()).abs())
      return spot
    })() as any
    material.colorNode = Fn(() => {
      const edge = facing.oneMinus().max(0).pow(2.6).mul(1.25).add(0.035)
      return vec4(tone.xyz.mul(edge).mul(tone.w).div(THIN), THIN)
    })() as any
    this.rings = new Mesh(geometry, material)
    this.rings.name = 'gloam rings'
    this.rings.renderOrder = 6
    this.rings.matrixAutoUpdate = false
    this.rings.visible = false
    const paint = painted({ rough: 0.8 })
    paint.side = DoubleSide
    paint.name = 'gloam leaves'
    const leaves = (this.leaves = new InstancedMesh(blade(), paint, air.leaves.length))
    leaves.name = 'gloam leaves'
    leaves.instanceMatrix.setUsage(DynamicDrawUsage)
    const color = new Color()
    air.leaves.forEach((_, i) => leaves.setColorAt(i, color.set(LEAVES[i % LEAVES.length])))
    leaves.boundingSphere = new Sphere(new Vector3(center.x, center.y, center.z), room + 14)
    leaves.receiveShadow = true
    leaves.matrixAutoUpdate = false
    this.group.add(this.rings, leaves)
  }

  follow() {
    const { rings, leaves, busy } = this.#air
    const at = this.#at.array as Float32Array
    const way = this.#way.array as Float32Array
    const dye = this.#dye.array as Float32Array
    let n = 0
    for (const ring of rings) {
      if (!ring.on) continue
      for (let k = 0; k < TRAIL; k++) {
        const age = ring.age - k * 0.075
        if (age <= 0) continue
        const o = n++ * 4
        const far = age * 23
        at[o] = ring.x + ring.dx * far
        at[o + 1] = ring.y + ring.dy * far
        at[o + 2] = ring.z + ring.dz * far
        at[o + 3] = ringSize(age) * (1 - k * 0.12)
        way[o] = ring.dx
        way[o + 1] = ring.dy
        way[o + 2] = ring.dz
        way[o + 3] = (0.42 - k * 0.09) * (0.7 + ring.power * 0.3) * (1 - ease01(age) * 0.35)
        const tone = this.#tones[ring.tag]
        const show = ringShow(age) * (0.95 - k * 0.28) * ring.power
        dye[o] = tone.r
        dye[o + 1] = tone.g
        dye[o + 2] = tone.b
        dye[o + 3] = show
      }
    }
    this.rings.visible = n > 0
    if (n) {
      this.#geometry.instanceCount = n
      this.#at.needsUpdate = this.#way.needsUpdate = this.#dye.needsUpdate = true
    }
    if (!busy && !this.#fresh) return
    this.#fresh = busy > 0
    const out = this.leaves.instanceMatrix.array as Float32Array
    for (let i = 0; i < leaves.length; i++) {
      const leaf = leaves[i]
      const cy = Math.cos(leaf.yaw)
      const sy = Math.sin(leaf.yaw)
      const cr = Math.cos(leaf.roll)
      const sr = Math.sin(leaf.roll)
      const s = leaf.size
      const k = i * 16
      out[k] = cy * cr * s
      out[k + 1] = sr * s
      out[k + 2] = -sy * cr * s
      out[k + 3] = 0
      out[k + 4] = -cy * sr * s
      out[k + 5] = cr * s
      out[k + 6] = sy * sr * s
      out[k + 7] = 0
      out[k + 8] = sy * s
      out[k + 9] = 0
      out[k + 10] = cy * s
      out[k + 11] = 0
      out[k + 12] = leaf.x
      out[k + 13] = leaf.y
      out[k + 14] = leaf.z
      out[k + 15] = 1
    }
    this.leaves.instanceMatrix.needsUpdate = true
  }

  dispose() {
    for (const mesh of [this.rings, this.leaves]) {
      mesh.geometry.dispose()
      ;(mesh.material as any).dispose()
    }
    this.leaves.dispose()
  }
}

const ease01 = (age: number) => Math.min(1, age)
