import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, Color, DataTexture, FloatType, Mesh, NearestFilter, RGBAFormat, Sphere, Vector3 } from 'three/webgpu'
import { Fn, attribute, dot, float, int, ivec2, mix, normalGeometry, normalLocal, normalView, positionGeometry, positionViewDirection, sin, smoothstep, textureLoad, uniform, varying, vec3, vec4 } from 'three/tsl'
import { painted } from '../../core/paint.ts'
import { uTime } from '../../core/uniforms.ts'
import type { Cast, Hide } from '../pack.ts'
import type { Bones } from '../skin/bones.ts'

export interface Look {
  rough?: number
  ember?: [string, string]
  edge?: string
  rim?: number
  grain?: number
}

export class Skin {
  readonly mesh: Mesh
  readonly eyes = uniform(0.8)
  readonly heat = uniform(0.3)
  readonly moon = uniform(0)
  readonly bones: Bones
  readonly #data: Float32Array<ArrayBuffer>
  readonly #texture: DataTexture
  readonly #cuts: Hide['cuts']
  #level = -1

  constructor(name: string, cast: Cast, hide: Hide, bones: Bones, { rough = 0.86, ember = ['#ff7a2a', '#a03cff'], edge = '#5b46ff', rim = 0.1, grain = 0.09 }: Look = {}) {
    this.bones = bones
    this.#cuts = hide.cuts
    this.#data = new Float32Array(bones.count * 12)
    const texture = (this.#texture = new DataTexture(this.#data, bones.count * 3, 1, RGBAFormat, FloatType))
    texture.minFilter = texture.magFilter = NearestFilter
    texture.wrapS = texture.wrapT = ClampToEdgeWrapping
    texture.generateMipmaps = false
    texture.needsUpdate = true
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(hide.position, 3))
    geometry.setAttribute('normal', new BufferAttribute(hide.normal, 3))
    geometry.setAttribute('color', new BufferAttribute(hide.color, 4))
    geometry.setAttribute('tie', new BufferAttribute(hide.tie, 4))
    geometry.setAttribute('lit', new BufferAttribute(hide.lit, 2))
    geometry.setIndex(new BufferAttribute(hide.index, 1))
    const [x0, y0, z0, x1, y1, z1] = cast.box
    geometry.boundingSphere = new Sphere(new Vector3(0, (y0 + y1) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y1 - y0, z1 - z0) * 0.62)
    const tie: any = attribute('tie', 'vec4')
    const lit: any = attribute('lit', 'vec2')
    const read = (column: any) => (textureLoad as any)(texture, ivec2(column, int(0)))
    const material = painted({ rough, tinted: true, shaded: true })
    material.name = `gloam ${name}`
    material.positionNode = Fn(() => {
      const from = vec4(positionGeometry as any, 1).toVar()
      const first = int(tie.x).mul(3).toVar()
      const second = int(tie.y).mul(3).toVar()
      const share = float(tie.z).toVar()
      const rows = [0, 1, 2].map((i) => mix(read(second.add(i)), read(first.add(i)), share).toVar()) as any[]
      const flat: any = normalGeometry
      normalLocal.assign(vec3(rows[0].xyz.dot(flat), rows[1].xyz.dot(flat), rows[2].xyz.dot(flat)).normalize())
      return vec3(rows[0].dot(from), rows[1].dot(from), rows[2].dot(from))
    })() as any
    const seat: any = varying(positionGeometry as any, `v_seat_${name}`)
    const shine: any = varying(lit, `v_lit_${name}`)
    const tone: any = attribute('color', 'vec4')
    const fuzz: any = sin(seat.y.mul(8.3).add(sin(seat.z.mul(6.1).add(seat.x.mul(3.7))).mul(1.9))).mul(sin(seat.z.mul(9.7).sub(seat.y.mul(4.1)).add(sin(seat.x.mul(7.9)).mul(1.6))))
    material.colorNode = tone.rgb.mul(fuzz.mul(grain).mul(smoothstep(0.05, 0, shine.x)).add(1))
    material.emissiveNode = Fn(() => {
      const hot = vec3(new Color(ember[0]) as any).toVar()
      const cold = vec3(new Color(ember[1]) as any)
      const wave: any = sin((uTime as any).mul(0.9).add(seat.z.mul(1.4)).add(seat.y.mul(0.8))).mul(0.5).add(0.5)
      const glow = mix(hot, cold, wave.mul(0.75)).mul(shine.y).mul(this.heat as any)
      const facing: any = dot(normalView, positionViewDirection).clamp(0, 1).oneMinus()
      const outline = vec3(new Color(edge) as any).mul(facing.max(0).pow(3).mul(rim)).mul(tone.a).mul((this.moon as any).mul(3).add(1))
      return tone.rgb.mul(shine.x).mul(this.eyes as any).add(glow).add(outline)
    })() as any
    const mesh = (this.mesh = new Mesh(geometry, material))
    mesh.name = `gloam ${name}`
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
    this.level(0)
  }

  level(n: number) {
    if (n === this.#level) return
    this.#level = n
    const [first, count] = this.#cuts[n]
    this.mesh.geometry.setDrawRange(first, count)
  }

  wear(x: number, y: number, z: number, yaw: number, size = 1) {
    this.bones.write(this.#data)
    this.#texture.needsUpdate = true
    const e = this.mesh.matrix.elements
    const c = Math.cos(yaw) * size
    const s = Math.sin(yaw) * size
    e[0] = c
    e[1] = 0
    e[2] = -s
    e[3] = 0
    e[4] = 0
    e[5] = size
    e[6] = 0
    e[7] = 0
    e[8] = s
    e[9] = 0
    e[10] = c
    e[11] = 0
    e[12] = x
    e[13] = y
    e[14] = z
    e[15] = 1
    this.mesh.matrixWorldNeedsUpdate = true
  }

  dispose() {
    this.#texture.dispose()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as any).dispose()
  }
}
