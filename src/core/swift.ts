import * as THREE from 'three/webgpu'
import {
  cameraFar,
  cameraNear,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  cameraWorldMatrix,
  modelNormalMatrix,
  modelWorldMatrixInverse,
  renderGroup,
  vec4
} from 'three/tsl'
import { seal } from './uniforms'

const REST = 240
const STEADY = new Set(['render', 'frame'])
const STILL = new Set(['ModelNode', 'Object3DNode', 'ReferenceNode', 'ReferenceBaseNode', 'MaterialReferenceNode', 'MaterialNode'])

interface Crew {
  shades: Set<any>
  steady: Set<any>
  shared: Set<any>
  tracks: Set<Track>
  done: number
  stale: boolean
}

interface Track {
  material: any
  source: any
  context: any
  lights: any
  pass: any
  item: any
  crew: Crew
  version: number
  origin: number
  geometry: any
  beat: number
  alive: boolean
  world: Float64Array
  bindings: any[]
  before: any[]
  eager: any[]
  steady: any[]
  still: any[]
  live: any[]
  after: any[]
  attributes: any[]
  versions: number[]
  shared: any[]
  own: any[]
  loose: { binding: any; uniforms: any[] }[]
  blocks: any[]
  maps: { binding: any; node: any; group: any }[]
}

const unchanged = (binding: any) => {
  const source = binding.buffer as Float32Array
  const copy = binding._swiftCopy as Float32Array | undefined
  if (!copy || copy.length !== source.length) {
    binding._swiftCopy = source.slice()
    return false
  }
  for (let i = 0; i < source.length; i++) {
    if (copy[i] === source[i]) continue
    copy.set(source)
    return false
  }
  return true
}

const settled = (maps: WeakMap<object, { renderId: number; frameId: number }>, frame: any, node: any) => {
  const seen = maps.get(node)
  return !!seen && (seen.renderId === frame.renderId || seen.frameId === frame.frameId)
}

export class Swift {
  readonly #engine: any
  readonly #crews = new Map<any, Crew>()
  #turn = 0

