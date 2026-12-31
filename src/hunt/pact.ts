export type Blow = 'fire' | 'ram' | 'bomb' | 'wave' | 'bolt'

export interface Spot {
  readonly x: number
  readonly y: number
  readonly z: number
}

export interface Quarry extends Spot {
  readonly id: string
  readonly yaw: number
  readonly vx: number
  readonly vz: number
  readonly radius: number
  readonly mast: number
  readonly sound: boolean
  readonly coastal?: boolean
  hit(blow: Blow, at: Spot, power: number): void
}

export interface Prey extends Spot {
  readonly kin: string
  readonly vx: number
  readonly vy: number
  readonly vz: number
  readonly size: number
  readonly free: boolean
  threatened(by: Spot): void
  netted(seconds: number): void
}

export interface Captive {
  readonly kin: string
  readonly size: number
  readonly gone: boolean
  place(x: number, y: number, z: number, yaw: number, scale?: number): void
  mood(fear: number, struggle: number): void
  release(vx: number, vy: number, vz: number): void
  dispose(): void
}

export interface Fugitive extends Prey {
  readonly done: boolean
  lead(route: readonly (readonly [number, number, number])[], speed: number): void
  haste(factor: number): void
  leave(): void
}

export interface Flock {
  readonly prey: readonly Prey[]
  captive(kin: 'cub' | 'brasa', seed: number): Captive | null
  fugitive(kin: 'cub' | 'brasa', from: Spot, yaw: number): Fugitive | null
  assault(target: Quarry): 'breu' | 'brasa' | null
}

export interface Fleet {
  readonly quarries: readonly Quarry[]
}
