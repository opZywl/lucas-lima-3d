import * as THREE from 'three/webgpu'
import { magic, type MagicName } from '../../audio/magic.ts'
import type { Sight } from '../../core/sight.ts'
import type { Tier } from '../../types.ts'
import { fixed, flesh } from '../flesh.ts'
import type { Pack } from '../pack.ts'
import { Day, type Guest } from './day.ts'
import { createCharms, type Charms } from './dials.ts'
import { Griffin, type Cue } from './griffin.ts'
import { runeSkin, signMap } from './runes.ts'
import { griffinSkin } from './skin.ts'

const WAKE = 420
const NEAR: Record<Tier, number> = { low: 24, medium: 55, high: 90, ultra: 130 }
const SHADOW = 70
const BULK = 10
const VOICES: Record<Cue, [name: MagicName, volume: number, rate: number]> = {
  cry: ['griffinCry', 1, 1],
  roar: ['griffinRoar', 1, 1],
  purr: ['griffinPurr', 0.8, 1],
  claws: ['claws', 0.8, 1],
  beat: ['wingBeat', 0.9, 1],
  land: ['wingBeat', 1, 0.8],
  grab: ['claws', 1, 1.25]
}

const place = { x: 0, y: 0, z: 0 }
const spot = new Float32Array(6)

export class Eyrie {
  readonly group = new THREE.Group()
  readonly griffin: Griffin
  readonly day: Day
  readonly charms: Charms
  readonly signs: THREE.Texture
  readonly nudge = { x: 0, y: 0, z: 0 }
  riding = false
  #levels: THREE.BufferGeometry[]
  #body: THREE.Mesh

  constructor(pack: Pack, noise: THREE.Texture) {
    this.griffin = new Griffin(pack.bones, pack.fold, pack.quills)
    this.griffin.cue = (cue, x, y, z, power) => this.#heard(cue, x, y, z, power)
    this.day = new Day(this.griffin)
    this.charms = createCharms(pack.bones.length)
    this.#levels = pack.levels.map(flesh)
    this.signs = signMap(pack.signs)
    this.group.name = 'griffin'
    this.#body = fixed(new THREE.Mesh(this.#levels[0], griffinSkin(this.charms, noise, pack.span)), 'griffin body', this.group)
    this.#body.castShadow = this.#body.receiveShadow = true
    fixed(new THREE.Mesh(this.#levels[2], runeSkin(this.charms, this.signs, pack.span)), 'griffin runes', this.group).renderOrder = 3
    this.#write()
  }

  #heard(cue: Cue, x: number, y: number, z: number, power: number) {
    const [name, volume, rate] = VOICES[cue]
    place.x = x
    place.y = y
    place.z = z
    magic.play(name, { position: place, volume: volume * power, rate })
    if (cue !== 'roar') return
    const { griffin, charms } = this
    griffin.spot('head', 0, 4.8, -3.05, spot)
    griffin.spot('head', 0, 4.8, -4.05, spot, 3)
    charms.puff.value.set(spot[0], spot[1], spot[2], 0)
    charms.aim.value.set(spot[3] - spot[0], spot[4] - spot[1], spot[5] - spot[2])
  }

  #write() {
    const { griffin, charms, nudge } = this
    const { rows } = griffin.bones
    const { x, y, z } = nudge
    const list = charms.bones.array as THREE.Vector4[]
    for (let i = 0, o = 0; i < list.length; i++, o += 4) list[i].set(rows[o], rows[o + 1], rows[o + 2], rows[o + 3] + (i % 3 === 0 ? x : i % 3 === 1 ? y : z))
    griffin.spot('chest', 0, 3, -0.6, spot)
    charms.heart.value.set(spot[0] + x, spot[1] + y, spot[2] + z)
    charms.swell.value = griffin.swell
    charms.raise.value = griffin.raise
    charms.lids.value.set(griffin.lids[0], griffin.lids[1])
    charms.wave.value = griffin.wave
    charms.glow.value = griffin.glow
    charms.dream.value = griffin.dream
    charms.puff.value.w = griffin.puff
  }

  update(dt: number, guest: Guest, camera: THREE.Camera, tier: Tier, sight: Sight, calm: boolean) {
    const { griffin, group, charms } = this
    const { here } = griffin
    const eye = camera.position
    const dx = eye.x - here.x
    const dy = eye.y - here.y
    const dz = eye.z - here.z
    const far = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (far > WAKE) {
      group.visible = false
      return
    }
    if (!this.riding) this.day.step(dt, guest)
    group.visible = sight.sees(here.x, here.y + 2.6, here.z, BULK)
    this.#body.castShadow = far < SHADOW
    if (!group.visible && !this.#body.castShadow) return
    charms.lively.value = calm ? 0.35 : 1
    this.#write()
    this.#body.geometry = this.#levels[far < NEAR[tier] ? 0 : 1]
  }

  dispose() {
    this.group.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (mesh.isMesh) (mesh.material as THREE.Material).dispose()
    })
    for (const level of this.#levels) level.dispose()
    this.signs.dispose()
    this.group.removeFromParent()
  }
}
