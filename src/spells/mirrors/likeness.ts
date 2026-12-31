import { DetachedBindMode, Group, Matrix4, SkinnedMesh, type NodeMaterial } from 'three/webgpu'
import * as tsl from 'three/tsl'
import { clamp } from '../../happenings/ease.ts'
import type { World } from '../../world/world.ts'
import type { Pane } from './pane.ts'
import type { Portal } from './portal.ts'

const { Fn, interleavedGradientNoise, int, modelWorldMatrix, output, positionLocal, positionWorld, screenCoordinate, uniform, vec4 } = tsl as any

const REACH = 11
const LOOSE = 2.6
const FADE = 0.3
const GLOW = 1.55

interface Copy {
  mesh: SkinnedMesh
  index: number
  veil: number
}

export class Likeness {
  readonly group = new Group()
  readonly copies: Copy[] = []
  #car: World['car']
  #panes: readonly Pane[]
  #turns: Matrix4[]
  #material: NodeMaterial

  constructor(car: World['car'], panes: readonly Pane[], portal: Portal) {
    this.#car = car
    this.#panes = panes
    const source = car.group.getObjectByName('car_body_far') as SkinnedMesh
    this.#material = this.#coat(source.material as NodeMaterial, portal)
    this.#turns = panes.map(({ at: [x, y, z], turn: [a, b, d] }) => new Matrix4().set(a, 0, b, x - a * x - b * z, 0, 1, 0, 0, b, 0, d, z - b * x - d * z, 0, 0, 0, 1))
    panes.forEach(({ biome }, index) => {
      if (!biome) return
      const mesh = new SkinnedMesh(car.laden(biome), this.#material)
      mesh.name = 'mirror car'
      mesh.bindMode = DetachedBindMode
      mesh.bind(source.skeleton, new Matrix4())
      mesh.boundingSphere = mesh.geometry.boundingSphere
      mesh.frustumCulled = false
      mesh.matrixAutoUpdate = false
      mesh.matrix.copy(this.#turns[index])
      mesh.userData.copy = { mesh, index, veil: 0 }
      this.copies.push(mesh.userData.copy)
      this.group.add(mesh)
    })
    this.group.name = 'mirror cars'
    this.group.matrixAutoUpdate = false
  }

  #coat(source: NodeMaterial, portal: Portal) {
    const material: any = source.clone()
    const pane = uniform(0).onObjectUpdate(({ object }: any) => object.userData.copy.index)
    const veil = uniform(0).onObjectUpdate(({ object }: any) => object.userData.copy.veil)
    const back = uniform(new Matrix4()).onObjectUpdate(({ object }: any, self: any) => self.value.copy(object.matrixWorld).invert())
    const stood = material.positionNode ?? positionLocal
    const seen = material.outputNode ?? output
    const index = int(pane.add(0.5))
    material.name = 'mirror car'
    material.positionNode = Fn(() => back.mul(vec4(portal.squeeze(modelWorldMatrix.mul(vec4(stood, 1)).xyz.toVar(), index), 1)).xyz)()
    material.maskNode = Fn(() => portal.through(positionWorld, index).and(interleavedGradientNoise(screenCoordinate.xy).lessThan(veil)))()
    material.outputNode = vec4(seen.rgb.mul(GLOW), seen.a)
    material.castShadowPositionNode = null
    return material as NodeMaterial
  }

  update(dt: number, open: Uint8Array) {
    const { group } = this.#car
    const { x, y, z } = group.position
    let fresh = false
    for (const copy of this.copies) {
      const { mesh, index } = copy
      const shown = open[index] === 1 && this.#panes[index].faces(x, y, z, REACH, LOOSE)
      copy.veil = clamp(copy.veil + ((shown ? 1 : -1) * dt) / FADE)
      mesh.visible = copy.veil > 0 && open[index] === 1
      if (!mesh.visible) continue
      if (!fresh) group.updateWorldMatrix(true, false)
      fresh = true
      mesh.matrix.multiplyMatrices(this.#turns[index], group.matrixWorld)
      mesh.matrixWorldNeedsUpdate = true
    }
  }

  clear() {
    for (const copy of this.copies) {
      copy.veil = 0
      copy.mesh.visible = false
    }
  }

  dispose() {
    this.group.removeFromParent()
    for (const { mesh } of this.copies) mesh.geometry.dispose()
    this.#material.dispose()
  }
}
