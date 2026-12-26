import type { RigidBody } from '@dimforge/rapier3d-compat'
import { vec } from '../../physics/math.ts'
import { PACE } from '../../physics/pace.ts'
import type { Physics, PhysicsPart } from '../../physics/world.ts'
import { TRAMPOLINE } from './build.ts'
import type { Raft } from './raft.ts'

const LIFT = 17
const ASIDE = 4.5
const AGAIN = 0.25

export class Trampoline implements PhysicsPart {
  kicks = 0
  #raft: Raft
  #body: RigidBody
  #detach: () => void
  #rest = 0
  #p = vec()
  #v = vec()

  constructor(physics: Physics, body: RigidBody, raft: Raft) {
    this.#raft = raft
    this.#body = body
    this.#detach = physics.attach(this)
  }

  before(dt: number) {
    this.#rest -= dt / PACE
    const raft = this.#raft
    if (!raft.active || this.#rest > 0 || !this.#body.isDynamic()) return
    const p = this.#body.translation(this.#p)
    const dx = p.x - raft.x
    const dz = p.z - raft.z
    const away = Math.sqrt(dx * dx + dz * dz)
    const high = p.y - raft.level - raft.y
    if (away > TRAMPOLINE + 0.6 || high < 0.25 || high > 1.25) return
    const v = this.#body.linvel(this.#v)
    if (v.y * PACE > 4) return
    this.#rest = AGAIN
    this.kicks++
    v.y = LIFT / PACE
    if (away > 0.4) {
      v.x += ((dx / away) * ASIDE) / PACE
      v.z += ((dz / away) * ASIDE) / PACE
    }
    this.#body.setLinvel(v, true)
  }

  dispose() {
    this.#detach()
  }
}
