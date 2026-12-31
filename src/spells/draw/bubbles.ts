import { AdditiveBlending, BufferAttribute, DoubleSide, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, Sphere, Vector3, Vector4 } from 'three/webgpu'
import * as tsl from 'three/tsl'
import type { Sight } from '../../core/sight.ts'
import { sharedArray, uTime } from '../../core/uniforms.ts'
import { backOut } from '../../happenings/ease.ts'
import type { Bubble } from '../dome/garden.ts'
import { rainbow, THIN } from './tones.ts'

const { Fn, atan, cameraWorldMatrix, distance, float, instanceIndex, int, mix, positionGeometry, sin, smoothstep, step, varyingProperty, vec2, vec3, vec4 } = tsl as any

const ROW = 2
const SWELL = 0.4

export class Bubbles {
  readonly mesh: Mesh<InstancedBufferGeometry>
  readonly #rows: Vector4[]

  constructor(most: number) {
    this.#rows = Array.from({ length: most * ROW }, () => new Vector4(0, -900, 0, 0))
    const geometry = new InstancedBufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    geometry.instanceCount = most
    geometry.boundingSphere = new Sphere(new Vector3(), 1e5)
    this.mesh = new Mesh(geometry, this.#material())
    this.mesh.name = 'bubbles'
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = 6
  }

  update(bubbles: readonly Bubble[], sight: Sight) {
    let n = 0
    for (const { live, at, size, phase, wait, age, burst } of bubbles) {
      if (!live || age < wait || !sight.sees(at.x, at.y, at.z, size * 1.4)) continue
      const row = n++ * ROW
      this.#rows[row].set(at.x, at.y, at.z, size * backOut((age - wait) / SWELL))
      this.#rows[row + 1].set(phase, burst, 0, 0)
    }
    this.mesh.geometry.instanceCount = n
    this.mesh.visible = n > 0
  }

  #material() {
    const rows = sharedArray(this.#rows) as any
    const corner = varyingProperty('vec2', 'v_bubble_corner')
    const look = varyingProperty('vec2', 'v_bubble_look')
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, fog: false })
    material.name = 'bubbles'
    material.forceSinglePass = true
    material.positionNode = Fn(() => {
      const at = int(instanceIndex).mul(ROW).toVar()
      const seat = rows.element(at).toVar()
      const mood = rows.element(at.add(1)).toVar()
      corner.assign(positionGeometry.xy)
      look.assign(mood.xy)
      const wobble = sin((uTime as any).mul(5).add(mood.x.mul(40))).mul(0.05).toVar()
      const wide = vec2(wobble.add(1), wobble.oneMinus()).mul(mood.y.mul(0.5).add(1)).mul(seat.w)
      const right = cameraWorldMatrix.element(0).xyz.mul(positionGeometry.x.mul(wide.x))
      const up = cameraWorldMatrix.element(1).xyz.mul(positionGeometry.y.mul(wide.y))
      return seat.xyz.add(right).add(up)
    })()
    material.colorNode = Fn(() => {
      const reach = corner.length().toVar()
      const angle = atan(corner.y, corner.x).toVar()
      const burst = look.y.toVar()
      const inside = mix(0.6, 0.86, burst)
      const edge = smoothstep(inside, 0.93, reach).mul(smoothstep(1, 0.95, reach)).toVar()
      const torn = mix(1, step(0, sin(angle.mul(9))), step(0.01, burst))
      const film = rainbow(angle.div(Math.PI * 2).add(reach.mul(0.7)).add(look.x).add((uTime as any).mul(0.13)))
      const gleam = smoothstep(0.2, 0.09, distance(corner, vec2(-0.42, 0.44))).add(smoothstep(0.1, 0.04, distance(corner, vec2(0.44, -0.46))).mul(0.7)).mul(burst.oneMinus())
      const body = smoothstep(1, 0.96, reach).mul(burst.oneMinus()).mul(0.05)
      const tone = mix(film, vec3(1), 0.35).mul(edge.mul(torn).mul(0.8).add(body)).add(vec3(1).mul(gleam))
      return vec4(tone.mul(burst.oneMinus().mul(0.6).add(0.4)).div(THIN), float(THIN))
    })()
    return material
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as { dispose(): void }).dispose()
  }
}