  static async create(renderer: THREE.WebGPURenderer) {
    const engine = renderer as any
    const material = new THREE.MeshBasicNodeMaterial()
    const seen: any = vec4(cameraPosition, 1).add((cameraWorldMatrix as any).mul(vec4(cameraNear, cameraFar, 0, 1)))
    material.colorNode = seen.add((cameraViewMatrix as any).mul(seen)).add((cameraProjectionMatrix as any).mul(seen))
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), material)
    await renderer.compileAsync(mesh, new THREE.PerspectiveCamera())
    const first: any[] = []
    for (const item of engine._objects._renderObjects) {
      if (item.object !== mesh) continue
      for (const { bindings } of item.getBindings()) for (const binding of bindings) if (binding.groupNode === renderGroup && binding.uniforms) for (const { nodeUniform } of binding.uniforms) first.push(nodeUniform.node)
    }
    mesh.geometry.dispose()
    material.dispose()
    return new Swift(renderer, first)
  }

  private constructor(renderer: THREE.WebGPURenderer, first: any[]) {
    const engine = (this.#engine = renderer as any)
    const native = engine._renderObjectDirect
    engine._renderObjectDirect = (object: any, material: any, scene: any, camera: any, lights: any, group: any, clipping: any, pass: any) => {
      const source = engine._currentSourceMaterial
      const context = engine._currentRenderContext
      const known = object._swift as Track[] | undefined
      let track: Track | undefined
      if (known) {
        for (let i = 0; i < known.length; i++) {
          const one = known[i]
          if (one.context === context && one.material === material && one.source === source && one.lights === lights && one.pass === pass) {
            track = one
            break
          }
        }
      }
      if (
        track &&
        --track.beat > 0 &&
        track.alive &&
        track.version === material.version &&
        (source === null || track.origin === source.version) &&
        track.geometry === object.geometry &&
        track.item.attributes !== null &&
        engine._currentRenderBundle === null
      )
        return this.#draw(track, camera, group, clipping)
      native.call(engine, object, material, scene, camera, lights, group, clipping, pass)
      if (engine._currentRenderBundle !== null || camera.isArrayCamera) return
      if (track) this.#drop(track, object)
      const item = engine._objects.get(object, material, scene, camera, lights, context, clipping, pass)
      if (!engine._pipelines.isReady(item)) return
      const next = this.#learn(item, material, source, context, lights, pass)
      if (next) (object._swift ??= []).push(next)
    }
    this.#join(first)
  }

  #join(first: any[]) {
    let common: any[] | null = null
    this.#engine.debug.onNodeBuilderCreated = (builder: any, item: any) => {
      if (!item.object || item.object.isQuadMesh || !item.scene?.fogNode) return
      common ??= seal(first)
      for (const node of common) builder.getUniformFromNode(node, node.getInputType(builder), 'vertex', node.name || null)
    }
  }

  #drop(track: Track, object: any) {
    track.alive = false
    track.crew.tracks.delete(track)
    track.crew.stale = true
    const list = object._swift as Track[]
    const at = list.indexOf(track)
    if (at >= 0) list.splice(at, 1)
  }

  #crew(context: any) {
    let crew = this.#crews.get(context)
    if (!crew) this.#crews.set(context, (crew = { shades: new Set(), steady: new Set(), shared: new Set(), tracks: new Set(), done: -1, stale: false }))
    return crew
  }

  #learn(item: any, material: any, source: any, context: any, lights: any, pass: any): Track | null {
    const { _nodes: nodes, backend } = this.#engine
    if (item.geometry.indirect) return null
    const state = item.getNodeBuilderState()
    const frame = nodes.getNodeFrameForRender(item)
    const steady: any[] = []
    const still: any[] = []
    const live: any[] = []
    for (const node of state.updateNodes) {
      if (STEADY.has(node.getUpdateType()) && node.updateReference(frame) === node) steady.push(node)
      else if (STILL.has(node.type) || node === modelNormalMatrix || node === modelWorldMatrixInverse) still.push(node)
      else live.push(node)
    }
    const calm = new Set<any>()
    for (const node of still) calm.add(node).add(node.node).add(node.uniformNode)
    const before: any[] = []
    const eager: any[] = []
    for (const node of state.updateBeforeNodes) (STEADY.has(node.getUpdateBeforeType()) && node.updateReference(frame) === node ? before : eager).push(node)
    const attributes = item.getAttributes().map((attribute: any) => backend.getBufferAttribute(attribute))
    const index = item.getIndex()
    if (index) attributes.push(index)
    const crew = this.#crew(context)
    const groups = item.getBindings()
    const track: Track = {
      material,
      source,
      context,
      lights,
      pass,
      item,
      crew,
      version: material.version,
      origin: source?.version ?? 0,
      geometry: item.object.geometry,
      beat: REST + (this.#turn++ % REST),
      alive: true,
      world: Float64Array.from(item.object.matrixWorld.elements),
      bindings: groups,
      before,
      eager,
      steady,
      still,
      live,
      after: state.updateAfterNodes,
      attributes,
      versions: attributes.map((attribute: any) => attribute.version),
      shared: [],
      own: [],
      loose: [],
      blocks: [],
      maps: []
    }
    for (const group of groups) {
      for (const binding of group.bindings) {
        if (binding.isUniformBuffer) {
          const own = binding.groupNode?.updateType === 'object'
          if (!own) track.shared.push(binding)
          else if (binding.isNodeUniformsGroup) {
            track.own.push(binding)
            const uniforms = binding.uniforms.filter((one: any) => !calm.has(one.nodeUniform.node))
            if (uniforms.length) track.loose.push({ binding, uniforms })
          } else track.blocks.push(binding)
        } else if (binding.isSampledTexture && binding.textureNode && !binding.store) track.maps.push({ binding, node: binding.textureNode, group })
        else if (!binding.isSampler) return null
      }
    }
    if (item._swiftWatched === undefined) {
      const end = item.onDispose
      item._swiftWatched = true
      item.onDispose = () => {
        for (const one of [...((item.object._swift as Track[]) ?? [])]) if (one.item === item) this.#drop(one, item.object)
        end()
      }
    }
    crew.tracks.add(track)
    for (const node of before) if (node.isShadowBaseNode) crew.shades.add(node)
    for (const node of steady) crew.steady.add(node)
    for (const binding of track.shared) crew.shared.add(binding)
    return track
  }

  #ahead(node: any, item: any) {
    const { _nodes: nodes } = this.#engine
    const frame = nodes.nodeFrame
    if (node._swiftBefore === frame.renderId) return
    nodes.getNodeFrameForRender(item).updateBeforeNode(node)
    if (settled(frame.updateBeforeMap, frame, node)) node._swiftBefore = frame.renderId
  }

  #muster(crew: Crew, item: any) {
    const { _nodes: nodes, backend } = this.#engine
    crew.done = nodes.nodeFrame.renderId
    if (crew.stale) {
      crew.stale = false
      crew.shades.clear()
      crew.steady.clear()
      crew.shared.clear()
      for (const { before, steady, shared } of crew.tracks) {
        for (const node of before) if (node.isShadowBaseNode) crew.shades.add(node)
        for (const node of steady) crew.steady.add(node)
        for (const binding of shared) crew.shared.add(binding)
      }
    }
    for (const node of crew.shades) this.#ahead(node, item)
    const frame = nodes.getNodeFrameForRender(item)
    for (const node of crew.steady) frame.updateNode(node)
    for (const binding of crew.shared) {
      nodes.updateGroup(binding)
      if (binding.isNodeUniformsGroup ? binding.update() : !unchanged(binding)) backend.updateBinding(binding)
      if (binding.updateRanges.length) binding.clearUpdateRanges()
    }
  }

  #draw(track: Track, camera: any, group: any, clipping: any) {
    const engine = this.#engine
    const { _nodes: nodes, backend } = engine
    const { item, before, eager, attributes, versions, world, still, live, own, loose, blocks, maps } = track
    const frame = nodes.nodeFrame
    item.camera = camera
    item.clippingContext = clipping
    item.drawRange = track.geometry.drawRange
    item.group = group
    for (let i = 0; i < before.length; i++) this.#ahead(before[i], item)
    for (let i = 0; i < eager.length; i++) nodes.getNodeFrameForRender(item).updateBeforeNode(eager[i])
    for (let i = 0; i < attributes.length; i++) {
      const attribute = attributes[i]
      if (attribute.version === versions[i]) continue
      versions[i] = attribute.version
      if (engine._attributes.get(attribute).version !== attribute.version) engine._geometries.updateForRender(item)
    }
    if (track.crew.done !== frame.renderId) this.#muster(track.crew, item)
    const { elements } = item.object.matrixWorld
    let moved = false
    for (let i = 0; i < 16; i++) {
      if (world[i] === elements[i]) continue
      world[i] = elements[i]
      moved = true
    }
    if (moved || live.length) {
      nodes.getNodeFrameForRender(item)
      if (moved) for (let i = 0; i < still.length; i++) frame.updateNode(still[i])
      for (let i = 0; i < live.length; i++) frame.updateNode(live[i])
    }
    if (moved) {
      for (let i = 0; i < own.length; i++) if (own[i].update()) backend.updateBinding(own[i])
    } else {
      for (let i = 0; i < loose.length; i++) {
        const { binding, uniforms } = loose[i]
        let changed = false
        for (let k = 0; k < uniforms.length; k++) if (binding.updateByType(uniforms[k])) changed = true
        if (changed) backend.updateBinding(binding)
      }
    }
    for (let i = 0; i < own.length; i++) if (own[i].updateRanges.length) own[i].clearUpdateRanges()
    for (let i = 0; i < blocks.length; i++) if (!unchanged(blocks[i])) backend.updateBinding(blocks[i])
    let last: any = null
    for (let i = 0; i < maps.length; i++) {
      const { binding, node, group: owner } = maps[i]
      const texture = binding._texture
      if ((node.value === texture && binding.version === texture.version) || owner === last) continue
      if (!moved) {
        nodes.getNodeFrameForRender(item)
        for (let k = 0; k < still.length; k++) frame.updateNode(still[k])
        moved = true
      }
      last = owner
      engine._bindings._update(owner, track.bindings)
    }
    backend.draw(item, engine.info)
    if (track.after.length) nodes.updateAfter(item)
  }
}
