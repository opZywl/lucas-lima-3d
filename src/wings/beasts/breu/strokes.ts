import { Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial } from 'three/webgpu'
import * as tsl from 'three/tsl'

const { Fn, attribute, cameraPosition, cross, float, length, mix, normalize, positionPrevious, step, varying, vec3 } = tsl as any

const LAYERS = [1, 0.64, 0.3]
const CORNERS = [[0, 1, 0], [0, 0.5, -0.87], [0, -0.5, -0.87], [0, -1, 0], [1, -1, 0], [1, -0.5, 0.87], [1, 0.5, 0.87], [1, 1, 0], [0.5, 0, 0]]

const dye = (text: string, gain: number) => {
  const { r, g, b } = new Color(text)
  return vec3(r * gain, g * gain, b * gain)
}

export class Strokes {
  readonly mesh: Mesh
  readonly room: number
  count = 0
  #from: Float32Array
  #to: Float32Array
  #look: Float32Array
  #parts: InstancedBufferAttribute[]
  #geometry = new InstancedBufferGeometry()

  constructor(room = 760) {
    this.room = room
    const corner: number[] = []
    const ray: number[] = []
    const index: number[] = []
    LAYERS.forEach((_, layer) => {
      const first = layer * CORNERS.length
      for (const [t, across, cap] of CORNERS) {
        corner.push(t, across, cap, layer)
        ray.push(t, across, cap)
      }
      for (let k = 0; k < 8; k++) index.push(first + 8, first + k, first + ((k + 1) % 8))
    })
    const geometry = this.#geometry
    geometry.setAttribute('position', new Float32BufferAttribute(ray, 3))
    geometry.setAttribute('corner', new Float32BufferAttribute(corner, 4))
    geometry.setIndex(index)
    this.#from = new Float32Array(room * 4)
    this.#to = new Float32Array(room * 4)
    this.#look = new Float32Array(room * 4)
    this.#parts = [this.#from, this.#to, this.#look].map((data) => new InstancedBufferAttribute(data, 4).setUsage(DynamicDrawUsage))
    ;['headed', 'tailed', 'looked'].forEach((name, i) => geometry.setAttribute(name, this.#parts[i]))
    geometry.instanceCount = 0
    this.mesh = new Mesh(geometry, this.#skin())
    this.mesh.name = 'strokes'
    this.mesh.frustumCulled = false
    this.mesh.castShadow = this.mesh.receiveShadow = false
  }

  #skin() {
    const material = new MeshBasicNodeMaterial({ fog: false, side: DoubleSide })
    const from = attribute('headed', 'vec4')
    const to = attribute('tailed', 'vec4')
    const look = attribute('looked', 'vec4')
    const corner = attribute('corner', 'vec4')
    material.positionNode = Fn((builder: any) => {
      const scale = mix(float(LAYERS[0]), mix(float(LAYERS[1]), float(LAYERS[2]), step(1.5, corner.w)), step(0.5, corner.w)).toVar()
      const mid = mix(from.xyz, to.xyz, corner.x).toVar()
      const view = normalize(cameraPosition.sub(mid)).toVar()
      const along = to.xyz.sub(from.xyz).toVar()
      const way = along.div(length(along).max(0.0001)).toVar()
      const side = cross(way, view).toVar()
      side.assign(side.div(length(side).max(0.02)))
      const wide = mix(from.w, to.w, corner.x).mul(scale).toVar()
      const now = mid.add(side.mul(corner.y.mul(wide))).add(way.mul(corner.z.mul(wide))).add(view.mul(corner.w.mul(from.w.add(to.w)).mul(0.22))).toVar()
      if (builder.needsPreviousData?.()) positionPrevious.assign(now)
      return now
    })()
    const layer = varying(corner.w)
    const tone = varying(look.xy)
    const edge = mix(dye('#4a14e6', 0.95), dye('#2f2bb0', 1), tone.y)
    const body = mix(dye('#1f9dff', 1.35), dye('#86b0ff', 1.3), tone.y)
    material.colorNode = mix(edge, mix(body, dye('#e9f8ff', 2.1), step(1.5, layer)), step(0.5, layer)).mul(tone.x)
    return material
  }

  begin() {
    this.count = 0
  }

  line(ax: number, ay: number, az: number, bx: number, by: number, bz: number, wa: number, wb: number, heat = 1, tone = 0) {
    if (this.count >= this.room) return
    const i = this.count++ * 4
    this.#from[i] = ax
    this.#from[i + 1] = ay
    this.#from[i + 2] = az
    this.#from[i + 3] = wa
    this.#to[i] = bx
    this.#to[i + 1] = by
    this.#to[i + 2] = bz
    this.#to[i + 3] = wb
    this.#look[i] = heat
    this.#look[i + 1] = tone
  }

  commit() {
    const { count, mesh } = this
    mesh.visible = count > 0
    if (!count) return
    this.#geometry.instanceCount = count
    for (const part of this.#parts) {
      part.clearUpdateRanges()
      part.addUpdateRange(0, count * 4)
      part.needsUpdate = true
    }
  }

  dispose() {
    this.#geometry.dispose()
    ;(this.mesh.material as MeshBasicNodeMaterial).dispose()
  }
}
