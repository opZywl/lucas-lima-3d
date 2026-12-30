import { facing, type Gate, type Spot3 } from './gate.ts'

const JUMP = 3
const HARD = 7
const WAIT = 0.05
const REACH = 44
const WIDE = 0.7
const HELP = 0.34
const MOUTH = 0.32

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

export function correction(ball: Spot3, vx: number, vz: number, goals: readonly Gate[]) {
  const heading = Math.atan2(vx, vz)
  let best = 0
  let least = WIDE
  for (const { at, yaw, width } of goals) {
    const f = facing(yaw)
    const x = ball.x - at.x
    const z = ball.z - at.z
    if (Math.hypot(x, z) > REACH) continue
    const deep = x * f.x + z * f.z
    const pace = vx * f.x + vz * f.z
    if (deep * pace >= 0) continue
    const aside = x * -f.z + z * f.x + (vx * -f.z + vz * f.x) * (-deep / pace)
    const half = width * MOUTH
    const wanted = Math.max(-half, Math.min(half, aside))
    const error = wrap(Math.atan2(at.x - f.z * wanted - ball.x, at.z + f.x * wanted - ball.z) - heading)
    if (Math.abs(error) >= least) continue
    least = Math.abs(error)
    best = error
  }
  return Math.max(-HELP, Math.min(HELP, best))
}

export class Shot {
  readonly push = { x: 0, z: 0 }
  #last = 0
  #wait = 0

  step(dt: number, before: Spot3, now: Spot3, goals: readonly Gate[]) {
    if (dt <= 0) return false
    const vx = (now.x - before.x) / dt
    const vz = (now.z - before.z) / dt
    const speed = Math.hypot(vx, vz)
    if (speed > HARD && speed - this.#last > JUMP) this.#wait = WAIT
    this.#last = speed
    if (this.#wait <= 0) return false
    this.#wait -= dt
    if (this.#wait > 0) return false
    const turn = correction(now, vx, vz, goals)
    if (Math.abs(turn) < 0.01) return false
    const c = Math.cos(turn)
    const s = Math.sin(turn)
    this.push.x = vx * c + vz * s - vx
    this.push.z = vz * c - vx * s - vz
    return true
  }
}
