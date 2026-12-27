import * as THREE from 'three/webgpu'
import type { Engine } from '../core/engine'
import { SHADE_ONLY } from '../sky/shadows'
import type { Frame } from '../types'
import { climb, front, lastOf, shotOf } from './pace.ts'
import { Stand } from './stand'
import { ALONE, ALONE_SHADE, DONE } from './wave'

const SEEN = 1
const SHADE = 1 << SHADE_ONLY
const POOL = 6.6
const TALL = 3.8
const FILL = 1.25
const AHEAD = 0.3
const NEARBY = 8
const LIFT = 0.022
const STEADY = 5
const CALM = 0.6
const FOLD = 3.2
const UNFOLD = 1.35
const EVERY = 99

interface Run {
  age: number
  pace: number
  back: boolean
  done: () => void
}

export class Opening {
  readonly eye = new THREE.Vector3()
  readonly look = new THREE.Vector3()
  fov = 40
  still = false
  stand: Stand | null
  #engine: Engine
  #cast: THREE.Object3D
  #share = 0
  #lit = -1
  #quick = false
  #run: Run | null = null
  #cues: { at: number; run: () => void }[] = []

  constructor(engine: Engine, cast: THREE.Object3D) {
    this.#engine = engine
    this.#cast = cast
    const { wave } = engine.pipeline
    this.stand = new Stand(wave.stray)
    wave.live.value = 1
    wave.pool.value = POOL
    this.settle()
  }

  settle() {
    const { ctx, ground, pipeline } = this.#engine
    const { position, forward } = ctx.car
    const floor = ground.height(position.x, position.z)
    pipeline.wave.centre.value.set(position.x, floor, position.z)
    const mesh = this.stand?.mesh
    if (!mesh) return
    mesh.position.set(position.x, floor + LIFT, position.z)
    mesh.rotation.y = Math.atan2(-forward.x, -forward.z)
    mesh.updateMatrixWorld()
  }

  light() {
    this.#lit = 0
    this.#engine.pipeline.wave.alone = true
  }

  progress(share: number) {
    this.#share = Math.max(this.#share, share)
  }

  ready() {
    this.#share = 1
    if (this.stand) this.stand.ready.value = 1
  }

  at(metres: number, run: () => void) {
    this.#cues.push({ at: metres, run })
  }

  skip() {
    this.#quick = true
  }

  release() {
    this.#lit = -1
    this.#engine.pipeline.wave.alone = false
    return this.#start(1, false)
  }

  fold() {
    this.settle()
    return this.#start(FOLD, true)
  }

  unfold() {
    this.settle()
    return this.#start(UNFOLD, false)
  }

  frame(aspect: number) {
    const { position, forward } = this.#engine.ctx.car
    const shot = shotOf(aspect)
    const place = (out: THREE.Vector3, [side, up, back]: readonly number[]) => out.set(position.x - forward.z * side - forward.x * back, position.y + up, position.z + forward.x * side - forward.z * back)
    place(this.eye, shot.eye)
    place(this.look, shot.look)
    this.fov = shot.fov
  }

  #start(pace: number, back: boolean) {
    const { wave } = this.#engine.pipeline
    this.#run?.done()
    const quick = this.#quick
    this.#quick = false
    wave.live.value = 1
    wave.fill.value = EVERY
    if (!this.stand) wave.pool.value = 0.01
    this.#engine.ctx.events.emit('wave', { open: !back })
    return new Promise<void>((done) => {
      this.#run = { age: quick ? EVERY : 0, pace, back, done }
      this.#spread(0)
    })
  }

  #mark() {
    this.#cast.traverse((object: any) => {
      if (object.isLight) object.layers.mask |= ALONE
      if (!object.isMesh) return
      const mask = object.layers.mask & ~(ALONE | ALONE_SHADE)
      object.layers.mask = mask | (mask & SEEN ? ALONE : 0) | (mask & SHADE ? ALONE_SHADE : 0)
    })
    if (this.stand) this.stand.mesh.layers.mask |= ALONE
    for (const child of this.#engine.ctx.scene.children) if ((child as THREE.Light).isLight) child.layers.mask |= ALONE
  }

  #spread(dt: number) {
    const run = this.#run!
    const { wave } = this.#engine.pipeline
    run.age += dt
    const calm = this.still
    const last = calm ? CALM : lastOf(DONE) / run.pace
    const age = run.back ? Math.max(0, last - run.age) : run.age
    const reach = calm ? 0 : front(age * run.pace)
    wave.soft.value = calm ? Math.min(1, age / CALM) : 0
    wave.front.value = reach
    wave.draft.value = calm ? 0 : front(age * run.pace + AHEAD * Math.min(1, age / 0.2)) + Math.min(1, age / 0.12) * NEARBY
    if (this.stand) this.stand.melt.value = calm ? wave.soft.value * POOL * 2 : reach
    const seen = calm ? wave.soft.value * DONE : reach
    while (!run.back && this.#cues.length && this.#cues[0].at <= seen) this.#cues.shift()!.run()
    if (run.age < last) return
    this.#run = null
    if (!run.back) {
      wave.live.value = 0
      this.stand?.dispose()
      this.stand = null
    }
    run.done()
  }

  update({ dt }: Frame) {
    const { wave } = this.#engine.pipeline
    if (!wave.live.value) return
    wave.aim(this.#engine.ctx.car.forward)
    if (this.#lit >= 0) {
      this.#lit += dt
      wave.fill.value = this.still ? EVERY : climb(this.#lit / FILL) * TALL
    }
    const { stand } = this
    if (stand) stand.share.value += (this.#share - stand.share.value) * (1 - Math.exp(-dt * STEADY))
    if (wave.alone) this.#mark()
    if (this.#run) this.#spread(dt)
  }
}
