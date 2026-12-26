export interface Splash {
  readonly share: number
  near(x: number, z: number, reach: number): boolean
  drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, wait?: number): void
  puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, wait?: number): void
  crown(x: number, y: number, z: number, radius: number, height: number, life: number, wait?: number): void
  ring(x: number, y: number, z: number, from: number, to: number, life: number, wait?: number): void
  burst(x: number, y: number, z: number, power: number, vx?: number, vz?: number): void
}
