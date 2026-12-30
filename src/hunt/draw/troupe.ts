import { Group, type PerspectiveCamera } from 'three/webgpu'
import type { Assets } from '../../core/assets.ts'
import { Sight } from '../../core/sight.ts'
import type { Tier } from '../../types.ts'
import { ease, mix } from '../maths.ts'
import { COATS, dye } from './coats.ts'
import { Crowd } from './crowd.ts'
import { Heap, TONES } from './heap.ts'
import { openPack, type Pack } from './pack.ts'
import { Puppet } from './puppet.ts'
import { createSkin } from './skin.ts'

export interface StageContext {
  readonly assets: Pick<Assets, 'json' | 'binary'>
  readonly quality: { readonly tier: Tier }
}

const SHADE: Record<Tier, number> = { low: 0, medium: 70, high: 110, ultra: 170 }
const FINE: Record<Tier, number> = { low: 0.55, medium: 0.8, high: 1, ultra: 1.5 }
const FADE = 0.88
const INLAND = 620
const SHORE = 390
const BODY: readonly string[] = ['body']

export interface Cast {
  readonly shown?: readonly string[]
  readonly far?: number
  readonly fine?: number
}

export class Player extends Puppet {
  shown: readonly string[] = BODY
  far = 900
  fine = 60
  radius = 1
  tall = 1
  hidden = false
  still = false
  settled = false
  seen = false
  away = 0
}

export class Troupe {
  readonly pack: Pack
  readonly heap: Heap
  readonly crowd: Crowd
  readonly sight = new Sight()
  readonly players: Player[] = []
  readonly coats: Record<string, number> = {}
  readonly tier: Tier
  triangles = 0

  constructor(pack: Pack, tier: Tier, parent: Group) {
    this.pack = pack
    this.tier = tier
    this.heap = new Heap(32)
    for (const [name, coat] of Object.entries(COATS)) {
      const at = this.heap.take(TONES)
      this.coats[name] = at
      dye(coat, this.heap.data, at * 4)
    }
    this.crowd = new Crowd(createSkin(this.heap, pack), SHADE[tier] > 0)
    parent.add(this.crowd.mesh)
  }

  static async open(ctx: StageContext, parent: Group) {
    return new Troupe(await openPack(ctx.assets), ctx.quality.tier, parent)
  }

  cast(kind: string, coat: string, { shown = BODY, far = 900, fine = 60 }: Cast = {}) {
    const model = this.pack.meta.kinds[kind]
    const player = new Player(this.heap, kind, model, this.coats[coat])
    const [x0, y0, z0, x1, y1, z1] = model.box
    player.radius = Math.hypot(Math.max(-x0, x1), Math.max(-z0, z1)) + 0.5
    player.tall = Math.max(Math.abs(y0), y1)
    player.shown = shown
    player.far = far
    player.fine = fine * FINE[this.tier]
    this.players.push(player)
    return player
  }

  drop(player: Player) {
    const i = this.players.indexOf(player)
    if (i < 0) return
    this.players[i] = this.players[this.players.length - 1]
    this.players.pop()
    player.free()
  }

  draw(camera: PerspectiveCamera) {
    const { sight, crowd } = this
    const { x, y, z } = camera.position
    const open = Math.max(ease((Math.hypot(x, z) - SHORE) / 60), ease((y - 60) / 40))
    sight.aim(camera)
    crowd.begin()
    let written = false
    for (const player of this.players) {
      player.seen = false
      if (player.hidden || player.start < 0) continue
      const away = Math.hypot(player.x - x, player.y - y, player.z - z)
      player.away = away
      const far = player.far > INLAND ? mix(INLAND, player.far, open) : player.far
      if (away > far) continue
      const reach = (player.radius + player.tall) * player.scale
      if (!sight.sees(player.x, player.y, player.z, reach + 6)) continue
      player.seen = true
      const shade = away < SHADE[this.tier] + player.radius
      if (shade !== player.shade) player.settled = false
      player.shade = shade
      const fading = away > far * FADE
      if (!player.still || !player.settled || fading) {
        const { scale } = player
        if (fading) player.scale = scale * Math.max(0.001, 1 - (away - far * FADE) / (far * (1 - FADE)))
        player.aim()
        player.write()
        player.scale = scale
        player.settled = !fading
        written = true
      }
      const level = away > player.fine + player.radius ? 1 : 0
      const { parts } = player.model
      for (const name of player.shown) {
        const runs = parts[name]
        crowd.push(player.start, runs[level] ?? runs[0])
      }
    }
    this.triangles = crowd.chunks * 32
    crowd.end()
    if (written) this.heap.flush()
  }

  dispose() {
    this.crowd.dispose()
    this.heap.dispose()
    this.pack.woven.threads.dispose()
    this.pack.woven.seams.dispose()
  }
}
