import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu'
import { attribute, mix, uniform, vec3, vec4 } from 'three/tsl'
import { COLOURS, FACTORY } from '../../car/palette.ts'
import type { World } from '../../world/world.ts'
import { CHILL, createCloth } from './cloth.ts'
import type { Rug } from './rug.ts'

type Corner = readonly [number, number, number]

const BOXES: readonly (readonly [ink: string, low: Corner, high: Corner])[] = [
  ['main', [-0.95, 0.5, -2.1], [0.95, 1.1, 2.1]],
  ['trim', [-0.98, 0.42, -2], [0.98, 0.6, 2]],
  ['main', [-0.85, 1.1, -0.9], [0.85, 1.78, 1.7]],
  ['glass', [-0.88, 1.2, -0.96], [0.88, 1.62, 1.2]],
  ['sun', [-0.7, 1.78, -0.7], [0.7, 2.15, 1.3]],
  ['rubber', [-1.05, 0, -1.75], [-0.7, 0.78, -0.95]],
  ['rubber', [0.7, 0, -1.75], [1.05, 0.78, -0.95]],
  ['rubber', [-1.05, 0, 0.95], [-0.7, 0.78, 1.75]],
  ['rubber', [0.7, 0, 0.95], [1.05, 0.78, 1.75]]
]
const SIDES = [[0, 1, 3, 2, 0.75], [4, 6, 7, 5, 0.75], [0, 4, 5, 1, 0.5], [2, 3, 7, 6, 1], [0, 2, 6, 4, 0.85], [1, 5, 7, 3, 0.85]] as const
const REACH = 210
const SIZE = new Vector3(1, 1, 1)

const boxes = () => {
  const place: number[] = []
  const dye: number[] = []
  const index: number[] = []
  const tone = new Color()
  for (const [ink, low, high] of BOXES) for (const [a, b, c, d, light] of SIDES) {
    const base = place.length / 3
    tone.set(COLOURS[ink] ?? COLOURS.dark)
    for (const i of [a, b, c, d]) {
      place.push(i & 4 ? high[0] : low[0], i & 2 ? high[1] : low[1], i & 1 ? high[2] : low[2])
      dye.push(...(ink === 'main' || ink === 'trim' ? [light, light, light] : [tone.r * light, tone.g * light, tone.b * light]), ink === 'main' ? 1 : ink === 'trim' ? 2 : 0)
    }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  const shape = new BufferGeometry()
  shape.setAttribute('position', new BufferAttribute(new Float32Array(place), 3))
  shape.setAttribute('color', new BufferAttribute(new Float32Array(dye), 4))
  shape.setIndex(index)
  return shape
}

export class Glass {
  readonly group = new Group()
  readonly #rug: Mesh
  readonly #truck: Mesh
  readonly #main = uniform(new Color(FACTORY.main))
  readonly #trim = uniform(new Color(FACTORY.trim))
  readonly #world: World

  static open(world: World, rug: Rug) {
    const { water } = world.engine
    const mirror = water?.mirrors[0]
    if (!mirror?.target) return null
    const glass = new Glass(world, rug)
    mirror.add(glass.group, water.warm).catch((error) => console.warn('skies', error))
    return glass
  }

  private constructor(world: World, rug: Rug) {
    this.#world = world
    const dye: any = attribute('color', 'vec4')
    const paint = new MeshBasicNodeMaterial()
    paint.name = 'mirror truck'
    const own = mix(vec3(1), mix(this.#main as any, this.#trim as any, dye.w.greaterThan(1.5).select(1, 0)), dye.w.greaterThan(0.5).select(1, 0))
    paint.colorNode = vec4(dye.rgb.mul(own).mul(vec3(...CHILL)), 1) as any
    this.#rug = this.#add(new Mesh(rug.far.geometry, createCloth(true)), 'mirror carpet')
    this.#rug.userData = rug.drape as unknown as Record<string, unknown>
    this.#truck = this.#add(new Mesh(boxes(), paint), 'mirror truck')
    this.group.name = 'mirror carpet taxi'
    this.group.matrixAutoUpdate = false
  }

  #add(mesh: Mesh, name: string) {
    mesh.name = name
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    this.group.add(mesh)
    return mesh
  }

  dress(main: string = FACTORY.main, trim: string = FACTORY.trim) {
    this.#main.value.set(main)
    this.#trim.value.set(trim)
  }

  update(rug: Rug, riding: boolean) {
    const { water, ctx } = this.#world.engine
    const shown = (this.group.visible = rug.group.visible && rug.away < REACH && water.mirrors[0].shine.value > 0)
    if (!shown) return
    this.#rug.matrixWorld.copy(rug.far.matrixWorld)
    this.#truck.visible = riding
    if (riding) this.#truck.matrixWorld.compose(ctx.car.position, ctx.car.quaternion, SIZE)
  }

  dispose() {
    this.group.removeFromParent()
    for (const mesh of [this.#rug, this.#truck]) (mesh.material as MeshBasicNodeMaterial).dispose()
    this.#truck.geometry.dispose()
  }
}
