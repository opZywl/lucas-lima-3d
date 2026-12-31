import { AddEquation, BufferAttribute, CustomBlending, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, Sphere, Vector3 } from 'three/webgpu'
import { Fn, attribute, cameraPosition, cross, float, length, max, mix, positionGeometry, sin, smoothstep, varyingProperty, vec2, vec3, vec4 } from 'three/tsl'
import { uTime } from '../../core/uniforms.ts'

export class Vapour {
  readonly mesh: Mesh
  readonly most: number
  count = 0
  readonly #geometry = new InstancedBufferGeometry()
  readonly #sets: InstancedBufferAttribute[]

  constructor(most: number, name: string) {
    this.most = most
    const geometry = this.#geometry
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    this.#sets = ['mistFrom', 'mistTo', 'mistDye'].map((key) => {
      const set = new InstancedBufferAttribute(new Float32Array(most * 4), 4)
      set.setUsage(DynamicDrawUsage)
      geometry.setAttribute(key, set)
      return set
    })
    geometry.boundingSphere = new Sphere(new Vector3(), 1e5)
    geometry.instanceCount = 1
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide })
    material.blending = CustomBlending
    material.blendEquation = AddEquation
    material.blendSrc = OneFactor
    material.blendDst = OneMinusSrcAlphaFactor
    material.blendSrcAlpha = OneFactor
    material.blendDstAlpha = OneMinusSrcAlphaFactor
    material.forceSinglePass = true
    material.name = `gloam ${name}`
    const from: any = attribute('mistFrom', 'vec4')
    const to: any = attribute('mistTo', 'vec4')
    const dye: any = attribute('mistDye', 'vec4')
    const corner: any = positionGeometry
    const spot: any = varyingProperty('vec4', `v_mist_spot_${name}`)
    const tone: any = varyingProperty('vec4', `v_mist_tone_${name}`)
    const wide: any = varyingProperty('vec2', `v_mist_wide_${name}`)
    material.positionNode = Fn(() => {
      const eye: any = (cameraPosition as any).sub(from.xyz).normalize().toVar()
      const way: any = to.xyz.sub(from.xyz).toVar()
      const flat: any = way.sub(eye.mul(way.dot(eye))).toVar()
      const long: any = (length as any)(flat).toVar()
      const axis: any = long.greaterThan(0.002).select(flat.div(long.max(0.002)), (cross as any)(eye, vec3(0, 1, 0)).normalize()).toVar()
      const side: any = (cross as any)(axis, eye).toVar()
      const r: any = (max as any)(from.w, to.w).toVar()
      const t = corner.x.mul(0.5).add(0.5)
      spot.assign(vec4(long.mul(t).add(corner.x.mul(r)), corner.y.mul(r), long, from.x.add(from.z).mul(3.1)))
      wide.assign(vec2(from.w, to.w))
      tone.assign(dye)
      return mix(from.xyz, to.xyz, t).add(axis.mul(corner.x.mul(r))).add(side.mul(corner.y.mul(r)))
    })() as any
    material.colorNode = Fn(() => {
      const long: any = spot.z.max(0.001).toVar()
      const near: any = spot.x.clamp(0, long).toVar()
      const off: any = vec2(spot.x.sub(near), spot.y).toVar()
      const r: any = (mix as any)(wide.x, wide.y, near.div(long)).max(0.001).toVar()
      const puff: any = tone.w.greaterThan(0).toVar()
      const swirl: any = (sin as any)(off.x.div(r).mul(4.1).add(spot.w).add((uTime as any).mul(1.3))).mul((sin as any)(off.y.div(r).mul(3.7).sub(spot.w))).mul(0.2)
      const d: any = (length as any)(off).div(r).add(puff.select(swirl, float(0))).toVar()
      const body: any = puff.select((smoothstep as any)(1, 0.25, d), (smoothstep as any)(1, 0, d).max(0).pow(2.2)).toVar()
      const cover: any = body.mul(tone.w.abs()).toVar()
      return vec4(tone.xyz.mul(puff.select(cover, body)), puff.select(cover, float(0)))
    })() as any
    this.mesh = new Mesh(geometry, material)
    this.mesh.name = `gloam ${name}`
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = 6
  }

  begin() {
    this.count = 0
  }

  #put(ax: number, ay: number, az: number, ar: number, bx: number, by: number, bz: number, br: number, r: number, g: number, b: number, w: number) {
    if (this.count >= this.most) return
    const o = this.count++ * 4
    const [from, to, dye] = this.#sets
    from.array[o] = ax
    from.array[o + 1] = ay
    from.array[o + 2] = az
    from.array[o + 3] = ar
    to.array[o] = bx
    to.array[o + 1] = by
    to.array[o + 2] = bz
    to.array[o + 3] = br
    dye.array[o] = r
    dye.array[o + 1] = g
    dye.array[o + 2] = b
    dye.array[o + 3] = w
  }

  puff(x: number, y: number, z: number, size: number, r: number, g: number, b: number, cover: number) {
    if (cover > 0.004) this.#put(x, y, z, size, x, y, z, size, r, g, b, cover)
  }

  glow(ax: number, ay: number, az: number, ar: number, bx: number, by: number, bz: number, br: number, r: number, g: number, b: number) {
    if (r + g + b > 0.004) this.#put(ax, ay, az, ar, bx, by, bz, br, r, g, b, -1)
  }

  end() {
    this.#geometry.instanceCount = this.count
    this.mesh.visible = this.count > 0
    if (!this.count) return
    for (const set of this.#sets) {
      set.clearUpdateRanges()
      set.addUpdateRange(0, this.count * 4)
      set.needsUpdate = true
    }
  }

  dispose() {
    this.mesh.removeFromParent()
    this.#geometry.dispose()
    ;(this.mesh.material as MeshBasicNodeMaterial).dispose()
  }
}
