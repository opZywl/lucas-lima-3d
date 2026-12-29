import type { Animal } from './animal.ts'
import type { Senses, Speeds } from './mind.ts'

export interface Keeper {
  live(animal: Animal, dt: number, senses: Senses, speeds: Speeds, time: number): void
}

export class Herd {
  readonly animals: Animal[]
  readonly id: Animal['id']
  readonly region: string
  x = 0
  y = 0
  z = 0
  reach = 0
  alarm = 0
  alarmX = 0
  alarmZ = 0
  skipped = 0
  keeper: Keeper | null = null

  constructor(animals: Animal[], region: string) {
    this.animals = animals
    this.id = animals[0].id
    this.region = region
    for (const a of animals) {
      this.x += a.homeX / animals.length
      this.z += a.homeZ / animals.length
      this.y += a.y / animals.length
    }
    for (const a of animals) this.reach = Math.max(this.reach, Math.hypot(a.homeX - this.x, a.homeZ - this.z) + a.radius)
  }

  shout(x: number, z: number) {
    this.alarm = 0.9
    this.alarmX = x
    this.alarmZ = z
  }
}
