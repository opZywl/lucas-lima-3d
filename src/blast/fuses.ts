export const IDLE = 0
export const LIT = 1
export const GONE = 2

export const FUSE = 0.42
export const SPREAD = 0.1
export const REACH = 0.34
export const APART = 0.055

export const relay = (gap: number, radius: number) => SPREAD + REACH * Math.min(1, Math.max(0, gap / radius))

export interface Spot {
  x: number
  y: number
  z: number
}

export class Fuses {
  readonly count: number
  readonly state: Uint8Array
  readonly left: Float32Array
  readonly length: Float32Array
  readonly away: Float32Array
  lit = 0
  gone = 0
  #hush = 0

  constructor(count: number) {
    this.count = count
    this.state = new Uint8Array(count)
    this.left = new Float32Array(count)
    this.length = new Float32Array(count).fill(FUSE)
    this.away = new Float32Array(count)
  }

  light(index: number, seconds = FUSE) {
    if (this.state[index] === GONE) return false
    if (this.state[index] === LIT) {
      this.left[index] = Math.min(this.left[index], seconds)
      return false
    }
    this.state[index] = LIT
    this.left[index] = seconds
    this.length[index] = Math.max(seconds, FUSE)
    this.lit++
    return true
  }

  spread(from: number, radius: number, gapOf: (index: number) => number, onLight?: (index: number) => void) {
    let caught = 0
    for (let i = 0; i < this.count; i++) {
      if (i === from || this.state[i] === GONE) continue
      const gap = gapOf(i)
      if (gap > radius) continue
      caught++
      if (this.light(i, relay(gap, radius))) onLight?.(i)
    }
    return caught
  }

  step(dt: number, boom: (index: number) => void) {
    this.#hush = Math.max(0, this.#hush - dt)
    if (this.gone) for (let i = 0; i < this.count; i++) if (this.state[i] === GONE) this.away[i] += dt
    if (!this.lit) return
    let next = -1
    for (let i = 0; i < this.count; i++) {
      if (this.state[i] !== LIT) continue
      this.left[i] -= dt
      if (this.left[i] <= 0 && (next < 0 || this.left[i] < this.left[next])) next = i
    }
    if (next < 0 || this.#hush > 0) return
    this.#hush = APART
    this.spend(next)
    boom(next)
  }

  spend(index: number) {
    if (this.state[index] === GONE) return
    if (this.state[index] === LIT) this.lit--
    this.state[index] = GONE
    this.away[index] = 0
    this.gone++
  }

  renew(index: number) {
    if (this.state[index] === LIT) this.lit--
    if (this.state[index] === GONE) this.gone--
    this.state[index] = IDLE
    this.left[index] = 0
    this.away[index] = 0
  }

  burnt(index: number) {
    return this.state[index] === LIT ? Math.min(1, Math.max(0, 1 - this.left[index] / this.length[index])) : 0
  }
}

export const SHY = 13

export const shiver = (gap: number, pace: number, time: number, out: { wide: number; tall: number; heat: number }) => {
  const near = Math.max(0, 1 - gap / SHY)
  const fear = near * near * Math.min(1, 0.25 + pace / 14)
  const slow = Math.sin(time * 5.2) * 0.022 * near
  const quick = Math.sin(time * 47) * 0.05 * fear
  out.wide = 1 + slow - quick * 0.6
  out.tall = 1 - slow * 1.3 + quick - fear * 0.05
  out.heat = 0
  return out
}

export const swell = (burnt: number, time: number, out: { wide: number; tall: number; heat: number }) => {
  const k = burnt * burnt
  const beat = Math.sin(time * (16 + 46 * k))
  const last = Math.max(0, (burnt - 0.82) / 0.18)
  const gulp = Math.sin(Math.min(1, last * 1.25) * Math.PI) * 0.16
  out.wide = 1 + 0.3 * k + beat * (0.05 + 0.07 * k) + gulp
  out.tall = 1 + 0.24 * k - beat * (0.06 + 0.09 * k) - gulp * 1.3
  out.heat = burnt > 0 ? Math.max(last, (0.5 + 0.5 * beat) * (0.35 + 0.65 * k)) : 0
  return out
}
