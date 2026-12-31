import type * as THREE from 'three/webgpu'
import { rest } from './rest'
import { weave } from './weave'

export interface Stage {
  camera: THREE.Camera
  target: THREE.RenderTarget
  context: unknown
  depth: number
  mrt?: unknown
  dress?: THREE.Material
  scene?: THREE.Scene
}

interface Item {
  [key: string]: any
  lamps: THREE.Light[]
  dress: { source: unknown; worn: unknown[] } | null
  loom?: { drawn: unknown; builder: any; steps: Generator<void>; done: boolean }
}

interface Job {
  items: Item[]
  at: number
  rank: number
  baking: Set<Promise<unknown>>
  done: () => void
}

const WORN = ['positionNode', 'colorNode', 'depthNode', '_alphaTest', 'alphaMap', 'displacementMap', 'displacementScale', 'displacementBias', 'transparent'] as const
const BAKING = 24

export class Warmer {
  readonly #engine: any
  readonly #scene: THREE.Scene
  readonly #jobs: Job[] = []
  readonly #woven = new WeakMap<object, any>()
  #lamps: THREE.Light[] = []
  #fresh: Item[] = []
  #busy = false

  constructor(renderer: THREE.WebGPURenderer, scene: THREE.Scene) {
    const engine = (this.#engine = renderer as any)
    this.#scene = scene
    const plan = engine._createObjectPipeline
    engine._createObjectPipeline = (...list: any[]) => {
      plan.apply(engine, list)
      const item = engine._compilationPromises.pop()
      const material = list[1]
      item.lamps = this.#lamps
      item.dress = material.isShadowPassMaterial ? { source: engine._currentSourceMaterial, worn: WORN.map((key) => material[key]) } : null
      this.#fresh.push(item)
    }
    const nodes = engine._nodes
    const create = nodes._createNodeBuilder
    nodes._createNodeBuilder = (drawn: object, material: unknown) => {
      const builder = this.#woven.get(drawn)
      this.#woven.delete(drawn)
      if (builder?.material !== material) return create.call(nodes, drawn, material)
      builder.build = () => builder
      return builder
    }
  }

  #wear(material: any, { source, worn }: { source: unknown; worn: unknown[] }) {
    WORN.forEach((key, i) => (material[key] = worn[i]))
    this.#engine._currentSourceMaterial = source
  }

  async warm(object: THREE.Object3D, stages: Stage[], rank = 1) {
    const culled: THREE.Object3D[] = []
    const hidden: THREE.Object3D[] = []
    object.traverse((child) => {
      if (child.frustumCulled) {
        culled.push(child)
        child.frustumCulled = false
      }
      if (!child.visible) {
        hidden.push(child)
        child.visible = true
      }
    })
    const items = stages.flatMap((stage) => this.#list(object, stage))
    for (const child of culled) child.frustumCulled = true
    for (const child of hidden) child.visible = false
    if (!items.length) return
    await new Promise<void>((done) => {
      this.#jobs.push({ items, at: 0, rank, baking: new Set(), done })
      void this.#work()
    })
  }

  #list(object: THREE.Object3D, { camera, target, context, depth, mrt = null, dress, scene = this.#scene }: Stage): Item[] {
    const engine = this.#engine
    const before = { target: engine.getRenderTarget(), mrt: engine.getMRT(), context: engine.contextNode, depth: engine._callDepth, dress: scene.overrideMaterial }
    engine.setRenderTarget(target)
    engine.setMRT(mrt)
    engine.contextNode = context
    engine._callDepth = depth - 1
    scene.overrideMaterial = dress ?? null
    this.#lamps = []
    this.#fresh = []
    if (!dress) scene.traverseVisible((child) => void ((child as THREE.Light).isLight && child.layers.test(camera.layers) && this.#lamps.push(child as THREE.Light)))
    void engine.compileAsync(object, camera, scene)
    engine.setRenderTarget(before.target)
    engine.setMRT(before.mrt)
    engine.contextNode = before.context
    engine._callDepth = before.depth
    scene.overrideMaterial = before.dress
    const items = this.#fresh
    this.#fresh = []
    return items
  }

  async #work() {
    if (this.#busy) return
    this.#busy = true
    while (this.#jobs.length) {
      const pause = rest()
      if (pause) await pause
      const job = this.#jobs.reduce((best, other) => (other.rank < best.rank ? other : best))
      const baking = this.#build(job.items[job.at])
      if (baking === undefined) continue
      job.at++
      if (baking) {
        const wait = baking.then(() => void job.baking.delete(wait))
        job.baking.add(wait)
        if (job.baking.size >= BAKING) await Promise.race(job.baking)
      }
      if (job.at < job.items.length) continue
      this.#jobs.splice(this.#jobs.indexOf(job), 1)
      void Promise.all(job.baking).then(job.done)
    }
    this.#busy = false
  }

  #weave(item: Item, drawn: object) {
    const nodes = this.#engine._nodes
    if (!item.loom) {
      if (nodes.get(drawn).nodeBuilderState || nodes.nodeBuilderCache.has(nodes.getForRenderCacheKey(drawn))) return false
      const builder = nodes._createNodeBuilder(drawn, item.material)
      item.loom = { drawn, builder, steps: weave(builder), done: false }
    }
    const { loom } = item
    if (loom.done || loom.drawn !== drawn) return false
    loom.done = true
    if (loom.steps.next().done) this.#woven.set(drawn, loom.builder)
    else loom.done = false
    return true
  }

  #build(item: Item): Promise<unknown> | null | undefined {
    const engine = this.#engine
    const scene = this.#scene
    const state = item.precompilationState
    const baking: Promise<unknown>[] = []
    state.item = item
    engine._beginPreCompile(state)
    const lamps = item.lightsNode.getLights()
    const closet = item.dress && { source: engine._currentSourceMaterial, worn: WORN.map((key) => item.material[key]), over: scene.overrideMaterial }
    item.lightsNode.setLights(item.lamps)
    if (item.dress) {
      scene.overrideMaterial = item.material
      this.#wear(item.material, item.dress)
    }
    try {
      const drawn = engine._objects.get(item.object, item.material, item.scene, item.camera, item.lightsNode, item.renderContext, item.clippingContext, item.passId)
      drawn.drawRange = item.object.geometry.drawRange
      drawn.group = item.group
      if (this.#weave(item, drawn)) return undefined
      engine._nodes.updateBefore(drawn)
      engine._geometries.updateForRender(drawn)
      engine._nodes.updateForRender(drawn)
      engine._bindings.updateForRender(drawn)
      engine._pipelines.getForRender(drawn, baking)
      engine._nodes.updateAfter(drawn)
    } catch (error) {
      console.warn('warm', item.object.name, error)
    } finally {
      engine._finishPreCompile()
      item.lightsNode.setLights(lamps)
      if (closet) {
        scene.overrideMaterial = closet.over
        this.#wear(item.material, closet)
      }
    }
    return baking.length ? Promise.all(baking) : null
  }
}
